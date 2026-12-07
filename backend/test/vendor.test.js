const test = require('node:test');
const assert = require('node:assert/strict');
const { start, cleanup, track, uniq, uniqPhone, prisma } = require('./helpers');

let ctx;
let fx;
const person = (p) => ({ email: track(`${p}-${uniq()}@test.chopwise`), password: 'Secret123', phone: uniqPhone(), firstName: 'T', lastName: p });
const restaurantBody = (name) => ({ name, phone: '08030000000', street: '1 Test Rd', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.5095, longitude: 3.3711 });

// A tiny valid PNG (1x1).
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

async function upload(path, token, buf, filename = 'x.png', type = 'image/png') {
  const form = new FormData();
  form.append('image', new Blob([buf], { type }), filename);
  const res = await fetch(`${ctx.base}/api/v1${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, body: await res.json() };
}

test.before(async () => {
  ctx = await start();
  const v = await ctx.call('POST', '/auth/register/vendor', { body: { ...person('vendor'), restaurant: restaurantBody(`Vendor Test ${uniq()}`) } });
  const other = await ctx.call('POST', '/auth/register/vendor', { body: { ...person('vendor2'), restaurant: restaurantBody(`Other Vendor ${uniq()}`) } });
  const rid = v.body.data.user.restaurant.id;
  await prisma.restaurant.update({ where: { id: rid }, data: { status: 'APPROVED', minOrderAmount: 0 } });
  await prisma.openingHour.updateMany({ where: { restaurantId: rid }, data: { opensAt: '00:00', closesAt: '00:00' } });
  const cust = await ctx.call('POST', '/auth/register', { body: person('cust') });
  const addr = await ctx.call('POST', '/me/addresses', { token: cust.body.data.accessToken, body: { label: 'Home', street: '2 Test St', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.515, longitude: 3.38 } });
  fx = { token: v.body.data.accessToken, rid, otherToken: other.body.data.accessToken, custToken: cust.body.data.accessToken, custId: cust.body.data.user.customer.id, addressId: addr.body.data.id };
});

test.after(async () => { await cleanup(ctx.server); });

const V = () => ({ token: fx.token });

test('vendor routes are vendor-only', async () => {
  assert.equal((await ctx.call('GET', '/vendor/restaurant', { token: fx.custToken })).status, 403);
  assert.equal((await ctx.call('GET', '/vendor/restaurant')).status, 401);
});

test('profile, pause switch and opening hours', async () => {
  const upd = await ctx.call('PATCH', '/vendor/restaurant', { ...V(), body: { description: 'Best food', avgPrepMinutes: 25, minOrderAmount: 150000, isAcceptingOrders: false, status: 'APPROVED' } });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.data.description, 'Best food');
  assert.equal(upd.body.data.isAcceptingOrders, false);
  await ctx.call('PATCH', '/vendor/restaurant', { ...V(), body: { isAcceptingOrders: true, minOrderAmount: 0 } });

  const bad = await ctx.call('PUT', '/vendor/restaurant/hours', { ...V(), body: { hours: [{ dayOfWeek: 0, opensAt: '25:00', closesAt: '10:00' }] } });
  assert.equal(bad.status, 422);
  const hours = Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, opensAt: '00:00', closesAt: '00:00', isClosed: false }));
  const ok = await ctx.call('PUT', '/vendor/restaurant/hours', { ...V(), body: { hours } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.isOpenNow, true);
});

test('image uploads check the real file type', async () => {
  const good = await upload('/vendor/restaurant/images/cover', fx.token, PNG);
  assert.equal(good.status, 200, JSON.stringify(good.body));
  assert.match(good.body.data.coverUrl, /^\/uploads\/r-cover-[a-f0-9]+\.png$/);
  const served = await fetch(`${ctx.base}${good.body.data.coverUrl}`);
  await served.arrayBuffer();
  assert.equal(served.status, 200);
  const fake = await upload('/vendor/uploads', fx.token, Buffer.from('<script>alert(1)</script>'), 'evil.png');
  assert.equal(fake.status, 400);
});

test('menu: sections and products CRUD, soft delete, ownership', async () => {
  const s1 = (await ctx.call('POST', '/vendor/sections', { ...V(), body: { name: 'Mains' } })).body.data;
  const s2 = (await ctx.call('POST', '/vendor/sections', { ...V(), body: { name: 'Drinks' } })).body.data;
  assert.equal(s2.sortOrder, s1.sortOrder + 1);
  const dup = await ctx.call('POST', '/vendor/sections', { ...V(), body: { name: 'Mains' } });
  assert.equal(dup.status, 409);
  const order = await ctx.call('PUT', '/vendor/sections/order', { ...V(), body: { ids: [s2.id, s1.id] } });
  assert.equal(order.body.data[0].id, s2.id);

  const cat = await prisma.category.findFirst();
  const p = await ctx.call('POST', '/vendor/products', { ...V(), body: { name: 'Jollof', price: 350000, menuSectionId: s1.id, categoryId: cat.id, description: 'Smoky' } });
  assert.equal(p.status, 201);
  const cheap = await ctx.call('POST', '/vendor/products', { ...V(), body: { name: 'Zero', price: 0 } });
  assert.equal(cheap.status, 422);
  const evilImg = await ctx.call('POST', '/vendor/products', { ...V(), body: { name: 'Img', price: 1000, imageUrl: 'javascript:alert(1)' } });
  assert.equal(evilImg.status, 422);

  const off = await ctx.call('PATCH', `/vendor/products/${p.body.data.id}`, { ...V(), body: { isAvailable: false, price: 400000 } });
  assert.equal(off.body.data.isAvailable, false);
  assert.equal(off.body.data.price, 400000);

  const stranger = await ctx.call('PATCH', `/vendor/products/${p.body.data.id}`, { token: fx.otherToken, body: { price: 5000 } });
  assert.equal(stranger.status, 404);
  const strangerSection = await ctx.call('POST', '/vendor/products', { token: fx.otherToken, body: { name: 'Xx', price: 1000, menuSectionId: s1.id } });
  assert.equal(strangerSection.status, 404, JSON.stringify(strangerSection.body));

  assert.equal((await ctx.call('DELETE', `/vendor/products/${p.body.data.id}`, V())).status, 204);
  const list = await ctx.call('GET', '/vendor/products', V());
  assert.ok(!list.body.data.some((x) => x.id === p.body.data.id));
  assert.ok(await prisma.product.findUnique({ where: { id: p.body.data.id } }), 'row kept for order history');

  assert.equal((await ctx.call('DELETE', `/vendor/sections/${s2.id}`, V())).status, 204);
});

async function paidOrder() {
  const p = await prisma.product.create({ data: { restaurantId: fx.rid, name: `Dish ${uniq()}`, price: 250000 } });
  await ctx.call('DELETE', '/cart', { token: fx.custToken });
  await ctx.call('POST', '/cart/items', { token: fx.custToken, body: { productId: p.id, quantity: 2 } });
  const o = (await ctx.call('POST', '/orders', { token: fx.custToken, body: { addressId: fx.addressId, paymentMethod: 'CARD' } })).body.data;
  // Simulate a verified payment (the payment flow itself is tested in payments.test.js).
  const pay = await prisma.payment.create({ data: { orderId: o.id, reference: `T-${uniq()}`, provider: 'TEST', method: 'CARD', amount: o.total, status: 'SUCCESS', paidAt: new Date() } });
  await prisma.order.update({ where: { id: o.id }, data: { status: 'PAID', paymentStatus: 'SUCCESS', paidAt: new Date() } });
  return { ...o, paymentId: pay.id };
}

test('orders: incoming queue, accept, prepare, ready; wrong-order actions refused', async () => {
  const o = await paidOrder();
  const inc = await ctx.call('GET', '/vendor/orders?queue=incoming', V());
  assert.ok(inc.body.data.some((x) => x.id === o.id));
  assert.equal(inc.body.meta.counts.incoming >= 1, true);
  const one = inc.body.data.find((x) => x.id === o.id);
  assert.equal(one.customerFirstName, 'T');
  assert.equal(one.deliveryAddress, undefined, 'vendor does not see the customer address');

  assert.equal((await ctx.call('POST', `/vendor/orders/${o.id}/ready`, V())).status, 409, 'cannot skip acceptance');
  assert.equal((await ctx.call('POST', `/vendor/orders/${o.id}/accept`, { token: fx.otherToken })).status, 404);
  const acc = await ctx.call('POST', `/vendor/orders/${o.id}/accept`, V());
  assert.equal(acc.body.data.status, 'ACCEPTED');
  assert.equal((await ctx.call('POST', `/vendor/orders/${o.id}/accept`, V())).status, 409, 'double accept refused');
  assert.equal((await ctx.call('POST', `/orders/${o.id}/cancel`, { token: fx.custToken })).status, 409, 'customer can no longer cancel');

  await ctx.call('POST', `/vendor/orders/${o.id}/preparing`, V());
  const ready = await ctx.call('POST', `/vendor/orders/${o.id}/ready`, V());
  assert.equal(ready.body.data.status, 'READY_FOR_PICKUP');
  const statuses = ready.body.data.statusHistory.map((h) => h.status);
  assert.deepEqual(statuses.slice(-3), ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP']);

  const notes = await ctx.call('GET', '/me/notifications', { token: fx.custToken });
  assert.ok(notes.body.data.some((n) => n.data?.status === 'ACCEPTED'));
});

test('reject needs a reason and requests a refund for the paid amount', async () => {
  const o = await paidOrder();
  assert.equal((await ctx.call('POST', `/vendor/orders/${o.id}/reject`, { ...V(), body: {} })).status, 422);
  const r = await ctx.call('POST', `/vendor/orders/${o.id}/reject`, { ...V(), body: { reason: 'Out of rice' } });
  assert.equal(r.body.data.status, 'REJECTED');
  const refund = await prisma.refund.findFirst({ where: { paymentId: o.paymentId } });
  assert.equal(refund.amount, o.total);
  const cust = await ctx.call('GET', `/orders/${o.id}`, { token: fx.custToken });
  assert.equal(cust.body.data.cancelReason, 'Out of rice');
});

test('reports count delivered orders and vendor earnings', async () => {
  const o = await paidOrder();
  await prisma.order.update({ where: { id: o.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } });
  const r = await ctx.call('GET', '/vendor/reports?days=7', V());
  assert.equal(r.status, 200);
  assert.equal(r.body.data.totals.orders, 1);
  assert.equal(r.body.data.totals.sales, o.subtotal);
  assert.equal(r.body.data.totals.earnings, o.vendorEarning);
  assert.equal(r.body.data.daily.length, 7);
  assert.equal(r.body.data.today.orders, 1);
  assert.ok(r.body.data.topItems[0].quantity >= 2);
  assert.equal((await ctx.call('GET', '/vendor/reports?days=5', V())).status, 422);
});
