const cart = require('../services/cart.service');
const cid = (req) => req.user.customer.id;

exports.get = async (req, res) => res.json({ data: await cart.getCart(cid(req)) });
exports.addItem = async (req, res) => res.status(201).json({ data: await cart.addItem(cid(req), req.body) });
exports.updateItem = async (req, res) => res.json({ data: await cart.updateItem(cid(req), req.params.itemId, req.body) });
exports.removeItem = async (req, res) => res.json({ data: await cart.removeItem(cid(req), req.params.itemId) });
exports.clear = async (req, res) => res.json({ data: await cart.clearCart(cid(req)) });
exports.quote = async (req, res) => {
  const { _internal, ...quote } = await cart.quoteCart(cid(req), req.body);
  res.json({ data: quote });
};
