import type { Page } from "@playwright/test";
import { MOCK } from "../visual/routes";

const ADDRESS = {
  first_name: "Mia",
  last_name: "Muster",
  address_1: "Pilzweg 1",
  postal_code: "04179",
  city: "Leipzig",
  country_code: "de",
};

/** Legt im Medusa-Mock einen Pilzkorb an (optional bis zur Zahlung) und öffnet eine Seite damit. */
export async function openWithCart(
  page: Page,
  url: string,
  { readyToPay = false } = {},
): Promise<string> {
  const post = async (path: string, data: object) =>
    (await page.request.post(`${MOCK}${path}`, { data })).json();
  const { products } = await (
    await page.request.get(
      `${MOCK}/store/products?handle=rosenseitling-growkit`,
    )
  ).json();
  const { cart } = await post("/store/carts", { region_id: "reg_de" });
  await post(`/store/carts/${cart.id}/line-items`, {
    variant_id: products[0].variants[0].id,
    quantity: 1,
  });
  if (readyToPay) {
    await post(`/store/carts/${cart.id}`, {
      email: "mia@example.com",
      shipping_address: ADDRESS,
      billing_address: ADDRESS,
    });
    await post(`/store/carts/${cart.id}/shipping-methods`, {
      option_id: "so_standard",
    });
  }
  // Einmalig setzen (kein addInitScript): Die Seite darf die ID selbst löschen.
  await page.goto(new URL("/agb/", url).href);
  await page.evaluate((id) => localStorage.setItem("cart_id", id), cart.id);
  await page.goto(url);
  return cart.id;
}
