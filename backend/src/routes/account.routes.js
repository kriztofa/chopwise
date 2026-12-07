const router = require('express').Router();
const c = require('../controllers/account.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const v = require('../validators/auth.validators');

router.use(requireAuth);

router.get('/', c.getProfile);
router.patch('/', validate({ body: v.updateProfile }), c.updateProfile);
router.post('/password', authLimiter, validate({ body: v.changePassword }), c.changePassword);

router.get('/addresses', requireRole('CUSTOMER'), c.listAddresses);
router.post('/addresses', requireRole('CUSTOMER'), validate({ body: v.createAddress }), c.createAddress);
router.patch('/addresses/:id', requireRole('CUSTOMER'), validate({ params: v.idParam, body: v.updateAddress }), c.updateAddress);
router.delete('/addresses/:id', requireRole('CUSTOMER'), validate({ params: v.idParam }), c.deleteAddress);

router.get('/notifications', validate({ query: v.notificationsQuery }), c.listNotifications);
router.post('/notifications/read-all', c.readAllNotifications);
router.post('/notifications/:id/read', validate({ params: v.idParam }), c.readNotification);

module.exports = router;
