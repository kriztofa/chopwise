const router = require('express').Router();

router.use('/health', require('./health.routes'));
router.use('/auth', require('./auth.routes'));
router.use('/me', require('./account.routes'));
router.use('/cart', require('./cart.routes'));
router.use('/orders', require('./order.routes'));
router.use('/vendor', require('./vendor.routes'));
router.use('/payments', require('./payment.routes'));
router.use('/rider', require('./rider.routes'));
router.use('/', require('./catalog.routes'));
// Next phase: '/admin' (6)

module.exports = router;
