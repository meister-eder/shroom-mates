import { storeApi } from "@lib/store-api";
import { CART_FIELDS, changeCart } from "@lib/stores/cart";
import type { StoreCart, StorePaymentSession } from "@medusajs/types";
import { rememberCheckoutCart } from "./checkout-cart";

/** The session that can still be paid; declined or expired ones don't count. */
export function livePaymentSession(
  cart: StoreCart,
): StorePaymentSession | undefined {
  return cart.payment_collection?.payment_sessions?.find(
    (s) => s.status !== "error" && s.status !== "canceled",
  );
}

/** Starts a payment for the cart; Medusa replaces any earlier session. */
export async function startPaymentSession(providerId: string): Promise<void> {
  await changeCart(async (cart) => {
    const address = cart.shipping_address;
    const description = cart.items
      ?.map((item) => `${item.quantity}× ${item.title}`)
      .join(", ");

    await storeApi.payment.initiatePaymentSession(cart, {
      provider_id: providerId,
      data: {
        ...(description && { description }),
        ...(cart.email && { email: cart.email }),
        ...(address?.first_name && { first_name: address.first_name }),
        ...(address?.last_name && { last_name: address.last_name }),
        // Where SumUp sends the buyer after 3DS / APM payments. The provider
        // only honours hosts on its allow-list.
        redirect_url: `${window.location.origin}/shop/checkout/complete/`,
      },
    });
    rememberCheckoutCart(cart.id);
    return (await storeApi.cart.retrieve(cart.id, { fields: CART_FIELDS }))
      .cart;
  });
}
