const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { notify } = require('./notification.service');
const { transition } = require('./orderFlow.service');
const { CUSTOMER_CANCELLABLE } = require('./orderState');
const refunds = require('./refund.service');
const { deliveryFee, serviceFee } = require('./pricing.service');
const { applyBps } = require('../utils/money');

const DAY = 86_400_000;
const lagosDate = (t) => new Date(new Date(t).getTime() + 3_600_000).toISOString().slice(0, 10);
const startOfLagosDay = () => new Date(`${lagosDate(Date.now())}T00:00:00+01:00`);
const n = (d) => (d == null ? null : Number(d));
const page = ({ page: p, limit }) => ({ skip: (p - 1) * limit, take: limit });
const meta = (total, { page: p, limit }) => ({ total, page: p, limit, pages: Math.ceil(total / limit) });
const slugify = (t) => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);

async function audit(actor, action, entityType, entityId, summary, data) {
  await prisma.auditLog.create({ data: { actorId: actor.id, action, entityType, entityId: entityId ?? null, summary: summary.slice(0, 500), data: data ?? undefined } });
}

const ACTIVE_ORDERS = ['PAID', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'];

// ---------------------------------------------------------------- overview
async function stats() {
  const today = startOfLagosDay();
  const since14 = new Date(Date.now() - 14 * DAY);
  const [byRole, pendingRestaurants, pendingRiders, ridersOnline, activeOrders, todayOrders, todayDelivered, openComplaints, failedRefunds, byStatus, recent, daily] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: true }),
    prisma.restaurant.count({ where: { status: 'PENDING' } }),
    prisma.rider.count({ where: { status: 'PENDING' } }),
    prisma.rider.count({ where: { isOnline: true, status: 'APPROVED' } }),
    prisma.order.count({ where: { status: { in: ACTIVE_ORDERS } } }),
    prisma.order.count({ where: { placedAt: { gte: today }, status: { notIn: ['PENDING_PAYMENT', 'PAYMENT_FAILED'] } } }),
    prisma.order.aggregate({ where: { status: 'DELIVERED', deliveredAt: { gte: today } }, _sum: { total: true, commissionAmount: true, serviceFee: true }, _count: true }),
    prisma.complaint.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
    prisma.refund.count({ where: { status: 'FAILED' } }),
    prisma.order.groupBy({ by: ['status'], where: { status: { in: ACTIVE_ORDERS } }, _count: true }),
    prisma.order.findMany({ where: { status: { notIn: ['PENDING_PAYMENT'] } }, orderBy: { placedAt: 'desc' }, take: 8, select: { id: true, code: true, status: true, total: true, placedAt: true, restaurantName: true, deliveryContactName: true } }),
    prisma.order.findMany({ where: { status: 'DELIVERED', deliveredAt: { gte: since14 } }, select: { total: true, deliveredAt: true } }),
  ]);
  const series = new Map();
  for (let i = 13; i >= 0; i--) { const k = lagosDate(Date.now() - i * DAY); series.set(k, { date: k, orders: 0, gmv: 0 }); }
  for (const o of daily) { const d = series.get(lagosDate(o.deliveredAt)); if (d) { d.orders += 1; d.gmv += o.total; } }
  return {
    users: Object.fromEntries(byRole.map((r) => [r.role, r._count])),
    pending: { restaurants: pendingRestaurants, riders: pendingRiders, complaints: openComplaints, failedRefunds },
    ridersOnline, activeOrders,
    today: { orders: todayOrders, delivered: todayDelivered._count, gmv: todayDelivered._sum.total ?? 0, revenue: (todayDelivered._sum.commissionAmount ?? 0) + (todayDelivered._sum.serviceFee ?? 0) },
    activeByStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])),
    daily: [...series.values()],
    recentOrders: recent,
  };
}

// ---------------------------------------------------------------- users
async function listUsers(q) {
  const where = {
    ...(q.role ? { role: q.role } : {}), ...(q.status ? { status: q.status } : {}),
    ...(q.q ? { OR: [{ email: { contains: q.q, mode: 'insensitive' } }, { firstName: { contains: q.q, mode: 'insensitive' } }, { lastName: { contains: q.q, mode: 'insensitive' } }, { phone: { contains: q.q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where, orderBy: { createdAt: 'desc' }, ...page(q),
      select: { id: true, email: true, phone: true, firstName: true, lastName: true, role: true, status: true, createdAt: true, lastLoginAt: true, restaurant: { select: { name: true, status: true } }, rider: { select: { status: true, vehicleType: true } }, _count: { select: { complaintsRaised: true } } },
    }),
    prisma.user.count({ where }),
  ]);
  return { data: rows, meta: meta(total, q) };
}

async function setUserStatus(actor, id, { status, reason }) {
  if (id === actor.id) throw ApiError.badRequest('You can’t change your own account status.');
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true, status: true, rider: { select: { id: true } } } });
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === 'ADMIN') throw ApiError.forbidden('Admins can’t be suspended from the dashboard.');
  if (status === 'SUSPENDED' && user.rider) {
    const busy = await prisma.delivery.count({ where: { riderId: user.rider.id, status: { in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } } });
    if (busy) throw ApiError.conflict('This rider is on a delivery. Suspend them after it ends.');
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { status } }),
    ...(status === 'SUSPENDED' ? [
      prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
      ...(user.rider ? [prisma.rider.update({ where: { id: user.rider.id }, data: { isOnline: false } })] : []),
    ] : []),
  ]);
  await audit(actor, status === 'SUSPENDED' ? 'user.suspend' : 'user.reactivate', 'user', id, `${status === 'SUSPENDED' ? 'Suspended' : 'Reactivated'} ${user.email}${reason ? `: ${reason}` : ''}`);
  return prisma.user.findUnique({ where: { id }, select: { id: true, status: true } });
}

// ---------------------------------------------------------------- restaurants & riders
async function listRestaurants(q) {
  const where = { ...(q.status ? { status: q.status } : {}), ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { area: { contains: q.q, mode: 'insensitive' } }] } : {}) };
  const [rows, total] = await Promise.all([
    prisma.restaurant.findMany({
      where, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], ...page(q),
      select: { id: true, name: true, slug: true, status: true, phone: true, email: true, street: true, area: true, city: true, logoUrl: true, cuisineTags: true, ratingAvg: true, ratingCount: true, isAcceptingOrders: true, createdAt: true, owner: { select: { firstName: true, lastName: true, email: true, phone: true } }, _count: { select: { products: { where: { deletedAt: null } }, orders: true } } },
    }),
    prisma.restaurant.count({ where }),
  ]);
  return { data: rows.map((r) => ({ ...r, ratingAvg: n(r.ratingAvg) })), meta: meta(total, q) };
}

const APPROVAL_TEXT = {
  APPROVED: ['approved', 'is live on Chopwise. Customers can now find and order from you.', 'You’re approved and can go online to receive deliveries.'],
  REJECTED: ['not approved', 'wasn’t approved', 'Your rider application wasn’t approved'],
  SUSPENDED: ['suspended', 'has been suspended and is hidden from customers', 'Your rider account has been suspended'],
};

async function setRestaurantStatus(actor, id, { status, reason }) {
  const r = await prisma.restaurant.findUnique({ where: { id }, select: { id: true, name: true, ownerId: true, status: true } });
  if (!r) throw ApiError.notFound('Restaurant not found');
  await prisma.restaurant.update({ where: { id }, data: { status } });
  const [, phrase] = APPROVAL_TEXT[status];
  await notify(r.ownerId, { type: 'ACCOUNT', title: `${r.name} ${APPROVAL_TEXT[status][0]}`, body: `${r.name} ${phrase}${reason ? ` Reason: ${reason}` : ''}`.trim(), data: { restaurantId: id, status } });
  await audit(actor, `restaurant.${status.toLowerCase()}`, 'restaurant', id, `${r.name}: ${r.status} → ${status}${reason ? ` (${reason})` : ''}`);
  return { id, status };
}

async function listRiders(q) {
  const where = { ...(q.status ? { status: q.status } : {}), ...(q.q ? { user: { OR: [{ firstName: { contains: q.q, mode: 'insensitive' } }, { lastName: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }] } } : {}) };
  const [rows, total] = await Promise.all([
    prisma.rider.findMany({
      where, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], ...page(q),
      select: { id: true, status: true, vehicleType: true, plateNumber: true, isOnline: true, lastSeenAt: true, ratingAvg: true, ratingCount: true, createdAt: true, user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, status: true } }, _count: { select: { deliveries: { where: { status: 'DELIVERED' } } } } },
    }),
    prisma.rider.count({ where }),
  ]);
  return { data: rows.map((r) => ({ ...r, ratingAvg: n(r.ratingAvg) })), meta: meta(total, q) };
}

async function setRiderStatus(actor, id, { status, reason }) {
  const r = await prisma.rider.findUnique({ where: { id }, select: { id: true, status: true, userId: true, user: { select: { firstName: true, lastName: true } } } });
  if (!r) throw ApiError.notFound('Rider not found');
  if (status !== 'APPROVED') {
    const busy = await prisma.delivery.count({ where: { riderId: id, status: { in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } } });
    if (busy) throw ApiError.conflict('This rider is on a delivery. Change their status after it ends.');
  }
  await prisma.rider.update({ where: { id }, data: { status, ...(status !== 'APPROVED' ? { isOnline: false } : {}) } });
  if (status !== 'APPROVED') await prisma.deliveryOffer.updateMany({ where: { riderId: id, status: 'PENDING' }, data: { status: 'EXPIRED' } });
  const text = APPROVAL_TEXT[status][2];
  await notify(r.userId, { type: 'ACCOUNT', title: status === 'APPROVED' ? 'You’re approved to ride' : `Rider account ${APPROVAL_TEXT[status][0]}`, body: `${text}${reason ? `. Reason: ${reason}` : '.'}`.replace('..', '.'), data: { riderId: id, status } });
  await audit(actor, `rider.${status.toLowerCase()}`, 'rider', id, `${r.user.firstName} ${r.user.lastName}: ${r.status} → ${status}${reason ? ` (${reason})` : ''}`);
  return { id, status };
}

// ---------------------------------------------------------------- categories
const listCategories = () => prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: { where: { deletedAt: null } } } } } });

async function createCategory(actor, { name, imageUrl, sortOrder }) {
  const c = await prisma.category.create({ data: { name, slug: slugify(name), imageUrl: imageUrl ?? null, sortOrder: sortOrder ?? 0 } }).catch((e) => {
    if (e.code === 'P2002') throw ApiError.conflict('A category with that name already exists.');
    throw e;
  });
  await audit(actor, 'category.create', 'category', c.id, `Created category ${name}`);
  return c;
}

async function updateCategory(actor, id, data) {
  const patch = { ...data, ...(data.name ? { slug: slugify(data.name) } : {}) };
  const c = await prisma.category.update({ where: { id }, data: patch }).catch((e) => {
    if (e.code === 'P2025') throw ApiError.notFound('Category not found');
    if (e.code === 'P2002') throw ApiError.conflict('A category with that name already exists.');
    throw e;
  });
  await audit(actor, 'category.update', 'category', id, `Updated category ${c.name}`, data);
  return c;
}

/** Categories in use are hidden rather than deleted, so dishes keep their history. */
async function deleteCategory(actor, id) {
  const c = await prisma.category.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!c) throw ApiError.notFound('Category not found');
  if (c._count.products) {
    await prisma.category.update({ where: { id }, data: { isActive: false } });
    await audit(actor, 'category.hide', 'category', id, `Hid category ${c.name} (${c._count.products} dishes use it)`);
    return { hidden: true };
  }
  await prisma.category.delete({ where: { id } });
  await audit(actor, 'category.delete', 'category', id, `Deleted category ${c.name}`);
  return { deleted: true };
}

// ---------------------------------------------------------------- promotions
async function listPromotions(q) {
  const now = new Date();
  const where = q.state === 'active' ? { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } } : q.state === 'inactive' ? { OR: [{ isActive: false }, { endsAt: { lt: now } }, { startsAt: { gt: now } }] } : {};
  const rows = await prisma.promotion.findMany({ where, orderBy: { createdAt: 'desc' }, include: { restaurant: { select: { name: true } }, _count: { select: { redemptions: true } } } });
  return rows;
}

function checkPromo(d) {
  if (d.startsAt && d.endsAt && d.endsAt <= d.startsAt) throw new ApiError(422, 'Validation failed', { details: [{ field: 'body.endsAt', message: 'End must be after start' }] });
  if (d.discountType === 'PERCENTAGE' && d.value > 10000) throw new ApiError(422, 'Validation failed', { details: [{ field: 'body.value', message: 'Percentage can’t exceed 100%' }] });
}

async function createPromotion(actor, data) {
  checkPromo(data);
  if (data.restaurantId && !(await prisma.restaurant.findUnique({ where: { id: data.restaurantId } }))) throw ApiError.badRequest('Unknown restaurant');
  const p = await prisma.promotion.create({ data: { ...data, value: data.discountType === 'FREE_DELIVERY' ? 0 : data.value } }).catch((e) => {
    if (e.code === 'P2002') throw ApiError.conflict('That code is already in use.');
    throw e;
  });
  await audit(actor, 'promotion.create', 'promotion', p.id, `Created promo ${p.code}`);
  return p;
}

async function updatePromotion(actor, id, data) {
  const existing = await prisma.promotion.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Promotion not found');
  checkPromo({ ...existing, ...data });
  const p = await prisma.promotion.update({ where: { id }, data });
  await audit(actor, 'promotion.update', 'promotion', id, `Updated promo ${p.code}`, data);
  return p;
}

// ---------------------------------------------------------------- fees
async function getFees() {
  const cfg = await prisma.feeConfig.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } });
  const history = await prisma.feeConfig.findMany({ orderBy: { createdAt: 'desc' }, take: 10 });
  return { active: cfg && { ...cfg, includedKm: n(cfg.includedKm), maxDeliveryKm: n(cfg.maxDeliveryKm) }, history: history.map((h) => ({ ...h, includedKm: n(h.includedKm), maxDeliveryKm: n(h.maxDeliveryKm) })) };
}

/** Fees are versioned: a change creates a new active row, so past orders stay explainable. */
async function updateFees(actor, data) {
  if (data.minDeliveryFee > data.maxDeliveryFee) throw new ApiError(422, 'Validation failed', { details: [{ field: 'body.minDeliveryFee', message: 'Minimum can’t be above maximum' }] });
  const created = await prisma.$transaction(async (tx) => {
    await tx.feeConfig.updateMany({ where: { isActive: true }, data: { isActive: false } });
    return tx.feeConfig.create({ data: { ...data, isActive: true } });
  });
  await audit(actor, 'fees.update', 'fee_config', created.id, 'Updated delivery and platform fees', data);
  return getFees();
}

/** Preview what a basket would cost under proposed fees, before saving. */
function previewFees(cfg, { subtotal, distanceKm }) {
  const outOfRange = distanceKm > cfg.maxDeliveryKm;
  const dFee = deliveryFee(cfg, distanceKm);
  const sFee = serviceFee(cfg, subtotal);
  const commission = applyBps(subtotal, cfg.commissionBps);
  const riderEarning = applyBps(dFee, cfg.riderShareBps);
  return { subtotal, distanceKm, outOfRange, deliveryFee: dFee, serviceFee: sFee, total: subtotal + dFee + sFee, commission, vendorEarning: subtotal - commission, riderEarning, platformRevenue: commission + sFee + dFee - riderEarning };
}

// ---------------------------------------------------------------- orders
async function listOrders(q) {
  const where = {
    ...(q.status === 'active' ? { status: { in: ACTIVE_ORDERS } } : q.status ? { status: q.status } : {}),
    ...(q.q ? { OR: [{ code: { contains: q.q.toUpperCase() } }, { restaurantName: { contains: q.q, mode: 'insensitive' } }, { deliveryContactName: { contains: q.q, mode: 'insensitive' } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { placedAt: 'desc' }, ...page(q), select: { id: true, code: true, status: true, paymentStatus: true, total: true, placedAt: true, restaurantName: true, deliveryContactName: true, delivery: { select: { status: true, rider: { select: { user: { select: { firstName: true, lastName: true } } } } } } } }),
    prisma.order.count({ where }),
  ]);
  return { data: rows, meta: meta(total, q) };
}

async function getOrder(id) {
  const o = await prisma.order.findUnique({
    where: { id },
    include: {
      items: true, statusHistory: { orderBy: { createdAt: 'asc' } },
      payments: { orderBy: { createdAt: 'desc' }, select: { id: true, reference: true, provider: true, method: true, amount: true, status: true, channel: true, gatewayResponse: true, paidAt: true, createdAt: true, refunds: true } },
      delivery: { include: { rider: { select: { id: true, vehicleType: true, user: { select: { firstName: true, lastName: true, phone: true } } } } } },
      complaints: { select: { id: true, subject: true, status: true, createdAt: true } },
      transactions: { orderBy: { createdAt: 'asc' }, select: { type: true, direction: true, amount: true, createdAt: true } },
      customer: { select: { user: { select: { email: true } } } },
    },
  });
  if (!o) throw ApiError.notFound('Order not found');
  const { delivery, ...rest } = o;
  return {
    ...rest, distanceKm: n(o.distanceKm), deliveryLatitude: n(o.deliveryLatitude), deliveryLongitude: n(o.deliveryLongitude),
    delivery: delivery && { ...delivery, pickupLat: n(delivery.pickupLat), pickupLng: n(delivery.pickupLng), dropoffLat: n(delivery.dropoffLat), dropoffLng: n(delivery.dropoffLng), distanceKm: n(delivery.distanceKm), confirmationCode: undefined },
  };
}

/** Admins may cancel any order up to pickup; paid orders are refunded automatically. */
async function cancelOrder(actor, id, { reason }) {
  const o = await prisma.order.findUnique({ where: { id }, select: { code: true, status: true } });
  if (!o) throw ApiError.notFound('Order not found');
  await transition(id, 'CANCELLED', { type: 'ADMIN', userId: actor.id }, {
    expectFrom: [...CUSTOMER_CANCELLABLE, 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED'],
    note: `Cancelled by support: ${reason}`, data: { cancelledBy: 'ADMIN', cancelReason: reason },
  });
  await audit(actor, 'order.cancel', 'order', id, `Cancelled ${o.code} (${o.status}): ${reason}`);
  return getOrder(id);
}

// ---------------------------------------------------------------- payments & refunds
async function listPayments(q) {
  const where = { ...(q.status ? { status: q.status } : {}), ...(q.q ? { OR: [{ reference: { contains: q.q.toUpperCase() } }, { order: { code: { contains: q.q.toUpperCase() } } }] } : {}) };
  const [rows, total] = await Promise.all([
    prisma.payment.findMany({ where, orderBy: { createdAt: 'desc' }, ...page(q), select: { id: true, reference: true, provider: true, method: true, amount: true, status: true, channel: true, gatewayResponse: true, paidAt: true, createdAt: true, order: { select: { id: true, code: true, restaurantName: true } } } }),
    prisma.payment.count({ where }),
  ]);
  return { data: rows, meta: meta(total, q) };
}

async function listRefunds(q) {
  const where = q.status ? { status: q.status } : {};
  const [rows, total] = await Promise.all([
    prisma.refund.findMany({ where, orderBy: { createdAt: 'desc' }, ...page(q), include: { payment: { select: { reference: true, provider: true, order: { select: { id: true, code: true } } } } } }),
    prisma.refund.count({ where }),
  ]);
  return { data: rows, meta: meta(total, q) };
}

async function retryRefund(actor, id) {
  const r = await prisma.refund.findUnique({ where: { id }, include: { payment: { select: { reference: true } } } });
  if (!r) throw ApiError.notFound('Refund not found');
  if (!['PENDING', 'FAILED'].includes(r.status)) throw ApiError.conflict(`This refund is ${r.status.toLowerCase()}.`);
  const after = await refunds.process(id);
  await audit(actor, 'refund.retry', 'refund', id, `Retried refund for ${r.payment.reference}: ${after.status}`);
  return after;
}

// ---------------------------------------------------------------- reports
async function report({ days }) {
  const since = new Date(Date.now() - days * DAY);
  const [orders, lost, topRestaurants, refunded] = await Promise.all([
    prisma.order.findMany({ where: { status: 'DELIVERED', deliveredAt: { gte: since } }, select: { total: true, subtotal: true, deliveryFee: true, serviceFee: true, discount: true, commissionAmount: true, deliveredAt: true, delivery: { select: { riderEarning: true } } } }),
    prisma.order.count({ where: { status: { in: ['CANCELLED', 'REJECTED'] }, placedAt: { gte: since } } }),
    prisma.order.groupBy({ by: ['restaurantId', 'restaurantName'], where: { status: 'DELIVERED', deliveredAt: { gte: since } }, _sum: { subtotal: true, commissionAmount: true }, _count: true, orderBy: { _sum: { subtotal: 'desc' } }, take: 8 }),
    prisma.transaction.aggregate({ where: { type: 'CUSTOMER_REFUND', createdAt: { gte: since } }, _sum: { amount: true }, _count: true }),
  ]);
  const byDay = new Map();
  for (let i = days - 1; i >= 0; i--) { const k = lagosDate(Date.now() - i * DAY); byDay.set(k, { date: k, orders: 0, gmv: 0, revenue: 0 }); }
  const revenueOf = (o) => o.commissionAmount + o.serviceFee + (o.deliveryFee - (o.delivery?.riderEarning ?? 0)) - o.discount;
  const totals = { orders: orders.length, gmv: 0, commission: 0, serviceFees: 0, deliveryMargin: 0, discounts: 0, revenue: 0, riderPayouts: 0, cancelledOrRejected: lost, refunds: refunded._sum.amount ?? 0, refundCount: refunded._count };
  for (const o of orders) {
    const rev = revenueOf(o);
    totals.gmv += o.total; totals.commission += o.commissionAmount; totals.serviceFees += o.serviceFee; totals.discounts += o.discount;
    totals.deliveryMargin += o.deliveryFee - (o.delivery?.riderEarning ?? 0); totals.riderPayouts += o.delivery?.riderEarning ?? 0; totals.revenue += rev;
    const d = byDay.get(lagosDate(o.deliveredAt));
    if (d) { d.orders += 1; d.gmv += o.total; d.revenue += rev; }
  }
  totals.averageOrder = orders.length ? Math.round(totals.gmv / orders.length) : 0;
  return {
    totals, daily: [...byDay.values()],
    topRestaurants: topRestaurants.map((t) => ({ id: t.restaurantId, name: t.restaurantName, orders: t._count, sales: t._sum.subtotal, commission: t._sum.commissionAmount })),
  };
}

// ---------------------------------------------------------------- complaints
async function listComplaints(q) {
  const where = q.status ? { status: q.status } : {};
  const [rows, total] = await Promise.all([
    prisma.complaint.findMany({ where, orderBy: [{ createdAt: 'desc' }], ...page(q), include: { raisedBy: { select: { firstName: true, lastName: true, email: true, role: true } }, resolvedBy: { select: { firstName: true } }, order: { select: { id: true, code: true, restaurantName: true, status: true } } } }),
    prisma.complaint.count({ where }),
  ]);
  return { data: rows, meta: meta(total, q) };
}

async function updateComplaint(actor, id, { status, resolution }) {
  const c = await prisma.complaint.findUnique({ where: { id } });
  if (!c) throw ApiError.notFound('Complaint not found');
  const closing = ['RESOLVED', 'REJECTED'].includes(status);
  if (closing && !resolution && !c.resolution) throw new ApiError(422, 'Validation failed', { details: [{ field: 'body.resolution', message: 'Explain the outcome to the customer' }] });
  const updated = await prisma.complaint.update({
    where: { id },
    data: { status, ...(resolution ? { resolution } : {}), ...(closing ? { resolvedById: actor.id, resolvedAt: new Date() } : {}) },
  });
  if (closing || status === 'IN_REVIEW') {
    await notify(c.raisedById, {
      type: 'SYSTEM', title: closing ? `Your report was ${status === 'RESOLVED' ? 'resolved' : 'closed'}` : 'We’re looking into your report',
      body: closing ? (updated.resolution ?? '') : `“${c.subject}” is being reviewed by our support team.`, data: { complaintId: id, orderId: c.orderId },
    });
  }
  await audit(actor, `complaint.${status.toLowerCase()}`, 'complaint', id, `${c.subject}: ${c.status} → ${status}`);
  return updated;
}

// ---------------------------------------------------------------- audit
async function listAudit(q) {
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, ...page(q), include: { actor: { select: { firstName: true, lastName: true, email: true } } } }),
    prisma.auditLog.count(),
  ]);
  return { data: rows, meta: meta(total, q) };
}

module.exports = {
  stats, listUsers, setUserStatus, listRestaurants, setRestaurantStatus, listRiders, setRiderStatus,
  listCategories, createCategory, updateCategory, deleteCategory, listPromotions, createPromotion, updatePromotion,
  getFees, updateFees, previewFees, listOrders, getOrder, cancelOrder, listPayments, listRefunds, retryRefund,
  report, listComplaints, updateComplaint, listAudit,
};
