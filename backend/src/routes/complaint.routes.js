const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { emit } = require('../services/realtime');

const body = z.object({
  orderId: z.string().uuid().optional(),
  subject: z.string().trim().min(3, 'Add a short subject').max(160),
  description: z.string().trim().min(10, 'Tell us a little more (10+ characters)').max(4000),
});

router.use(requireAuth);

/** Anyone can report a problem; an order reference must be one they were part of. */
router.post('/', validate({ body }), async (req, res) => {
  const u = req.user;
  if (req.body.orderId) {
    const o = await prisma.order.findUnique({ where: { id: req.body.orderId }, select: { customer: { select: { userId: true } }, restaurantId: true, delivery: { select: { rider: { select: { userId: true } } } } } });
    const mine = o && (o.customer.userId === u.id || (u.restaurant && o.restaurantId === u.restaurant.id) || o.delivery?.rider?.userId === u.id);
    if (!mine) throw ApiError.notFound('Order not found');
  }
  const open = await prisma.complaint.count({ where: { raisedById: u.id, status: { in: ['OPEN', 'IN_REVIEW'] } } });
  if (open >= 5) throw ApiError.conflict('You have 5 open reports. We’ll get back to you on those first.');
  const c = await prisma.complaint.create({ data: { ...req.body, raisedById: u.id } });
  emit('admin', 'complaint:new', { id: c.id });
  res.status(201).json({ data: c });
});

router.get('/mine', async (req, res) => {
  res.json({ data: await prisma.complaint.findMany({ where: { raisedById: req.user.id }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, subject: true, status: true, resolution: true, createdAt: true, resolvedAt: true, order: { select: { id: true, code: true } } } }) });
});
module.exports = router;
