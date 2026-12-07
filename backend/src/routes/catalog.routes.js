const router = require('express').Router();
const c = require('../controllers/catalog.controller');
const validate = require('../middleware/validate');
const v = require('../validators/catalog.validators');

router.get('/categories', c.categories);
router.get('/locations', c.areas);
router.get('/restaurants', validate({ query: v.listRestaurantsQuery }), c.restaurants);
router.get('/restaurants/:slug', validate({ params: v.slugParam }), c.restaurant);
router.get('/search', validate({ query: v.searchQuery }), c.search);
module.exports = router;
