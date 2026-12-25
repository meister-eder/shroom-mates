import { storeApi } from "@lib/store-api";
import { addShippingMethod } from "@lib/stores/cart";
import { convertToLocale } from "@lib/utils/money";
import type {
  StoreCart,
  StoreCartShippingOptionWithServiceZone,
} from "@medusajs/types";
import { SHIPPING } from "@shroom-mates/ui/shop-facts";
import { useEffect, useState } from "react";
import { ERROR_CLASS } from "./AddressFields";
import { CheckoutStep } from "./CheckoutStep";
import { OptionCard } from "./OptionCard";

interface DeliveryStepProps {
  cart: StoreCart;
  mode: "edit" | "read" | "inactive";
  onContinue: () => void;
  onEdit?: () => void;
}

/** Shipping options are named in Medusa; the times live in shop-facts. */
const deliveryTime = (name: string): string | undefined => {
  if (/express/i.test(name)) return SHIPPING.express.time;
  if (/standard/i.test(name)) return SHIPPING.standard.time;
  if (/abhol/i.test(name)) return `${SHIPPING.pickup.place}, wir schreiben dir`;
  return undefined;
};

export const DeliveryStep = ({
  cart,
  mode,
  onContinue,
  onEdit,
}: DeliveryStepProps) => {
  const [shippingOptions, setShippingOptions] = useState<
    StoreCartShippingOptionWithServiceZone[]
  >([]);
  const [selectedOptionId, setSelectedOptionId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const currencyCode = cart.currency_code || "EUR";
  const formatPrice = (amount: number) =>
    amount === 0 ? "Kostenlos" : convertToLocale({ amount, currencyCode });

  // biome-ignore lint/correctness/useExhaustiveDependencies: läuft bewusst nur bei den genannten Abhängigkeiten
  useEffect(() => {
    if (mode !== "edit") return;

    const fetchOptions = async () => {
      setIsLoading(true);
      setError("");
      setLoadFailed(false);
      try {
        const { shipping_options } = await storeApi.fulfillment.listCartOptions(
          { cart_id: cart.id },
        );
        setShippingOptions(shipping_options);

        // Pre-select if cart already has a shipping method
        const existingMethodId = cart.shipping_methods?.[0]?.shipping_option_id;
        if (existingMethodId) {
          setSelectedOptionId(existingMethodId);
        } else {
          // Not simply the cheapest: that would be pickup, once offered
          const standard = shipping_options.find((o) =>
            /standard/i.test(o.name),
          );
          if (standard) await handleOptionChange(standard.id);
        }
      } catch (err) {
        console.error("Failed to load shipping options:", err);
        setError("Versandoptionen konnten nicht geladen werden.");
        setLoadFailed(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchOptions();
  }, [mode, cart.id, attempt]);

  const handleOptionChange = async (optionId: string) => {
    if (isSaving) return;
    setSelectedOptionId(optionId);
    setIsSaving(true);
    setError("");
    try {
      await addShippingMethod(optionId);
    } catch (err) {
      console.error("Failed to update shipping method:", err);
      setError(
        "Versandart konnte nicht aktualisiert werden. Bitte versuche es erneut.",
      );
      // Revert to the previously saved method
      const savedMethodId = cart.shipping_methods?.[0]?.shipping_option_id;
      setSelectedOptionId(savedMethodId ?? "");
    } finally {
      setIsSaving(false);
    }
  };

  const canContinue = !!selectedOptionId && !isSaving;

  if (mode === "inactive") {
    return <CheckoutStep number={2} title="Lieferung" state="inactive" />;
  }

  if (mode === "read") {
    const method = cart.shipping_methods?.[0];
    return (
      <CheckoutStep number={2} title="Lieferung" state="done" onEdit={onEdit}>
        {method && (
          <p className="checkout-line">
            {method.name} · {formatPrice(method.amount)}
          </p>
        )}
      </CheckoutStep>
    );
  }

  return (
    <CheckoutStep number={2} title="Lieferung" state="active">
      {isLoading && (
        <p className="checkout-note checkout-note--tight">
          Versandoptionen werden geladen...
        </p>
      )}

      {!isLoading && shippingOptions.length === 0 && !error && (
        <p className="checkout-note">
          Keine Versandoptionen für deine Adresse verfügbar.
        </p>
      )}

      {!isLoading && shippingOptions.length > 0 && (
        <fieldset className="checkout-options checkout-options--tight">
          <legend className="sr-only">Versandart</legend>
          {shippingOptions.map((option) => (
            <OptionCard
              key={option.id}
              name="shipping_option"
              value={option.id}
              checked={selectedOptionId === option.id}
              onSelect={handleOptionChange}
              aside={
                <span className="optcard-price">
                  {formatPrice(option.amount)}
                </span>
              }
            >
              <span>
                {option.name}
                {deliveryTime(option.name) && (
                  <span className="field-note">
                    {" · "}
                    {deliveryTime(option.name)}
                  </span>
                )}
              </span>
            </OptionCard>
          ))}
        </fieldset>
      )}

      {error && (
        <p className={`${ERROR_CLASS} checkout-error--spaced`} role="alert">
          {error}
        </p>
      )}

      {loadFailed && (
        <button
          type="button"
          onClick={() => setAttempt((a) => a + 1)}
          className="btn btn--secondary btn--block"
        >
          Erneut versuchen
        </button>
      )}

      <button
        type="button"
        aria-disabled={!canContinue}
        onClick={() => canContinue && onContinue()}
        className="btn btn--primary btn--block"
      >
        {isSaving ? "Wird gespeichert..." : "Weiter zur Zahlung"}
      </button>
    </CheckoutStep>
  );
};
