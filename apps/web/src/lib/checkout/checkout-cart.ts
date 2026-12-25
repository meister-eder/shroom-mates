/**
 * The cart a payment was started for. Kept separately from the shopping cart
 * ID so /shop/checkout/complete/ can still complete it after the webhook did
 * and the shopping cart is gone. There is deliberately no fallback to the
 * shopping cart: a cart nobody paid for must never be completed.
 */
const CHECKOUT_CART_ID_KEY = "checkout_cart_id";
/** Set once SumUp reported success: this cart must not be paid again. */
const PAID_CART_ID_KEY = "checkout_paid_cart_id";

export const COMPLETE_URL = "/shop/checkout/complete/";

export const getCheckoutCartId = (): string | null =>
  localStorage.getItem(CHECKOUT_CART_ID_KEY);

export const rememberCheckoutCart = (cartId: string): void =>
  localStorage.setItem(CHECKOUT_CART_ID_KEY, cartId);

export const isMarkedPaid = (cartId: string): boolean =>
  localStorage.getItem(PAID_CART_ID_KEY) === cartId;

export const markPaid = (cartId: string): void =>
  localStorage.setItem(PAID_CART_ID_KEY, cartId);

export const clearPaidMark = (): void =>
  localStorage.removeItem(PAID_CART_ID_KEY);

export function forgetCheckoutCart(): void {
  localStorage.removeItem(CHECKOUT_CART_ID_KEY);
  clearPaidMark();
}
