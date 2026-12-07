const { z } = require('zod');

const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);
exports.online = z.object({ isOnline: z.boolean(), latitude: lat.optional(), longitude: lng.optional() })
  .refine((d) => (d.latitude == null) === (d.longitude == null), { message: 'Send both latitude and longitude', path: ['latitude'] });
exports.location = z.object({ latitude: lat, longitude: lng });
exports.idParam = z.object({ id: z.string().uuid('Invalid id') });
exports.offerAction = z.object({ id: z.string().uuid('Invalid id'), action: z.enum(['accept', 'reject']) });
exports.deliveryAction = z.object({ id: z.string().uuid('Invalid id'), action: z.enum(['pickup', 'start', 'deliver', 'release']) });
exports.actionBody = z.object({
  code: z.string().trim().regex(/^\d{4,6}$/, 'Enter the 4-digit code').optional(),
  reason: z.string().trim().max(300).optional(),
}).default({});
exports.deliveriesQuery = z.object({
  scope: z.enum(['active', 'history']).default('history'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
exports.earningsQuery = z.object({ days: z.coerce.number().int().refine((d) => [7, 30, 90].includes(d), 'Use 7, 30 or 90').default(7) });
exports.profile = z.object({
  vehicleType: z.enum(['BICYCLE', 'MOTORCYCLE', 'CAR']).optional(),
  plateNumber: z.string().trim().toUpperCase().max(20).nullable().optional(),
}).refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });
