const { z } = require('zod');

const reference = z.string().trim().regex(/^[A-Za-z0-9_-]{6,100}$/, 'Invalid payment reference');
exports.initialize = z.object({ orderId: z.string().uuid('Invalid order id') });
exports.referenceParam = z.object({ reference });
exports.testComplete = z.object({ outcome: z.enum(['success', 'failed', 'abandoned']) });
