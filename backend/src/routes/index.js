const router = require('express').Router();

router.use('/health', require('./health.routes'));
router.use('/auth', require('./auth.routes'));
router.use('/me', require('./account.routes'));
router.use('/', require('./catalog.routes'));
// Next phases: '/cart', '/orders' (3, 7), '/vendor' (4), '/rider' (5), '/admin' (6), '/payments' (8)

module.exports = router;
