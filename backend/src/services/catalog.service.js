const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { isOpenNow, nextOpening } = require('../utils/hours');

const num = (d) => (d == null ? d : Number(d));
const liveProduct = { deletedAt: null };

async function listCategories() {
  return prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, slug: true, imageUrl: true },
  });
}

const cardSelect = {
  id: true, name: true, slug: true, description: true, logoUrl: true, coverUrl: true, area: true, city: true,
  latitude: true, longitude: true, cuisineTags: true, avgPrepMinutes: true, minOrderAmount: true,
  ratingAvg: true, ratingCount: true, isAcceptingOrders: true,
  openingHours: { select: { dayOfWeek: true, opensAt: true, closesAt: true, isClosed: true } },
};

function toCard(r, priceStats) {
  const open = isOpenNow(r.openingHours);
  const { openingHours, latitude, longitude, ...rest } = r;
  return {
    ...rest,
    latitude: num(latitude), longitude: num(longitude), ratingAvg: num(r.ratingAvg),
    isOpenNow: open,
    canOrder: open && r.isAcceptingOrders,
    nextOpening: open ? null : nextOpening(openingHours),
    minPrice: priceStats?.min ?? null,
    maxPrice: priceStats?.max ?? null,
  };
}

/**
 * Restaurant discovery with search and filters.
 * q matches restaurant name, cuisine tags or any live product name.
 */
async function listRestaurants({ q, city, category, minRating, maxPrice, openNow, sort, page, limit }) {
  const and = [{ status: 'APPROVED' }];
  if (city) and.push({ city: { equals: city, mode: 'insensitive' } });
  if (minRating) and.push({ ratingAvg: { gte: minRating } });
  if (q) {
    and.push({
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { cuisineTags: { hasSome: [q, q[0].toUpperCase() + q.slice(1).toLowerCase()] } },
        { description: { contains: q, mode: 'insensitive' } },
        { products: { some: { ...liveProduct, name: { contains: q, mode: 'insensitive' } } } },
      ],
    });
  }
  if (category) and.push({ products: { some: { ...liveProduct, isAvailable: true, category: { slug: category } } } });
  if (maxPrice) and.push({ products: { some: { ...liveProduct, isAvailable: true, price: { lte: maxPrice } } } });

  const orderBy = {
    rating: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
    fastest: [{ avgPrepMinutes: 'asc' }, { ratingAvg: 'desc' }],
    name: [{ name: 'asc' }],
  }[sort] ?? [{ ratingAvg: 'desc' }];

  const rows = await prisma.restaurant.findMany({ where: { AND: and }, orderBy, select: cardSelect });
  const stats = await prisma.product.groupBy({
    by: ['restaurantId'], where: { ...liveProduct, isAvailable: true, restaurantId: { in: rows.map((r) => r.id) } }, _min: { price: true }, _max: { price: true },
  });
  const statMap = new Map(stats.map((s) => [s.restaurantId, { min: s._min.price, max: s._max.price }]));

  let cards = rows.map((r) => toCard(r, statMap.get(r.id)));
  if (openNow) cards = cards.filter((c) => c.isOpenNow);
  // Open restaurants first, keeping the chosen sort within each group.
  cards.sort((a, b) => Number(b.canOrder) - Number(a.canOrder));

  const total = cards.length;
  const data = cards.slice((page - 1) * limit, page * limit);
  return { data, meta: { total, page, limit, pages: Math.ceil(total / limit) } };
}

async function getRestaurant(slug) {
  const r = await prisma.restaurant.findFirst({
    where: { slug, status: 'APPROVED' },
    select: {
      ...cardSelect, phone: true, street: true, state: true,
      menuSections: { orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } },
      products: {
        where: liveProduct,
        orderBy: [{ name: 'asc' }],
        select: { id: true, name: true, description: true, price: true, imageUrl: true, isAvailable: true, menuSectionId: true, category: { select: { name: true, slug: true } } },
      },
      reviews: {
        orderBy: { createdAt: 'desc' }, take: 5,
        select: { id: true, restaurantRating: true, comment: true, createdAt: true, customer: { select: { user: { select: { firstName: true } } } } },
      },
    },
  });
  if (!r) throw ApiError.notFound('Restaurant not found');

  const { menuSections, products, reviews, openingHours, ...rest } = r;
  const sections = menuSections.map((s) => ({ ...s, products: products.filter((p) => p.menuSectionId === s.id) }));
  const loose = products.filter((p) => !p.menuSectionId);
  if (loose.length) sections.push({ id: 'other', name: 'More', products: loose });

  const prices = products.filter((p) => p.isAvailable).map((p) => p.price);
  return {
    ...toCard({ ...rest, openingHours }, { min: prices.length ? Math.min(...prices) : null, max: prices.length ? Math.max(...prices) : null }),
    phone: rest.phone, street: rest.street, state: rest.state,
    openingHours: [...openingHours].sort((a, b) => a.dayOfWeek - b.dayOfWeek),
    menu: sections.filter((s) => s.products.length),
    reviews: reviews.map((rv) => ({ id: rv.id, rating: rv.restaurantRating, comment: rv.comment, createdAt: rv.createdAt, author: rv.customer.user.firstName })),
  };
}

/** Dish search across all approved restaurants. */
async function searchProducts({ q, city, category, minPrice, maxPrice, limit }) {
  const products = await prisma.product.findMany({
    where: {
      ...liveProduct,
      isAvailable: true,
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(category ? { category: { slug: category } } : {}),
      ...(minPrice || maxPrice ? { price: { ...(minPrice ? { gte: minPrice } : {}), ...(maxPrice ? { lte: maxPrice } : {}) } } : {}),
      restaurant: { status: 'APPROVED', ...(city ? { city: { equals: city, mode: 'insensitive' } } : {}) },
    },
    orderBy: [{ restaurant: { ratingAvg: 'desc' } }, { price: 'asc' }],
    take: limit,
    select: {
      id: true, name: true, description: true, price: true, imageUrl: true,
      restaurant: { select: { id: true, name: true, slug: true, area: true, isAcceptingOrders: true, openingHours: { select: { dayOfWeek: true, opensAt: true, closesAt: true, isClosed: true } } } },
    },
  });
  return products.map(({ restaurant: { openingHours, ...r }, ...p }) => ({ ...p, restaurant: { ...r, isOpenNow: isOpenNow(openingHours) } }));
}

module.exports = { listCategories, listRestaurants, getRestaurant, searchProducts };
