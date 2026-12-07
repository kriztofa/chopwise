const test = require('node:test');
const assert = require('node:assert/strict');
const { start, cleanup, track, uniq, uniqPhone, prisma } = require('./helpers');

let ctx;
let fx;
let restoreOnline = [];
const person = (p) => ({ email: track(`${p}-${uniq()}@test.chopwise`), password: 'Secret123', phone: uniqPhone(), firstName: 'T', lastName: p });
const PICKUP = { lat: 6.5095, lng: 3.3711 };

async function rider(name, { approve = true } = {}) {
  const r = await ctx.call('POST', '/auth/register/rider', { body: { ...person(name), vehicleType: 'BICYCLE' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.rider.id;
  if (approve) await prisma.rider.update({ where: { id }, data: { status: 'APPROVED' } });
  return { id, token: r.body.data.accessToken, userId: r.body.data.user.id };
}

test.before(async () => {
  ctx = await start();
  // Other riders in the dev database must not take these test offers.
  const online = await prisma.rider.findMany({ where: { isOnline: true, user: { email: { not: { endsWith: '@test.chopwise' } } } }, select: { id: true } });
  restoreOnline = online.map((r) => r.id);
  await prisma.rider.updateMany({ where: { id: { in: restoreOnline } }, data: { isOnline: false } });
  const v = await ctx.call('POST', '/auth/register/vendor', {
    body: { ...person('vendor'), restaurant: { name: `Ride Test ${uniq()}`, phone: '08030000000', street: '1 Test Rd', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: PICKUP.lat, longitude: PICKUP.lng } },
  });
  const rid = v.body.data.user.restaurant.id;
  await prisma.restaurant.update({ where: { id: rid }, data: { status: 'APPROVED', minOrderAmount: 0 } });
  await prisma.openingHour.updateMany({ where: { restaurantId: rid }, data: { opensAt: '00:00', closesAt: '00:00' } });
  const product = await prisma.product.create({ data: { restaurantId: rid, name: `Ride Dish ${uniq()}`, price: 400000 } });
  const cust = await ctx.call('POST', '/auth/register', { body: person('cust') });
  const nosy = await ctx.call('POST', '/auth/register', { body: person('nosy') });
  const addr = await ctx.call('POST', '/me/addresses', { token: cust.body.data.accessToken, body: { label: 'Home', street: '2 Test St', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.515, longitude: 3.38 } });
  fx = {
    vendor: v.body.data.accessToken, product, cust: cust.body.data.accessToken, nosy: nosy.body.data.accessToken, addressId: addr.body.data.id,
    a: await rider('ridera'), b: await rider('riderb'), far: await rider('riderfar'), pending: await rider('riderp', { approve: false }),
  };
});
test.after(async () => {
  await prisma.rider.updateMany({ where: { id: { in: restoreOnline } }, data: { isOnline: true } });
  await cleanup(ctx.server);
});

const as = (token) => ({ token });

/** Paid order that the restaurant has marked ready. */
async function readyOrder() {
  await ctx.call('DELETE', '/cart', as(fx.cust));
  await ctx.call('POST', '/cart/items', { ...as(fx.cust), body: { productId: fx.product.id, quantity: 1 } });
  const o = (await ctx.call('POST', '/orders', { ...as(fx.cust), body: { addressId: fx.addressId, paymentMethod: 'CARD' } })).body.data;
  const init = (await ctx.call('POST', '/payments/initialize', { ...as(fx.cust), body: { orderId: o.id } })).body.data;
  await ctx.call('POST', `/payments/test/${init.reference}/complete`, { ...as(fx.cust), body: { outcome: 'success' } });
  for (const step of ['accept', 'preparing', 'ready']) {
    const r = await ctx.call('POST', `/vendor/orders/${o.id}/${step}`, as(fx.vendor));
    assert.equal(r.status, 200, `${step}: ${JSON.stringify(r.body)}`);
  }
  return o;
}

test('going online: pending riders refused, location required', async () => {
  const p = await ctx.call('PUT', '/rider/me/online', { ...as(fx.pending.token), body: { isOnline: true, latitude: PICKUP.lat, longitude: PICKUP.lng } });
  assert.equal(p.status, 403);
  assert.equal((await ctx.call('PUT', '/rider/me/online', { ...as(fx.a.token), body: { isOnline: true } })).status, 400, 'no location yet');
  const a = await ctx.call('PUT', '/rider/me/online', { ...as(fx.a.token), body: { isOnline: true, latitude: 6.512, longitude: 3.372 } });
  assert.equal(a.body.data.isOnline, true);
  await ctx.call('PUT', '/rider/me/online', { ...as(fx.b.token), body: { isOnline: true, latitude: 6.52, longitude: 3.38 } });
  // 40+ km away: online, but too far to be offered.
  await ctx.call('PUT', '/rider/me/online', { ...as(fx.far.token), body: { isOnline: true, latitude: 6.9, longitude: 3.6 } });
  assert.equal((await ctx.call('GET', '/rider/me', as(fx.cust))).status, 403, 'customers cannot use rider routes');
});

test('full delivery: offer → accept (first wins) → pickup → deliver with code → ledger and earnings', async () => {
  const o = await readyOrder();
  const offersA = (await ctx.call('GET', '/rider/offers', as(fx.a.token))).body.data;
  const offersB = (await ctx.call('GET', '/rider/offers', as(fx.b.token))).body.data;
  const offersFar = (await ctx.call('GET', '/rider/offers', as(fx.far.token))).body.data;
  const offerA = offersA.find((x) => x.delivery.orderId === o.id);
  const offerB = offersB.find((x) => x.delivery.orderId === o.id);
  assert.ok(offerA && offerB, 'nearby riders get the offer');
  assert.ok(!offersFar.some((x) => x.delivery.orderId === o.id), 'far rider does not');
  assert.equal(offerA.delivery.customerPhone, null, 'no customer phone before accepting');

  const acc = await ctx.call('POST', `/rider/offers/${offerA.id}/accept`, as(fx.a.token));
  assert.equal(acc.status, 200, JSON.stringify(acc.body));
  assert.equal(acc.body.data.status, 'ASSIGNED');
  assert.ok(acc.body.data.customerPhone, 'phone shown once assigned');
  assert.equal((await ctx.call('POST', `/rider/offers/${offerB.id}/accept`, as(fx.b.token))).status, 409, 'second rider loses');
  assert.equal((await ctx.call('PUT', '/rider/me/online', { ...as(fx.a.token), body: { isOnline: false } })).status, 409, 'cannot go offline mid-delivery');

  const did = acc.body.data.id;
  assert.equal((await ctx.call('POST', `/rider/deliveries/${did}/deliver`, { ...as(fx.a.token), body: { code: '0000' } })).status, 409, 'cannot skip pickup');
  assert.equal((await ctx.call('POST', `/rider/deliveries/${did}/pickup`, as(fx.b.token))).status, 404, 'not your delivery');
  assert.equal((await ctx.call('POST', `/rider/deliveries/${did}/pickup`, as(fx.a.token))).body.data.status, 'PICKED_UP');
  assert.equal((await ctx.call('POST', `/rider/deliveries/${did}/start`, as(fx.a.token))).body.data.status, 'IN_TRANSIT');

  // Location pings reach the customer's tracking view; other customers can't see it.
  await ctx.call('POST', '/rider/me/location', { ...as(fx.a.token), body: { latitude: 6.513, longitude: 3.375 } });
  const tr = await ctx.call('GET', `/orders/${o.id}/tracking`, as(fx.cust));
  assert.equal(tr.body.data.rider.latitude, 6.513);
  assert.equal(tr.body.data.path.length, 1);
  assert.equal((await ctx.call('GET', `/orders/${o.id}/tracking`, as(fx.nosy))).status, 404);

  const customerView = await ctx.call('GET', `/orders/${o.id}`, as(fx.cust));
  const code = customerView.body.data.delivery.confirmationCode;
  assert.match(code, /^\d{4}$/);
  const wrong = code === '1111' ? '2222' : '1111';
  assert.equal((await ctx.call('POST', `/rider/deliveries/${did}/deliver`, { ...as(fx.a.token), body: { code: wrong } })).status, 422);
  const done = await ctx.call('POST', `/rider/deliveries/${did}/deliver`, { ...as(fx.a.token), body: { code } });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.data.status, 'DELIVERED');

  const order = await prisma.order.findUnique({ where: { id: o.id }, include: { delivery: true } });
  order.riderEarning = order.delivery.riderEarning;
  assert.equal(order.status, 'DELIVERED');
  const rows = await prisma.transaction.findMany({ where: { orderId: o.id } });
  const sum = (t) => rows.filter((r) => r.type === t).reduce((s, r) => s + r.amount, 0);
  assert.equal(sum('VENDOR_EARNING'), order.vendorEarning);
  assert.equal(sum('RIDER_EARNING'), order.riderEarning);
  assert.equal(sum('PLATFORM_COMMISSION'), order.commissionAmount);
  assert.equal((await ctx.call('GET', `/orders/${o.id}/tracking`, as(fx.cust))).body.data.rider, null, 'location hidden after delivery');

  const earn = await ctx.call('GET', '/rider/earnings?days=7', as(fx.a.token));
  assert.equal(earn.body.data.totals.deliveries, 1);
  assert.equal(earn.body.data.totals.earnings, order.riderEarning);
  assert.equal(earn.body.data.today.earnings, order.riderEarning);
  const hist = await ctx.call('GET', '/rider/deliveries?scope=history', as(fx.a.token));
  assert.equal(hist.body.data[0].customerPhone, null, 'phone hidden again after the job');
});

test('decline and hand back: delivery goes to another rider', async () => {
  const o = await readyOrder();
  const offerA = (await ctx.call('GET', '/rider/offers', as(fx.a.token))).body.data.find((x) => x.delivery.orderId === o.id);
  const offerB = (await ctx.call('GET', '/rider/offers', as(fx.b.token))).body.data.find((x) => x.delivery.orderId === o.id);
  assert.equal((await ctx.call('POST', `/rider/offers/${offerA.id}/reject`, as(fx.a.token))).status, 200);
  const acc = await ctx.call('POST', `/rider/offers/${offerB.id}/accept`, as(fx.b.token));
  assert.equal(acc.status, 200);
  const rel = await ctx.call('POST', `/rider/deliveries/${acc.body.data.id}/release`, { ...as(fx.b.token), body: { reason: 'Flat tyre' } });
  assert.equal(rel.status, 200);
  const order = await prisma.order.findUnique({ where: { id: o.id }, include: { delivery: true } });
  assert.equal(order.status, 'READY_FOR_PICKUP');
  assert.equal(order.delivery.status, 'PENDING_ASSIGNMENT');
  assert.equal(order.delivery.riderId, null);
  // Both nearby riders have now declined this one, so nobody is re-offered it.
  const live = await prisma.deliveryOffer.count({ where: { deliveryId: order.delivery.id, status: 'PENDING' } });
  assert.equal(live, 0);
  // A new rider coming online nearby picks it up on the next dispatch.
  const c = await rider('riderc');
  await ctx.call('PUT', '/rider/me/online', { ...as(c.token), body: { isOnline: true, latitude: 6.51, longitude: 3.371 } });
  const offersC = (await ctx.call('GET', '/rider/offers', as(c.token))).body.data;
  assert.ok(offersC.some((x) => x.delivery.orderId === o.id));
});

test('expired offers are re-sent by the dispatcher', async () => {
  const dispatch = require('../src/services/dispatch.service');
  // Free rider A has no live offers; make one go stale and check it comes back.
  const o = await readyOrder();
  const d = await prisma.delivery.findUnique({ where: { orderId: o.id } });
  await prisma.deliveryOffer.updateMany({ where: { deliveryId: d.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await dispatch.tick();
  const offers = await prisma.deliveryOffer.findMany({ where: { deliveryId: d.id, status: 'PENDING' } });
  assert.ok(offers.length >= 1);
  assert.ok(offers.every((x) => x.expiresAt > new Date()));
});
