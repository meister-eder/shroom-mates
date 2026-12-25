import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";

const VISIBLE_FOR_MS = 24 * 60 * 60 * 1000;

/**
 * Keys that hold personal data or lead to it. `cart` and `cart_id` count too:
 * GET /store/carts/:id returns the same address.
 */
const PERSONAL = new Set([
  "email",
  "customer",
  "customer_id",
  "cart",
  "cart_id",
  "shipping_address",
  "shipping_address_id",
  "billing_address",
  "billing_address_id",
  "delivery_address",
  "addresses",
  "first_name",
  "last_name",
  "company",
  "address_1",
  "address_2",
  "postal_code",
  "city",
  "province",
  "phone",
  "fulfillments",
  "metadata",
  "data",
]);

export const withoutPersonalData = <T>(body: T): T =>
  JSON.parse(JSON.stringify(body, (key, value) => (PERSONAL.has(key) ? undefined : value)));

export const isPrivate = (createdAt: string | Date | null | undefined, now = Date.now()) => {
  const created = createdAt ? new Date(createdAt).getTime() : Number.NaN;
  return !(now - created < VISIBLE_FOR_MS);
};

/**
 * There are no accounts: anyone with the link can open an order. Name, address
 * and email are therefore only shown on the first day. Done here and not in
 * the shop page, because the store API is public as well.
 */
export async function hideOldOrderDetails(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const id = req.params?.id ?? req.path.split("/").filter(Boolean).pop();
  let hide = true;
  try {
    const { data } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({
      entity: "order",
      fields: ["id", "created_at"],
      filters: { id },
    });
    hide = isPrivate(data[0]?.created_at);
  } catch (error) {
    // When in doubt, hide
    req.scope.resolve(ContainerRegistrationKeys.LOGGER).warn(`Order age lookup failed: ${error}`);
  }
  if (hide) {
    const json = res.json.bind(res);
    res.json = (body: unknown) => json(withoutPersonalData(body));
  }
  next();
}
