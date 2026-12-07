// Customer-facing labels for order statuses.
export const STATUS = {
  PENDING_PAYMENT: { label: 'Awaiting payment', tone: 'warning' },
  PAYMENT_FAILED: { label: 'Payment failed', tone: 'danger' },
  PAID: { label: 'Waiting for restaurant', tone: 'brand' },
  ACCEPTED: { label: 'Accepted', tone: 'brand' },
  PREPARING: { label: 'Preparing', tone: 'warning' },
  READY_FOR_PICKUP: { label: 'Ready for pickup', tone: 'brand' },
  RIDER_ASSIGNED: { label: 'Rider assigned', tone: 'brand' },
  PICKED_UP: { label: 'Picked up', tone: 'brand' },
  OUT_FOR_DELIVERY: { label: 'On the way', tone: 'brand' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  REJECTED: { label: 'Declined by restaurant', tone: 'danger' },
};

/** The happy path shown as a progress tracker. */
export const STEPS = [
  ['PENDING_PAYMENT', 'Order placed'],
  ['PAID', 'Payment confirmed'],
  ['ACCEPTED', 'Restaurant accepted'],
  ['PREPARING', 'Preparing your food'],
  ['READY_FOR_PICKUP', 'Ready for pickup'],
  ['RIDER_ASSIGNED', 'Rider assigned'],
  ['PICKED_UP', 'Picked up'],
  ['OUT_FOR_DELIVERY', 'On the way'],
  ['DELIVERED', 'Delivered'],
];
