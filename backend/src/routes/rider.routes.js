const router = require('express').Router();
const c = require('../controllers/rider.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const v = require('../validators/rider.validators');

router.use(requireAuth, requireRole('RIDER'));
router.get('/me', c.me);
router.patch('/me', validate({ body: v.profile }), c.updateProfile);
router.put('/me/online', validate({ body: v.online }), c.online);
router.post('/me/location', validate({ body: v.location }), c.location);
router.get('/offers', c.offers);
router.post('/offers/:id/:action', validate({ params: v.offerAction }), c.offerAction);
router.get('/deliveries', validate({ query: v.deliveriesQuery }), c.deliveries);
router.get('/deliveries/:id', validate({ params: v.idParam }), c.delivery);
router.post('/deliveries/:id/:action', validate({ params: v.deliveryAction, body: v.actionBody }), c.deliveryAction);
router.get('/earnings', validate({ query: v.earningsQuery }), c.earnings);
module.exports = router;
