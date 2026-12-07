const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { isOpenNow } = require('../utils/hours');
const { transition } = require('./orderFlow.service');

const num = (d) => (d == null ? d : Number(d));

// ---------------------------------------------------------------- restaurant
async function getRestaurant(restaurantId) {
  const r = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: { openingHours: { orderBy: { dayOfWeek: 'asc' } } },
  });
  return {
    ...r,
    latitude: num(r.latitude), longitude: num(r.longitude), ratingAvg: num(r.ratingAvg),
    isOpenNow: isOpenNow(r.openingHours),
  };
}

async function updateRestaurant(restaurantId, data) {
  await prisma.restaurant.update({ where: { id: restaurantId }, data });
  return getRestaurant(restaurantId);
}

async function setHours(restaurantId, hours) {
  await prisma.$transaction(hours.map((h) => prisma.openingHour.upsert({
    where: { restaurantId_dayOfWeek: { restaurantId, dayOfWeek: h.dayOfWeek } },
    update: { opensAt: h.opensAt, closesAt: h.closesAt, isClosed: h.isClosed },
    create: { restaurantId, ...h },
  })));
  return getRestaurant(restaurantId);
}

// ---------------------------------------------------------------- menu
const listSections = (restaurantId) => prisma.menuSection.findMany({
  where: { restaurantId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  include: { _count: { select: { products: { where: { deletedAt: null } } } } },
});

async function createSection(restaurantId, { name }) {
  const max = await prisma.menuSection.aggregate({ where: { restaurantId }, _max: { sortOrder: true } });
  return prisma.menuSection.create({ data: { restaurantId, name, sortOrder: (max._max.sortOrder ?? -1) + 1 } });
}

async function ownSection(restaurantId, id) {
  const s = await prisma.menuSection.findFirst({ where: { id, restaurantId } });
  if (!s) throw ApiError.notFound('Menu section not found');
  return s;
}

async function updateSection(restaurantId, id, data) {
  await ownSection(restaurantId, id);
  return prisma.menuSection.update({ where: { id }, data });
}

/** Deleting a section keeps its dishes; they move to "More". */
async function deleteSection(restaurantId, id) {
  await ownSection(restaurantId, id);
  await prisma.menuSection.delete({ where: { id } });
}

async function reorderSections(restaurantId, ids) {
  const sections = await prisma.menuSection.findMany({ where: { restaurantId }, select: { id: true } });
  const own = new Set(sections.map((s) => s.id));
  if (ids.length !== own.size || !ids.every((id) => own.has(id))) throw ApiError.badRequest('Send every section id exactly once');
  await prisma.$transaction(ids.map((id, i) => prisma.menuSection.update({ where: { id }, data: { sortOrder: i } })));
  return listSections(restaurantId);
}

const productSelect = {
  id: true, name: true, description: true, price: true, imageUrl: true, isAvailable: true, menuSectionId: true, categoryId: true, createdAt: true, updatedAt: true,
  category: { select: { name: true } }, menuSection: { select: { name: true } },
};

const listProducts = (restaurantId, { q, sectionId }) => prisma.product.findMany({
  where: {
    restaurantId, deletedAt: null,
    ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    ...(sectionId ? { menuSectionId: sectionId === 'none' ? null : sectionId } : {}),
  },
  orderBy: [{ menuSection: { sortOrder: 'asc' } }, { name: 'asc' }],
  select: productSelect,
});

async function assertRefs(restaurantId, { menuSectionId, categoryId }) {
  if (menuSectionId) await ownSection(restaurantId, menuSectionId);
  if (categoryId && !(await prisma.category.findFirst({ where: { id: categoryId, isActive: true } }))) throw ApiError.badRequest('Unknown category');
}

async function createProduct(restaurantId, data) {
  await assertRefs(restaurantId, data);
  return prisma.product.create({ data: { ...data, restaurantId }, select: productSelect });
}

async function ownProduct(restaurantId, id) {
  const p = await prisma.product.findFirst({ where: { id, restaurantId, deletedAt: null } });
  if (!p) throw ApiError.notFound('Menu item not found');
  return p;
}

async function updateProduct(restaurantId, id, data) {
  await ownProduct(restaurantId, id);
  await assertRefs(restaurantId, data);
  return prisma.product.update({ where: { id }, data, select: productSelect });
}

/** Soft delete: past orders keep their link; carts drop the item. */
async function deleteProduct(restaurantId, id) {
  await ownProduct(restaurantId, id);
  await prisma.$transaction([
    prisma.product.update({ where: { id }, data: { deletedAt: new Date(), isAvailable: false } }),
    prisma.cartItem.deleteMany({ where: { productId: id } }),
  ]);
}

// ---------------------------------------------------------------- orders
const QUEUES = {
  incoming: ['PAID'],
  active: ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'],
  history: ['DELIVERED', 'CANCELLED', 'REJECTED'],
};

const vendorOrderInclude = {
  items: { select: { id: true, productName: true, quantity: true, unitPrice: true, lineTotal: true, notes: true } },
  statusHistory: { orderBy: { createdAt: 'asc' }, select: { status: true, createdAt: true, note: true, actorType: true } },
  delivery: { select: { status: true, rider: { select: { vehicleType: true, user: { select: { firstName: true, lastName: true, phone: true } } } } } },
};

// Vendors see what they need to cook and hand over, not the customer's full address or phone.
function presentVendorOrder(o) {
  return {
    id: o.id, code: o.code, status: o.status, paymentStatus: o.paymentStatus, placedAt: o.placedAt, paidAt: o.paidAt,
    acceptedAt: o.acceptedAt, readyAt: o.readyAt, pickedUpAt: o.pickedUpAt, deliveredAt: o.deliveredAt, cancelledAt: o.cancelledAt,
    cancelReason: o.cancelReason, cancelledBy: o.cancelledBy, specialInstructions: o.specialInstructions,
    customerFirstName: o.deliveryContactName.split(' ')[0],
    subtotal: o.subtotal, commissionAmount: o.commissionAmount, vendorEarning: o.vendorEarning,
    items: o.items, statusHistory: o.statusHistory,
    rider: o.delivery?.rider ? { name: `${o.delivery.rider.user.firstName} ${o.delivery.rider.user.lastName[0]}.`, phone: o.delivery.rider.user.phone, vehicleType: o.delivery.rider.vehicleType } : null,
    deliveryStatus: o.delivery?.status ?? null,
  };
}

async function listOrders(restaurantId, { queue, page, limit }) {
  const where = { restaurantId, status: { in: QUEUES[queue] } };
  const [rows, total, counts] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { placedAt: queue === 'history' ? 'desc' : 'asc' }, skip: (page - 1) * limit, take: limit, include: vendorOrderInclude }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ['status'], where: { restaurantId, status: { in: [...QUEUES.incoming, ...QUEUES.active] } }, _count: true }),
  ]);
  const countOf = (statuses) => counts.filter((c) => statuses.includes(c.status)).reduce((s, c) => s + c._count, 0);
  return {
    data: rows.map(presentVendorOrder),
    meta: { total, page, limit, pages: Math.ceil(total / limit), counts: { incoming: countOf(QUEUES.incoming), active: countOf(QUEUES.active) } },
  };
}

async function getOrder(restaurantId, id) {
  const o = await prisma.order.findFirst({ where: { id, restaurantId }, include: vendorOrderInclude });
  if (!o) throw ApiError.notFound('Order not found');
  return presentVendorOrder(o);
}

async function act(restaurantId, user, id, action, { reason } = {}) {
  const o = await prisma.order.findFirst({ where: { id, restaurantId }, select: { id: true } });
  if (!o) throw ApiError.notFound('Order not found');
  const actor = { type: 'VENDOR', userId: user.id };
  const map = {
    accept: ['ACCEPTED', { expectFrom: ['PAID'], note: 'Accepted by restaurant' }],
    reject: ['REJECTED', { expectFrom: ['PAID'], note: reason, data: { cancelReason: reason, cancelledBy: 'VENDOR' } }],
    preparing: ['PREPARING', { expectFrom: ['ACCEPTED'] }],
    ready: ['READY_FOR_PICKUP', { expectFrom: ['PREPARING', 'ACCEPTED'] }],
  };
  const [to, opts] = map[action];
  // "Ready" straight from ACCEPTED is allowed for quick items: record PREPARING first.
  if (action === 'ready') {
    const cur = await prisma.order.findUnique({ where: { id }, select: { status: true } });
    if (cur.status === 'ACCEPTED') await transition(id, 'PREPARING', actor, { expectFrom: ['ACCEPTED'] });
    await transition(id, to, actor, { expectFrom: ['PREPARING'] });
  } else {
    await transition(id, to, actor, opts);
  }
  return getOrder(restaurantId, id);
}

// ---------------------------------------------------------------- reports
const DAY = 86400000;
const lagosDate = (d) => new Date(new Date(d).getTime() + 3600000).toISOString().slice(0, 10); // UTC+1

/**
 * Sales report from real orders. "Sales" counts delivered orders (money the
 * vendor has earned); cancelled/rejected are reported separately.
 */
async function report(restaurantId, { days }) {
  const since = new Date(Date.now() - days * DAY);
  const yearAgo = new Date(Date.now() - 365 * DAY);
  const [delivered, lost, topItems, monthlyRaw, active] = await Promise.all([
    prisma.order.findMany({ where: { restaurantId, status: 'DELIVERED', deliveredAt: { gte: since } }, select: { subtotal: true, commissionAmount: true, vendorEarning: true, deliveredAt: true } }),
    prisma.order.count({ where: { restaurantId, status: { in: ['CANCELLED', 'REJECTED'] }, placedAt: { gte: since } } }),
    prisma.orderItem.groupBy({
      by: ['productName'], where: { order: { restaurantId, status: 'DELIVERED', deliveredAt: { gte: since } } },
      _sum: { quantity: true, lineTotal: true }, orderBy: { _sum: { lineTotal: 'desc' } }, take: 5,
    }),
    prisma.$queryRaw`
      SELECT to_char(date_trunc('month', delivered_at + interval '1 hour'), 'YYYY-MM') AS month,
             COUNT(*)::int AS orders, COALESCE(SUM(subtotal),0)::bigint AS sales, COALESCE(SUM(vendor_earning),0)::bigint AS earnings
      FROM orders WHERE restaurant_id = ${restaurantId}::uuid AND status = 'DELIVERED' AND delivered_at >= ${yearAgo}
      GROUP BY 1 ORDER BY 1`,
    prisma.order.count({ where: { restaurantId, status: { in: [...QUEUES.incoming, ...QUEUES.active] } } }),
  ]);

  const byDay = new Map();
  for (let i = days - 1; i >= 0; i--) byDay.set(lagosDate(Date.now() - i * DAY), { date: lagosDate(Date.now() - i * DAY), orders: 0, sales: 0, earnings: 0 });
  for (const o of delivered) {
    const d = byDay.get(lagosDate(o.deliveredAt));
    if (d) { d.orders += 1; d.sales += o.subtotal; d.earnings += o.vendorEarning; }
  }
  const sum = (k) => delivered.reduce((s, o) => s + o[k], 0);
  const todayKey = lagosDate(Date.now());
  const today = byDay.get(todayKey) ?? { orders: 0, sales: 0, earnings: 0 };
  return {
    range: { days, since },
    totals: {
      orders: delivered.length, sales: sum('subtotal'), commission: sum('commissionAmount'), earnings: sum('vendorEarning'),
      averageOrder: delivered.length ? Math.round(sum('subtotal') / delivered.length) : 0, cancelledOrRejected: lost,
    },
    today: { orders: today.orders, sales: today.sales, earnings: today.earnings },
    activeOrders: active,
    daily: [...byDay.values()],
    monthly: monthlyRaw.map((m) => ({ month: m.month, orders: m.orders, sales: Number(m.sales), earnings: Number(m.earnings) })),
    topItems: topItems.map((t) => ({ name: t.productName, quantity: t._sum.quantity, sales: t._sum.lineTotal })),
  };
}

module.exports = {
  getRestaurant, updateRestaurant, setHours,
  listSections, createSection, updateSection, deleteSection, reorderSections,
  listProducts, createProduct, updateProduct, deleteProduct,
  listOrders, getOrder, act, report,
};
