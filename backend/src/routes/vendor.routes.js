const router = require('express').Router();
const c = require('../controllers/vendor.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { singleImage } = require('../lib/uploads');
const ApiError = require('../utils/ApiError');
const v = require('../validators/vendor.validators');
const { z } = require('zod');

router.use(requireAuth, requireRole('VENDOR'), (req, _res, next) => {
  if (!req.user.restaurant) return next(ApiError.notFound('No restaurant is linked to this account'));
  next();
});

router.get('/restaurant', c.getRestaurant);
router.patch('/restaurant', validate({ body: v.updateRestaurant }), c.updateRestaurant);
router.put('/restaurant/hours', validate({ body: v.hours }), c.setHours);
router.post('/restaurant/images/:kind', validate({ params: v.imageKind }), singleImage, c.uploadRestaurantImage);
router.post('/uploads', singleImage, c.uploadImage);

router.get('/sections', c.listSections);
router.post('/sections', validate({ body: v.section }), c.createSection);
router.put('/sections/order', validate({ body: v.reorder }), c.reorderSections);
router.patch('/sections/:id', validate({ params: v.idParam, body: v.sectionUpdate }), c.updateSection);
router.delete('/sections/:id', validate({ params: v.idParam }), c.deleteSection);

router.get('/products', validate({ query: v.productsQuery }), c.listProducts);
router.post('/products', validate({ body: v.product }), c.createProduct);
router.patch('/products/:id', validate({ params: v.idParam, body: v.productUpdate }), c.updateProduct);
router.delete('/products/:id', validate({ params: v.idParam }), c.deleteProduct);

router.get('/orders', validate({ query: v.ordersQuery }), c.listOrders);
router.get('/orders/:id', validate({ params: v.idParam }), c.getOrder);
router.post('/orders/:id/:action', validate({ params: v.idParam.extend({ action: v.orderAction.shape.action }), body: z.object({ reason: v.reject.shape.reason.optional() }) }), c.orderAction);

router.get('/reports', validate({ query: v.reportQuery }), c.report);

module.exports = router;
