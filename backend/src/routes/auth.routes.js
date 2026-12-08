const router = require('express').Router();
const c = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimit');
const { requireAuth } = require('../middleware/auth');
const v = require('../validators/auth.validators');

router.post('/register', authLimiter, validate({ body: v.registerCustomer }), c.registerCustomer);
router.post('/register/vendor', authLimiter, validate({ body: v.registerVendor }), c.registerVendor);
router.post('/register/rider', authLimiter, validate({ body: v.registerRider }), c.registerRider);
router.post('/login', authLimiter, validate({ body: v.login }), c.login);
router.post('/forgot-password', authLimiter, validate({ body: v.forgotPassword }), c.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: v.resetPassword }), c.resetPassword);
router.post('/refresh', c.refresh);
router.post('/logout', c.logout);
router.get('/me', requireAuth, c.me);

module.exports = router;
