const { z } = require('zod');
const uuid = z.string().uuid('Invalid id');
const notes = z.string().trim().max(300).optional().nullable();
const promoCode = z.string().trim().min(2).max(40).optional();

exports.addItem = z.object({
  productId: uuid,
  quantity: z.coerce.number().int().min(1).max(50).default(1),
  notes,
  replaceCart: z.boolean().optional(),
});
exports.updateItem = z.object({ quantity: z.coerce.number().int().min(0).max(50).optional(), notes })
  .refine((d) => d.quantity !== undefined || d.notes !== undefined, { message: 'Nothing to update' });
exports.itemParam = z.object({ itemId: uuid });
exports.quote = z.object({ addressId: uuid.optional(), promoCode });
exports.checkout = z.object({
  addressId: uuid,
  paymentMethod: z.enum(['CARD', 'BANK_TRANSFER']),
  promoCode,
  specialInstructions: z.string().trim().max(500).optional(),
});
exports.idParam = z.object({ id: uuid });
exports.listOrders = z.object({
  scope: z.enum(['active', 'past', 'all']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
exports.cancel = z.object({ reason: z.string().trim().max(500).optional() });
exports.review = z.object({
  restaurantRating: z.coerce.number().int().min(1).max(5),
  riderRating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(1000).optional(),
});
