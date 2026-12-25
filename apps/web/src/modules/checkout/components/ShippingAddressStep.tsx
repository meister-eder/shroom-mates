import { zodResolver } from "@hookform/resolvers/zod";
import { updateCartAddress } from "@lib/stores/cart";
import { formatAddressLines, isSameAddress } from "@lib/utils/address";
import type { StoreCart } from "@medusajs/types";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  AddressFields,
  type AddressValues,
  type CheckoutFormValues,
  ERROR_CLASS,
  FIELD,
  type RegionCountry,
} from "./AddressFields";
import { CheckoutStep } from "./CheckoutStep";

// Format checks shared by shipping and (when separate) billing address.
type AddressIssue = { field: keyof AddressValues; message: string };
function addressFormatIssues(a: AddressValues): AddressIssue[] {
  const issues: AddressIssue[] = [];
  if (a.address && !/\d/.test(a.address)) {
    issues.push({
      field: "address",
      message: "Bitte gib auch die Hausnummer an",
    });
  }
  if (a.country === "de" && a.postalCode && !/^\d{5}$/.test(a.postalCode)) {
    issues.push({
      field: "postalCode",
      message: "Bitte gib eine gültige fünfstellige PLZ ein",
    });
  }
  return issues;
}

const addressSchema = z.object({
  firstName: z.string().trim().min(1, "Vorname ist erforderlich"),
  lastName: z.string().trim().min(1, "Nachname ist erforderlich"),
  address: z.string().trim().min(1, "Adresse ist erforderlich"),
  company: z.string().trim(),
  postalCode: z.string().trim().min(1, "PLZ ist erforderlich"),
  city: z.string().trim().min(1, "Stadt ist erforderlich"),
  country: z.string().trim().min(1, "Land ist erforderlich"),
  province: z.string().trim(),
});

// Billing fields are bare strings — validated conditionally via superRefine
const billingSchema = z.object({
  firstName: z.string().trim(),
  lastName: z.string().trim(),
  address: z.string().trim(),
  company: z.string().trim(),
  postalCode: z.string().trim(),
  city: z.string().trim(),
  country: z.string().trim(),
  province: z.string().trim(),
});

const formSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, "E-Mail ist erforderlich")
      .refine(
        (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        "Bitte gib eine gültige E-Mail-Adresse ein",
      ),
    phone: z
      .string()
      .trim()
      .refine(
        (val) => !val || /^\+?[\d\s()/-]{6,}$/.test(val),
        "Bitte gib eine gültige Telefonnummer ein",
      ),
    billingSameAsShipping: z.boolean(),
    shipping: addressSchema,
    billing: billingSchema,
  })
  .superRefine(({ billingSameAsShipping, shipping, billing }, ctx) => {
    for (const { field, message } of addressFormatIssues(shipping)) {
      ctx.addIssue({ code: "custom", path: ["shipping", field], message });
    }

    if (billingSameAsShipping) return;

    for (const { field, message } of addressFormatIssues(billing)) {
      ctx.addIssue({ code: "custom", path: ["billing", field], message });
    }

    const required: [keyof typeof billing, string][] = [
      ["firstName", "Vorname ist erforderlich"],
      ["lastName", "Nachname ist erforderlich"],
      ["address", "Adresse ist erforderlich"],
      ["postalCode", "PLZ ist erforderlich"],
      ["city", "Stadt ist erforderlich"],
      ["country", "Land ist erforderlich"],
    ];

    for (const [field, message] of required) {
      if (!billing[field]) {
        ctx.addIssue({ code: "custom", path: ["billing", field], message });
      }
    }
  });

const EMPTY_ADDRESS: AddressValues = {
  firstName: "",
  lastName: "",
  address: "",
  company: "",
  postalCode: "",
  city: "",
  country: "",
  province: "",
};

function mapAddress(
  addr?: StoreCart["shipping_address"] | null,
): AddressValues {
  return {
    firstName: addr?.first_name ?? "",
    lastName: addr?.last_name ?? "",
    address: addr?.address_1 ?? "",
    company: addr?.company ?? "",
    postalCode: addr?.postal_code ?? "",
    city: addr?.city ?? "",
    country: addr?.country_code ?? "",
    province: addr?.province ?? "",
  };
}

interface ShippingAddressStepProps {
  cart: StoreCart | null;
  countries: RegionCountry[];
  defaultCountry: string;
  mode: "edit" | "read";
  onContinue?: () => void;
  onEdit?: () => void;
}

const ReadOnlyView = ({
  cart,
  onEdit,
}: {
  cart: StoreCart;
  onEdit?: () => void;
}) => {
  const isBillingSame = isSameAddress(
    cart.shipping_address,
    cart.billing_address,
  );
  const summary = [...formatAddressLines(cart.shipping_address), cart.email]
    .filter(Boolean)
    .join(" · ");

  return (
    <CheckoutStep number={1} title="Adresse" state="done" onEdit={onEdit}>
      <p className="checkout-line">{summary}</p>
      {!isBillingSame && (
        <p className="checkout-line checkout-line--small">
          Rechnungsadresse:{" "}
          {formatAddressLines(cart.billing_address).join(" · ")}
        </p>
      )}
    </CheckoutStep>
  );
};

export const ShippingAddressStep = ({
  cart,
  countries,
  defaultCountry,
  mode,
  onContinue,
  onEdit,
}: ShippingAddressStepProps) => {
  const [submitError, setSubmitError] = useState("");
  const cartInitialized = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(formSchema),
    shouldFocusError: false,
    defaultValues: {
      email: "",
      phone: "",
      billingSameAsShipping: true,
      shipping: { ...EMPTY_ADDRESS, country: defaultCountry },
      billing: { ...EMPTY_ADDRESS, country: defaultCountry },
    },
  });

  // Populate form from saved cart address on first load / after refresh
  useEffect(() => {
    if (!cart || cartInitialized.current) return;
    cartInitialized.current = true;

    const shipping = cart.shipping_address;
    if (!shipping?.first_name) return; // No saved address yet, keep empty defaults

    const billing = cart.billing_address;
    const billingSame =
      !billing?.first_name || isSameAddress(shipping, billing);

    reset({
      email: cart.email ?? "",
      phone: shipping.phone ?? "",
      billingSameAsShipping: billingSame,
      shipping: mapAddress(shipping),
      billing: billingSame ? mapAddress(shipping) : mapAddress(billing),
    });
  }, [cart, reset]);

  const billingSameAsShipping = watch("billingSameAsShipping");

  // react-hook-form would focus the field that was registered first (e-mail),
  // not the first one on the page.
  const focusFirstError = () =>
    requestAnimationFrame(() =>
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus(),
    );

  const onSubmit = async (data: CheckoutFormValues) => {
    if (isSubmitting) return;
    setSubmitError("");
    try {
      const shippingAddress = {
        first_name: data.shipping.firstName,
        last_name: data.shipping.lastName,
        address_1: data.shipping.address,
        company: data.shipping.company || undefined,
        postal_code: data.shipping.postalCode,
        city: data.shipping.city,
        country_code: data.shipping.country,
        province: data.shipping.province || undefined,
        phone: data.phone || undefined,
      };

      await updateCartAddress({
        email: data.email,
        shipping_address: shippingAddress,
        billing_address: data.billingSameAsShipping
          ? shippingAddress
          : {
              first_name: data.billing.firstName,
              last_name: data.billing.lastName,
              address_1: data.billing.address,
              company: data.billing.company || undefined,
              postal_code: data.billing.postalCode,
              city: data.billing.city,
              country_code: data.billing.country,
              province: data.billing.province || undefined,
            },
      });

      onContinue?.();
    } catch (error) {
      console.error("Failed to update shipping address:", error);
      setSubmitError(
        "Adresse konnte nicht gespeichert werden. Bitte versuche es erneut.",
      );
    }
  };

  if (mode === "read" && cart) {
    return <ReadOnlyView cart={cart} onEdit={onEdit} />;
  }

  return (
    <CheckoutStep number={1} title="Adresse" state="active">
      <form
        ref={formRef}
        onSubmit={handleSubmit(onSubmit, focusFirstError)}
        noValidate
      >
        <div className="shop-stack">
          <AddressFields
            prefix="shipping"
            register={register}
            errors={errors.shipping ?? {}}
            countries={countries}
          />

          {/* Email / Phone */}
          <div className="form-grid">
            <div className={FIELD}>
              <label htmlFor="checkout-email">
                E-Mail *{" "}
                <span className="field-note">für die Bestellbestätigung</span>
              </label>
              {/* biome-ignore lint/correctness/useUniqueElementIds: feste ID für label/aria-Verknüpfung, Komponente wird pro Seite nur einmal gerendert */}
              <input
                id="checkout-email"
                type="email"
                autoComplete="email"
                {...register("email")}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={
                  errors.email ? "checkout-email-error" : undefined
                }
              />
              {errors.email && (
                // biome-ignore lint/correctness/useUniqueElementIds: feste ID für aria-describedby, Komponente wird pro Seite nur einmal gerendert
                <p className={ERROR_CLASS} id="checkout-email-error">
                  {errors.email.message}
                </p>
              )}
            </div>
            <div className={`${FIELD} field--half`}>
              <label htmlFor="checkout-phone">
                Telefon <span className="field-note">(optional)</span>
              </label>
              {/* biome-ignore lint/correctness/useUniqueElementIds: feste ID für label/aria-Verknüpfung, Komponente wird pro Seite nur einmal gerendert */}
              <input
                id="checkout-phone"
                type="tel"
                autoComplete="tel"
                {...register("phone")}
                aria-invalid={errors.phone ? true : undefined}
                aria-describedby={
                  errors.phone ? "checkout-phone-error" : undefined
                }
              />
              {errors.phone && (
                // biome-ignore lint/correctness/useUniqueElementIds: feste ID für aria-describedby, Komponente wird pro Seite nur einmal gerendert
                <p className={ERROR_CLASS} id="checkout-phone-error">
                  {errors.phone.message}
                </p>
              )}
            </div>
          </div>

          {/* Billing same as shipping */}
          <label className="checkout-check">
            <input type="checkbox" {...register("billingSameAsShipping")} />
            <span>Rechnungsadresse entspricht der Lieferadresse</span>
          </label>

          {/* Billing address section */}
          {!billingSameAsShipping && (
            <div className="checkout-billing">
              <h3>Rechnungsadresse</h3>
              <AddressFields
                prefix="billing"
                register={register}
                errors={errors.billing ?? {}}
                countries={countries}
              />
            </div>
          )}

          {submitError && (
            <p className={ERROR_CLASS} role="alert">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            aria-disabled={isSubmitting}
            className="btn btn--primary btn--block"
          >
            {isSubmitting ? "Wird gespeichert..." : "Weiter zur Lieferung"}
          </button>
        </div>
      </form>
    </CheckoutStep>
  );
};
