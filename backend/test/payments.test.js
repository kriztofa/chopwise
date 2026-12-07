const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { start, cleanup, track, uniq, uniqPhone, prisma } = require('./helpers');

let ctx;
let fx;
const person = (p) => ({ email: track(`${p}-${uniq()}@test.chopwise`), password: 'Secret123', phone: uniqPhone(), firstName: 'T', lastName: p });

test.before(async () => {
  ctx = await start();
  const v = await ctx.call('POST', '/auth/register/vendor', {
    body: { ...person('vendor'), restaurant: { name: `Pay Test ${uniq()}`, phone: '08030000000', street: '1 Test Rd', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.5095, longitude: 3.3711 } },
  });
  const rid = v.body.data.user.restaurant.id;
  await prisma.restaurant.update({ where: { id: rid }, data: { status: 'APPROVED', minOrderAmount: 0 } });
  await prisma.openingHour.updateMany({ where: { restaurantId: rid }, data: { opensAt: '00:00', closesAt: '00:00' } });
  const product = await prisma.product.create({ data: { restaurantId: rid, name: `Pay Dish ${uniq()}`, price: 300000 } });
  const cust = await ctx.call('POST', '/auth/register', { body: person('cust') });
  const other = await ctx.call('POST', '/auth/register', { body: person('cust2') });
  const addr = await ctx.call('POST', '/me/addresses', { token: cust.body.data.accessToken, body: { label: 'Home', street: '2 Test St', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.515, longitude: 3.38 } });
  fx = { vendorToken: v.body.data.accessToken, rid, product, token: cust.body.data.accessToken, otherToken: other.body.data.accessToken, addressId: addr.body.data.id };
});
test.after(() => cleanup(ctx.server));

const C = () => ({ token: fx.token });

async function placeOrder() {
  await ctx.call('DELETE', '/cart', C());
  await ctx.call('POST', '/cart/items', { ...C(), body: { productId: fx.product.id, quantity: 1 } });
  const r = await ctx.call('POST', '/orders', { ...C(), body: { addressId: fx.addressId, paymentMethod: 'CARD' } });
  assert.equal(r.status, 201);
  return r.body.data;
}
const ledger = (orderId, type) => prisma.transaction.findMany({ where: { orderId, type } });

test('config reports test mode; webhook is closed in test mode', async () => {
  assert.equal((await ctx.call('GET', '/payments/config')).body.data.mode, 'test');
  const res = await fetch(`${ctx.base}/api/v1/payments/webhook/paystack`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': 'x' }, body: '{"event":"charge.success"}' });
  assert.equal(res.status, 404);
});

test('initialize: amount from the order, link reused, only the owner can pay', async () => {
  const o = await placeOrder();
  const a = await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } });
  assert.equal(a.status, 201);
  assert.match(a.body.data.authorizationUrl, /\/pay\/test\/PAY-CW-/);
  assert.equal(a.body.data.testMode, true);
  const b = await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } });
  assert.equal(b.body.data.reference, a.body.data.reference, 'open checkout link is reused');
  const pay = await prisma.payment.findUnique({ where: { reference: a.body.data.reference } });
  assert.equal(pay.amount, o.total);
  assert.equal((await ctx.call('POST', '/payments/initialize', { token: fx.otherToken, body: { orderId: o.id } })).status, 404);
  assert.equal((await ctx.call('GET', `/payments/test/${a.body.data.reference}`, { token: fx.otherToken })).status, 404);

  // Returning without paying changes nothing.
  const v = await ctx.call('GET', `/payments/verify/${a.body.data.reference}`, C());
  assert.equal(v.body.data.order.status, 'PENDING_PAYMENT');
  assert.equal(v.body.data.payment.status, 'PENDING');
});

test('declined then paid: order fails, retries, then is PAID with one ledger entry', async () => {
  const o = await placeOrder();
  const first = (await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } })).body.data;
  const declined = await ctx.call('POST', `/payments/test/${first.reference}/complete`, { ...C(), body: { outcome: 'failed' } });
  assert.equal(declined.status, 200);
  let v = await ctx.call('GET', `/payments/verify/${first.reference}`, C());
  assert.equal(v.body.data.order.status, 'PAYMENT_FAILED');
  assert.equal(v.body.data.payment.status, 'FAILED');
  assert.equal((await ctx.call('POST', `/payments/test/${first.reference}/complete`, { ...C(), body: { outcome: 'success' } })).status, 409, 'a finished charge cannot be replayed');

  const retry = (await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } })).body.data;
  assert.notEqual(retry.reference, first.reference);
  await ctx.call('POST', `/payments/test/${retry.reference}/complete`, { ...C(), body: { outcome: 'success' } });
  v = await ctx.call('GET', `/payments/verify/${retry.reference}`, C());
  assert.equal(v.body.data.order.status, 'PAID');
  assert.equal(v.body.data.order.paymentStatus, 'SUCCESS');
  await ctx.call('GET', `/payments/verify/${retry.reference}`, C()); // idempotent
  const rows = await ledger(o.id, 'CUSTOMER_PAYMENT');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, o.total);

  const vendorQueue = await ctx.call('GET', '/vendor/orders?queue=incoming', { token: fx.vendorToken });
  assert.ok(vendorQueue.body.data.some((x) => x.id === o.id), 'paid order reaches the restaurant');
  assert.equal((await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } })).status, 409, 'cannot pay twice');
});

test('a success with the wrong amount is not accepted', async () => {
  const { applyVerification } = require('../src/services/payment.service');
  const o = await placeOrder();
  const init = (await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } })).body.data;
  const payment = await prisma.payment.findUnique({ where: { reference: init.reference } });
  const outcome = await applyVerification(payment, { status: 'success', amount: payment.amount - 100, currency: 'NGN', reference: payment.reference, raw: {} });
  assert.equal(outcome, 'mismatch');
  assert.equal((await prisma.order.findUnique({ where: { id: o.id } })).status, 'PENDING_PAYMENT');
});

test('rejecting a paid order refunds it through the provider and records the refund', async () => {
  const o = await placeOrder();
  const init = (await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } })).body.data;
  await ctx.call('POST', `/payments/test/${init.reference}/complete`, { ...C(), body: { outcome: 'success' } });
  const r = await ctx.call('POST', `/vendor/orders/${o.id}/reject`, { token: fx.vendorToken, body: { reason: 'Kitchen closed early' } });
  assert.equal(r.body.data.status, 'REJECTED');
  const payment = await prisma.payment.findUnique({ where: { reference: init.reference }, include: { refunds: true } });
  assert.equal(payment.status, 'REFUNDED');
  assert.equal(payment.refunds[0].status, 'PROCESSED');
  assert.equal((await ledger(o.id, 'CUSTOMER_REFUND'))[0].amount, o.total);
  const charge = await prisma.testGatewayCharge.findUnique({ where: { reference: init.reference } });
  assert.equal(charge.refunded, o.total);
  const order = await ctx.call('GET', `/orders/${o.id}`, C());
  assert.equal(order.body.data.paymentStatus, 'REFUNDED');
});

test('payment that lands after cancellation is refunded automatically', async () => {
  const o = await placeOrder();
  const init = (await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } })).body.data;
  assert.equal((await ctx.call('POST', `/orders/${o.id}/cancel`, { ...C(), body: { reason: 'Changed my mind' } })).status, 200);
  await ctx.call('POST', `/payments/test/${init.reference}/complete`, { ...C(), body: { outcome: 'success' } });
  const payment = await prisma.payment.findUnique({ where: { reference: init.reference }, include: { refunds: true } });
  assert.equal(payment.status, 'REFUNDED');
  assert.equal((await prisma.order.findUnique({ where: { id: o.id } })).status, 'CANCELLED');
});

test('sweeper cancels orders left unpaid', async () => {
  const { sweepStale } = require('../src/services/payment.service');
  const o = await placeOrder();
  await ctx.call('POST', '/payments/initialize', { ...C(), body: { orderId: o.id } });
  await prisma.order.update({ where: { id: o.id }, data: { placedAt: new Date(Date.now() - 31 * 60_000) } });
  await sweepStale();
  const after = await prisma.order.findUnique({ where: { id: o.id }, include: { payments: true } });
  assert.equal(after.status, 'CANCELLED');
  assert.equal(after.cancelledBy, 'SYSTEM');
  assert.ok(after.payments.every((p) => p.status === 'ABANDONED'));
});

test('paystack webhook signature check (HMAC-SHA512 of the raw body)', () => {
  const paystack = require('../src/payments/paystack.provider');
  const env = require('../src/config/env');
  const body = Buffer.from('{"event":"charge.success","data":{"reference":"X"}}');
  const good = crypto.createHmac('sha512', env.PAYSTACK_SECRET_KEY).update(body).digest('hex');
  assert.equal(paystack.verifySignature(body, good), true);
  assert.equal(paystack.verifySignature(body, good.replace(/.$/, (c) => (c === '0' ? '1' : '0'))), false);
  assert.equal(paystack.verifySignature(Buffer.from(`${body} `), good), false);
  assert.equal(paystack.verifySignature(body, undefined), false);
});
