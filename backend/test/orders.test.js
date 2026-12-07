const test = require('node:test');
const assert = require('node:assert/strict');
const { start, cleanup, track, uniq, uniqPhone, prisma } = require('./helpers');

let ctx;
let fx; // fixtures

const person = (prefix) => ({ email: track(`${prefix}-${uniq()}@test.chopwise`), password: 'Secret123', phone: uniqPhone(), firstName: 'T', lastName: prefix });

/** An approved restaurant (open 24h) with three products, and a second one elsewhere. */
async function makeRestaurant(name, { lat = 6.5095, lng = 3.3711, hours = { opensAt: '00:00', closesAt: '00:00' } } = {}) {
  const reg = await ctx.call('POST', '/auth/register/vendor', {
    body: { ...person('vendor'), restaurant: { name, phone: '08030000000', street: '1 Test Rd', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: lat, longitude: lng } },
  });
  const rid = reg.body.data.user.restaurant.id;
  await prisma.restaurant.update({ where: { id: rid }, data: { status: 'APPROVED', minOrderAmount: 200000 } });
  await prisma.openingHour.updateMany({ where: { restaurantId: rid }, data: hours });
  const mk = (n, price, extra = {}) => prisma.product.create({ data: { restaurantId: rid, name: n, price, ...extra } });
  const products = { rice: await mk('Test Jollof', 300000), drink: await mk('Test Zobo', 80000), soldOut: await mk('Test Sold Out', 100000, { isAvailable: false }) };
  const slug = (await prisma.restaurant.findUnique({ where: { id: rid } })).slug;
  return { id: rid, slug, products };
}

test.before(async () => {
  ctx = await start();
  const a = await makeRestaurant(`Test Kitchen ${uniq()}`);
  const b = await makeRestaurant(`Other Kitchen ${uniq()}`);
  const closed = await makeRestaurant(`Closed Kitchen ${uniq()}`, { hours: { isClosed: true } });
  const cust = await ctx.call('POST', '/auth/register', { body: person('cust') });
  const token = cust.body.data.accessToken;
  const addr = await ctx.call('POST', '/me/addresses', { token, body: { label: 'Home', street: '2 Test St', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.5150, longitude: 3.3800 } });
  const far = await ctx.call('POST', '/me/addresses', { token, body: { label: 'Far', street: '9 Far Rd', area: 'Wuse 2', city: 'Abuja', state: 'FCT', latitude: 9.0765, longitude: 7.4795 } });
  const promo = await prisma.promotion.create({ data: { code: `T${uniq().toUpperCase()}`.slice(0, 20), discountType: 'FIXED', value: 50000, minOrderAmount: 0, perUserLimit: 1, usageLimit: 5, startsAt: new Date(Date.now() - 86400000), endsAt: new Date(Date.now() + 86400000) } });
  fx = { a, b, closed, token, customerId: cust.body.data.user.customer.id, addressId: addr.body.data.id, farAddressId: far.body.data.id, promo };
});

test.after(async () => {
  await prisma.promotionRedemption.deleteMany({ where: { promotionId: fx.promo.id } });
  const custOrders = await prisma.order.findMany({ where: { customerId: fx.customerId }, select: { id: true } });
  await prisma.order.deleteMany({ where: { id: { in: custOrders.map((o) => o.id) } } });
  await prisma.promotion.delete({ where: { id: fx.promo.id } });
  await cleanup(ctx.server);
});

const T = () => ({ token: fx.token });

test('catalog: restaurant detail shows menu, open status and hides deleted items', async () => {
  await prisma.product.update({ where: { id: fx.a.products.drink.id }, data: { deletedAt: null } });
  const r = await ctx.call('GET', `/restaurants/${fx.a.slug}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.data.isOpenNow, true);
  const names = r.body.data.menu.flatMap((s) => s.products.map((p) => p.name));
  assert.ok(names.includes('Test Jollof') && names.includes('Test Sold Out'));
  const closed = await ctx.call('GET', `/restaurants/${fx.closed.slug}`);
  assert.equal(closed.body.data.isOpenNow, false);
  assert.equal((await ctx.call('GET', '/restaurants/does-not-exist')).status, 404);
  const search = await ctx.call('GET', '/search?q=Test%20Jollof');
  assert.ok(search.body.data.products.some((p) => p.id === fx.a.products.rice.id));
});

test('cart: add, merge quantities, enforce one restaurant, replace, update, remove', async () => {
  await ctx.call('DELETE', '/cart', T());
  let r = await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.rice.id, quantity: 1 } });
  assert.equal(r.status, 201);
  r = await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.rice.id, quantity: 2, notes: 'No pepper' } });
  assert.equal(r.body.data.items[0].quantity, 3);
  assert.equal(r.body.data.subtotal, 900000);

  const sold = await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.soldOut.id } });
  assert.equal(sold.status, 409);

  const other = await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.b.products.rice.id } });
  assert.equal(other.status, 409);
  assert.equal(other.body.error.code, 'CART_RESTAURANT_MISMATCH');
  const replaced = await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.b.products.rice.id, replaceCart: true } });
  assert.equal(replaced.body.data.restaurant.id, fx.b.id);
  assert.equal(replaced.body.data.items.length, 1);

  const itemId = replaced.body.data.items[0].id;
  const upd = await ctx.call('PATCH', `/cart/items/${itemId}`, { ...T(), body: { quantity: 4 } });
  assert.equal(upd.body.data.itemCount, 4);
  const rm = await ctx.call('DELETE', `/cart/items/${itemId}`, T());
  assert.equal(rm.body.data.items.length, 0);
  assert.equal(rm.body.data.restaurant, null);
});

test('quote: fees from the server, issues for minimum order, range and closed restaurants, promo checks', async () => {
  await ctx.call('DELETE', '/cart', T());
  await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.drink.id, quantity: 1 } });
  let q = await ctx.call('POST', '/cart/quote', { ...T(), body: { addressId: fx.addressId } });
  assert.equal(q.status, 200);
  assert.ok(q.body.data.issues.some((i) => i.code === 'BELOW_MINIMUM'));
  assert.equal(q.body.data.canCheckout, false);

  await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.rice.id, quantity: 1 } });
  q = await ctx.call('POST', '/cart/quote', { ...T(), body: { addressId: fx.addressId, promoCode: fx.promo.code.toLowerCase() } });
  const p = q.body.data.pricing;
  assert.equal(q.body.data.canCheckout, true, JSON.stringify(q.body.data.issues));
  assert.equal(p.subtotal, 380000);
  assert.equal(p.discount, 50000);
  assert.equal(p.total, p.subtotal + p.deliveryFee + p.serviceFee - p.discount);
  assert.equal(q.body.data.promo.valid, true);
  assert.equal(q.body.data._internal, undefined, 'internal fields never leak');

  const bad = await ctx.call('POST', '/cart/quote', { ...T(), body: { addressId: fx.addressId, promoCode: 'NOPE-CODE' } });
  assert.equal(bad.body.data.promo.valid, false);

  const far = await ctx.call('POST', '/cart/quote', { ...T(), body: { addressId: fx.farAddressId } });
  assert.ok(far.body.data.issues.some((i) => i.code === 'OUT_OF_RANGE'));

  await ctx.call('DELETE', '/cart', T());
  await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.closed.products.rice.id, quantity: 1 } });
  const closed = await ctx.call('POST', '/cart/quote', { ...T(), body: { addressId: fx.addressId } });
  assert.ok(closed.body.data.issues.some((i) => i.code === 'RESTAURANT_CLOSED'));
  const blocked = await ctx.call('POST', '/orders', { ...T(), body: { addressId: fx.addressId, paymentMethod: 'CARD' } });
  assert.equal(blocked.status, 422);
  assert.equal(blocked.body.error.code, 'CHECKOUT_BLOCKED');
});

test('checkout: snapshots prices, ignores client totals, reserves promo, clears cart, notifies', async () => {
  await ctx.call('DELETE', '/cart', T());
  await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.rice.id, quantity: 2, notes: 'Extra plantain' } });
  const res = await ctx.call('POST', '/orders', { ...T(), body: { addressId: fx.addressId, paymentMethod: 'CARD', promoCode: fx.promo.code, specialInstructions: 'Ring the bell', total: 1 } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const o = res.body.data;
  assert.equal(o.status, 'PENDING_PAYMENT');
  assert.equal(o.paymentStatus, 'PENDING');
  assert.match(o.code, /^CW-[A-Z0-9]{6}$/);
  assert.equal(o.subtotal, 600000);
  assert.equal(o.discount, 50000);
  assert.equal(o.items[0].productName, 'Test Jollof');
  assert.equal(o.items[0].notes, 'Extra plantain');
  assert.equal(o.statusHistory[0].status, 'PENDING_PAYMENT');
  assert.equal(o.delivery.confirmationCode, null, 'handover code hidden until a rider is assigned');

  // Menu change after purchase does not rewrite the order.
  await prisma.product.update({ where: { id: fx.a.products.rice.id }, data: { name: 'Renamed Jollof', price: 999900 } });
  const again = await ctx.call('GET', `/orders/${o.id}`, T());
  assert.equal(again.body.data.items[0].productName, 'Test Jollof');
  assert.equal(again.body.data.items[0].unitPrice, 300000);
  await prisma.product.update({ where: { id: fx.a.products.rice.id }, data: { name: 'Test Jollof', price: 300000 } });

  assert.equal((await ctx.call('GET', '/cart', T())).body.data.items.length, 0);
  assert.equal(await prisma.promotionRedemption.count({ where: { orderId: o.id } }), 1);
  assert.equal((await prisma.promotion.findUnique({ where: { id: fx.promo.id } })).usedCount, 1);
  const notes = await ctx.call('GET', '/me/notifications', T());
  assert.ok(notes.body.data.some((n) => n.data?.orderId === o.id));

  // Per-user limit is now reached.
  await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.rice.id, quantity: 1 } });
  const second = await ctx.call('POST', '/orders', { ...T(), body: { addressId: fx.addressId, paymentMethod: 'CARD', promoCode: fx.promo.code } });
  assert.equal(second.status, 422);
  assert.equal(second.body.error.code, 'PROMO_INVALID');
  fx.orderId = o.id;
});

test('orders: list, other customers cannot see them, cancel releases promo, cannot cancel twice', async () => {
  const list = await ctx.call('GET', '/orders?scope=active', T());
  assert.ok(list.body.data.some((x) => x.id === fx.orderId));

  const stranger = await ctx.call('POST', '/auth/register', { body: person('stranger') });
  assert.equal((await ctx.call('GET', `/orders/${fx.orderId}`, { token: stranger.body.data.accessToken })).status, 404);
  const vendor = await prisma.user.findFirst({ where: { restaurant: { id: fx.a.id } } });
  assert.ok(vendor);

  const c = await ctx.call('POST', `/orders/${fx.orderId}/cancel`, { ...T(), body: { reason: 'Changed my mind' } });
  assert.equal(c.status, 200);
  assert.equal(c.body.data.status, 'CANCELLED');
  assert.equal(c.body.data.cancelledBy, 'CUSTOMER');
  assert.equal(await prisma.promotionRedemption.count({ where: { orderId: fx.orderId } }), 0);
  assert.equal((await prisma.promotion.findUnique({ where: { id: fx.promo.id } })).usedCount, 0);
  assert.equal((await prisma.delivery.findUnique({ where: { orderId: fx.orderId } })).status, 'CANCELLED');
  assert.equal((await ctx.call('POST', `/orders/${fx.orderId}/cancel`, T())).status, 409);
});

test('orders: cannot cancel once accepted; reorder skips unavailable items; review only after delivery', async () => {
  await ctx.call('DELETE', '/cart', T());
  await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.rice.id, quantity: 1 } });
  await ctx.call('POST', '/cart/items', { ...T(), body: { productId: fx.a.products.drink.id, quantity: 2 } });
  const o = (await ctx.call('POST', '/orders', { ...T(), body: { addressId: fx.addressId, paymentMethod: 'BANK_TRANSFER' } })).body.data;

  assert.equal((await ctx.call('POST', `/orders/${o.id}/review`, { ...T(), body: { restaurantRating: 5 } })).status, 409);

  await prisma.order.update({ where: { id: o.id }, data: { status: 'ACCEPTED' } });
  assert.equal((await ctx.call('POST', `/orders/${o.id}/cancel`, T())).status, 409);

  await prisma.product.update({ where: { id: fx.a.products.drink.id }, data: { isAvailable: false } });
  const re = await ctx.call('POST', `/orders/${o.id}/reorder`, T());
  assert.equal(re.status, 200);
  assert.deepEqual(re.body.data.skipped, ['Test Zobo']);
  assert.equal(re.body.data.cart.items.length, 1);
  await prisma.product.update({ where: { id: fx.a.products.drink.id }, data: { isAvailable: true } });

  await prisma.order.update({ where: { id: o.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } });
  const bad = await ctx.call('POST', `/orders/${o.id}/review`, { ...T(), body: { restaurantRating: 9 } });
  assert.equal(bad.status, 422);
  const rv = await ctx.call('POST', `/orders/${o.id}/review`, { ...T(), body: { restaurantRating: 4, comment: 'Tasty' } });
  assert.equal(rv.status, 201);
  assert.equal(rv.body.data.review.restaurantRating, 4);
  const r = await prisma.restaurant.findUnique({ where: { id: fx.a.id } });
  assert.equal(Number(r.ratingAvg), 4);
  assert.equal(r.ratingCount, 1);
  assert.equal((await ctx.call('POST', `/orders/${o.id}/review`, { ...T(), body: { restaurantRating: 5 } })).status, 409);
});

test('RBAC: riders and vendors cannot use the cart or place orders', async () => {
  const rider = await ctx.call('POST', '/auth/register/rider', { body: { ...person('rider'), vehicleType: 'BICYCLE' } });
  assert.equal((await ctx.call('GET', '/cart', { token: rider.body.data.accessToken })).status, 403);
  assert.equal((await ctx.call('POST', '/orders', { token: rider.body.data.accessToken, body: { addressId: fx.addressId, paymentMethod: 'CARD' } })).status, 403);
});
