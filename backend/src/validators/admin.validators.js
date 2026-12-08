const { z } = require('zod');

const uuid = z.string().uuid('Invalid id');
const kobo = z.coerce.number().int().min(0).max(100_000_000);
const bps = z.coerce.number().int().min(0).max(10_000);
const pageQ = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), q: z.string().trim().max(80).optional() };

exports.idParam = z.object({ id: uuid });
exports.usersQuery = z.object({ ...pageQ, role: z.enum(['CUSTOMER', 'VENDOR', 'RIDER', 'ADMIN']).optional(), status: z.enum(['ACTIVE', 'SUSPENDED']).optional() });
exports.userStatus = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']), reason: z.string().trim().max(300).optional() });
exports.approvalQuery = z.object({ ...pageQ, status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']).optional() });
exports.approval = z.object({ status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']), reason: z.string().trim().max(300).optional() })
  .refine((d) => d.status === 'APPROVED' || (d.reason && d.reason.length >= 3), { message: 'Give a reason the owner will see', path: ['reason'] });

exports.category = z.object({ name: z.string().trim().min(2).max(60), imageUrl: z.string().trim().url().max(500).nullable().optional(), sortOrder: z.coerce.number().int().min(0).max(1000).optional() });
exports.categoryUpdate = exports.category.partial().extend({ isActive: z.boolean().optional() }).refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

const promoBase = {
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, '3–20 letters or numbers'),
  description: z.string().trim().max(255).nullable().optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED', 'FREE_DELIVERY']),
  value: z.coerce.number().int().min(0).max(100_000_000).default(0),
  maxDiscount: kobo.nullable().optional(),
  minOrderAmount: kobo.default(0),
  usageLimit: z.coerce.number().int().min(1).nullable().optional(),
  perUserLimit: z.coerce.number().int().min(1).max(100).default(1),
  restaurantId: uuid.nullable().optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  isActive: z.boolean().default(true),
};
exports.promotion = z.object(promoBase).refine((d) => d.discountType === 'FREE_DELIVERY' || d.value > 0, { message: 'Enter a discount value', path: ['value'] });
exports.promotionUpdate = z.object({
  description: promoBase.description, maxDiscount: promoBase.maxDiscount, minOrderAmount: kobo.optional(), usageLimit: promoBase.usageLimit,
  perUserLimit: z.coerce.number().int().min(1).max(100).optional(), startsAt: z.coerce.date().optional(), endsAt: z.coerce.date().optional(), isActive: z.boolean().optional(),
}).refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });
exports.promotionsQuery = z.object({ state: z.enum(['active', 'inactive', 'all']).default('all') });

exports.fees = z.object({
  baseDeliveryFee: kobo, includedKm: z.coerce.number().min(0).max(50), perKmFee: kobo, minDeliveryFee: kobo, maxDeliveryFee: kobo,
  maxDeliveryKm: z.coerce.number().min(1).max(100), serviceFeeBps: bps, serviceFeeCap: kobo, commissionBps: bps, riderShareBps: bps,
});
exports.feesPreview = z.object({ cfg: exports.fees, subtotal: kobo, distanceKm: z.coerce.number().min(0).max(100) });

exports.ordersQuery = z.object({ ...pageQ, status: z.string().trim().max(30).optional() });
exports.cancel = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(300) });
exports.paymentsQuery = z.object({ ...pageQ, status: z.enum(['PENDING', 'SUCCESS', 'FAILED', 'ABANDONED', 'REFUNDED', 'PARTIALLY_REFUNDED']).optional() });
exports.refundsQuery = z.object({ ...pageQ, status: z.enum(['PENDING', 'PROCESSING', 'PROCESSED', 'FAILED']).optional() });
exports.reportQuery = z.object({ days: z.coerce.number().int().refine((d) => [7, 30, 90].includes(d), 'Use 7, 30 or 90').default(30) });
exports.complaintsQuery = z.object({ ...pageQ, status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED']).optional() });
exports.complaintUpdate = z.object({ status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED']), resolution: z.string().trim().min(3).max(2000).optional() });
exports.auditQuery = z.object({ ...pageQ });
