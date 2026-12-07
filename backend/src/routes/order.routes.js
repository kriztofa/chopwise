const router = require('express').Router();
const c = require('../controllers/order.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const v = require('../validators/order.validators');

router.use(requireAuth, requireRole('CUSTOMER'));
router.post('/', validate({ body: v.checkout }), c.checkout);
router.get('/', validate({ query: v.listOrders }), c.list);
router.get('/:id', validate({ params: v.idParam }), c.get);
router.get('/:id/tracking', validate({ params: v.idParam }), c.tracking);
router.post('/:id/cancel', validate({ params: v.idParam, body: v.cancel }), c.cancel);
router.post('/:id/reorder', validate({ params: v.idParam }), c.reorder);
router.post('/:id/review', validate({ params: v.idParam, body: v.review }), c.review);
module.exports = router;
