import { COMPLETE_URL, markPaid } from "@lib/checkout/checkout-cart";
import { completeOrder } from "@lib/checkout/complete-order";
import { isSumUpProvider } from "@lib/checkout/payment-providers";
import {
  livePaymentSession,
  startPaymentSession,
} from "@lib/checkout/payment-session";
import { $cart } from "@lib/stores/cart-state";
import type { StoreCart, StorePaymentSession } from "@medusajs/types";
import { useEffect, useState } from "react";
import type { SumUpResponseType } from "./components/SumUpWidget";

type Phase =
  /** Waiting for the customer; a missing session is started automatically. */
  | "ready"
  | "starting"
  /** SumUp is handling the payment (including 3DS). */
  | "processing"
  /** Nothing continues without a click on "Neue Zahlung starten". */
  | "failed"
  /** Asking the backend whether the failed payment was paid after all. */
  | "checking"
  /** Leaving for the completion page, which owns everything after payment. */
  | "done";

const START_FAILED =
  "Die Zahlung konnte nicht gestartet werden. Bitte versuche es erneut.";
const INTERRUPTED = "Die Zahlung wurde unterbrochen.";
const DECLINED = "Zahlung fehlgeschlagen.";
const CANCELLED = "Zahlung abgebrochen oder abgelaufen.";

const sessionOf = (
  cart: StoreCart | null,
  providerId: string,
): StorePaymentSession | undefined => {
  const session = cart ? livePaymentSession(cart) : undefined;
  return session?.provider_id === providerId ? session : undefined;
};

/** Payment state of the checkout, from choosing a provider to the redirect. */
export function usePayment(cart: StoreCart, active: boolean) {
  const [providerId, setProviderId] = useState(
    () => cart.payment_collection?.payment_sessions?.[0]?.provider_id ?? "",
  );
  const [{ phase, error }, setState] = useState<{
    phase: Phase;
    error: string;
  }>({ phase: "ready", error: "" });

  const session = sessionOf(cart, providerId);
  const busy = phase !== "ready" && phase !== "failed";

  const start = async (id: string) => {
    setProviderId(id);
    setState({ phase: "starting", error: "" });
    try {
      await startPaymentSession(id);
      if (!sessionOf($cart.get(), id)) throw new Error("No payment session");
      setState({ phase: "ready", error: "" });
    } catch (err) {
      console.error("Failed to start payment:", err);
      setState({ phase: "failed", error: START_FAILED });
    }
  };

  /**
   * New payment after a failure. The reported failure may be wrong, so the
   * backend is asked first; only an unpaid checkout is replaced.
   */
  const restart = async (id = providerId) => {
    if (busy) return;
    const previous = livePaymentSession(cart);
    if (previous && isSumUpProvider(previous.provider_id)) {
      setState({ phase: "checking", error: "" });
      const result = await completeOrder(cart.id);
      if (result.type === "order") {
        setState({ phase: "done", error: "" });
        window.location.replace(`/shop/order/${result.order.id}/`);
        return;
      }
      if (result.type !== "declined" && result.type !== "open") {
        leaveForCompletion();
        return;
      }
    }
    await start(id);
  };

  const leaveForCompletion = () => {
    setState({ phase: "done", error: "" });
    window.location.replace(COMPLETE_URL);
  };

  const select = (id: string) => {
    if (busy) return;
    if (phase === "failed") restart(id);
    else start(id);
  };

  // Medusa deletes the session when the cart total changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: start ist nicht stabil, soll den Effekt aber nicht auslösen
  useEffect(() => {
    if (active && providerId && !session && phase === "ready")
      start(providerId);
  }, [active, providerId, session, phase]);

  // Browser "back" removes the widget, so no more SumUp events arrive.
  useEffect(() => {
    if (active) return;
    setState((s) => {
      if (s.phase === "processing")
        return { phase: "failed", error: INTERRUPTED };
      if (s.phase === "failed" && !session)
        return { phase: "ready", error: "" };
      return s;
    });
  }, [active, session]);

  const onSumUpResponse = (type: SumUpResponseType) => {
    switch (type) {
      case "sent":
      case "auth-screen":
        setState({ phase: "processing", error: "" });
        break;
      case "success":
        if (session) markPaid(session.id);
        leaveForCompletion();
        break;
      case "error":
        setState({ phase: "failed", error: DECLINED });
        break;
      case "fail":
        setState({ phase: "failed", error: CANCELLED });
        break;
    }
  };

  return {
    providerId,
    session,
    phase,
    error,
    busy,
    select,
    restart: () => restart(),
    placeOrder: leaveForCompletion,
    onSumUpResponse,
    onWidgetError: () =>
      setState((s) => ({
        ...s,
        error:
          "Das Zahlungsformular konnte nicht geladen werden. Bitte lade die Seite neu.",
      })),
  };
}
