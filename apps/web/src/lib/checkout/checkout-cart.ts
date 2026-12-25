/**
 * The cart a payment was started for. Kept separately from the shopping cart
 * ID so /shop/checkout/complete/ can still complete it after the webhook did
 * and the shopping cart is gone. There is deliberately no fallback to the
 * shopping cart: a cart nobody paid for must never be completed.
 */
const CHECKOUT_CART_ID_KEY = "checkout_cart_id";
/** Payment session SumUp reported success for: it must not be paid again. */
const PAID_SESSION_ID_KEY = "checkout_paid_session_id";

export const COMPLETE_URL = "/shop/checkout/complete/";

export const getCheckoutCartId = (): string | null =>
  localStorage.getItem(CHECKOUT_CART_ID_KEY);

export const rememberCheckoutCart = (cartId: string): void =>
  localStorage.setItem(CHECKOUT_CART_ID_KEY, cartId);

export const paidSessionId = (): string | null =>
  localStorage.getItem(PAID_SESSION_ID_KEY);

export const markPaid = (sessionId: string): void =>
  localStorage.setItem(PAID_SESSION_ID_KEY, sessionId);

export const clearPaidMark = (): void =>
  localStorage.removeItem(PAID_SESSION_ID_KEY);

export function forgetCheckoutCart(): void {
  localStorage.removeItem(CHECKOUT_CART_ID_KEY);
  clearPaidMark();
}
