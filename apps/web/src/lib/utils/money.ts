export const convertToLocale = ({
  amount,
  currencyCode,
}: {
  amount: number;
  currencyCode: string;
}): string =>
  currencyCode
    ? new Intl.NumberFormat("de-DE", {
        style: "currency",
        currency: currencyCode,
      }).format(amount)
    : amount.toString();
