const payments = require('../services/payment.service');
const { isTestMode } = require('../payments');
const customer = (req) => ({ id: req.user.customer.id, userId: req.user.id });

exports.config = (_req, res) => res.json({ data: { mode: isTestMode ? 'test' : 'paystack' } });
exports.initialize = async (req, res) => res.status(201).json({ data: await payments.initialize(customer(req), req.body.orderId) });
exports.verify = async (req, res) => res.json({ data: await payments.verifyForCustomer(customer(req), req.params.reference) });
exports.testCharge = async (req, res) => res.json({ data: await payments.testCharge(customer(req), req.params.reference) });
exports.testComplete = async (req, res) => res.json({ data: await payments.testComplete(customer(req), req.params.reference, req.body.outcome) });

/** Paystack webhook: acknowledge fast; bad signatures get 401 and change nothing. */
exports.paystackWebhook = async (req, res) => {
  await payments.handlePaystackWebhook(req.rawBody, req.get('x-paystack-signature'), req.body);
  res.sendStatus(200);
};
