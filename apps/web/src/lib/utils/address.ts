const regionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["de"], { type: "region" })
    : null;

/** German country name for an ISO-2 code, e.g. "de" → "Deutschland". */
export function countryName(iso2?: string | null): string | undefined {
  if (!iso2) return undefined;
  try {
    return regionNames?.of(iso2.toUpperCase()) ?? iso2.toUpperCase();
  } catch {
    return iso2.toUpperCase();
  }
}

type AddressLike = {
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  address_1?: string | null;
  address_2?: string | null;
  postal_code?: string | null;
  city?: string | null;
  province?: string | null;
  country_code?: string | null;
};

/** Address as display lines: name, company, street, postcode + city, country. */
export function formatAddressLines(addr?: AddressLike | null): string[] {
  if (!addr) return [];
  const name = [addr.first_name, addr.last_name].filter(Boolean).join(" ");
  const place = [addr.postal_code, addr.city].filter(Boolean).join(" ");
  return [
    name,
    addr.company,
    addr.address_1,
    addr.address_2,
    place,
    countryName(addr.country_code),
  ].filter((line): line is string => !!line);
}

const ADDRESS_KEYS = [
  "first_name",
  "last_name",
  "company",
  "address_1",
  "address_2",
  "postal_code",
  "city",
  "province",
  "country_code",
] as const satisfies readonly (keyof AddressLike)[];

export function isSameAddress(
  a?: AddressLike | null,
  b?: AddressLike | null,
): boolean {
  if (!a || !b) return false;
  // Unset fields come back as null, undefined or "".
  return ADDRESS_KEYS.every((key) => (a[key] || "") === (b[key] || ""));
}
