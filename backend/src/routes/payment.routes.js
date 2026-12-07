const router = require('express').Router();
const c = require('../controllers/payment.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const v = require('../validators/payment.validators');

// Webhook: no auth, verified by HMAC signature over the raw body.
router.post('/webhook/paystack', c.paystackWebhook);

router.get('/config', c.config);
router.use(requireAuth, requireRole('CUSTOMER'));
router.post('/initialize', validate({ body: v.initialize }), c.initialize);
router.get('/verify/:reference', validate({ params: v.referenceParam }), c.verify);
// Test gateway (PAYMENT_MODE=test only; 404 otherwise)
router.get('/test/:reference', validate({ params: v.referenceParam }), c.testCharge);
router.post('/test/:reference/complete', validate({ params: v.referenceParam, body: v.testComplete }), c.testComplete);
module.exports = router;
