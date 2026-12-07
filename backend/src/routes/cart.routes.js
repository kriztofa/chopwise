const router = require('express').Router();
const c = require('../controllers/cart.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const v = require('../validators/order.validators');

router.use(requireAuth, requireRole('CUSTOMER'));
router.get('/', c.get);
router.delete('/', c.clear);
router.post('/items', validate({ body: v.addItem }), c.addItem);
router.patch('/items/:itemId', validate({ params: v.itemParam, body: v.updateItem }), c.updateItem);
router.delete('/items/:itemId', validate({ params: v.itemParam }), c.removeItem);
router.post('/quote', validate({ body: v.quote }), c.quote);
module.exports = router;
