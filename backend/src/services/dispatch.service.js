const prisma = require('../lib/prisma');
const { haversineKm } = require('../utils/geo');
const { emit } = require('./realtime');
const { notify } = require('./notification.service');

// Matching rules. Offers go to the nearest few free riders at once; the first to accept gets it.
const OFFER_SECONDS = 60;
const OFFER_BATCH = 3;
const MAX_PICKUP_KM = 10;
const ONLINE_WINDOW_MIN = 10; // a rider counts as online only if their app reported in recently
const BUSY = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'];

const n = (d) => (d == null ? null : Number(d));

/** Free, approved, online riders near the pickup who haven't turned this delivery down. */
async function candidates(delivery) {
  const riders = await prisma.rider.findMany({
    where: {
      status: 'APPROVED', isOnline: true, currentLat: { not: null }, currentLng: { not: null },
      lastSeenAt: { gte: new Date(Date.now() - ONLINE_WINDOW_MIN * 60_000) },
      user: { status: 'ACTIVE' },
      deliveries: { none: { status: { in: BUSY } } },
      // Riders who declined (or hold a live offer) are skipped; a missed (expired) offer can be sent again.
      offers: { none: { deliveryId: delivery.id, status: { in: ['PENDING', 'REJECTED', 'ACCEPTED'] } } },
    },
    select: { id: true, userId: true, currentLat: true, currentLng: true },
  });
  return riders
    .map((r) => ({ ...r, km: haversineKm(n(r.currentLat), n(r.currentLng), n(delivery.pickupLat), n(delivery.pickupLng)) }))
    .filter((r) => r.km <= MAX_PICKUP_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, OFFER_BATCH);
}

/**
 * Look for a rider for an order whose food is ready. Called by the order
 * state machine on READY_FOR_PICKUP, and again by the dispatcher loop while
 * nobody has accepted. Does nothing if live offers are still out.
 */
async function requestRider(orderId) {
  const delivery = await prisma.delivery.findUnique({ where: { orderId }, include: { order: { select: { code: true, status: true, restaurantName: true } } } });
  if (!delivery || delivery.status !== 'PENDING_ASSIGNMENT' || delivery.order.status !== 'READY_FOR_PICKUP') return { offered: 0 };
  const live = await prisma.deliveryOffer.count({ where: { deliveryId: delivery.id, status: 'PENDING', expiresAt: { gt: new Date() } } });
  if (live) return { offered: 0, waiting: live };

  const riders = await candidates(delivery);
  if (!riders.length) return { offered: 0 };
  const expiresAt = new Date(Date.now() + OFFER_SECONDS * 1000);
  const offers = await Promise.all(riders.map((r) => prisma.deliveryOffer.upsert({
    where: { deliveryId_riderId: { deliveryId: delivery.id, riderId: r.id } },
    create: { deliveryId: delivery.id, riderId: r.id, expiresAt },
    update: { status: 'PENDING', expiresAt, respondedAt: null, createdAt: new Date() },
  })));
  for (const o of offers) {
    const r = riders.find((x) => x.id === o.riderId);
    emit(`rider:${r.id}`, 'delivery:offer', { offerId: o.id, deliveryId: delivery.id, expiresAt });
    await notify(r.userId, {
      type: 'DELIVERY_REQUEST', title: `New delivery · ${delivery.order.code}`,
      body: `Pick up from ${delivery.order.restaurantName}, ${r.km.toFixed(1)} km away. Earn ₦${(delivery.riderEarning / 100).toLocaleString('en-NG')}.`,
      data: { offerId: o.id, deliveryId: delivery.id },
    });
  }
  return { offered: offers.length };
}

/**
 * Background loop: expire old offers, re-offer deliveries nobody took, and
 * mark riders offline when their app has gone quiet.
 */
async function tick() {
  const now = new Date();
  await prisma.deliveryOffer.updateMany({ where: { status: 'PENDING', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } });
  const waiting = await prisma.delivery.findMany({ where: { status: 'PENDING_ASSIGNMENT', order: { status: 'READY_FOR_PICKUP' } }, select: { orderId: true }, take: 50 });
  for (const d of waiting) await requestRider(d.orderId).catch((e) => console.error('[dispatch]', e.message));
  await prisma.rider.updateMany({
    where: { isOnline: true, lastSeenAt: { lt: new Date(Date.now() - 15 * 60_000) }, deliveries: { none: { status: { in: BUSY } } } },
    data: { isOnline: false },
  });
}

module.exports = { requestRider, tick, OFFER_SECONDS, BUSY };
