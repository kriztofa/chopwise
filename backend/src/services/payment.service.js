const crypto = require('crypto');
const prisma = require('../lib/prisma');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { provider, isTestMode } = require('../payments');
const { transition } = require('./orderFlow.service');
const refunds = require('./refund.service');

const PAYABLE = ['PENDING_PAYMENT', 'PAYMENT_FAILED'];
const REUSE_MINUTES = 20; // reuse an open checkout link instead of opening a new charge on every click
const STALE_MINUTES = 30; // unpaid orders are cancelled after this

const newReference = (code) => `PAY-${code}-${crypto.randomBytes(5).toString("hex")}`.toUpperCase();

async function ownedOrder(customerId, orderId) {
  const order = await prisma.order.findFirst({ where: { id: orderId, customerId }, include: { customer: { select: { user: { select: { email: true } } } } } });
  if (!order) throw ApiError.notFound('Order not found');
  return order;
}

/**
 * Start (or resume) payment for an order. Amount always comes from the order
 * row, never from the client.
 */
async function initialize(customer, orderId) {
  const order = await ownedOrder(customer.id, orderId);
  if (!PAYABLE.includes(order.status)) {
    throw ApiError.conflict(order.status === 'CANCELLED' ? 'This order was cancelled. Place a new order.' : 'This order has already been paid.');
  }
  const open = await prisma.payment.findFirst({
    where: { orderId, status: 'PENDING', provider: provider.name, amount: order.total, authorizationUrl: { not: null }, createdAt: { gte: new Date(Date.now() - REUSE_MINUTES * 60_000) } },
    orderBy: { createdAt: 'desc' },
  });
  if (open) return { reference: open.reference, authorizationUrl: open.authorizationUrl, testMode: isTestMode };

  const reference = newReference(order.code);
  const payment = await prisma.payment.create({
    data: { orderId, reference, provider: provider.name, method: order.paymentMethod, amount: order.total },
  });
  try {
    const init = await provider.initialize({
      reference, amount: order.total, email: order.customer.user.email, method: order.paymentMethod,
      callbackUrl: env.PAYSTACK_CALLBACK_URL, metadata: { orderId, orderCode: order.code },
    });
    await prisma.payment.update({ where: { id: payment.id }, data: { authorizationUrl: init.authorizationUrl } });
    return { reference, authorizationUrl: init.authorizationUrl, testMode: isTestMode };
  } catch (e) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', gatewayResponse: String(e.message).slice(0, 250) } });
    throw e;
  }
}

/**
 * Apply a provider verification result to our records. Idempotent: the
 * webhook, the callback page and the sweeper can all call it for the same
 * payment, and only the first successful one changes anything.
 */
async function applyVerification(payment, result) {
  if (payment.status === 'SUCCESS' || payment.status === 'REFUNDED' || payment.status === 'PARTIALLY_REFUNDED') return 'already_applied';

  if (result.status === 'success') {
    // Never trust a success that doesn't match what we asked for.
    if (result.amount !== payment.amount || result.currency !== 'NGN' || result.reference !== payment.reference) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', gatewayResponse: 'Amount or currency mismatch: held for review', rawVerification: result.raw, verifiedAt: new Date() },
      });
      console.error(`[payments] mismatch on ${payment.reference}: expected ${payment.amount} NGN, got ${result.amount} ${result.currency}`);
      return 'mismatch';
    }
    const paymentData = {
      status: 'SUCCESS', providerTxnId: result.providerTxnId, channel: result.channel, gatewayResponse: result.gatewayResponse,
      rawVerification: result.raw, paidAt: result.paidAt ?? new Date(), verifiedAt: new Date(),
    };
    const markPaid = async (tx) => {
      const n = await tx.payment.updateMany({ where: { id: payment.id, status: { in: ['PENDING', 'FAILED', 'ABANDONED'] } }, data: paymentData });
      if (n.count === 0) throw Object.assign(new Error('already applied'), { alreadyApplied: true });
      await tx.transaction.create({
        data: { type: 'CUSTOMER_PAYMENT', direction: 'CREDIT', amount: payment.amount, orderId: payment.orderId, paymentId: payment.id, description: `Payment ${payment.reference}` },
      });
    };

    const order = await prisma.order.findUnique({ where: { id: payment.orderId }, select: { status: true } });
    try {
      if (PAYABLE.includes(order.status)) {
        await transition(payment.orderId, 'PAID', { type: 'SYSTEM' }, {
          expectFrom: PAYABLE, note: `Payment verified (${payment.provider.toLowerCase()})`, data: { paymentStatus: 'SUCCESS' }, effects: markPaid,
        });
        return 'paid';
      }
      // Money arrived for an order that is no longer payable (cancelled meanwhile, or a second payment):
      // record it and give it straight back.
      let refund;
      await prisma.$transaction(async (tx) => {
        await markPaid(tx);
        refund = await tx.refund.create({ data: { paymentId: payment.id, amount: payment.amount, reason: order.status === 'CANCELLED' ? 'Paid after the order was cancelled' : 'Duplicate payment' } });
      });
      await refunds.process(refund.id);
      return 'refunded';
    } catch (e) {
      if (e.alreadyApplied) return 'already_applied';
      if (e.status === 409) return 'already_applied'; // order moved on concurrently
      throw e;
    }
  }

  if (['failed', 'abandoned', 'reversed'].includes(result.status)) {
    const status = result.status === 'abandoned' ? 'ABANDONED' : 'FAILED';
    const n = await prisma.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status, gatewayResponse: result.gatewayResponse, rawVerification: result.raw, verifiedAt: new Date() },
    });
    if (n.count && status === 'FAILED') {
      const order = await prisma.order.findUnique({ where: { id: payment.orderId }, select: { status: true } });
      if (order.status === 'PENDING_PAYMENT') {
        await transition(payment.orderId, 'PAYMENT_FAILED', { type: 'SYSTEM' }, { expectFrom: ['PENDING_PAYMENT'], data: { paymentStatus: 'FAILED' }, note: result.gatewayResponse || 'Payment declined' }).catch(() => {});
      }
    }
    return status.toLowerCase();
  }
  return 'pending'; // ongoing / pending: nothing to do yet
}

async function verifyAndApply(payment) {
  const result = await provider.verify(payment.reference);
  const outcome = await applyVerification(payment, result);
  return { outcome, result };
}

/** Called by the callback page after the customer returns from checkout. */
async function verifyForCustomer(customer, reference) {
  const payment = await prisma.payment.findUnique({ where: { reference }, include: { order: { select: { customerId: true } } } });
  if (!payment || payment.order.customerId !== customer.id) throw ApiError.notFound('Payment not found');
  if (payment.provider !== provider.name) throw ApiError.conflict('This payment was made in another payment mode.');
  await verifyAndApply(payment);
  const [p, order] = await Promise.all([
    prisma.payment.findUnique({ where: { id: payment.id }, select: { reference: true, status: true, amount: true, gatewayResponse: true, paidAt: true } }),
    prisma.order.findUnique({ where: { id: payment.orderId }, select: { id: true, code: true, status: true, paymentStatus: true, total: true } }),
  ]);
  return { payment: p, order };
}

/**
 * Paystack webhook. The signature proves Paystack sent it; we still re-verify
 * charges through the API before marking anything paid.
 */
async function handlePaystackWebhook(rawBody, signature, body) {
  const paystack = require('../payments').paystack;
  if (env.PAYMENT_MODE !== 'paystack') throw ApiError.notFound('Webhook not enabled');
  if (!paystack.verifySignature(rawBody, signature)) throw ApiError.unauthorized('Invalid signature');
  const { event, data } = body ?? {};
  if (event === 'charge.success' && data?.reference) {
    const payment = await prisma.payment.findUnique({ where: { reference: data.reference } });
    if (payment) await verifyAndApply(payment);
  } else if (event?.startsWith('refund.') && data) {
    await refunds.applyProviderStatus({ transactionReference: data.transaction_reference, refundReference: data.refund_reference, status: data.status });
  }
}

// ---------------------------------------------------------------- test gateway (PAYMENT_MODE=test only)
function assertTestMode() {
  if (!isTestMode) throw ApiError.notFound('Not found');
}

async function testCharge(customer, reference) {
  assertTestMode();
  const payment = await prisma.payment.findUnique({
    where: { reference },
    include: { order: { select: { id: true, code: true, customerId: true, restaurantName: true, total: true } } },
  });
  if (!payment || payment.order.customerId !== customer.id || payment.provider !== 'TEST') throw ApiError.notFound('Payment not found');
  const charge = await prisma.testGatewayCharge.findUnique({ where: { reference } });
  return {
    reference, amount: payment.amount, method: payment.method, status: charge?.status ?? 'pending',
    order: { id: payment.order.id, code: payment.order.code, restaurantName: payment.order.restaurantName },
  };
}

async function testComplete(customer, reference, outcome) {
  const charge = await testCharge(customer, reference);
  if (charge.status !== 'pending') throw ApiError.conflict('This test payment has already been completed.');
  await provider.complete(reference, outcome, charge.method === 'CARD' ? 'card' : 'bank_transfer');
  // A real gateway would now send a webhook; the test gateway runs the same verification directly.
  const payment = await prisma.payment.findUnique({ where: { reference } });
  await verifyAndApply(payment);
  return { reference };
}

// ---------------------------------------------------------------- housekeeping
/**
 * Unpaid orders: re-check open payments with the provider (in case a webhook
 * was missed), then cancel orders still unpaid after STALE_MINUTES.
 */
async function sweepStale() {
  const cutoff = new Date(Date.now() - STALE_MINUTES * 60_000);
  const stale = await prisma.order.findMany({ where: { status: { in: PAYABLE }, placedAt: { lt: cutoff } }, select: { id: true, code: true, customer: { select: { userId: true } } }, take: 100 });
  for (const o of stale) {
    try {
      const pending = await prisma.payment.findMany({ where: { orderId: o.id, status: 'PENDING', provider: provider.name } });
      for (const p of pending) await verifyAndApply(p).catch((e) => console.error('[payments] sweep verify', p.reference, e.message));
      const now = await prisma.order.findUnique({ where: { id: o.id }, select: { status: true } });
      if (PAYABLE.includes(now.status)) {
        await prisma.payment.updateMany({ where: { orderId: o.id, status: 'PENDING' }, data: { status: 'ABANDONED' } });
        await transition(o.id, 'CANCELLED', { type: 'SYSTEM' }, { expectFrom: PAYABLE, note: 'Payment not completed in time', data: { cancelReason: 'Payment wasn’t completed within 30 minutes.', cancelledBy: 'SYSTEM' } });
      }
    } catch (e) {
      if (e.status !== 409) console.error('[payments] sweep', o.code, e.message);
    }
  }
  return stale.length;
}

module.exports = { initialize, applyVerification, verifyForCustomer, handlePaystackWebhook, testCharge, testComplete, sweepStale, STALE_MINUTES };
