// Single source of truth for order money math. Used by checkout (Phase 3/7),
// the seed script and tests, so totals are always computed the same way.
const { applyBps } = require('../utils/money');
const { haversineKm } = require('../utils/geo');

const roundTo = (kobo, step) => Math.round(kobo / step) * step;

function deliveryFee(cfg, distanceKm) {
  const extraKm = Math.max(0, distanceKm - Number(cfg.includedKm));
  const raw = cfg.baseDeliveryFee + Math.ceil(extraKm) * cfg.perKmFee;
  const clamped = Math.min(cfg.maxDeliveryFee, Math.max(cfg.minDeliveryFee, raw));
  return roundTo(clamped, 1000); // nearest ₦10
}

function serviceFee(cfg, subtotal) {
  return Math.min(cfg.serviceFeeCap, applyBps(subtotal, cfg.serviceFeeBps));
}

/**
 * Discount for a promotion against a priced basket. Returns 0 when not applicable;
 * eligibility (dates, usage limits, per-user limits) is checked by the promotion service.
 */
function promotionDiscount(promo, { subtotal, deliveryFee: fee }) {
  if (!promo || subtotal < promo.minOrderAmount) return 0;
  if (promo.discountType === 'FREE_DELIVERY') return fee;
  if (promo.discountType === 'FIXED') return Math.min(promo.value, subtotal);
  const pct = applyBps(subtotal, promo.value);
  return promo.maxDiscount ? Math.min(pct, promo.maxDiscount) : pct;
}

/**
 * @param {object} p
 * @param {Array<{unitPrice:number, quantity:number}>} p.items
 * @param {object} p.cfg FeeConfig row
 * @param {object} p.restaurant { latitude, longitude, commissionBps }
 * @param {object} p.dropoff { latitude, longitude }
 * @param {object} [p.promotion]
 */
function quote({ items, cfg, restaurant, dropoff, promotion }) {
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const distanceKm = Math.round(haversineKm(restaurant.latitude, restaurant.longitude, dropoff.latitude, dropoff.longitude) * 100) / 100;
  const outOfRange = distanceKm > Number(cfg.maxDeliveryKm);
  const dFee = deliveryFee(cfg, distanceKm);
  const sFee = serviceFee(cfg, subtotal);
  const discount = promotionDiscount(promotion, { subtotal, deliveryFee: dFee });
  const total = subtotal + dFee + sFee - discount;
  const commissionAmount = applyBps(subtotal, restaurant.commissionBps ?? cfg.commissionBps);
  const vendorEarning = subtotal - commissionAmount;
  const riderEarning = applyBps(dFee, cfg.riderShareBps);
  return { subtotal, distanceKm, outOfRange, deliveryFee: dFee, serviceFee: sFee, discount, total, commissionAmount, vendorEarning, riderEarning };
}

module.exports = { quote, deliveryFee, serviceFee, promotionDiscount };
