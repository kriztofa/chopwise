const test = require('node:test');
const assert = require('node:assert/strict');
const { io: ioClient } = require('socket.io-client');
const { start, cleanup, track, uniq, uniqPhone, prisma } = require('./helpers');

let ctx;
test.before(async () => { ctx = await start(); });
test.after(async () => { await cleanup(ctx.server); });

const customerBody = () => ({
  email: track(`cust-${uniq()}@test.chopwise`), password: 'Secret123', phone: uniqPhone(), firstName: 'Test', lastName: 'Customer',
});

test('customer can register, gets a token, a refresh cookie and a customer profile', async () => {
  const body = customerBody();
  const r = await ctx.call('POST', '/auth/register', { body });
  assert.equal(r.status, 201);
  assert.ok(r.body.data.accessToken);
  assert.match(r.cookie, /^cw_rt=/);
  assert.equal(r.body.data.user.role, 'CUSTOMER');
  assert.ok(r.body.data.user.customer.id);
  assert.equal(r.body.data.user.passwordHash, undefined, 'never leak the hash');
  const stored = await prisma.user.findUnique({ where: { email: body.email } });
  assert.notEqual(stored.passwordHash, body.password);
  assert.match(stored.passwordHash, /^\$2[aby]\$12\$/);
});

test('registration validates input and rejects duplicates', async () => {
  const weak = await ctx.call('POST', '/auth/register', { body: { ...customerBody(), password: 'short', phone: '12345', email: 'not-an-email' } });
  assert.equal(weak.status, 422);
  const fields = weak.body.error.details.map((d) => d.field);
  assert.ok(fields.includes('body.password') && fields.includes('body.phone') && fields.includes('body.email'));

  const body = customerBody();
  assert.equal((await ctx.call('POST', '/auth/register', { body })).status, 201);
  const dup = await ctx.call('POST', '/auth/register', { body: { ...body, phone: uniqPhone() } });
  assert.equal(dup.status, 409);
});

test('Nigerian phone formats are normalised', async () => {
  const body = { ...customerBody(), phone: `0809${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}` };
  const r = await ctx.call('POST', '/auth/register', { body });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.user.phone, `+234${body.phone.slice(1)}`);
});

test('login: wrong password is 401 with a generic message, right password works', async () => {
  const body = customerBody();
  await ctx.call('POST', '/auth/register', { body });
  const bad = await ctx.call('POST', '/auth/login', { body: { email: body.email, password: 'Wrong1234' } });
  assert.equal(bad.status, 401);
  assert.equal(bad.body.error.message, 'Incorrect email or password');
  const unknown = await ctx.call('POST', '/auth/login', { body: { email: `nobody-${uniq()}@test.chopwise`, password: 'Wrong1234' } });
  assert.equal(unknown.body.error.message, 'Incorrect email or password');
  const ok = await ctx.call('POST', '/auth/login', { body: { email: body.email.toUpperCase(), password: body.password } });
  assert.equal(ok.status, 200);
  const me = await ctx.call('GET', '/auth/me', { token: ok.body.data.accessToken });
  assert.equal(me.body.data.email, body.email);
});

test('refresh rotates the token and reuse of an old token revokes every session', async () => {
  const reg = await ctx.call('POST', '/auth/register', { body: customerBody() });
  const first = reg.cookie;
  const r1 = await ctx.call('POST', '/auth/refresh', { cookie: first });
  assert.equal(r1.status, 200);
  assert.ok(r1.body.data.accessToken);
  assert.notEqual(r1.cookie, first);

  const replay = await ctx.call('POST', '/auth/refresh', { cookie: first });
  assert.equal(replay.status, 401);
  // Within the grace window a replay is refused but does not sign the user out (parallel tabs).
  assert.equal((await ctx.call('POST', '/auth/refresh', { cookie: r1.cookie })).status, 200);
  const latest = await prisma.refreshToken.findFirst({ where: { userId: reg.body.data.user.id, revokedAt: null } });
  // Age the original token past the grace window, then replay it: every session is revoked.
  await prisma.refreshToken.updateMany({ where: { userId: reg.body.data.user.id, rotated: true }, data: { revokedAt: new Date(Date.now() - 60_000) } });
  assert.equal((await ctx.call('POST', '/auth/refresh', { cookie: first })).status, 401);
  assert.equal(await prisma.refreshToken.count({ where: { id: latest.id, revokedAt: null } }), 0, 'all sessions revoked after a late replay');
});

test('logout revokes the refresh token', async () => {
  const reg = await ctx.call('POST', '/auth/register', { body: customerBody() });
  assert.equal((await ctx.call('POST', '/auth/logout', { cookie: reg.cookie })).status, 204);
  assert.equal((await ctx.call('POST', '/auth/refresh', { cookie: reg.cookie })).status, 401);
});

test('vendor registration creates a PENDING restaurant with opening hours', async () => {
  const r = await ctx.call('POST', '/auth/register/vendor', {
    body: {
      ...customerBody(),
      restaurant: { name: `Test Kitchen ${uniq()}`, phone: '08030000000', street: '1 Test Road', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.5095, longitude: 3.3711, cuisineTags: ['Nigerian'] },
    },
  });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.user.role, 'VENDOR');
  assert.equal(r.body.data.user.restaurant.status, 'PENDING');
  assert.equal(await prisma.openingHour.count({ where: { restaurantId: r.body.data.user.restaurant.id } }), 7);
});

test('rider registration requires a plate for motorcycles and starts PENDING', async () => {
  const noPlate = await ctx.call('POST', '/auth/register/rider', { body: { ...customerBody(), vehicleType: 'MOTORCYCLE' } });
  assert.equal(noPlate.status, 422);
  const r = await ctx.call('POST', '/auth/register/rider', { body: { ...customerBody(), vehicleType: 'MOTORCYCLE', plateNumber: 'lag-123-ab' } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.user.rider.status, 'PENDING');
  assert.equal(r.body.data.user.rider.isOnline, false);
});

test('RBAC: protected routes need a token, and roles are enforced', async () => {
  assert.equal((await ctx.call('GET', '/me')).status, 401);
  assert.equal((await ctx.call('GET', '/me', { token: 'garbage' })).status, 401);
  const rider = await ctx.call('POST', '/auth/register/rider', { body: { ...customerBody(), vehicleType: 'BICYCLE' } });
  const res = await ctx.call('GET', '/me/addresses', { token: rider.body.data.accessToken });
  assert.equal(res.status, 403);
});

test('suspended users are blocked immediately, even with a valid token', async () => {
  const body = customerBody();
  const reg = await ctx.call('POST', '/auth/register', { body });
  await prisma.user.update({ where: { email: body.email }, data: { status: 'SUSPENDED' } });
  assert.equal((await ctx.call('GET', '/me', { token: reg.body.data.accessToken })).status, 403);
  assert.equal((await ctx.call('POST', '/auth/login', { body: { email: body.email, password: body.password } })).status, 403);
  assert.equal((await ctx.call('POST', '/auth/refresh', { cookie: reg.cookie })).status, 403);
});

test('profile update and password change (other sessions signed out)', async () => {
  const body = customerBody();
  const a = await ctx.call('POST', '/auth/register', { body });
  const b = await ctx.call('POST', '/auth/login', { body: { email: body.email, password: body.password } });
  const token = a.body.data.accessToken;

  const upd = await ctx.call('PATCH', '/me', { token, body: { firstName: 'Renamed' } });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.data.firstName, 'Renamed');
  assert.equal((await ctx.call('PATCH', '/me', { token, body: { role: 'ADMIN' } })).status, 422, 'role cannot be self-assigned');

  const wrong = await ctx.call('POST', '/me/password', { token, body: { currentPassword: 'Nope12345', newPassword: 'Another123' } });
  assert.equal(wrong.status, 422);
  const ok = await ctx.call('POST', '/me/password', { token, cookie: a.cookie, body: { currentPassword: body.password, newPassword: 'Another123' } });
  assert.equal(ok.status, 204);
  assert.equal((await ctx.call('POST', '/auth/refresh', { cookie: b.cookie })).status, 401, 'other device signed out');
  assert.equal((await ctx.call('POST', '/auth/refresh', { cookie: a.cookie })).status, 200, 'current device kept');
  assert.equal((await ctx.call('POST', '/auth/login', { body: { email: body.email, password: 'Another123' } })).status, 200);
});

test('addresses: first is default, one default at a time, ownership enforced', async () => {
  const a = await ctx.call('POST', '/auth/register', { body: customerBody() });
  const b = await ctx.call('POST', '/auth/register', { body: customerBody() });
  const ta = a.body.data.accessToken;
  const addr = { label: 'Home', street: '12 Test Street', area: 'Yaba', city: 'Lagos', state: 'Lagos', latitude: 6.5095, longitude: 3.3711 };

  const first = await ctx.call('POST', '/me/addresses', { token: ta, body: addr });
  assert.equal(first.status, 201);
  assert.equal(first.body.data.isDefault, true);
  const second = await ctx.call('POST', '/me/addresses', { token: ta, body: { ...addr, label: 'Work', isDefault: true } });
  const list = await ctx.call('GET', '/me/addresses', { token: ta });
  assert.equal(list.body.data.filter((x) => x.isDefault).length, 1);
  assert.equal(list.body.data[0].id, second.body.data.id);

  const steal = await ctx.call('PATCH', `/me/addresses/${first.body.data.id}`, { token: b.body.data.accessToken, body: { label: 'Mine' } });
  assert.equal(steal.status, 404);

  assert.equal((await ctx.call('DELETE', `/me/addresses/${second.body.data.id}`, { token: ta })).status, 204);
  const after = await ctx.call('GET', '/me/addresses', { token: ta });
  assert.equal(after.body.data.length, 1);
  assert.equal(after.body.data[0].isDefault, true, 'remaining address promoted to default');

  const badCoords = await ctx.call('POST', '/me/addresses', { token: ta, body: { ...addr, latitude: 200 } });
  assert.equal(badCoords.status, 422);
});

test('notifications list and mark as read', async () => {
  const a = await ctx.call('POST', '/auth/register', { body: customerBody() });
  const token = a.body.data.accessToken;
  const userId = a.body.data.user.id;
  await prisma.notification.createMany({ data: [1, 2].map((i) => ({ userId, type: 'SYSTEM', title: `Hi ${i}`, body: 'Test' })) });
  const list = await ctx.call('GET', '/me/notifications', { token });
  assert.equal(list.body.meta.unreadCount, 2);
  assert.equal((await ctx.call('POST', `/me/notifications/${list.body.data[0].id}/read`, { token })).status, 204);
  assert.equal((await ctx.call('GET', '/me/notifications', { token })).body.meta.unreadCount, 1);
  await ctx.call('POST', '/me/notifications/read-all', { token });
  assert.equal((await ctx.call('GET', '/me/notifications', { token })).body.meta.unreadCount, 0);
});

test('Socket.IO rejects connections without a valid token and accepts a valid one', async () => {
  const bad = ioClient(ctx.base, { auth: { token: 'nope' }, transports: ['websocket'], reconnection: false });
  const err = await new Promise((resolve) => bad.on('connect_error', resolve));
  assert.equal(err.message, 'UNAUTHORIZED');
  bad.close();

  const a = await ctx.call('POST', '/auth/register', { body: customerBody() });
  const good = ioClient(ctx.base, { auth: { token: a.body.data.accessToken }, transports: ['websocket'], reconnection: false });
  const ready = await new Promise((resolve, reject) => { good.on('ready', resolve); good.on('connect_error', reject); });
  assert.equal(ready.role, 'CUSTOMER');
  good.close();
});

test('password reset: same answer for unknown emails, one-time link, signs out everywhere', async () => {
  const mailer = require('../src/lib/mailer');
  const sent = [];
  const original = mailer.send;
  mailer.send = async (m) => { sent.push(m); return { id: 'test' }; };
  try {
    const body = customerBody();
    const reg = await ctx.call('POST', '/auth/register', { body });
    const unknown = await ctx.call('POST', '/auth/forgot-password', { body: { email: `nobody-${uniq()}@test.chopwise` } });
    const known = await ctx.call('POST', '/auth/forgot-password', { body: { email: body.email } });
    assert.equal(unknown.status, 200);
    assert.deepEqual(unknown.body, known.body, 'no account enumeration');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(sent.length, 1);
    const token = new URL(sent[0].text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');

    assert.equal((await ctx.call('POST', '/auth/reset-password', { body: { token, password: 'short' } })).status, 422);
    const ok = await ctx.call('POST', '/auth/reset-password', { body: { token, password: 'NewSecret456' } });
    assert.equal(ok.status, 200);
    assert.equal((await ctx.call('POST', '/auth/reset-password', { body: { token, password: 'Another789x' } })).status, 400, 'link works once');
    assert.notEqual((await ctx.call('POST', '/auth/refresh', { cookie: reg.cookie })).status, 200, 'old sessions revoked');
    assert.equal((await ctx.call('POST', '/auth/login', { body: { email: body.email, password: body.password } })).status, 401);
    assert.equal((await ctx.call('POST', '/auth/login', { body: { email: body.email, password: 'NewSecret456' } })).status, 200);
    assert.equal((await ctx.call('POST', '/auth/reset-password', { body: { token: 'x'.repeat(40), password: 'NewSecret456' } })).status, 400);
  } finally {
    mailer.send = original;
  }
});
