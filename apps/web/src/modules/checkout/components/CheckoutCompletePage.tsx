import {
  clearPaidMark,
  forgetCheckoutCart,
  getCheckoutCartId,
  paidSessionId,
} from "@lib/checkout/checkout-cart";
import {
  type CompleteOrderResult,
  completeOrder,
} from "@lib/checkout/complete-order";
import { MatesEyes } from "@modules/common/components/MatesEyes";
import { type ReactNode, useEffect, useState } from "react";

type State =
  | "completing"
  | "not_found"
  /** SumUp confirms that nothing was paid. */
  | "declined"
  /** The order failed and Medusa returned the money. */
  | "refunded"
  /** Not paid yet: still being confirmed, or the customer turned back. */
  | "open"
  /** Paid or possibly paid, but no order yet. */
  | "unclear";

const toState = (
  result: Exclude<CompleteOrderResult, { type: "order" }>,
  markedPaid: boolean,
): State => (result.type === "open" && markedPaid ? "unclear" : result.type);

/**
 * The one place where an order is completed: after success in the SumUp
 * widget, after a SumUp redirect (3DS, alternative payment methods), and when
 * the checkout is reloaded after the payment.
 */
export const CheckoutCompletePage = () => {
  const [state, setState] = useState<State>("completing");
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt löst die erneute Prüfung aus
  useEffect(() => {
    const cartId = getCheckoutCartId();
    if (!cartId) {
      setState("not_found");
      return;
    }

    let cancelled = false;
    setState("completing");

    // SumUp may confirm a few seconds after redirecting.
    completeOrder(cartId, { openRetries: 4 }).then((result) => {
      if (cancelled) return;
      if (result.type === "order") {
        window.location.replace(`/shop/order/${result.order.id}/`);
        return;
      }
      setState(toState(result, !!paidSessionId()));
      if (result.type === "declined" || result.type === "refunded")
        clearPaidMark();
      if (result.type === "not_found") forgetCheckoutCart();
    });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const checkAgain = (
    <button
      type="button"
      className="btn btn--primary"
      onClick={() => setAttempt((a) => a + 1)}
    >
      Erneut prüfen
    </button>
  );

  switch (state) {
    case "completing":
      return (
        <Shell title="Zahlung wird verarbeitet…">
          <p className="shop-notice-sub">
            Bitte warte einen Moment, deine Bestellung wird abgeschlossen.
          </p>
        </Shell>
      );

    case "unclear":
      return (
        <Shell title="Bitte nicht noch einmal bezahlen">
          <p className="shop-notice-text">
            Deine Zahlung ist eingegangen oder wird gerade geprüft, die
            Bestellung ist aber noch nicht abgeschlossen. Du bekommst eine
            Bestätigung per E-Mail oder automatisch dein Geld zurück. Fragen?
            Schreib uns an{" "}
            <a href="mailto:hey@shroom-mates.de">hey@shroom-mates.de</a>.
          </p>
          {checkAgain}
        </Shell>
      );

    case "open":
      return (
        <Shell title="Zahlung noch nicht bestätigt">
          <p className="shop-notice-text">
            Wenn du bezahlt hast, warte kurz und prüfe erneut. Bitte bezahle
            nicht noch einmal. Wenn du die Zahlung abgebrochen hast, kannst du
            zur Kasse zurückgehen.
          </p>
          {checkAgain}
          <a href="/shop/checkout/?step=payment" className="shop-link">
            Zurück zur Kasse
          </a>
        </Shell>
      );

    case "declined":
      return (
        <Shell title="Zahlung fehlgeschlagen">
          <p className="shop-notice-text">
            Die Zahlung wurde abgelehnt oder ist abgelaufen. Dein Pilzkorb ist
            noch da.
          </p>
          <a href="/shop/checkout/?step=payment" className="btn btn--primary">
            Zurück zur Kasse
          </a>
        </Shell>
      );

    case "refunded":
      return (
        <Shell title="Bestellung hat nicht geklappt">
          <p className="shop-notice-text">
            Vielleicht war ein Artikel gerade ausverkauft. Deine Zahlung haben
            wir automatisch erstattet, je nach Bank dauert das ein paar Tage.
            Dein Pilzkorb ist noch da, du kannst neu bestellen.
          </p>
          <a href="/shop/cart/" className="btn btn--primary">
            Zum Pilzkorb
          </a>
        </Shell>
      );

    case "not_found":
      return (
        <Shell title="Keine offene Bestellung gefunden">
          <p className="shop-notice-text">
            Falls deine Zahlung erfolgreich war, erhältst du eine Bestätigung
            per E-Mail.
          </p>
          <a href="/shop/" className="btn btn--primary">
            Weiter einkaufen
          </a>
        </Shell>
      );
  }
};

const Shell = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="shop-page">
    <div className="shop-notice">
      <MatesEyes size={160} alt="" className="shop-eyes shop-eyes--wide" />
      <h1 className="shop-h1 shop-h1--sm">{title}</h1>
      {children}
    </div>
  </div>
);
