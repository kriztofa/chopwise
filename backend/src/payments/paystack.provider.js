const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const BASE = 'https://api.paystack.co';

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new ApiError(502, 'We couldn’t reach the payment provider. Please try again.', { code: 'PAYMENT_PROVIDER_UNAVAILABLE' });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status !== true) {
    const err = new ApiError(502, json.message || 'The payment provider returned an error.', { code: 'PAYMENT_PROVIDER_ERROR' });
    err.providerStatus = res.status;
    throw err;
  }
  return json.data;
}

const CHANNELS = { CARD: ['card'], BANK_TRANSFER: ['bank_transfer'], USSD: ['ussd'] };

/** Paystack: https://paystack.com/docs/api/transaction/ */
module.exports = {
  name: 'PAYSTACK',

  async initialize({ reference, amount, email, method, callbackUrl, metadata }) {
    const d = await call('POST', '/transaction/initialize', {
      reference, amount, email, currency: 'NGN', callback_url: callbackUrl, channels: CHANNELS[method], metadata,
    });
    return { authorizationUrl: d.authorization_url, accessCode: d.access_code };
  },

  /** Normalised result. Paystack's own verify endpoint is the source of truth. */
  async verify(reference) {
    const d = await call('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
    return {
      status: d.status, // success | failed | abandoned | ongoing | pending | reversed ...
      amount: d.amount, currency: d.currency, reference: d.reference,
      providerTxnId: String(d.id), channel: d.channel, gatewayResponse: d.gateway_response,
      paidAt: d.paid_at ? new Date(d.paid_at) : null,
      // Keep only non-sensitive fields: no authorization code, card bin/last4 or customer object.
      raw: { id: d.id, status: d.status, amount: d.amount, currency: d.currency, channel: d.channel, gateway_response: d.gateway_response, paid_at: d.paid_at, fees: d.fees },
    };
  },

  async refund({ reference, amount, refundReference }) {
    const d = await call('POST', '/refund', { transaction: reference, amount, reference: refundReference });
    return { status: d.status }; // pending | processing | processed | failed | needs-attention
  },

  /** x-paystack-signature is HMAC-SHA512 of the raw body with the secret key. */
  verifySignature(rawBody, signature) {
    if (!rawBody || typeof signature !== 'string') return false;
    const expected = crypto.createHmac('sha512', env.PAYSTACK_SECRET_KEY).update(rawBody).digest('hex');
    const a = Buffer.from(expected); const b = Buffer.from(signature);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },
};
