import {
  formatProviderName,
  isSumUpProvider,
  isTestProvider,
} from "@lib/checkout/payment-providers";
import { storeApi } from "@lib/store-api";
import { convertToLocale } from "@lib/utils/money";
import type { StoreCart, StorePaymentProvider } from "@medusajs/types";
import { useEffect, useState } from "react";
import { usePayment } from "../use-payment";
import { ERROR_CLASS } from "./AddressFields";
import { CheckoutStep, focusStep } from "./CheckoutStep";
import { OptionCard } from "./OptionCard";
import { OrderReview } from "./OrderReview";
import { type SumUpCardHandle, SumUpWidget } from "./SumUpWidget";

interface PaymentStepProps {
  cart: StoreCart;
  mode: "edit" | "inactive";
  /** While true the other steps must not be editable. */
  onBusyChange: (busy: boolean) => void;
}

export const PaymentStep = ({ cart, mode, onBusyChange }: PaymentStepProps) => {
  const active = mode === "edit";
  const [providers, setProviders] = useState<StorePaymentProvider[] | null>(
    null,
  );
  const [providersFailed, setProvidersFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sumupCard, setSumupCard] = useState<SumUpCardHandle | null>(null);
  const payment = usePayment(cart, active);
  const { providerId, session, phase, error, busy } = payment;

  const isSumUp = isSumUpProvider(providerId);
  const sumupCheckoutId = isSumUp
    ? (session?.data?.id as string | undefined)
    : undefined;
  const canOrder = phase === "ready" && !!session && (!isSumUp || !!sumupCard);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt löst das erneute Laden aus
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setProvidersFailed(false);
    storeApi.payment
      .listPaymentProviders({ region_id: cart.region_id ?? "" })
      .then(({ payment_providers }) => {
        if (!cancelled) setProviders(payment_providers);
      })
      .catch((err) => {
        console.error("Failed to load payment providers:", err);
        if (!cancelled) setProvidersFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [active, cart.region_id, attempt]);

  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  if (!active) {
    return (
      <>
        <CheckoutStep number={3} title="Zahlung" state="inactive" />
        <CheckoutStep number={4} title="Prüfen & bestellen" state="inactive" />
      </>
    );
  }

  const orderTotal = convertToLocale({
    amount: cart.total ?? 0,
    currencyCode: cart.currency_code || "EUR",
  });

  return (
    <>
      <CheckoutStep number={3} title="Zahlung" state="active">
        {!providers && !providersFailed && (
          <p className="checkout-note">Zahlungsoptionen werden geladen...</p>
        )}

        {!providers && providersFailed && (
          <>
            <p className={`${ERROR_CLASS} checkout-error--spaced`} role="alert">
              Zahlungsoptionen konnten nicht geladen werden.
            </p>
            <button
              type="button"
              onClick={() => setAttempt((a) => a + 1)}
              className="btn btn--secondary btn--block"
            >
              Erneut versuchen
            </button>
          </>
        )}

        {providers?.length === 0 && (
          <p className="checkout-note">Keine Zahlungsoptionen verfügbar.</p>
        )}

        {!!providers?.length && (
          <fieldset className="checkout-options">
            <legend className="sr-only">Zahlungsart</legend>
            {providers.map((provider) => (
              <OptionCard
                key={provider.id}
                name="payment_provider"
                value={provider.id}
                checked={providerId === provider.id}
                disabled={busy}
                onSelect={payment.select}
              >
                {formatProviderName(provider.id)}
                {isTestProvider(provider.id) && (
                  <span className="pay-test-pill">Nur zum Testen</span>
                )}
              </OptionCard>
            ))}
          </fieldset>
        )}

        {isSumUp && phase !== "failed" && (
          <div className="pay-box">
            {sumupCheckoutId &&
            (phase === "ready" || phase === "processing") ? (
              <SumUpWidget
                key={sumupCheckoutId}
                checkoutId={sumupCheckoutId}
                onResponse={payment.onSumUpResponse}
                onReady={setSumupCard}
                onLoadError={payment.onWidgetError}
              />
            ) : (
              <p className="text-muted">
                {phase === "checking"
                  ? "Wir prüfen den Stand deiner Zahlung…"
                  : phase === "done"
                    ? "Bestellung wird aufgegeben…"
                    : "Zahlung wird initialisiert..."}
              </p>
            )}
            {phase === "processing" && (
              <p className="pay-status">Zahlung wird verarbeitet…</p>
            )}
          </div>
        )}

        {phase === "failed" && (
          <button
            type="button"
            onClick={() => {
              focusStep(3);
              payment.restart();
            }}
            className="btn btn--secondary btn--block pay-retry"
          >
            Neue Zahlung starten
          </button>
        )}
      </CheckoutStep>

      <CheckoutStep
        number={4}
        title="Prüfen & bestellen"
        state={providerId ? "active" : "inactive"}
      >
        {providerId && (
          <div className="review-grid">
            <OrderReview cart={cart} locked={busy} />

            <p className="review-legal">
              Es gelten unsere{" "}
              <a
                href="/agb/"
                target="_blank"
                rel="noopener"
                className="shop-link"
              >
                AGB
              </a>
              . Informationen zu deinem{" "}
              <a
                href="/widerruf/"
                target="_blank"
                rel="noopener"
                className="shop-link"
              >
                Widerrufsrecht
              </a>{" "}
              und zum{" "}
              <a
                href="/datenschutz/"
                target="_blank"
                rel="noopener"
                className="shop-link"
              >
                Datenschutz
              </a>
              . Dein Zahlungsmittel wird mit Absenden der Bestellung belastet.
            </p>

            <a
              href="/gewaehrleistung/"
              target="_blank"
              rel="noopener"
              className="warranty-link"
              aria-label="EU-Mitteilung: Ihre gesetzlichen Gewährleistungsrechte (öffnet in neuem Tab)"
            >
              <img
                src="/legal/gesetzliche-gewaehrleistung.jpg"
                alt=""
                width="96"
                height="131"
              />
              <span>
                <strong>Gesetzliche Gewährleistung</strong>
                <br />
                Mindestens zwei Jahre für Waren, die in der EU verkauft werden.
                Mehr erfahren
              </span>
            </a>

            {error && (
              <p
                className={`${ERROR_CLASS} checkout-error--spaced`}
                role="alert"
              >
                {error}
              </p>
            )}

            {/* One binding button for every payment method (§ 312j Abs. 3 BGB).
                For SumUp it submits the card widget, whose own button is hidden. */}
            <button
              type="button"
              aria-disabled={!canOrder}
              onClick={() => {
                if (!canOrder) return;
                if (isSumUp) sumupCard?.submit();
                else payment.placeOrder();
              }}
              className="btn btn--primary btn--block btn--flat"
            >
              {busy && phase !== "starting"
                ? "Wird verarbeitet..."
                : `Zahlungspflichtig bestellen · ${orderTotal}`}
            </button>
            <div className="pay-trust">
              <span>
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="5" y="11" width="14" height="9" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                </svg>
                Sichere Zahlung
              </span>
              <span>
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 13l4 4L19 7" />
                </svg>
                SSL-verschlüsselt
              </span>
            </div>
          </div>
        )}
      </CheckoutStep>
    </>
  );
};
