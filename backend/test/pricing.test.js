const test = require('node:test');
const assert = require('node:assert/strict');
const { quote, deliveryFee } = require('../src/services/pricing.service');

const cfg = {
  baseDeliveryFee: 80000, includedKm: 2, perKmFee: 15000, minDeliveryFee: 80000, maxDeliveryFee: 350000,
  maxDeliveryKm: 15, serviceFeeBps: 500, serviceFeeCap: 80000, commissionBps: 1500, riderShareBps: 8000,
};
const restaurant = { latitude: 6.4474, longitude: 3.4723, commissionBps: null };

test('delivery fee: base within included km, then per km, then capped', () => {
  assert.equal(deliveryFee(cfg, 1.5), 80000);
  assert.equal(deliveryFee(cfg, 4.2), 80000 + 3 * 15000);
  assert.equal(deliveryFee(cfg, 40), 350000);
});

test('quote totals add up and money stays in integer kobo', () => {
  const q = quote({ items: [{ unitPrice: 450000, quantity: 2 }, { unitPrice: 80000, quantity: 1 }], cfg, restaurant, dropoff: { latitude: 6.4421, longitude: 3.4776 } });
  assert.equal(q.subtotal, 980000);
  assert.equal(q.serviceFee, 49000);
  assert.equal(q.total, q.subtotal + q.deliveryFee + q.serviceFee - q.discount);
  assert.equal(q.vendorEarning + q.commissionAmount, q.subtotal);
  for (const v of [q.total, q.deliveryFee, q.serviceFee, q.commissionAmount, q.riderEarning]) assert.ok(Number.isInteger(v));
});

test('promotions: percentage cap, fixed, free delivery, minimum order', () => {
  const base = { items: [{ unitPrice: 5000000, quantity: 1 }], cfg, restaurant, dropoff: { latitude: 6.4421, longitude: 3.4776 } };
  assert.equal(quote({ ...base, promotion: { discountType: 'PERCENTAGE', value: 1000, maxDiscount: 200000, minOrderAmount: 0 } }).discount, 200000);
  assert.equal(quote({ ...base, promotion: { discountType: 'FIXED', value: 50000, minOrderAmount: 0 } }).discount, 50000);
  const fd = quote({ ...base, promotion: { discountType: 'FREE_DELIVERY', value: 0, minOrderAmount: 0 } });
  assert.equal(fd.discount, fd.deliveryFee);
  assert.equal(quote({ ...base, promotion: { discountType: 'FIXED', value: 50000, minOrderAmount: 99999999 } }).discount, 0);
});
