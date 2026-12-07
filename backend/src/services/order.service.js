const crypto = require('crypto');
const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { applyBps } = require('../utils/money');
const cartService = require('./cart.service');
const promotions = require('./promotion.service');
const { notify } = require('./notification.service');
const { CUSTOMER_CANCELLABLE, ACTIVE } = require('./orderState');
const { transition } = require('./orderFlow.service');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newOrderCode = () => 'CW-' + Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
const confirmationCode = () => String(crypto.randomInt(1000, 10000));

/**
 * Checkout: re-price the cart from the database inside one transaction, create
 * the order with snapshots, reserve the promo code, create the delivery job and
 * clear the cart. The order starts in PENDING_PAYMENT; only verified payment
 * (Phase 8) moves it to PAID.
 */
async function checkout(customer, { addressId, promoCode, paymentMethod, specialInstructions }) {
  const order = await prisma.$transaction(async (tx) => {
    const q = await cartService.quoteCart(customer.id, { addressId, promoCode }, tx);
    if (!q.canCheckout) throw new ApiError(422, q.issues[0].message, { code: 'CHECKOUT_BLOCKED', details: q.issues.map((i) => ({ field: i.code, message: i.message })) });
    if (promoCode && !q.promo?.valid) throw new ApiError(422, q.promo?.message || 'This promo code is not valid', { code: 'PROMO_INVALID', details: [{ field: 'body.promoCode', message: q.promo?.message }] });

    const { cart, address, promotion, pricing } = q._internal;
    const r = cart.restaurant;
    const items = cart.items.filter((i) => i.product.isAvailable && !i.product.deletedAt);
    const cfg = await cartService.activeFeeConfig(tx);
    const user = await tx.user.findUnique({ where: { id: customer.userId }, select: { firstName: true, lastName: true, phone: true } });
    const addressLine = `${address.street}, ${address.area}, ${address.city}`;

    let code = newOrderCode();
    while (await tx.order.findUnique({ where: { code }, select: { id: true } })) code = newOrderCode();

    const created = await tx.order.create({
      data: {
        code, customerId: customer.id, restaurantId: r.id, promotionId: pricing.discount > 0 ? promotion?.id : null,
        paymentMethod,
        deliveryContactName: `${user.firstName} ${user.lastName}`, deliveryContactPhone: user.phone ?? '',
        deliveryAddress: addressLine, deliveryLatitude: address.latitude, deliveryLongitude: address.longitude,
        deliveryInstructions: address.instructions, restaurantName: r.name,
        subtotal: pricing.subtotal, deliveryFee: pricing.deliveryFee, serviceFee: pricing.serviceFee, discount: pricing.discount,
        total: pricing.total, commissionAmount: pricing.commissionAmount, vendorEarning: pricing.vendorEarning, distanceKm: pricing.distanceKm,
        specialInstructions: specialInstructions || null,
        estimatedDeliveryAt: new Date(Date.now() + (r.avgPrepMinutes + 10 + Math.round(pricing.distanceKm * 4)) * 60000),
        items: {
          create: items.map((i) => ({
            productId: i.product.id, productName: i.product.name, unitPrice: i.product.price,
            quantity: i.quantity, lineTotal: i.product.price * i.quantity, notes: i.notes,
          })),
        },
        statusHistory: { create: { status: 'PENDING_PAYMENT', actorType: 'CUSTOMER', actorId: customer.userId, note: 'Order placed' } },
        delivery: {
          create: {
            pickupAddress: `${r.name}, ${r.area}, ${r.city}`, pickupLat: r.latitude, pickupLng: r.longitude,
            dropoffAddress: addressLine, dropoffLat: address.latitude, dropoffLng: address.longitude, distanceKm: pricing.distanceKm,
            fee: pricing.deliveryFee, riderEarning: applyBps(pricing.deliveryFee, cfg.riderShareBps), confirmationCode: confirmationCode(),
          },
        },
      },
    });

    if (pricing.discount > 0 && promotion) {
      const ok = await promotions.redeem(tx, { promotion, customerId: customer.id, orderId: created.id, amount: pricing.discount });
      if (!ok) throw new ApiError(422, 'This promo code has just been fully redeemed', { code: 'PROMO_INVALID' });
    }
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({ where: { id: cart.id }, data: { restaurantId: null } });
    return created;
  }, { isolationLevel: 'Serializable', timeout: 15000 });

  await notify(customer.userId, {
    type: 'ORDER_UPDATE', title: `Order ${order.code} placed`,
    body: `Complete payment of ₦${(order.total / 100).toLocaleString('en-NG')} so ${order.restaurantName} can start cooking.`,
    data: { orderId: order.id, code: order.code },
  });
  return getOrder(customer.id, order.id);
}

const orderListSelect = {
  id: true, code: true, status: true, paymentStatus: true, total: true, placedAt: true, deliveredAt: true, restaurantName: true, restaurantId: true,
  restaurant: { select: { slug: true, logoUrl: true, coverUrl: true } },
  items: { select: { productName: true, quantity: true } },
  review: { select: { id: true } },
};

async function listOrders(customerId, { scope, page, limit }) {
  const where = { customerId, ...(scope === 'active' ? { status: { in: ACTIVE } } : scope === 'past' ? { status: { notIn: ACTIVE } } : {}) };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { placedAt: 'desc' }, skip: (page - 1) * limit, take: limit, select: orderListSelect }),
    prisma.order.count({ where }),
  ]);
  return {
    data: rows.map(({ review, ...o }) => ({ ...o, reviewed: !!review, canCancel: CUSTOMER_CANCELLABLE.includes(o.status) })),
    meta: { total, page, limit, pages: Math.ceil(total / limit) },
  };
}

async function getOrder(customerId, id) {
  const o = await prisma.order.findFirst({
    where: { id, customerId },
    include: {
      items: { select: { id: true, productId: true, productName: true, unitPrice: true, quantity: true, lineTotal: true, notes: true } },
      statusHistory: { orderBy: { createdAt: 'asc' }, select: { status: true, note: true, createdAt: true, actorType: true } },
      restaurant: { select: { slug: true, phone: true, logoUrl: true, coverUrl: true, latitude: true, longitude: true } },
      delivery: { select: { status: true, confirmationCode: true, rider: { select: { vehicleType: true, ratingAvg: true, user: { select: { firstName: true, phone: true } } } } } },
      payments: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, method: true, reference: true, paidAt: true } },
      review: { select: { restaurantRating: true, riderRating: true, comment: true, createdAt: true } },
      promotion: { select: { code: true } },
    },
  });
  if (!o) throw ApiError.notFound('Order not found');
  const { payments, delivery, ...rest } = o;
  return {
    ...rest,
    distanceKm: Number(o.distanceKm), deliveryLatitude: Number(o.deliveryLatitude), deliveryLongitude: Number(o.deliveryLongitude),
    restaurant: { ...o.restaurant, latitude: Number(o.restaurant.latitude), longitude: Number(o.restaurant.longitude) },
    payment: payments[0] ?? null,
    delivery: delivery && {
      status: delivery.status,
      // The handover code is only useful (and only shown) once a rider is on the way.
      confirmationCode: ['RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status) ? delivery.confirmationCode : null,
      rider: delivery.rider && { firstName: delivery.rider.user.firstName, phone: delivery.rider.user.phone, vehicleType: delivery.rider.vehicleType, ratingAvg: Number(delivery.rider.ratingAvg) },
    },
    canCancel: CUSTOMER_CANCELLABLE.includes(o.status),
    canReview: o.status === 'DELIVERED' && !o.review,
  };
}

async function cancelOrder(customer, id, { reason }) {
  const existing = await prisma.order.findFirst({ where: { id, customerId: customer.id }, select: { status: true } });
  if (!existing) throw ApiError.notFound('Order not found');
  if (!CUSTOMER_CANCELLABLE.includes(existing.status)) {
    throw ApiError.conflict(existing.status === 'CANCELLED' ? 'This order is already cancelled' : 'The restaurant has already started on this order, so it can’t be cancelled here. Contact support if there’s a problem.');
  }
  const note = reason || 'Cancelled by customer';
  // Shared flow: releases the promo, cancels the delivery job and requests a refund if paid.
  await transition(id, 'CANCELLED', { type: 'CUSTOMER', userId: customer.userId }, {
    expectFrom: CUSTOMER_CANCELLABLE, note, data: { cancelledBy: 'CUSTOMER', cancelReason: note },
  });
  const order = await getOrder(customer.id, id);
  await notify(customer.userId, {
    type: 'ORDER_UPDATE', title: `Order ${order.code} cancelled`,
    body: order.payment?.status === 'SUCCESS' ? 'Your refund has been requested and will be back on your payment method shortly.' : 'Your order has been cancelled.',
    data: { orderId: id, code: order.code },
  });
  return order;
}

/** Put a past order's items back in the cart at today's prices. */
async function reorder(customer, id) {
  const order = await prisma.order.findFirst({
    where: { id, customerId: customer.id },
    include: { items: { include: { product: { select: { id: true, price: true, isAvailable: true, deletedAt: true } } } }, restaurant: { select: { status: true, name: true } } },
  });
  if (!order) throw ApiError.notFound('Order not found');
  if (order.restaurant.status !== 'APPROVED') throw ApiError.conflict(`${order.restaurant.name} isn’t on Chopwise right now`);

  const usable = order.items.filter((i) => i.product && i.product.isAvailable && !i.product.deletedAt);
  const skipped = order.items.filter((i) => !usable.includes(i)).map((i) => i.productName);
  const priceChanged = usable.filter((i) => i.product.price !== i.unitPrice).map((i) => ({ name: i.productName, was: i.unitPrice, now: i.product.price }));
  if (!usable.length) throw ApiError.conflict('None of the items from this order are available right now');

  await prisma.$transaction(async (tx) => {
    const cart = (await tx.cart.findUnique({ where: { customerId: customer.id } })) ?? (await tx.cart.create({ data: { customerId: customer.id } }));
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({ where: { id: cart.id }, data: { restaurantId: order.restaurantId } });
    await tx.cartItem.createMany({ data: usable.map((i) => ({ cartId: cart.id, productId: i.product.id, quantity: Math.min(50, i.quantity), notes: i.notes })) });
  });
  return { cart: await cartService.getCart(customer.id), skipped, priceChanged };
}

async function reviewOrder(customer, id, { restaurantRating, riderRating, comment }) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id, customerId: customer.id }, include: { review: true, delivery: { select: { riderId: true } } } });
    if (!order) throw ApiError.notFound('Order not found');
    if (order.status !== 'DELIVERED') throw ApiError.conflict('You can rate an order once it’s delivered');
    if (order.review) throw ApiError.conflict('You’ve already rated this order');
    const riderId = order.delivery?.riderId ?? null;
    await tx.review.create({
      data: { orderId: id, customerId: customer.id, restaurantId: order.restaurantId, riderId, restaurantRating, riderRating: riderId ? riderRating ?? null : null, comment: comment || null },
    });
    await tx.$executeRaw`UPDATE restaurants SET rating_avg = s.avg, rating_count = s.cnt FROM (SELECT ROUND(AVG(restaurant_rating)::numeric, 2) avg, COUNT(*) cnt FROM reviews WHERE restaurant_id = ${order.restaurantId}::uuid) s WHERE id = ${order.restaurantId}::uuid`;
    if (riderId && riderRating) {
      await tx.$executeRaw`UPDATE riders SET rating_avg = s.avg, rating_count = s.cnt FROM (SELECT ROUND(AVG(rider_rating)::numeric, 2) avg, COUNT(*) cnt FROM reviews WHERE rider_id = ${riderId}::uuid AND rider_rating IS NOT NULL) s WHERE id = ${riderId}::uuid`;
    }
  });
  return getOrder(customer.id, id);
}


/**
 * Live tracking for the customer's own order: restaurant, drop-off, and the
 * rider's latest reported position and route while the delivery is active.
 * Nothing about the rider's location is shared before they take the job or after delivery.
 */
async function tracking(customerId, id) {
  const o = await prisma.order.findFirst({
    where: { id, customerId },
    select: {
      id: true, status: true, restaurantName: true, deliveryAddress: true, deliveryLatitude: true, deliveryLongitude: true,
      restaurant: { select: { latitude: true, longitude: true } },
      delivery: { select: { id: true, status: true, rider: { select: { vehicleType: true, currentLat: true, currentLng: true, lastSeenAt: true, user: { select: { firstName: true } } } } } },
    },
  });
  if (!o) throw ApiError.notFound('Order not found');
  const live = ['RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status) && o.delivery?.rider;
  const path = live ? await prisma.deliveryLocation.findMany({ where: { deliveryId: o.delivery.id }, orderBy: { recordedAt: 'asc' }, take: 500, select: { latitude: true, longitude: true, recordedAt: true } }) : [];
  const r = live ? o.delivery.rider : null;
  return {
    orderId: o.id, status: o.status,
    restaurant: { name: o.restaurantName, latitude: Number(o.restaurant.latitude), longitude: Number(o.restaurant.longitude) },
    dropoff: { address: o.deliveryAddress, latitude: Number(o.deliveryLatitude), longitude: Number(o.deliveryLongitude) },
    rider: r && {
      firstName: r.user.firstName, vehicleType: r.vehicleType, lastSeenAt: r.lastSeenAt,
      latitude: r.currentLat == null ? null : Number(r.currentLat), longitude: r.currentLng == null ? null : Number(r.currentLng),
    },
    path: path.map((p) => ({ latitude: Number(p.latitude), longitude: Number(p.longitude), at: p.recordedAt })),
  };
}

module.exports = { tracking, checkout, listOrders, getOrder, cancelOrder, reorder, reviewOrder };
