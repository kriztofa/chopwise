// Order state machine: the only place that decides which status can follow which.
// Phase 7 adds the vendor/rider transitions on top of these rules.
const TRANSITIONS = {
  PENDING_PAYMENT: ['PAID', 'PAYMENT_FAILED', 'CANCELLED'],
  PAYMENT_FAILED: ['PAID', 'CANCELLED'], // a retried payment can still succeed
  PAID: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'CANCELLED'],
  READY_FOR_PICKUP: ['RIDER_ASSIGNED', 'CANCELLED'],
  RIDER_ASSIGNED: ['PICKED_UP', 'READY_FOR_PICKUP', 'CANCELLED'], // back to READY if the rider drops it
  PICKED_UP: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
  REJECTED: [],
};

/** Customers may cancel until the restaurant accepts. */
const CUSTOMER_CANCELLABLE = ['PENDING_PAYMENT', 'PAYMENT_FAILED', 'PAID'];
const ACTIVE = ['PENDING_PAYMENT', 'PAID', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'];

const canTransition = (from, to) => TRANSITIONS[from]?.includes(to) ?? false;

module.exports = { TRANSITIONS, CUSTOMER_CANCELLABLE, ACTIVE, canTransition };
