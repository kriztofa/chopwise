const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { isOpenNow } = require('../utils/hours');
const { quote } = require('./pricing.service');
const { checkPromotion } = require('./promotion.service');

const MAX_QTY = 50;

const cartInclude = {
  restaurant: {
    select: {
      id: true, name: true, slug: true, logoUrl: true, coverUrl: true, area: true, city: true, latitude: true, longitude: true,
      commissionBps: true, minOrderAmount: true, avgPrepMinutes: true, status: true, isAcceptingOrders: true,
      openingHours: { select: { dayOfWeek: true, opensAt: true, closesAt: true, isClosed: true } },
    },
  },
  items: {
    orderBy: { id: 'asc' },
    include: { product: { select: { id: true, name: true, price: true, imageUrl: true, isAvailable: true, deletedAt: true, restaurantId: true } } },
  },
};

async function getOrCreateCart(customerId, db = prisma) {
  return (await db.cart.findUnique({ where: { customerId }, include: cartInclude }))
    ?? db.cart.create({ data: { customerId }, include: cartInclude });
}

/** Shape a cart for the API, flagging anything that would block checkout. */
function present(cart) {
  const r = cart.restaurant;
  const items = cart.items.map((i) => {
    const available = i.product.isAvailable && !i.product.deletedAt;
    return {
      id: i.id, productId: i.productId, name: i.product.name, imageUrl: i.product.imageUrl, unitPrice: i.product.price,
      quantity: i.quantity, notes: i.notes, lineTotal: i.product.price * i.quantity, available,
    };
  });
  const subtotal = items.filter((i) => i.available).reduce((s, i) => s + i.lineTotal, 0);
  const restaurant = r ? {
    id: r.id, name: r.name, slug: r.slug, logoUrl: r.logoUrl, coverUrl: r.coverUrl, area: r.area, city: r.city,
    minOrderAmount: r.minOrderAmount, avgPrepMinutes: r.avgPrepMinutes,
    isOpenNow: isOpenNow(r.openingHours), isAcceptingOrders: r.isAcceptingOrders && r.status === 'APPROVED',
  } : null;
  return {
    id: cart.id, restaurant, items, subtotal,
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
  };
}

async function getCart(customerId) {
  return present(await getOrCreateCart(customerId));
}

async function addItem(customerId, { productId, quantity, notes, replaceCart }) {
  const product = await prisma.product.findFirst({
    where: { id: productId, deletedAt: null },
    select: { id: true, isAvailable: true, restaurantId: true, restaurant: { select: { status: true, name: true } } },
  });
  if (!product || product.restaurant.status !== 'APPROVED') throw ApiError.notFound('This item is no longer on the menu');
  if (!product.isAvailable) throw ApiError.conflict('This item is sold out right now');

  await prisma.$transaction(async (tx) => {
    const cart = await getOrCreateCart(customerId, tx);
    if (cart.restaurantId && cart.restaurantId !== product.restaurantId && cart.items.length) {
      if (!replaceCart) {
        throw new ApiError(409, `Your cart has items from ${cart.restaurant?.name ?? 'another restaurant'}. Start a new cart?`, {
          code: 'CART_RESTAURANT_MISMATCH', details: [{ field: 'restaurant', message: cart.restaurant?.name ?? '' }],
        });
      }
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
    await tx.cart.update({ where: { id: cart.id }, data: { restaurantId: product.restaurantId } });
    const existing = await tx.cartItem.findUnique({ where: { cartId_productId: { cartId: cart.id, productId } } });
    if (existing) {
      await tx.cartItem.update({
        where: { id: existing.id },
        data: { quantity: Math.min(MAX_QTY, existing.quantity + quantity), ...(notes !== undefined ? { notes: notes || null } : {}) },
      });
    } else {
      await tx.cartItem.create({ data: { cartId: cart.id, productId, quantity, notes: notes || null } });
    }
  });
  return getCart(customerId);
}

async function ownItem(customerId, itemId) {
  const item = await prisma.cartItem.findFirst({ where: { id: itemId, cart: { customerId } } });
  if (!item) throw ApiError.notFound('Cart item not found');
  return item;
}

async function updateItem(customerId, itemId, { quantity, notes }) {
  const item = await ownItem(customerId, itemId);
  if (quantity === 0) return removeItem(customerId, itemId);
  await prisma.cartItem.update({
    where: { id: item.id },
    data: { ...(quantity ? { quantity } : {}), ...(notes !== undefined ? { notes: notes || null } : {}) },
  });
  return getCart(customerId);
}

async function removeItem(customerId, itemId) {
  const item = await ownItem(customerId, itemId);
  await prisma.$transaction(async (tx) => {
    await tx.cartItem.delete({ where: { id: item.id } });
    if (!(await tx.cartItem.count({ where: { cartId: item.cartId } }))) await tx.cart.update({ where: { id: item.cartId }, data: { restaurantId: null } });
  });
  return getCart(customerId);
}

async function clearCart(customerId) {
  const cart = await getOrCreateCart(customerId);
  await prisma.$transaction([
    prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
    prisma.cart.update({ where: { id: cart.id }, data: { restaurantId: null } }),
  ]);
  return getCart(customerId);
}

const activeFeeConfig = async (db = prisma) => {
  const cfg = await db.feeConfig.findFirst({ where: { isActive: true } });
  if (!cfg) throw new ApiError(503, 'Ordering is temporarily unavailable (no fee configuration)');
  return cfg;
};

/**
 * Price the cart for an address and optional promo code. Returns the breakdown
 * plus a list of blocking `issues`; checkout refuses to proceed if any exist.
 * Everything is computed from the database, never from client-sent prices.
 */
async function quoteCart(customerId, { addressId, promoCode }, db = prisma) {
  const cart = await getOrCreateCart(customerId, db);
  const view = present(cart);
  const issues = [];
  if (!cart.items.length) issues.push({ code: 'CART_EMPTY', message: 'Your cart is empty' });

  const address = addressId ? await db.address.findFirst({ where: { id: addressId, customerId } }) : null;
  if (addressId && !address) throw ApiError.notFound('Address not found');
  if (!address) issues.push({ code: 'NO_ADDRESS', message: 'Choose a delivery address' });

  const r = cart.restaurant;
  if (r) {
    if (r.status !== 'APPROVED') issues.push({ code: 'RESTAURANT_UNAVAILABLE', message: `${r.name} isn’t available right now` });
    else if (!r.isAcceptingOrders) issues.push({ code: 'RESTAURANT_PAUSED', message: `${r.name} has paused orders for now` });
    else if (!view.restaurant.isOpenNow) issues.push({ code: 'RESTAURANT_CLOSED', message: `${r.name} is closed right now` });
  }
  const unavailable = view.items.filter((i) => !i.available);
  if (unavailable.length) issues.push({ code: 'ITEMS_UNAVAILABLE', message: `${unavailable.map((i) => i.name).join(', ')} ${unavailable.length > 1 ? 'are' : 'is'} sold out. Remove ${unavailable.length > 1 ? 'them' : 'it'} to continue.` });
  if (r && view.subtotal < r.minOrderAmount) issues.push({ code: 'BELOW_MINIMUM', message: `${r.name} has a minimum order of ₦${(r.minOrderAmount / 100).toLocaleString('en-NG')}` });

  let promo = null;
  let promotion = null;
  if (promoCode && r) {
    const res = await checkPromotion({ code: promoCode, customerId, restaurantId: r.id, subtotal: view.subtotal }, db);
    promotion = res.promotion ?? null;
    promo = { code: promoCode.trim().toUpperCase(), valid: !!promotion, message: res.error ?? promotion.description };
  }

  let pricing = null;
  if (r && address && view.items.length) {
    const cfg = await activeFeeConfig(db);
    const items = cart.items.filter((i) => i.product.isAvailable && !i.product.deletedAt).map((i) => ({ unitPrice: i.product.price, quantity: i.quantity }));
    pricing = quote({ items, cfg, restaurant: r, dropoff: address, promotion });
    if (pricing.outOfRange) issues.push({ code: 'OUT_OF_RANGE', message: `This address is ${pricing.distanceKm} km away. ${r.name} delivers up to ${Number(cfg.maxDeliveryKm)} km.` });
    if (promotion && pricing.discount === 0) promo = { ...promo, valid: false, message: 'This code doesn’t reduce this order' };
  }

  return {
    cart: view,
    address: address ? { ...address, latitude: Number(address.latitude), longitude: Number(address.longitude) } : null,
    promo,
    pricing: pricing && {
      subtotal: pricing.subtotal, deliveryFee: pricing.deliveryFee, serviceFee: pricing.serviceFee, discount: pricing.discount,
      total: pricing.total, distanceKm: pricing.distanceKm,
      etaMinutes: r.avgPrepMinutes + 10 + Math.round(pricing.distanceKm * 4),
    },
    issues,
    canCheckout: issues.length === 0,
    // internal, stripped by the controller
    _internal: { cart, address, promotion, pricing },
  };
}

module.exports = { getCart, addItem, updateItem, removeItem, clearCart, quoteCart, activeFeeConfig };
