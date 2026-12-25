import { track } from "@lib/analytics";
import {
  COMPLETE_URL,
  getCheckoutCartId,
  paidSessionId,
} from "@lib/checkout/checkout-cart";
import { livePaymentSession } from "@lib/checkout/payment-session";
import { $cart, $cartLoadFailed, $isCartLoading } from "@lib/stores/cart-state";
import { CartLoadError } from "@modules/cart/components/CartLoadError";
import { MatesEyes } from "@modules/common/components/MatesEyes";
import { useStore } from "@nanostores/react";
import { useEffect, useRef, useState } from "react";
import type { RegionCountry } from "./AddressFields";
import { focusStep } from "./CheckoutStep";
import { DeliveryStep } from "./DeliveryStep";
import { OrderSummary } from "./OrderSummary";
import { PaymentStep } from "./PaymentStep";
import { ShippingAddressStep } from "./ShippingAddressStep";

interface CheckoutPageProps {
  defaultCountry: string;
  countries: RegionCountry[];
}

type CheckoutStep = "address" | "delivery" | "payment";

const VALID_STEPS: CheckoutStep[] = ["address", "delivery", "payment"];

// 04 "Prüfen" lives inside the payment page (order review + button).
const RAIL = ["Adresse", "Lieferung", "Zahlung", "Prüfen"] as const;

function readStepFromUrl(): CheckoutStep {
  const params = new URLSearchParams(window.location.search);
  const s = params.get("step");
  return VALID_STEPS.includes(s as CheckoutStep)
    ? (s as CheckoutStep)
    : "address";
}

function validateStep(
  step: CheckoutStep,
  cart: NonNullable<ReturnType<typeof $cart.get>>,
): CheckoutStep {
  const hasAddress = Boolean(cart.shipping_address?.first_name);
  const hasShippingMethod = Boolean(cart.shipping_methods?.length);

  if (step === "delivery" && !hasAddress) return "address";
  if (step === "payment" && !hasAddress) return "address";
  if (step === "payment" && !hasShippingMethod) return "delivery";
  return step;
}

// Module-level (not storage): resets on every full page load
let beginCheckoutTracked = false;

export const CheckoutPage = ({
  defaultCountry,
  countries,
}: CheckoutPageProps) => {
  const cart = useStore($cart);
  const isCartLoading = useStore($isCartLoading);
  const loadFailed = useStore($cartLoadFailed);
  const [isPaying, setIsPaying] = useState(false);
  const [, setSearch] = useState(() =>
    typeof window !== "undefined" ? window.location.search : "",
  );

  useEffect(() => {
    const onPopState = () => setSearch(window.location.search);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // One begin-checkout event per page view, once the cart has items
  const hasItems = Boolean(cart?.items?.length);
  const cartTotal = cart?.total;
  useEffect(() => {
    if (!hasItems || beginCheckoutTracked) return;
    beginCheckoutTracked = true;
    track("begin-checkout", {
      value: Number(cartTotal ?? 0),
      currency: "EUR",
    });
  }, [hasItems, cartTotal]);

  const goToStep = (next: CheckoutStep) => {
    const url = new URL(window.location.href);
    url.searchParams.set("step", next);
    history.pushState(null, "", url.toString());
    setSearch(url.search);
  };

  const step = cart ? validateStep(readStepFromUrl(), cart) : "address";

  // Keyboard users continue at the step they just opened, not at the top.
  const shownStep = useRef<CheckoutStep | null>(null);
  useEffect(() => {
    if (!cart) return;
    if (shownStep.current && shownStep.current !== step)
      focusStep(VALID_STEPS.indexOf(step) + 1);
    shownStep.current = step;
  }, [step, cart]);

  // Already paid, or completed by the webhook while this page was closed: the
  // completion page finds the order. Paying is not offered again.
  const mustComplete = cart
    ? !!livePaymentSession(cart) &&
      livePaymentSession(cart)?.id === paidSessionId()
    : !isCartLoading && !loadFailed && !!getCheckoutCartId();
  useEffect(() => {
    if (mustComplete) window.location.replace(COMPLETE_URL);
  }, [mustComplete]);

  if (!cart && loadFailed && !isCartLoading) return <CartLoadError />;

  if ((!cart && isCartLoading) || mustComplete) {
    return (
      <div className="shop-page shop-page--loading">Pilzkorb wird geladen…</div>
    );
  }

  if (!cart || !cart.items?.length) {
    return (
      <div className="shop-page">
        <div className="shop-notice">
          <MatesEyes size={180} alt="" className="shop-eyes" />
          <h1 className="shop-h1 shop-h1--sm">Dein Pilzkorb ist leer</h1>
          <p className="shop-notice-lead">Hier wächst noch nichts.</p>
          <p className="shop-notice-copy">
            Die Mates langweilen sich. Füge Produkte hinzu, bevor du zur Kasse
            gehst.
          </p>
          <a href="/shop/" className="btn btn--primary">
            Zum Sortiment
          </a>
        </div>
      </div>
    );
  }

  // 04 "Prüfen" is shown inside the payment step once a payment session exists
  // (same condition under which the review panel is active there).
  const isReviewing = step === "payment" && Boolean(livePaymentSession(cart));
  const currentIdx = isReviewing ? RAIL.length - 1 : VALID_STEPS.indexOf(step);

  return (
    <div className="shop-page">
      <h1 className="shop-h1 shop-h1--gap">Kasse</h1>
      <nav aria-label="Checkout-Schritte">
        <ol className="checkout-rail">
          {RAIL.map((label, i) => {
            // Nothing is paid before the order button: "Zahlung" is never done.
            const isDone = i < currentIdx && label !== "Zahlung";
            const isCurrent = i === currentIdx;
            return (
              <li
                key={label}
                aria-current={isCurrent ? "step" : undefined}
                className={`checkout-rail__item${
                  isCurrent
                    ? " checkout-rail__item--current"
                    : isDone
                      ? " checkout-rail__item--done"
                      : ""
                }`}
              >
                <span className="checkout-rail__num" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                {label}
                {isDone && <span className="sr-only"> (erledigt)</span>}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="shop-split checkout-split">
        <div className="checkout-main">
          <ShippingAddressStep
            cart={cart}
            countries={countries}
            defaultCountry={defaultCountry}
            mode={step === "address" ? "edit" : "read"}
            onContinue={() => goToStep("delivery")}
            onEdit={isPaying ? undefined : () => goToStep("address")}
          />

          <DeliveryStep
            cart={cart}
            mode={
              step === "delivery"
                ? "edit"
                : step === "address"
                  ? "inactive"
                  : "read"
            }
            onContinue={() => goToStep("payment")}
            onEdit={isPaying ? undefined : () => goToStep("delivery")}
          />

          <PaymentStep
            cart={cart}
            mode={step === "payment" ? "edit" : "inactive"}
            onBusyChange={setIsPaying}
          />
        </div>

        <OrderSummary cart={cart} />
      </div>
    </div>
  );
};
