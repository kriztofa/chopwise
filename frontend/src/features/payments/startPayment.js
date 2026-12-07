import { api, toApiError } from '../../lib/api';

/**
 * Ask the server to open a payment for this order and send the browser to the
 * checkout page it returns (Paystack, or the labelled test gateway in development).
 * The amount always comes from the server's copy of the order.
 */
export async function startPayment(orderId) {
  try {
    const { authorizationUrl } = (await api.post('/payments/initialize', { orderId })).data.data;
    window.location.assign(authorizationUrl);
  } catch (e) {
    throw toApiError(e);
  }
}
