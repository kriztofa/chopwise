const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { getUser, revokeAllSessions, BCRYPT_ROUNDS } = require('./auth.service');

async function updateProfile(userId, data) {
  if (data.phone) {
    const taken = await prisma.user.findFirst({ where: { phone: data.phone, NOT: { id: userId } }, select: { id: true } });
    if (taken) throw ApiError.conflict('An account with this phone number already exists');
  }
  await prisma.user.update({ where: { id: userId }, data });
  return getUser(userId);
}

/** Changing the password signs out every other device. */
async function changePassword(userId, { currentPassword, newPassword }, keepTokenHash) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new ApiError(422, 'Current password is incorrect', { details: [{ field: 'body.currentPassword', message: 'Current password is incorrect' }] });
  }
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS) } });
  await revokeAllSessions(userId, keepTokenHash);
}

// ---------- Addresses (customers) ----------
const serializeAddress = (a) => ({ ...a, latitude: Number(a.latitude), longitude: Number(a.longitude) });

const listAddresses = async (customerId) =>
  (await prisma.address.findMany({ where: { customerId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] })).map(serializeAddress);

async function ownAddress(customerId, id) {
  const address = await prisma.address.findFirst({ where: { id, customerId } });
  if (!address) throw ApiError.notFound('Address not found');
  return address;
}

async function createAddress(customerId, data) {
  return prisma.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { customerId } });
    if (count >= 10) throw ApiError.badRequest('You can save up to 10 addresses');
    const makeDefault = data.isDefault || count === 0;
    if (makeDefault) await tx.address.updateMany({ where: { customerId, isDefault: true }, data: { isDefault: false } });
    return serializeAddress(await tx.address.create({ data: { ...data, customerId, isDefault: makeDefault } }));
  });
}

async function updateAddress(customerId, id, data) {
  await ownAddress(customerId, id);
  return prisma.$transaction(async (tx) => {
    if (data.isDefault === true) await tx.address.updateMany({ where: { customerId, isDefault: true, NOT: { id } }, data: { isDefault: false } });
    if (data.isDefault === false) delete data.isDefault; // a default is replaced by choosing another, never unset to none
    return serializeAddress(await tx.address.update({ where: { id }, data }));
  });
}

async function deleteAddress(customerId, id) {
  const address = await ownAddress(customerId, id);
  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id } });
    if (address.isDefault) {
      const next = await tx.address.findFirst({ where: { customerId }, orderBy: { createdAt: 'asc' } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
}

// ---------- Notifications ----------
async function listNotifications(userId, { unread, limit }) {
  const where = { userId, ...(unread === 'true' ? { readAt: null } : {}) };
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { items, unreadCount };
}

async function markNotificationRead(userId, id) {
  const r = await prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
  if (r.count === 0 && !(await prisma.notification.findFirst({ where: { id, userId }, select: { id: true } }))) throw ApiError.notFound('Notification not found');
}

const markAllNotificationsRead = (userId) => prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });

module.exports = {
  updateProfile, changePassword, listAddresses, createAddress, updateAddress, deleteAddress,
  listNotifications, markNotificationRead, markAllNotificationsRead,
};
