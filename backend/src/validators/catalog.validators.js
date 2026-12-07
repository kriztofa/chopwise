const { z } = require('zod');
const naira = z.coerce.number().positive().max(10_000_000).transform((n) => Math.round(n * 100)); // query in ₦, stored in kobo
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

exports.listRestaurantsQuery = z.object({
  q: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxPrice: naira.optional(),
  openNow: bool.optional(),
  sort: z.enum(['rating', 'fastest', 'name']).default('rating'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

exports.searchQuery = z.object({
  q: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  minPrice: naira.optional(),
  maxPrice: naira.optional(),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

exports.slugParam = z.object({ slug: z.string().trim().min(1).max(140) });
