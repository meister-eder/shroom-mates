import { track } from "@lib/analytics";
import { StoreApiError, storeApi } from "@lib/store-api";
import type { StoreCart } from "@medusajs/types";
import {
  $cart,
  $cartLoadFailed,
  $isCartLoading,
  $isCartSidebarOpen,
  $regionId,
  forgetCart,
  getCartId,
  saveCartId,
} from "./cart-state";

export const CART_FIELDS =
  "*items,*items.variant,*items.variant.product,*items.variant.product.images,*items.variant.product.thumbnail,*shipping_address,*billing_address,*shipping_methods,*payment_collection,*payment_collection.payment_sessions";

/** Largest quantity per line the shop offers in its steppers. */
export const MAX_QUANTITY = 10;

const fetchCart = async (id: string): Promise<StoreCart> =>
  (await storeApi.cart.retrieve(id, { fields: CART_FIELDS })).cart;

// Several islands call initCart() on the same page: share one request.
let initPromise: Promise<void> | null = null;

/** Loads the saved cart. A cart is only created by the first addToCart(). */
export function initCart(): Promise<void> {
  const loaded = $cart.get();
  if (loaded && loaded.id === getCartId()) {
    $isCartLoading.set(false);
    return Promise.resolve();
  }
  initPromise ??= loadCart().finally(() => {
    initPromise = null;
    $isCartLoading.set(false);
  });
  return initPromise;
}

async function loadCart(): Promise<void> {
  $cartLoadFailed.set(false);
  const id = getCartId();
  if (!id) {
    $cart.set(null);
    return;
  }
  try {
    const cart = await fetchCart(id);
    // The payment webhook may have completed the cart in the meantime.
    if (cart.completed_at) {
      forgetCart();
      return;
    }
    $regionId.set($regionId.get() ?? cart.region_id ?? null);
    $cart.set(cart);
  } catch (error) {
    if (error instanceof StoreApiError && error.status === 404) {
      forgetCart();
      return;
    }
    // Outage or aborted request: keep the ID, the cart still exists.
    console.error("Failed to load cart:", error);
    $cartLoadFailed.set(true);
  }
}

/** Retry after $cartLoadFailed. */
export function reloadCart(): Promise<void> {
  $isCartLoading.set(true);
  return initCart();
}

if (typeof window !== "undefined") {
  // Pages restored from the back/forward cache still hold the old cart, which
  // may have been ordered or changed since.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    $cart.set(null);
    reloadCart();
  });
}

let queue: Promise<unknown> = Promise.resolve();
let queued = 0;
let confirmed: StoreCart | null = null;

/**
 * Runs cart changes one after another. Only the last queued change writes to
 * $cart, so an earlier response can't overwrite a newer optimistic state.
 */
export function changeCart(
  change: (cart: StoreCart) => Promise<StoreCart>,
): Promise<StoreCart> {
  queued++;
  const run = async () => {
    const cart = $cart.get();
    try {
      if (!cart) throw new Error("Cart not initialized");
      const updated = await change(cart);
      confirmed = updated;
      if (queued === 1) $cart.set(updated);
      return updated;
    } catch (error) {
      // The server decides what the cart looks like after a failed change.
      if (cart && queued === 1) {
        const fresh = await fetchCart(cart.id).catch(() => null);
        if (fresh?.completed_at) forgetCart();
        else if (fresh) $cart.set(fresh);
        else if (confirmed?.id === cart.id) $cart.set(confirmed);
      }
      throw error;
    } finally {
      queued--;
    }
  };
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}

async function ensureCart(): Promise<void> {
  // Also picks up a cart that another tab created or completed.
  await initCart();
  if ($cart.get()) return;
  const regionId = $regionId.get();
  if ($cartLoadFailed.get() || !regionId) {
    throw new Error("Cart not available");
  }
  const { cart } = await storeApi.cart.create(
    { region_id: regionId },
    { fields: CART_FIELDS },
  );
  saveCartId(cart.id);
  $cart.set(cart);
}

let ensurePromise: Promise<void> | null = null;

export async function addToCart(
  variantId: string,
  quantity: number,
): Promise<void> {
  ensurePromise ??= ensureCart().finally(() => {
    ensurePromise = null;
  });
  await ensurePromise;

  const updated = await changeCart(
    async (cart) =>
      (
        await storeApi.cart.createLineItem(
          cart.id,
          { variant_id: variantId, quantity },
          { fields: CART_FIELDS },
        )
      ).cart,
  );
  track("add-to-cart", {
    handle:
      updated.items?.find((i) => i.variant_id === variantId)?.product_handle ??
      "",
    variant: variantId,
    quantity,
  });
}

export async function removeFromCart(lineItemId: string): Promise<void> {
  await changeCart(async (cart) => {
    await storeApi.cart.deleteLineItem(cart.id, lineItemId, {
      fields: CART_FIELDS,
    });
    return fetchCart(cart.id);
  });
}

export async function updateLineItemQuantity(
  lineItemId: string,
  quantity: number,
): Promise<void> {
  if (quantity <= 0) return removeFromCart(lineItemId);
  await changeCart(
    async (cart) =>
      (
        await storeApi.cart.updateLineItem(
          cart.id,
          lineItemId,
          { quantity },
          { fields: CART_FIELDS },
        )
      ).cart,
  );
}

export async function addShippingMethod(
  shippingOptionId: string,
): Promise<void> {
  await changeCart(
    async (cart) =>
      (
        await storeApi.cart.addShippingMethod(
          cart.id,
          { option_id: shippingOptionId },
          { fields: CART_FIELDS },
        )
      ).cart,
  );
}

type CartAddress = {
  first_name: string;
  last_name: string;
  address_1: string;
  company?: string;
  postal_code: string;
  city: string;
  country_code: string;
  province?: string;
  phone?: string;
};

export async function updateCartAddress(data: {
  email: string;
  shipping_address: CartAddress;
  billing_address?: CartAddress;
}): Promise<void> {
  await changeCart(
    async (cart) =>
      (await storeApi.cart.update(cart.id, data, { fields: CART_FIELDS })).cart,
  );
}

/** German text for a failed cart change; Medusa's messages are English. */
export function cartErrorText(error: unknown): string {
  if (
    error instanceof StoreApiError &&
    /required inventory|not enough stock/i.test(error.message)
  ) {
    return "Davon ist leider nicht mehr genug da.";
  }
  return "Der Pilzkorb konnte nicht aktualisiert werden. Bitte versuche es erneut.";
}

export function toggleCartSidebar(): void {
  if ($isCartSidebarOpen.get()) closeCartSidebar();
  else openCartSidebar();
}

export function closeCartSidebar(): void {
  $isCartSidebarOpen.set(false);
}

export function openCartSidebar(): void {
  $isCartSidebarOpen.set(true);
  track("open-pilzkorb");
}
