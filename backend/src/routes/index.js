const router = require('express').Router();

router.use('/health', require('./health.routes'));
router.use('/', require('./catalog.routes'));
// Phase 2+: router.use('/auth', ...), '/me', '/cart', '/orders', '/vendor', '/rider', '/admin', '/payments'

module.exports = router;
