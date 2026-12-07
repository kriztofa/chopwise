const catalog = require('../services/catalog.service');
exports.categories = async (_req, res) => res.json({ data: await catalog.listCategories() });
exports.restaurants = async (req, res) => res.json({ data: await catalog.listRestaurants(req.validatedQuery) });
exports.areas = (_req, res) => res.json({ data: require('../data/areas') });
