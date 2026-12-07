const prisma = require('../lib/prisma');

async function listCategories() {
  return prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, slug: true, imageUrl: true },
  });
}

// Phase 1: a minimal public listing used to prove frontend <-> API <-> DB wiring.
// Phase 3 extends this with search, filters, distance and opening-hours logic.
async function listRestaurants({ city, limit }) {
  const restaurants = await prisma.restaurant.findMany({
    where: { status: 'APPROVED', ...(city ? { city: { equals: city, mode: 'insensitive' } } : {}) },
    orderBy: [{ ratingAvg: 'desc' }, { name: 'asc' }],
    take: limit,
    select: {
      id: true, name: true, slug: true, description: true, logoUrl: true, coverUrl: true,
      area: true, city: true, cuisineTags: true, avgPrepMinutes: true, minOrderAmount: true,
      ratingAvg: true, ratingCount: true, isAcceptingOrders: true,
    },
  });
  return restaurants.map((r) => ({ ...r, ratingAvg: Number(r.ratingAvg) }));
}

module.exports = { listCategories, listRestaurants };
