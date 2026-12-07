const prisma = require('../lib/prisma');
const env = require('../config/env');

/**
 * Development payment gateway (PAYMENT_MODE=test). It behaves like a gateway:
 * initialize() opens a charge and returns a checkout URL, the customer decides
 * the outcome on the clearly labelled test checkout page, and verify() reports
 * what the "gateway" recorded. Payments are still only marked paid by our
 * server after verify(), the same path Paystack uses.
 */
module.exports = {
  name: 'TEST',

  async initialize({ reference, amount }) {
    await prisma.testGatewayCharge.create({ data: { reference, amount } });
    const origin = env.clientOrigins[0] ?? 'http://localhost:5173';
    return { authorizationUrl: `${origin}/pay/test/${encodeURIComponent(reference)}` };
  },

  async verify(reference) {
    const c = await prisma.testGatewayCharge.findUnique({ where: { reference } });
    if (!c) return { status: 'not_found', reference };
    return {
      status: c.refunded >= c.amount && c.status === 'success' ? 'reversed' : c.status,
      amount: c.amount, currency: 'NGN', reference, providerTxnId: `test_${c.reference}`,
      channel: c.channel, gatewayResponse: c.status === 'success' ? 'Approved (test mode)' : c.status === 'failed' ? 'Declined (test mode)' : null,
      paidAt: c.paidAt, raw: { mode: 'test', status: c.status, amount: c.amount, channel: c.channel },
    };
  },

  async refund({ reference, amount }) {
    const c = await prisma.testGatewayCharge.findUnique({ where: { reference } });
    if (!c || c.status !== 'success' || c.refunded + amount > c.amount) return { status: 'failed' };
    await prisma.testGatewayCharge.update({ where: { reference }, data: { refunded: { increment: amount } } });
    return { status: 'processed' };
  },

  verifySignature() { return false; }, // the test gateway never sends webhooks over HTTP

  /** Used only by the test checkout page. */
  async complete(reference, outcome, channel) {
    const status = { success: 'success', failed: 'failed', abandoned: 'abandoned' }[outcome];
    return prisma.testGatewayCharge.updateMany({
      where: { reference, status: 'pending' },
      data: { status, channel, paidAt: status === 'success' ? new Date() : null },
    });
  },
};
