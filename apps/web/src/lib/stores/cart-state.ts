import type { StoreCart } from "@medusajs/types";
import { atom, computed } from "nanostores";

const CART_ID_KEY = "cart_id";
// Header count shown before the cart request returns (full-page navigations
// drop the in-memory cart): { id, count } mirrored to sessionStorage.
const CART_SNAPSHOT_KEY = "cart_snapshot";

export const $cart = atom<StoreCart | null>(null);

/** True until the first cart load on this page has finished. */
export const $isCartLoading = atom<boolean>(true);

/** The saved cart could not be fetched; its ID is kept for a retry. */
export const $cartLoadFailed = atom<boolean>(false);

export const $isCartSidebarOpen = atom<boolean>(false);

/** Set from the server-rendered region, used when a cart is created. */
export const $regionId = atom<string | null>(null);

export function getCartId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(CART_ID_KEY);
}

export function saveCartId(cartId: string): void {
  localStorage.setItem(CART_ID_KEY, cartId);
}

type Snapshot = { id: string; count: number };

function readSnapshot(): Snapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CART_SNAPSHOT_KEY);
    const snap = raw ? JSON.parse(raw) : null;
    if (
      typeof snap?.id === "string" &&
      typeof snap.count === "number" &&
      snap.id === getCartId()
    ) {
      return snap;
    }
  } catch {
    // unreadable snapshot: ignore
  }
  return null;
}

const $cartSnapshot = atom<Snapshot | null>(readSnapshot());

const countItems = (cart: StoreCart): number =>
  (cart.items ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0);

/** Item count of the cart, or of the snapshot until the cart has loaded. */
export const $cartItemCount = computed(
  [$cart, $cartSnapshot],
  (cart, snapshot) => (cart ? countItems(cart) : (snapshot?.count ?? 0)),
);

/** Drops the cart on this device (completed, or unknown to the backend). */
export function forgetCart(): void {
  localStorage.removeItem(CART_ID_KEY);
  try {
    sessionStorage.removeItem(CART_SNAPSHOT_KEY);
  } catch {
    // storage unavailable: nothing was stored
  }
  $cartSnapshot.set(null);
  $cart.set(null);
}

if (typeof window !== "undefined") {
  $cart.listen((cart) => {
    if (!cart) return;
    try {
      sessionStorage.setItem(
        CART_SNAPSHOT_KEY,
        JSON.stringify({ id: cart.id, count: countItems(cart) }),
      );
    } catch {
      // storage unavailable: the snapshot is only an optimisation
    }
  });
}
