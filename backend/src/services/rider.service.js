const crypto = require('crypto');
const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { transition } = require('./orderFlow.service');
const dispatch = require('./dispatch.service');
const { emit } = require('./realtime');
const { haversineKm } = require('../utils/geo');

const n = (d) => (d == null ? null : Number(d));
const DAY = 86_400_000;
const lagosDate = (t) => new Date(new Date(t).getTime() + 3_600_000).toISOString().slice(0, 10);
const BREADCRUMB_SECONDS = 8; // at most one stored GPS point per delivery every few seconds

// ---------------------------------------------------------------- presenters
const deliveryInclude = {
  order: {
    select: {
      id: true, code: true, status: true, restaurantName: true, deliveryContactName: true, deliveryContactPhone: true,
      deliveryAddress: true, specialInstructions: true, placedAt: true, readyAt: true,
      items: { select: { productName: true, quantity: true } },
      restaurant: { select: { phone: true } },
    },
  },
};

/** What a rider sees. Customer contact details only once the rider has the job, and only until it ends. */
function presentDelivery(d) {
  const mine = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'].includes(d.status);
  return {
    id: d.id, status: d.status, orderId: d.order.id, orderCode: d.order.code, orderStatus: d.order.status,
    restaurantName: d.order.restaurantName, restaurantPhone: mine ? d.order.restaurant.phone : null,
    pickupAddress: d.pickupAddress, pickupLat: n(d.pickupLat), pickupLng: n(d.pickupLng),
    dropoffAddress: d.dropoffAddress, dropoffLat: n(d.dropoffLat), dropoffLng: n(d.dropoffLng),
    customerName: mine ? d.order.deliveryContactName : d.order.deliveryContactName.split(' ')[0],
    customerPhone: mine ? d.order.deliveryContactPhone : null,
    instructions: d.order.specialInstructions,
    itemCount: d.order.items.reduce((s, i) => s + i.quantity, 0), items: d.order.items,
    distanceKm: n(d.distanceKm), fee: d.fee, riderEarning: d.riderEarning,
    assignedAt: d.assignedAt, pickedUpAt: d.pickedUpAt, deliveredAt: d.deliveredAt, failureReason: d.failureReason,
  };
}

async function riderOf(user) {
  const r = await prisma.rider.findUnique({ where: { userId: user.id }, include: { user: { select: { firstName: true, lastName: true, phone: true } } } });
  if (!r) throw ApiError.forbidden('No rider profile on this account');
  return r;
}

// ---------------------------------------------------------------- profile & presence
async function me(user) {
  const r = await riderOf(user);
  const [active, offers, today] = await Promise.all([
    prisma.delivery.findFirst({ where: { riderId: r.id, status: { in: dispatch.BUSY } }, include: deliveryInclude }),
    offersFor(r),
    prisma.transaction.aggregate({ where: { userId: user.id, type: 'RIDER_EARNING', createdAt: { gte: startOfLagosDay() } }, _sum: { amount: true }, _count: true }),
  ]);
  return {
    id: r.id, status: r.status, isOnline: r.isOnline, vehicleType: r.vehicleType, plateNumber: r.plateNumber,
    currentLat: n(r.currentLat), currentLng: n(r.currentLng), lastSeenAt: r.lastSeenAt,
    ratingAvg: n(r.ratingAvg), ratingCount: r.ratingCount, name: `${r.user.firstName} ${r.user.lastName}`,
    activeDelivery: active ? presentDelivery(active) : null, offers,
    today: { earnings: today._sum.amount ?? 0, deliveries: today._count },
  };
}

function startOfLagosDay() {
  return new Date(`${lagosDate(Date.now())}T00:00:00+01:00`);
}

async function setOnline(user, { isOnline, latitude, longitude }) {
  const r = await riderOf(user);
  if (r.status !== 'APPROVED') throw ApiError.forbidden(r.status === 'PENDING' ? 'Your rider account is awaiting approval. You can go online once an admin approves it.' : 'Your rider account is not active.');
  if (!isOnline) {
    const busy = await prisma.delivery.count({ where: { riderId: r.id, status: { in: dispatch.BUSY } } });
    if (busy) throw ApiError.conflict('Finish or hand back your current delivery before going offline.');
    await prisma.deliveryOffer.updateMany({ where: { riderId: r.id, status: 'PENDING' }, data: { status: 'EXPIRED' } });
  }
  if (isOnline && (latitude == null || longitude == null) && r.currentLat == null) {
    throw ApiError.badRequest('Share your location to go online, so we can send you nearby deliveries.');
  }
  await prisma.rider.update({
    where: { id: r.id },
    data: { isOnline, lastSeenAt: new Date(), ...(latitude != null ? { currentLat: latitude, currentLng: longitude } : {}) },
  });
  if (isOnline) await dispatch.tick().catch(() => {}); // pick up any delivery already waiting nearby
  return me(user);
}

/** GPS ping from the rider app. Stores a breadcrumb and pushes it to the customer while a delivery is active. */
async function reportLocation(user, { latitude, longitude }) {
  const r = await riderOf(user);
  await prisma.rider.update({ where: { id: r.id }, data: { currentLat: latitude, currentLng: longitude, lastSeenAt: new Date() } });
  const active = await prisma.delivery.findFirst({ where: { riderId: r.id, status: { in: dispatch.BUSY } }, select: { id: true, orderId: true } });
  if (!active) return { tracked: false };
  const last = await prisma.deliveryLocation.findFirst({ where: { deliveryId: active.id }, orderBy: { recordedAt: 'desc' } });
  if (!last || Date.now() - last.recordedAt.getTime() >= BREADCRUMB_SECONDS * 1000) {
    await prisma.deliveryLocation.create({ data: { deliveryId: active.id, latitude, longitude } });
  }
  emit([`order:${active.orderId}`, 'admin'], 'delivery:location', { orderId: active.orderId, latitude, longitude, at: new Date().toISOString() });
  return { tracked: true };
}

// ---------------------------------------------------------------- offers
async function listOffers(riderId) {
  const offers = await prisma.deliveryOffer.findMany({
    where: { riderId, status: 'PENDING', expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'asc' },
    include: { delivery: { include: deliveryInclude } },
  });
  return offers.map((o) => ({ id: o.id, expiresAt: o.expiresAt, delivery: presentDelivery(o.delivery) }));
}

async function offersFor(r) {
  const list = await listOffers(r.id);
  const here = r.currentLat != null ? { lat: n(r.currentLat), lng: n(r.currentLng) } : null;
  return list.map((o) => ({ ...o, pickupKm: here ? Number(haversineKm(here.lat, here.lng, o.delivery.pickupLat, o.delivery.pickupLng).toFixed(1)) : null }));
}

async function offers(user) {
  return offersFor(await riderOf(user));
}

async function acceptOffer(user, offerId) {
  const r = await riderOf(user);
  const offer = await prisma.deliveryOffer.findFirst({ where: { id: offerId, riderId: r.id }, include: { delivery: true } });
  if (!offer) throw ApiError.notFound('Offer not found');
  if (offer.status !== 'PENDING' || offer.expiresAt <= new Date()) throw ApiError.conflict('This offer has expired.');

  await transition(offer.delivery.orderId, 'RIDER_ASSIGNED', { type: 'RIDER', userId: user.id }, {
    expectFrom: ['READY_FOR_PICKUP'],
    note: `${r.user.firstName} is on the way to the restaurant`,
    effects: async (tx) => {
      const busy = await tx.delivery.count({ where: { riderId: r.id, status: { in: dispatch.BUSY } } });
      if (busy) throw ApiError.conflict('Finish your current delivery first.');
      const taken = await tx.delivery.updateMany({
        where: { id: offer.deliveryId, status: 'PENDING_ASSIGNMENT', riderId: null },
        data: { riderId: r.id, status: 'ASSIGNED', assignedAt: new Date() },
      });
      if (!taken.count) throw ApiError.conflict('Another rider took this delivery.');
      const mine = await tx.deliveryOffer.updateMany({ where: { id: offer.id, status: 'PENDING' }, data: { status: 'ACCEPTED', respondedAt: new Date() } });
      if (!mine.count) throw ApiError.conflict('This offer has expired.');
      await tx.deliveryOffer.updateMany({ where: { deliveryId: offer.deliveryId, status: 'PENDING' }, data: { status: 'EXPIRED' } });
    },
  });
  emit(`rider:${r.id}`, 'delivery:updated', { deliveryId: offer.deliveryId });
  return getDelivery(user, offer.deliveryId);
}

async function rejectOffer(user, offerId) {
  const r = await riderOf(user);
  const res = await prisma.deliveryOffer.updateMany({ where: { id: offerId, riderId: r.id, status: 'PENDING' }, data: { status: 'REJECTED', respondedAt: new Date() } });
  if (!res.count) throw ApiError.notFound('Offer not found or already answered');
  const offer = await prisma.deliveryOffer.findUnique({ where: { id: offerId }, include: { delivery: { select: { orderId: true } } } });
  await dispatch.requestRider(offer.delivery.orderId).catch(() => {});
  return { ok: true };
}

// ---------------------------------------------------------------- deliveries
async function ownDelivery(riderId, id) {
  const d = await prisma.delivery.findFirst({ where: { id, riderId }, include: deliveryInclude });
  if (!d) throw ApiError.notFound('Delivery not found');
  return d;
}

async function getDelivery(user, id) {
  const r = await riderOf(user);
  return presentDelivery(await ownDelivery(r.id, id));
}

async function listDeliveries(user, { scope, page, limit }) {
  const r = await riderOf(user);
  const where = { riderId: r.id, status: scope === 'active' ? { in: dispatch.BUSY } : { in: ['DELIVERED', 'FAILED', 'CANCELLED'] } };
  const [rows, total] = await Promise.all([
    prisma.delivery.findMany({ where, orderBy: { assignedAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: deliveryInclude }),
    prisma.delivery.count({ where }),
  ]);
  return { data: rows.map(presentDelivery), meta: { total, page, limit, pages: Math.ceil(total / limit) } };
}

// Wrong handover codes: a few tries, then a cool-off, so a code can't be guessed.
const codeAttempts = new Map();
function checkCode(deliveryId, expected, given) {
  const a = codeAttempts.get(deliveryId) ?? { n: 0, until: 0 };
  if (a.until > Date.now()) throw new ApiError(429, 'Too many wrong codes. Wait 10 minutes or call the customer.', { code: 'TOO_MANY_ATTEMPTS' });
  const ok = expected.length === given.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
  if (!ok) {
    a.n += 1;
    if (a.n >= 5) { a.n = 0; a.until = Date.now() + 10 * 60_000; }
    codeAttempts.set(deliveryId, a);
    throw new ApiError(422, 'That code doesn’t match. Ask the customer for the 4-digit code on their order page.', { code: 'WRONG_CODE' });
  }
  codeAttempts.delete(deliveryId);
}

/**
 * Rider steps. Each moves the order through the shared state machine and the
 * delivery row in the same transaction.
 */
async function act(user, id, action, body = {}) {
  const r = await riderOf(user);
  const d = await ownDelivery(r.id, id);
  const actor = { type: 'RIDER', userId: user.id };

  if (action === 'pickup') {
    await transition(d.orderId, 'PICKED_UP', actor, {
      expectFrom: ['RIDER_ASSIGNED'], note: 'Rider collected the order',
      effects: (tx) => guard(tx, d.id, 'ASSIGNED', { status: 'PICKED_UP', pickedUpAt: new Date() }),
    });
  } else if (action === 'start') {
    await transition(d.orderId, 'OUT_FOR_DELIVERY', actor, {
      expectFrom: ['PICKED_UP'], note: 'Rider is on the way to you',
      effects: (tx) => guard(tx, d.id, 'PICKED_UP', { status: 'IN_TRANSIT' }),
    });
  } else if (action === 'deliver') {
    if (d.status !== 'IN_TRANSIT') throw ApiError.conflict('Start the trip before completing the delivery.');
    checkCode(d.id, d.confirmationCode, String(body.code ?? ''));
    await transition(d.orderId, 'DELIVERED', actor, {
      expectFrom: ['OUT_FOR_DELIVERY'], note: 'Handed over with the customer’s code',
      effects: async (tx) => {
        await guard(tx, d.id, 'IN_TRANSIT', { status: 'DELIVERED', deliveredAt: new Date() });
        await settle(tx, d.orderId, r.userId);
      },
    });
  } else if (action === 'release') {
    // The rider can't make it: hand the job back before pickup, and it is offered to someone else.
    await transition(d.orderId, 'READY_FOR_PICKUP', actor, {
      expectFrom: ['RIDER_ASSIGNED'], note: `Rider handed the delivery back${body.reason ? `: ${body.reason}` : ''}`,
      effects: async (tx) => {
        await guard(tx, d.id, 'ASSIGNED', { status: 'PENDING_ASSIGNMENT', riderId: null, assignedAt: null });
        await tx.deliveryOffer.updateMany({ where: { deliveryId: d.id, riderId: r.id }, data: { status: 'REJECTED' } });
      },
    });
  } else {
    throw ApiError.badRequest('Unknown action');
  }
  if (action === 'release') return { released: true };
  return getDelivery(user, id);
}

async function guard(tx, deliveryId, from, data) {
  const res = await tx.delivery.updateMany({ where: { id: deliveryId, status: from }, data });
  if (!res.count) throw ApiError.conflict('This delivery was just updated. Refresh and try again.');
}

/** Money for a delivered order: commission to the platform, earnings to vendor and rider. */
async function settle(tx, orderId, riderUserId) {
  const o = await tx.order.findUnique({ where: { id: orderId }, select: { code: true, restaurantId: true, commissionAmount: true, vendorEarning: true, delivery: { select: { riderEarning: true } }, restaurant: { select: { ownerId: true } }, payments: { where: { status: 'SUCCESS' }, select: { id: true }, take: 1 } } });
  const paymentId = o.payments[0]?.id ?? null;
  const rows = [
    o.commissionAmount > 0 && { type: 'PLATFORM_COMMISSION', direction: 'CREDIT', amount: o.commissionAmount, restaurantId: o.restaurantId, description: `Commission on ${o.code}` },
    { type: 'VENDOR_EARNING', direction: 'CREDIT', amount: o.vendorEarning, userId: o.restaurant.ownerId, restaurantId: o.restaurantId, description: `Earning for ${o.code}` },
    o.delivery.riderEarning > 0 && { type: 'RIDER_EARNING', direction: 'CREDIT', amount: o.delivery.riderEarning, userId: riderUserId, description: `Delivery ${o.code}` },
  ].filter(Boolean);
  await tx.transaction.createMany({ data: rows.map((t) => ({ ...t, orderId, paymentId })) });
}

// ---------------------------------------------------------------- earnings
async function earnings(user, { days }) {
  const r = await riderOf(user);
  const since = new Date(Date.now() - days * DAY);
  const [rows, deliveries, distance] = await Promise.all([
    prisma.transaction.findMany({ where: { userId: user.id, type: 'RIDER_EARNING', createdAt: { gte: since } }, select: { amount: true, createdAt: true, description: true, orderId: true }, orderBy: { createdAt: 'desc' } }),
    prisma.delivery.count({ where: { riderId: r.id, status: 'DELIVERED', deliveredAt: { gte: since } } }),
    prisma.delivery.aggregate({ where: { riderId: r.id, status: 'DELIVERED', deliveredAt: { gte: since } }, _sum: { distanceKm: true } }),
  ]);
  const byDay = new Map();
  for (let i = days - 1; i >= 0; i--) { const k = lagosDate(Date.now() - i * DAY); byDay.set(k, { date: k, earnings: 0, deliveries: 0 }); }
  for (const t of rows) { const d = byDay.get(lagosDate(t.createdAt)); if (d) { d.earnings += t.amount; d.deliveries += 1; } }
  const total = rows.reduce((s, t) => s + t.amount, 0);
  const today = byDay.get(lagosDate(Date.now()));
  return {
    totals: { earnings: total, deliveries, distanceKm: Number(n(distance._sum.distanceKm ?? 0).toFixed(1)), average: deliveries ? Math.round(total / deliveries) : 0 },
    today: { earnings: today?.earnings ?? 0, deliveries: today?.deliveries ?? 0 },
    daily: [...byDay.values()],
    recent: rows.slice(0, 20),
    rating: { avg: n(r.ratingAvg), count: r.ratingCount },
  };
}

async function updateProfile(user, data) {
  const r = await riderOf(user);
  await prisma.rider.update({ where: { id: r.id }, data });
  return me(user);
}

module.exports = { me, setOnline, reportLocation, offers, acceptOffer, rejectOffer, getDelivery, listDeliveries, act, earnings, updateProfile, presentDelivery };
