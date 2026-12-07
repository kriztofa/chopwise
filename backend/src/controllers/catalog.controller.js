const catalog = require('../services/catalog.service');
exports.categories = async (_req, res) => res.json({ data: await catalog.listCategories() });
exports.restaurants = async (req, res) => res.json(await catalog.listRestaurants(req.validatedQuery));
exports.restaurant = async (req, res) => res.json({ data: await catalog.getRestaurant(req.params.slug) });
exports.search = async (req, res) => {
  const q = req.validatedQuery;
  const [restaurants, products] = await Promise.all([
    catalog.listRestaurants({ q: q.q, city: q.city, category: q.category, maxPrice: q.maxPrice, sort: 'rating', page: 1, limit: 12 }),
    catalog.searchProducts(q),
  ]);
  res.json({ data: { restaurants: restaurants.data, products } });
};
exports.areas = (_req, res) => res.json({ data: require('../data/areas') });
