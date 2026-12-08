const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { start, cleanup, track, uniq, uniqPhone, prisma } = require('./helpers');

let ctx;
let fx;
const person = (p) => ({ email: track(`${p}-${uniq()}@test.chopwise`), password: 'Secret123', phone: uniqPhone(), firstName: 'T', lastName: p });

test.before(async () => {
  ctx = await start();
  const admin = person('admin');
  await prisma.user.create({ data: { email: admin.email, phone: admin.phone, firstName: 'Ada', lastName: 'Min', role: 'ADMIN', passwordHash: await bcrypt.hash(admin.password, 4) } });
  const login = await ctx.call('POST', '/auth/login', { body: { email: admin.email, password: admin.password } });
  const v = await ctx.call('POST', '/auth/register/vendor', { body: { ...person('vendor'), restaurant: { name: `Admin Test ${uniq()}`, phone: '08030000000', street: '1 Test Rd', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.5095, longitude: 3.3711 } } });
  const r = await ctx.call('POST', '/auth/register/rider', { body: { ...person('rider'), vehicleType: 'BICYCLE' } });
  const custBody = person('cust');
  const cust = await ctx.call('POST', '/auth/register', { body: custBody });
  fx = {
    admin: login.body.data.accessToken, adminId: login.body.data.user.id,
    vendor: v.body.data.accessToken, rid: v.body.data.user.restaurant.id,
    rider: r.body.data.accessToken, riderId: r.body.data.user.rider.id,
    cust: cust.body.data.accessToken, custId: cust.body.data.user.id, custLogin: { email: custBody.email, password: custBody.password },
  };
});
test.after(async () => {
  await prisma.auditLog.deleteMany({ where: { actorId: fx.adminId } });
  await prisma.promotion.deleteMany({ where: { code: { startsWith: 'TADM' } } });
  await prisma.category.deleteMany({ where: { name: { startsWith: 'Test Cat' } } });
  await prisma.feeConfig.deleteMany({ where: { isActive: false, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
  await cleanup(ctx.server);
});

const A = () => ({ token: fx.admin });

test('only admins reach /admin', async () => {
  assert.equal((await ctx.call('GET', '/admin/stats', { token: fx.cust })).status, 403);
  assert.equal((await ctx.call('GET', '/admin/stats')).status, 401);
  const s = await ctx.call('GET', '/admin/stats', A());
  assert.equal(s.status, 200);
  assert.ok(s.body.data.pending.restaurants >= 1);
  assert.equal(s.body.data.daily.length, 14);
});

test('approve restaurant and rider: owners notified, actions audited', async () => {
  const list = await ctx.call('GET', '/admin/restaurants?status=PENDING&q=Admin%20Test', A());
  assert.ok(list.body.data.some((x) => x.id === fx.rid));
  assert.equal((await ctx.call('PATCH', `/admin/restaurants/${fx.rid}/status`, { ...A(), body: { status: 'REJECTED' } })).status, 422, 'rejection needs a reason');
  assert.equal((await ctx.call('PATCH', `/admin/restaurants/${fx.rid}/status`, { ...A(), body: { status: 'APPROVED' } })).status, 200);
  assert.equal((await prisma.restaurant.findUnique({ where: { id: fx.rid } })).status, 'APPROVED');
  const notes = await ctx.call('GET', '/me/notifications', { token: fx.vendor });
  assert.ok(notes.body.data.some((n) => n.data?.status === 'APPROVED'));

  assert.equal((await ctx.call('PATCH', `/admin/riders/${fx.riderId}/status`, { ...A(), body: { status: 'APPROVED' } })).status, 200);
  const online = await ctx.call('PUT', '/rider/me/online', { token: fx.rider, body: { isOnline: true, latitude: 6.5, longitude: 3.37 } });
  assert.equal(online.status, 200, 'approved rider can go online');
  await ctx.call('PATCH', `/admin/riders/${fx.riderId}/status`, { ...A(), body: { status: 'SUSPENDED', reason: 'Documents expired' } });
  assert.equal((await prisma.rider.findUnique({ where: { id: fx.riderId } })).isOnline, false, 'suspension takes the rider offline');

  const audit = await ctx.call('GET', '/admin/audit', A());
  const actions = audit.body.data.filter((x) => x.actorId === fx.adminId).map((x) => x.action);
  assert.ok(actions.includes('restaurant.approved') && actions.includes('rider.suspended'));
});

test('suspending a user ends their sessions; admins cannot suspend themselves', async () => {
  assert.equal((await ctx.call('PATCH', `/admin/users/${fx.adminId}/status`, { ...A(), body: { status: 'SUSPENDED' } })).status, 400);
  const login = await ctx.call('POST', '/auth/login', { body: fx.custLogin });
  assert.equal((await ctx.call('PATCH', `/admin/users/${fx.custId}/status`, { ...A(), body: { status: 'SUSPENDED', reason: 'Fraud' } })).status, 200);
  assert.equal((await ctx.call('GET', '/me', { token: fx.cust })).status, 403, 'access token stops working at once');
  assert.notEqual((await ctx.call('POST', '/auth/refresh', { cookie: login.cookie })).status, 200, 'refresh token revoked');
  await ctx.call('PATCH', `/admin/users/${fx.custId}/status`, { ...A(), body: { status: 'ACTIVE' } });
  const users = await ctx.call('GET', '/admin/users?role=CUSTOMER&q=cust-', A());
  assert.ok(users.body.data.length >= 1);
});

test('categories, promotions and versioned fees', async () => {
  const cat = await ctx.call('POST', '/admin/categories', { ...A(), body: { name: `Test Cat ${uniq()}` } });
  assert.equal(cat.status, 201);
  assert.equal((await ctx.call('POST', '/admin/categories', { ...A(), body: { name: cat.body.data.name } })).status, 409);
  assert.equal((await ctx.call('DELETE', `/admin/categories/${cat.body.data.id}`, A())).body.data.deleted, true);

  const code = `TADM${uniq().slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;
  const bad = await ctx.call('POST', '/admin/promotions', { ...A(), body: { code, discountType: 'PERCENTAGE', value: 20000, startsAt: new Date(), endsAt: new Date(Date.now() + 86400000) } });
  assert.equal(bad.status, 422, 'over 100% refused');
  const p = await ctx.call('POST', '/admin/promotions', { ...A(), body: { code, discountType: 'PERCENTAGE', value: 1500, maxDiscount: 100000, startsAt: new Date(), endsAt: new Date(Date.now() + 86400000) } });
  assert.equal(p.status, 201, JSON.stringify(p.body));
  const off = await ctx.call('PATCH', `/admin/promotions/${p.body.data.id}`, { ...A(), body: { isActive: false } });
  assert.equal(off.body.data.isActive, false);

  const before = (await ctx.call('GET', '/admin/fees', A())).body.data.active;
  const { id, isActive, createdAt, updatedAt, ...cfg } = before;
  const preview = await ctx.call('POST', '/admin/fees/preview', { ...A(), body: { cfg: { ...cfg, perKmFee: cfg.perKmFee + 1000 }, subtotal: 500000, distanceKm: 6 } });
  assert.equal(preview.status, 200);
  assert.ok(preview.body.data.deliveryFee > 0);
  const saved = await ctx.call('PUT', '/admin/fees', { ...A(), body: { ...cfg, perKmFee: cfg.perKmFee + 1000 } });
  assert.equal(saved.body.data.active.perKmFee, cfg.perKmFee + 1000);
  assert.equal(await prisma.feeConfig.count({ where: { isActive: true } }), 1, 'exactly one active fee config');
  // Restore the original fees.
  await ctx.call('PUT', '/admin/fees', { ...A(), body: cfg });
});

test('complaints: raise on own order only, admin resolves with an answer', async () => {
  const foreign = await ctx.call('POST', '/complaints', { token: fx.cust, body: { orderId: '00000000-0000-4000-8000-000000000000', subject: 'Cold food', description: 'Food arrived cold and late.' } });
  assert.equal(foreign.status, 404);
  const c = await ctx.call('POST', '/complaints', { token: fx.cust, body: { subject: 'App issue', description: 'Could not change my address on checkout.' } });
  assert.equal(c.status, 201);
  assert.equal((await ctx.call('PATCH', `/admin/complaints/${c.body.data.id}`, { ...A(), body: { status: 'RESOLVED' } })).status, 422, 'resolution text required');
  const done = await ctx.call('PATCH', `/admin/complaints/${c.body.data.id}`, { ...A(), body: { status: 'RESOLVED', resolution: 'Fixed in the latest update. Thanks for telling us.' } });
  assert.equal(done.body.data.status, 'RESOLVED');
  const mine = await ctx.call('GET', '/complaints/mine', { token: fx.cust });
  assert.equal(mine.body.data[0].resolution, 'Fixed in the latest update. Thanks for telling us.');
});

test('reports and payments lists respond', async () => {
  const r = await ctx.call('GET', '/admin/reports?days=30', A());
  assert.equal(r.status, 200);
  assert.equal(r.body.data.daily.length, 30);
  assert.ok('revenue' in r.body.data.totals);
  assert.equal((await ctx.call('GET', '/admin/payments?status=SUCCESS', A())).status, 200);
  assert.equal((await ctx.call('GET', '/admin/refunds', A())).status, 200);
  assert.equal((await ctx.call('GET', '/admin/orders?status=active', A())).status, 200);
});
