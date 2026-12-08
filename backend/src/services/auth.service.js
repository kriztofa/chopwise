const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { signAccessToken, newRefreshToken, hashToken } = require('../utils/tokens');

const BCRYPT_ROUNDS = 12;
const REUSE_GRACE_MS = 10_000;
// A real hash of a random string: comparing against it when the email is unknown
// keeps login timing the same for existing and non-existing accounts.
const DUMMY_HASH = bcrypt.hashSync('chopwise-timing-guard', BCRYPT_ROUNDS);

const publicUserSelect = {
  id: true, email: true, phone: true, firstName: true, lastName: true, avatarUrl: true, role: true, status: true, createdAt: true,
  customer: { select: { id: true } },
  restaurant: { select: { id: true, name: true, slug: true, status: true } },
  rider: { select: { id: true, status: true, isOnline: true, vehicleType: true } },
};

const slugify = (t) => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 120);

async function uniqueSlug(tx, name) {
  const base = slugify(name) || 'restaurant';
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await tx.restaurant.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function assertAvailable(email, phone) {
  const existing = await prisma.user.findFirst({ where: { OR: [{ email }, { phone }] }, select: { email: true } });
  if (existing) throw ApiError.conflict(existing.email === email ? 'An account with this email already exists' : 'An account with this phone number already exists');
}

async function issueSession(userId, userAgent) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
  const refreshToken = newRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId, tokenHash: hashToken(refreshToken), userAgent: userAgent?.slice(0, 255),
      expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 86400000),
    },
  });
  return { user, accessToken: signAccessToken(user), refreshToken };
}

async function registerCustomer(input, userAgent) {
  await assertAvailable(input.email, input.phone);
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email: input.email, phone: input.phone, firstName: input.firstName, lastName: input.lastName, passwordHash, role: 'CUSTOMER',
      customer: { create: {} },
    },
  });
  return issueSession(user.id, userAgent);
}

async function registerVendor(input, userAgent) {
  await assertAvailable(input.email, input.phone);
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const r = input.restaurant;
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { email: input.email, phone: input.phone, firstName: input.firstName, lastName: input.lastName, passwordHash, role: 'VENDOR' },
    });
    await tx.restaurant.create({
      data: {
        ownerId: u.id, name: r.name, slug: await uniqueSlug(tx, r.name), description: r.description, phone: r.phone, email: input.email,
        street: r.street, area: r.area, city: r.city, state: r.state, latitude: r.latitude, longitude: r.longitude,
        cuisineTags: r.cuisineTags, status: 'PENDING',
        openingHours: { create: Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, opensAt: '09:00', closesAt: '21:00' })) },
      },
    });
    return u;
  });
  return issueSession(user.id, userAgent);
}

async function registerRider(input, userAgent) {
  await assertAvailable(input.email, input.phone);
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email: input.email, phone: input.phone, firstName: input.firstName, lastName: input.lastName, passwordHash, role: 'RIDER',
      rider: { create: { vehicleType: input.vehicleType, plateNumber: input.plateNumber || null, status: 'PENDING' } },
    },
  });
  return issueSession(user.id, userAgent);
}

async function login({ email, password }, userAgent) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, status: true } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw ApiError.unauthorized('Incorrect email or password');
  if (user.status === 'SUSPENDED') throw ApiError.forbidden('This account has been suspended. Contact support.');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return issueSession(user.id, userAgent);
}

/**
 * Rotate a refresh token: the presented token is revoked and a new one issued.
 * Presenting an already-revoked token means it was stolen or replayed, so every
 * session for that user is revoked.
 */
async function refresh(presented, userAgent) {
  if (!presented) throw ApiError.unauthorized('No session');
  const record = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(presented) }, include: { user: { select: { id: true, status: true } } } });
  if (!record) throw ApiError.unauthorized('Session expired. Please sign in again.');
  if (record.revokedAt) {
    // A token that was exchanged more than a few seconds ago is being replayed:
    // treat it as stolen. (The grace window absorbs two tabs refreshing at once.)
    if (record.rotated && Date.now() - record.revokedAt.getTime() > REUSE_GRACE_MS) await prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw ApiError.unauthorized('Session expired. Please sign in again.');
  }
  if (record.expiresAt < new Date()) throw ApiError.unauthorized('Session expired. Please sign in again.');
  if (record.user.status === 'SUSPENDED') throw ApiError.forbidden('This account has been suspended. Contact support.');
  const updated = await prisma.refreshToken.updateMany({ where: { id: record.id, revokedAt: null }, data: { revokedAt: new Date(), rotated: true } });
  if (updated.count === 0) throw ApiError.unauthorized('Session expired. Please sign in again.'); // lost a race with a parallel refresh
  return issueSession(record.userId, userAgent);
}

async function logout(presented) {
  if (!presented) return;
  await prisma.refreshToken.updateMany({ where: { tokenHash: hashToken(presented), revokedAt: null }, data: { revokedAt: new Date() } });
}

async function revokeAllSessions(userId, exceptTokenHash) {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null, ...(exceptTokenHash ? { NOT: { tokenHash: exceptTokenHash } } : {}) },
    data: { revokedAt: new Date() },
  });
}

// ---------- Password reset ----------
const RESET_MINUTES = 30;

/**
 * Email a one-time reset link. Always resolves the same way whether or not the
 * email exists, and sends in the background, so the response doesn't reveal
 * which emails have accounts.
 */
async function requestPasswordReset({ email }) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, firstName: true, email: true, status: true } });
  if (!user || user.status !== 'ACTIVE') return;
  const recent = await prisma.passwordResetToken.count({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } } });
  if (recent >= 3) return; // quietly cap emails per account
  const token = newRefreshToken();
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) } }),
  ]);
  const link = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  require('../lib/mailer').send({
    to: user.email,
    subject: 'Reset your Chopwise password',
    text: `Hi ${user.firstName},\n\nUse this link to choose a new password. It works once and expires in ${RESET_MINUTES} minutes:\n${link}\n\nIf you didn’t ask for this, ignore this email; your password stays the same.`,
    html: `<p>Hi ${user.firstName},</p><p>Use this link to choose a new password. It works once and expires in ${RESET_MINUTES} minutes:</p><p><a href="${link}">Reset my password</a></p><p>If you didn’t ask for this, ignore this email; your password stays the same.</p>`,
  }).catch((e) => console.error('[mail] reset email failed', e.message));
}

async function resetPassword({ token, password }) {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.', { code: 'RESET_TOKEN_INVALID' });
  }
  const claimed = await prisma.passwordResetToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
  if (!claimed.count) throw new ApiError(400, 'This reset link has already been used.', { code: 'RESET_TOKEN_INVALID' });
  await prisma.user.update({ where: { id: record.userId }, data: { passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) } });
  await revokeAllSessions(record.userId); // sign out everywhere, including whoever knew the old password
  await require('./notification.service').notify(record.userId, { type: 'ACCOUNT', title: 'Password changed', body: 'Your password was reset and you were signed out on all devices. If this wasn’t you, contact support.' });
}

const getUser = (id) => prisma.user.findUnique({ where: { id }, select: publicUserSelect });

module.exports = { registerCustomer, registerVendor, registerRider, login, refresh, logout, revokeAllSessions, requestPasswordReset, resetPassword, getUser, publicUserSelect, BCRYPT_ROUNDS };
