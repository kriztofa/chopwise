const { z } = require('zod');
const { normalizeNgPhone } = require('../utils/phone');

const uuid = z.string().uuid('Invalid id');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');
const kobo = z.coerce.number().int('Amount must be in kobo (whole number)').min(0).max(100_000_000);
const phone = z.string().trim().transform((v, ctx) => {
  const n = normalizeNgPhone(v);
  if (!n) { ctx.addIssue({ code: 'custom', message: 'Enter a valid Nigerian phone number' }); return z.NEVER; }
  return n;
});

exports.updateRestaurant = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  phone: phone.optional(),
  email: z.string().trim().toLowerCase().email().nullable().optional(),
  street: z.string().trim().min(3).max(255).optional(),
  area: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  cuisineTags: z.array(z.string().trim().min(1).max(30)).max(8).optional(),
  avgPrepMinutes: z.coerce.number().int().min(5).max(180).optional(),
  minOrderAmount: kobo.optional(),
  isAcceptingOrders: z.boolean().optional(),
}).refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

exports.hours = z.object({
  hours: z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), opensAt: time, closesAt: time, isClosed: z.boolean().default(false) }))
    .length(7, 'Send all 7 days')
    .refine((h) => new Set(h.map((x) => x.dayOfWeek)).size === 7, { message: 'Each day once' }),
});

exports.section = z.object({ name: z.string().trim().min(1, 'Name is required').max(80) });
exports.sectionUpdate = z.object({ name: z.string().trim().min(1).max(80) });
exports.reorder = z.object({ ids: z.array(uuid).min(1).max(100) });

const productBase = {
  name: z.string().trim().min(2, 'Name is required').max(120),
  description: z.string().trim().max(1000).nullable().optional(),
  price: z.coerce.number().int().min(100, 'Price must be at least ₦1').max(100_000_000),
  imageUrl: z.string().trim().max(500).regex(/^(\/uploads\/|https:\/\/)/, 'Upload an image or use an https URL').nullable().optional(),
  isAvailable: z.boolean().optional(),
  menuSectionId: uuid.nullable().optional(),
  categoryId: uuid.nullable().optional(),
};
exports.product = z.object(productBase);
exports.productUpdate = z.object(productBase).partial().refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });
exports.productsQuery = z.object({ q: z.string().trim().max(80).optional(), sectionId: z.union([uuid, z.literal('none')]).optional() });

exports.idParam = z.object({ id: uuid });
exports.imageKind = z.object({ kind: z.enum(['logo', 'cover']) });
exports.ordersQuery = z.object({
  queue: z.enum(['incoming', 'active', 'history']).default('incoming'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
exports.orderAction = z.object({ action: z.enum(['accept', 'reject', 'preparing', 'ready']) });
exports.reject = z.object({ reason: z.string().trim().min(3, 'Tell the customer why').max(300) });
exports.reportQuery = z.object({ days: z.coerce.number().int().refine((d) => [7, 30, 90].includes(d), 'Use 7, 30 or 90').default(30) });
