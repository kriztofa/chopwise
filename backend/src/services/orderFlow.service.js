const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { canTransition } = require('./orderState');
const promotions = require('./promotion.service');
const { notify } = require('./notification.service');
const { emit } = require('./realtime');

// Timestamp column set when an order enters a status.
const STAMP = {
  PAID: 'paidAt', ACCEPTED: 'acceptedAt', READY_FOR_PICKUP: 'readyAt', PICKED_UP: 'pickedUpAt',
  DELIVERED: 'deliveredAt', CANCELLED: 'cancelledAt', REJECTED: 'cancelledAt',
};

// What the customer is told at each step.
const CUSTOMER_MESSAGES = {
  PAID: ['Payment confirmed', (o) => `${o.restaurantName} has your order and will confirm it shortly.`],
  PAYMENT_FAILED: ['Payment failed', () => 'Your payment didn’t go through. You can try again from your order page.'],
  ACCEPTED: ['Order accepted', (o) => `${o.restaurantName} accepted your order.`],
  PREPARING: ['Your food is being prepared', (o) => `${o.restaurantName} is cooking your order.`],
  READY_FOR_PICKUP: ['Order ready', () => 'Your order is packed and we’re finding a rider.'],
  RIDER_ASSIGNED: ['Rider assigned', () => 'A rider is heading to the restaurant to collect your order.'],
  PICKED_UP: ['Order picked up', () => 'Your rider has collected your order.'],
  OUT_FOR_DELIVERY: ['On the way', () => 'Your rider is on the way. Keep your handover code ready.'],
  DELIVERED: ['Delivered. Enjoy your meal!', () => 'Tap to rate your food and delivery.'],
  CANCELLED: ['Order cancelled', (o) => o.cancelReason || 'Your order was cancelled.'],
  REJECTED: ['Order declined', (o) => `${o.restaurantName} couldn’t take your order${o.cancelReason ? `: ${o.cancelReason}` : ''}.`],
};

/**
 * Move an order to a new status. The single path for every status change:
 * checks the state machine, updates the row only if nobody changed it in the
 * meantime, records history, runs `effects` in the same transaction, then
 * pushes real-time events and a customer notification.
 *
 * @param {string} orderId
 * @param {string} to target status
 * @param {{ type: 'CUSTOMER'|'VENDOR'|'RIDER'|'ADMIN'|'SYSTEM', userId?: string }} actor
 * @param {{ note?: string, data?: object, effects?: (tx, order) => Promise<void>, expectFrom?: string[] }} [opts]
 */
async function transition(orderId, to, actor, opts = {}) {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw ApiError.notFound('Order not found');
    if (opts.expectFrom && !opts.expectFrom.includes(order.status)) {
      throw ApiError.conflict(`This order is ${order.status.toLowerCase().replace(/_/g, ' ')} and can’t be changed that way`);
    }
    if (!canTransition(order.status, to)) {
      throw ApiError.conflict(`Can’t move an order from ${order.status.toLowerCase().replace(/_/g, ' ')} to ${to.toLowerCase().replace(/_/g, ' ')}`);
    }
    const data = { status: to, ...(opts.data ?? {}) };
    if (STAMP[to]) data[STAMP[to]] = new Date();
    const n = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data });
    if (n.count === 0) throw ApiError.conflict('This order was just updated by someone else. Refresh and try again.');
    await tx.orderStatusHistory.create({ data: { orderId, status: to, actorType: actor.type, actorId: actor.userId ?? null, note: opts.note ?? null } });

    if (to === 'CANCELLED' || to === 'REJECTED') {
      await tx.delivery.updateMany({ where: { orderId, status: { notIn: ['DELIVERED'] } }, data: { status: 'CANCELLED' } });
      await tx.deliveryOffer.updateMany({ where: { delivery: { orderId }, status: 'PENDING' }, data: { status: 'EXPIRED' } });
      await promotions.release(tx, orderId);
      const paid = await tx.payment.findFirst({ where: { orderId, status: 'SUCCESS' } });
      const existingRefund = paid && (await tx.refund.findFirst({ where: { paymentId: paid.id } }));
      if (paid && !existingRefund) {
        await tx.refund.create({ data: { paymentId: paid.id, amount: paid.amount, reason: opts.note || `Order ${to.toLowerCase()}`, initiatedById: actor.userId ?? null } });
      }
    }
    if (opts.effects) await opts.effects(tx, order);
    return tx.order.findUnique({ where: { id: orderId }, include: { customer: { select: { userId: true } }, restaurant: { select: { ownerId: true } } } });
  }, { timeout: 15000 });

  const event = { orderId, code: updated.code, status: to, at: new Date().toISOString(), restaurantId: updated.restaurantId };
  emit([`order:${orderId}`, `restaurant:${updated.restaurantId}`, `user:${updated.customer.userId}`, 'admin'], 'order:status', event);

  const msg = CUSTOMER_MESSAGES[to];
  if (msg && actor.type !== 'CUSTOMER') {
    await notify(updated.customer.userId, { type: 'ORDER_UPDATE', title: `${msg[0]} · ${updated.code}`, body: msg[1](updated), data: { orderId, code: updated.code, status: to } });
  }
  if (to === 'PAID') {
    await notify(updated.restaurant.ownerId, { type: 'ORDER_UPDATE', title: `New order ${updated.code}`, body: `${updated.restaurantName}: a new paid order is waiting for you to accept.`, data: { orderId, code: updated.code, status: to } });
    emit(`restaurant:${updated.restaurantId}`, 'order:new', event);
  }
  // Money back straight away when a paid order is cancelled or rejected.
  if (to === 'CANCELLED' || to === 'REJECTED') {
    try { await require('./refund.service').processForOrder(orderId); } catch (e) { console.error('[refunds]', e.message); }
  }
  // Phase 7 hook: when food is ready, start looking for a rider.
  if (to === 'READY_FOR_PICKUP') {
    try { await require('./dispatch.service').requestRider(orderId); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') console.error('[dispatch]', e.message); }
  }
  return updated;
}

module.exports = { transition, CUSTOMER_MESSAGES };
