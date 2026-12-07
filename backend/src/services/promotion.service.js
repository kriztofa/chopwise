const prisma = require('../lib/prisma');

/**
 * Check a promo code for a customer and basket. Never throws for business
 * rules: returns { promotion } or { error } so the quote can show why.
 * `db` may be a transaction client.
 */
async function checkPromotion({ code, customerId, restaurantId, subtotal }, db = prisma) {
  const promotion = await db.promotion.findUnique({ where: { code: code.trim().toUpperCase() } });
  const now = new Date();
  if (!promotion || !promotion.isActive) return { error: 'This promo code is not valid' };
  if (promotion.startsAt > now) return { error: 'This promo code is not active yet' };
  if (promotion.endsAt < now) return { error: 'This promo code has expired' };
  if (promotion.restaurantId && promotion.restaurantId !== restaurantId) return { error: 'This code isn’t valid for this restaurant' };
  if (promotion.usageLimit != null && promotion.usedCount >= promotion.usageLimit) return { error: 'This promo code has been fully redeemed' };
  if (subtotal < promotion.minOrderAmount) {
    return { error: `Add ₦${((promotion.minOrderAmount - subtotal) / 100).toLocaleString('en-NG')} more to use this code`, promotion: null };
  }
  const used = await db.promotionRedemption.count({ where: { promotionId: promotion.id, customerId } });
  if (used >= promotion.perUserLimit) return { error: 'You’ve already used this promo code' };
  return { promotion };
}

/**
 * Reserve one use inside the checkout transaction. The conditional update makes
 * the global usage limit safe under concurrent checkouts.
 */
async function redeem(tx, { promotion, customerId, orderId, amount }) {
  if (promotion.usageLimit != null) {
    const n = await tx.$executeRaw`UPDATE promotions SET used_count = used_count + 1 WHERE id = ${promotion.id}::uuid AND used_count < usage_limit`;
    if (n === 0) return false;
  } else {
    await tx.promotion.update({ where: { id: promotion.id }, data: { usedCount: { increment: 1 } } });
  }
  await tx.promotionRedemption.create({ data: { promotionId: promotion.id, customerId, orderId, amount } });
  return true;
}

/** Give the use back when an order is cancelled or its payment fails. */
async function release(tx, orderId) {
  const r = await tx.promotionRedemption.findUnique({ where: { orderId } });
  if (!r) return;
  await tx.promotionRedemption.delete({ where: { orderId } });
  await tx.promotion.update({ where: { id: r.promotionId }, data: { usedCount: { decrement: 1 } } });
}

module.exports = { checkPromotion, redeem, release };
