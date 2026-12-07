const vendor = require('../services/vendor.service');
const { saveImage } = require('../lib/uploads');
const ApiError = require('../utils/ApiError');

const rid = (req) => req.user.restaurant.id;

exports.getRestaurant = async (req, res) => res.json({ data: await vendor.getRestaurant(rid(req)) });
exports.updateRestaurant = async (req, res) => res.json({ data: await vendor.updateRestaurant(rid(req), req.body) });
exports.setHours = async (req, res) => res.json({ data: await vendor.setHours(rid(req), req.body.hours) });
exports.uploadRestaurantImage = async (req, res) => {
  const url = saveImage(req.file, `r-${req.params.kind}`);
  res.json({ data: await vendor.updateRestaurant(rid(req), { [req.params.kind === 'logo' ? 'logoUrl' : 'coverUrl']: url }) });
};
exports.uploadImage = async (req, res) => res.status(201).json({ data: { url: saveImage(req.file, 'p') } });

exports.listSections = async (req, res) => res.json({ data: await vendor.listSections(rid(req)) });
exports.createSection = async (req, res) => res.status(201).json({ data: await vendor.createSection(rid(req), req.body) });
exports.updateSection = async (req, res) => res.json({ data: await vendor.updateSection(rid(req), req.params.id, req.body) });
exports.deleteSection = async (req, res) => { await vendor.deleteSection(rid(req), req.params.id); res.status(204).end(); };
exports.reorderSections = async (req, res) => res.json({ data: await vendor.reorderSections(rid(req), req.body.ids) });

exports.listProducts = async (req, res) => res.json({ data: await vendor.listProducts(rid(req), req.validatedQuery) });
exports.createProduct = async (req, res) => res.status(201).json({ data: await vendor.createProduct(rid(req), req.body) });
exports.updateProduct = async (req, res) => res.json({ data: await vendor.updateProduct(rid(req), req.params.id, req.body) });
exports.deleteProduct = async (req, res) => { await vendor.deleteProduct(rid(req), req.params.id); res.status(204).end(); };

exports.listOrders = async (req, res) => res.json(await vendor.listOrders(rid(req), req.validatedQuery));
exports.getOrder = async (req, res) => res.json({ data: await vendor.getOrder(rid(req), req.params.id) });
exports.orderAction = async (req, res) => {
  if (req.params.action === 'reject' && !req.body?.reason) throw new ApiError(422, 'Validation failed', { details: [{ field: 'body.reason', message: 'Tell the customer why' }] });
  res.json({ data: await vendor.act(rid(req), req.user, req.params.id, req.params.action, req.body ?? {}) });
};
exports.report = async (req, res) => res.json({ data: await vendor.report(rid(req), req.validatedQuery) });
