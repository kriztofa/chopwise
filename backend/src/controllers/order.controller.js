const orders = require('../services/order.service');
const customer = (req) => ({ id: req.user.customer.id, userId: req.user.id });

exports.checkout = async (req, res) => res.status(201).json({ data: await orders.checkout(customer(req), req.body) });
exports.list = async (req, res) => res.json(await orders.listOrders(req.user.customer.id, req.validatedQuery));
exports.get = async (req, res) => res.json({ data: await orders.getOrder(req.user.customer.id, req.params.id) });
exports.cancel = async (req, res) => res.json({ data: await orders.cancelOrder(customer(req), req.params.id, req.body) });
exports.reorder = async (req, res) => res.json({ data: await orders.reorder(customer(req), req.params.id) });
exports.review = async (req, res) => res.status(201).json({ data: await orders.reviewOrder(customer(req), req.params.id, req.body) });
exports.tracking = async (req, res) => res.json({ data: await orders.tracking(req.user.customer.id, req.params.id) });
