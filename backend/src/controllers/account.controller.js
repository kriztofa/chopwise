const account = require('../services/account.service');
const { getUser } = require('../services/auth.service');
const { hashToken } = require('../utils/tokens');
const { COOKIE } = require('./auth.controller');
const ApiError = require('../utils/ApiError');

const customerId = (req) => {
  if (!req.user.customer) throw ApiError.forbidden('Only customers have delivery addresses');
  return req.user.customer.id;
};

exports.getProfile = async (req, res) => res.json({ data: await getUser(req.user.id) });
exports.updateProfile = async (req, res) => res.json({ data: await account.updateProfile(req.user.id, req.body) });
exports.changePassword = async (req, res) => {
  const current = req.cookies?.[COOKIE];
  await account.changePassword(req.user.id, req.body, current ? hashToken(current) : undefined);
  res.status(204).end();
};

exports.listAddresses = async (req, res) => res.json({ data: await account.listAddresses(customerId(req)) });
exports.createAddress = async (req, res) => res.status(201).json({ data: await account.createAddress(customerId(req), req.body) });
exports.updateAddress = async (req, res) => res.json({ data: await account.updateAddress(customerId(req), req.params.id, req.body) });
exports.deleteAddress = async (req, res) => { await account.deleteAddress(customerId(req), req.params.id); res.status(204).end(); };

exports.listNotifications = async (req, res) => {
  const { items, unreadCount } = await account.listNotifications(req.user.id, req.validatedQuery);
  res.json({ data: items, meta: { unreadCount } });
};
exports.readNotification = async (req, res) => { await account.markNotificationRead(req.user.id, req.params.id); res.status(204).end(); };
exports.readAllNotifications = async (req, res) => { await account.markAllNotificationsRead(req.user.id); res.status(204).end(); };
