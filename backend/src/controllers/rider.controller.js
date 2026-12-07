const rider = require('../services/rider.service');

exports.me = async (req, res) => res.json({ data: await rider.me(req.user) });
exports.updateProfile = async (req, res) => res.json({ data: await rider.updateProfile(req.user, req.body) });
exports.online = async (req, res) => res.json({ data: await rider.setOnline(req.user, req.body) });
exports.location = async (req, res) => res.json({ data: await rider.reportLocation(req.user, req.body) });
exports.offers = async (req, res) => res.json({ data: await rider.offers(req.user) });
exports.offerAction = async (req, res) => {
  const { id, action } = req.params;
  res.json({ data: action === 'accept' ? await rider.acceptOffer(req.user, id) : await rider.rejectOffer(req.user, id) });
};
exports.deliveries = async (req, res) => res.json(await rider.listDeliveries(req.user, req.validatedQuery));
exports.delivery = async (req, res) => res.json({ data: await rider.getDelivery(req.user, req.params.id) });
exports.deliveryAction = async (req, res) => res.json({ data: await rider.act(req.user, req.params.id, req.params.action, req.body) });
exports.earnings = async (req, res) => res.json({ data: await rider.earnings(req.user, req.validatedQuery) });
