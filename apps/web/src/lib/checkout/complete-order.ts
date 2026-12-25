import { StoreApiError, storeApi } from "@lib/store-api";
import { CART_FIELDS } from "@lib/stores/cart";
import { forgetCart, getCartId } from "@lib/stores/cart-state";
import type { StoreOrder } from "@medusajs/types";
import { forgetCheckoutCart } from "./checkout-cart";
import { livePaymentSession } from "./payment-session";

export type CompleteOrderResult =
  | { type: "order"; order: StoreOrder }
  /** SumUp says the payment was declined or has expired. */
  | { type: "declined" }
  /** SumUp says nothing has been paid (yet), but the checkout is still open. */
  | { type: "open" }
  /** The payment may have gone through, but there is no order (yet). */
  | { type: "unclear" }
  | { type: "not_found" };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Medusa answers with 400 and this text when the provider reports anything
 * but a paid checkout. Every other failure counts as "unclear", so an unknown
 * message never leads to a second payment.
 */
const NOT_AUTHORIZED = /not authorized with the provider/i;

/**
 * Completes the cart. Safe to repeat: a cart that the payment webhook already
 * completed returns its existing order.
 *
 * @param openRetries how often to ask again while the payment is still open,
 *   because SumUp may confirm a few seconds after reporting success
 */
export async function completeOrder(
  cartId: string,
  { openRetries = 0 } = {},
): Promise<CompleteOrderResult> {
  let opens = 0;
  let failures = 0;

  for (;;) {
    let error: unknown;
    try {
      const result = await storeApi.cart.complete(cartId);
      if (result.type === "order") {
        forgetCheckoutCart();
        if (getCartId() === cartId) forgetCart();
        return { type: "order", order: result.order };
      }
      error = result.error;
    } catch (err) {
      error = err;
    }

    const status = error instanceof StoreApiError ? error.status : undefined;
    if (status === 404) return { type: "not_found" };

    if (status === 400) {
      const payment = await paymentState(cartId, error as StoreApiError);
      if (payment === "declined") return { type: "declined" };
      if (payment === "open") {
        if (opens >= openRetries) return { type: "open" };
        opens++;
        await sleep(1500 * opens);
        continue;
      }
      // "completed": the webhook was faster, ask once more for the order.
      if (payment === "unclear") return { type: "unclear" };
    }

    // 409 (the webhook is completing the cart), outage or network error
    console.error("Failed to complete order:", error);
    if (failures >= 4) return { type: "unclear" };
    failures++;
    await sleep(1000 * failures);
  }
}

async function paymentState(
  cartId: string,
  error: StoreApiError,
): Promise<"declined" | "open" | "completed" | "unclear"> {
  try {
    const { cart } = await storeApi.cart.retrieve(cartId, {
      fields: CART_FIELDS,
    });
    if (cart.completed_at) return "completed";
    // A failed attempt stores the provider's status on the session.
    if (!livePaymentSession(cart)) return "declined";
  } catch {
    return "unclear";
  }
  return NOT_AUTHORIZED.test(error.message) ? "open" : "unclear";
}
