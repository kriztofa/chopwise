const prisma = require('../lib/prisma');
const { provider } = require('../payments');
const { notify } = require('./notification.service');

const refundRef = (id) => `CWR${id.replace(/-/g, '')}`.toUpperCase();

/** Mark a refund as done: ledger entry, payment and order status, customer notice. */
async function markProcessed(refundId) {
  const done = await prisma.$transaction(async (tx) => {
    const n = await tx.refund.updateMany({ where: { id: refundId, status: { not: 'PROCESSED' } }, data: { status: 'PROCESSED', processedAt: new Date() } });
    if (!n.count) return null;
    const refund = await tx.refund.findUnique({ where: { id: refundId }, include: { payment: { include: { order: { select: { id: true, code: true, customer: { select: { userId: true } } } } } } } });
    const { payment } = refund;
    await tx.transaction.create({
      data: { type: 'CUSTOMER_REFUND', direction: 'DEBIT', amount: refund.amount, orderId: payment.orderId, paymentId: payment.id, description: `Refund for ${payment.order.code}` },
    });
    const refunded = await tx.refund.aggregate({ where: { paymentId: payment.id, status: 'PROCESSED' }, _sum: { amount: true } });
    const status = (refunded._sum.amount ?? 0) >= payment.amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    await tx.payment.update({ where: { id: payment.id }, data: { status } });
    await tx.order.update({ where: { id: payment.orderId }, data: { paymentStatus: status } });
    return refund;
  });
  if (done) {
    await notify(done.payment.order.customer.userId, {
      type: 'PAYMENT', title: `Refund sent · ${done.payment.order.code}`,
      body: `₦${(done.amount / 100).toLocaleString('en-NG')} is on its way back to your payment method. Banks can take a few working days to show it.`,
      data: { orderId: done.payment.orderId, code: done.payment.order.code },
    });
  }
  return done;
}

/**
 * Send a refund to the payment provider. Safe to call twice: only a PENDING
 * (or previously FAILED) refund is picked up.
 */
async function process(refundId) {
  const refund = await prisma.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!refund || !['PENDING', 'FAILED'].includes(refund.status)) return refund;
  if (refund.payment.status !== 'SUCCESS' && refund.payment.status !== 'PARTIALLY_REFUNDED') return refund; // nothing captured to refund
  // A payment taken by another provider (e.g. TEST seed data while running Paystack) is left for an admin.
  if (refund.payment.provider !== provider.name) return refund;

  const claimed = await prisma.refund.updateMany({ where: { id: refundId, status: { in: ['PENDING', 'FAILED'] } }, data: { status: 'PROCESSING', providerRefund: refundRef(refundId) } });
  if (!claimed.count) return refund;
  try {
    const r = await provider.refund({ reference: refund.payment.reference, amount: refund.amount, refundReference: refundRef(refundId) });
    if (r.status === 'processed') await markProcessed(refundId);
    else if (r.status === 'failed') await prisma.refund.update({ where: { id: refundId }, data: { status: 'FAILED' } });
    // pending / processing / needs-attention: Paystack's refund webhook finishes it.
  } catch (e) {
    console.error('[refunds]', refundId, e.message);
    await prisma.refund.update({ where: { id: refundId }, data: { status: 'FAILED' } });
  }
  return prisma.refund.findUnique({ where: { id: refundId } });
}

/** Process every outstanding refund for an order (after cancel or reject). */
async function processForOrder(orderId) {
  const pending = await prisma.refund.findMany({ where: { status: 'PENDING', payment: { orderId } }, select: { id: true } });
  for (const r of pending) await process(r.id);
}

/** Paystack refund.* webhook events. */
async function applyProviderStatus({ transactionReference, refundReference, status }) {
  const refund = await prisma.refund.findFirst({
    where: {
      status: { in: ['PROCESSING', 'PENDING'] },
      OR: [
        ...(refundReference ? [{ providerRefund: String(refundReference).toUpperCase() }] : []),
        ...(transactionReference ? [{ payment: { reference: transactionReference } }] : []),
      ],
    },
    orderBy: { createdAt: 'asc' },
  });
  if (!refund) return null;
  if (status === 'processed') return markProcessed(refund.id);
  if (status === 'failed') return prisma.refund.update({ where: { id: refund.id }, data: { status: 'FAILED' } });
  return refund;
}

module.exports = { process, processForOrder, applyProviderStatus, markProcessed };
