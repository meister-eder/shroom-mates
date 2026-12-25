import { expect, test } from "@playwright/test";
import { openWithCart } from "../fixtures/mock-cart";
import { MOCK } from "../visual/routes";

const SHOP = process.env.VISUAL_SHOP_URL ?? "http://localhost:8000";

test("Pilzkorb: Sortiment, Produkt, Korb, Kasse", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(`${SHOP}/shop/`);
  await page.locator('a[href$="/shop/rosenseitling-growkit/"]').first().click();
  await expect(page).toHaveURL(/rosenseitling-growkit/);

  const add = page.getByRole("button", { name: "Rein ins Körbchen" });
  await expect(add).toBeEnabled();
  await add.click();

  const headerCart = page.getByRole("button", {
    name: /^Pilzkorb, \d+ Artikel/,
  });
  await expect(headerCart).toHaveAttribute("aria-label", /Pilzkorb, 1 Artikel/);

  await headerCart.click();
  const drawer = page.getByRole("dialog", { name: "Pilzkorb" });
  await expect(drawer).toBeVisible();
  await expect(drawer.locator(".cart-line")).toHaveCount(1);

  await drawer.getByRole("button", { name: "Menge erhöhen" }).click();
  await expect(headerCart).toHaveAttribute("aria-label", /Pilzkorb, 2 Artikel/);

  await page.goto(`${SHOP}/shop/cart/`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/Rosenseitling/).first()).toBeVisible();

  await page.goto(`${SHOP}/shop/checkout/`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Kasse" }),
  ).toBeVisible();
  await expect(page.getByLabel("Vorname *")).toBeVisible();

  expect(errors).toEqual([]);
});

test("Quick-Add im Sortiment zeigt Toast und erhöht den Zähler", async ({
  page,
}) => {
  await page.goto(`${SHOP}/shop/`);
  const quick = page.locator("[data-quick-add]").first();
  await expect(quick).toBeEnabled();
  // Anfrage festhalten, bis der Zwischenzustand geprüft ist
  let release = () => {};
  const checked = new Promise<void>((r) => {
    release = r;
  });
  await page.route(/\/line-items\?/, async (route) => {
    await checked;
    await route.continue();
  });
  await quick.click();
  await expect(quick).toBeFocused();
  await expect(quick).toBeDisabled();
  await expect(quick).toContainText("Wird hinzugefügt");
  release();

  const toast = page.locator(".toast-region .toast");
  await expect(toast).toBeVisible();
  await expect(toast).toContainText("liegt im Körbchen!");
  await expect(
    page.getByRole("button", { name: /^Pilzkorb, 1 Artikel/ }),
  ).toBeVisible();
});

test("Pilzkorb: Drawer verlinkt die Seite, Pille auf /shop/cart/ ist ein Link", async ({
  page,
}) => {
  await page.goto(`${SHOP}/shop/`);
  await page.locator("[data-quick-add]").first().click();
  const pill = page.getByRole("button", { name: /^Pilzkorb, 1 Artikel/ });
  await expect(pill).toBeVisible();
  await pill.click();
  const drawer = page.getByRole("dialog", { name: "Pilzkorb" });
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByRole("link", { name: "Pilzkorb ansehen" }),
  ).toHaveAttribute("href", "/shop/cart/");

  await page.goto(`${SHOP}/shop/cart/`);
  const link = page.getByRole("link", { name: /^Pilzkorb, \d+ Artikel/ });
  await expect(link).toHaveAttribute("href", "/shop/cart/");
  await link.click();
  await expect(page.getByRole("dialog", { name: "Pilzkorb" })).toBeHidden();
  await expect(page).toHaveURL(/\/shop\/cart\/$/);
});

test("Pilzkorb-Seite: Entfernen blendet die Zeile sofort aus", async ({
  page,
}) => {
  await page.goto(`${SHOP}/shop/`);
  const quick = page.locator("[data-quick-add]").first();
  await expect(quick).toBeEnabled();
  await quick.click();
  await expect(page.locator(".toast-region .toast")).toBeVisible();

  await page.goto(`${SHOP}/shop/cart/`);
  const rows = page.locator(".cartpage-item");
  await expect(rows).toHaveCount(1);
  // Slow the sync down: the row must vanish without waiting for it.
  await page.route("**/store/carts/**", async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await page
    .getByRole("button", { name: /aus dem Pilzkorb entfernen/ })
    .click();
  await expect(rows).toHaveCount(0, { timeout: 1000 });
  await expect(
    page.getByRole("heading", { level: 1, name: "Hier wächst noch nichts." }),
  ).toBeVisible();
});

test("Pilzkorb bleibt bei einem Ausfall erhalten", async ({ page }) => {
  const cartId = await openWithCart(page, `${SHOP}/shop/`);
  await page.route("**/store/carts/**", (route) =>
    route.fulfill({
      status: 503,
      json: { message: "down" },
      headers: {
        "access-control-allow-origin": SHOP,
        "access-control-allow-credentials": "true",
      },
    }),
  );
  await page.goto(`${SHOP}/shop/cart/`);
  await expect(
    page.getByRole("heading", { name: "Pilzkorb gerade nicht erreichbar" }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("cart_id"))).toBe(
    cartId,
  );

  await page.unroute("**/store/carts/**");
  await page.getByRole("button", { name: "Erneut versuchen" }).click();
  await expect(page.locator(".cartpage-item")).toHaveCount(1);
});

test("Pilzkorb-Seite: schnelle Klicks ergeben die richtige Menge", async ({
  page,
}) => {
  const cartId = await openWithCart(page, `${SHOP}/shop/cart/`);
  // Die erste Antwort kommt zuletzt, wenn die Anfragen parallel liefen.
  let requests = 0;
  await page.route("**/line-items/*", async (route) => {
    await new Promise((r) => setTimeout(r, requests++ === 0 ? 800 : 50));
    await route.continue();
  });
  const more = page.getByRole("button", { name: "Menge erhöhen" });
  await more.click();
  await more.click();
  await more.click();
  const amount = page.locator(".cartpage-item .qty-stepper > span");
  await expect(amount).toContainText("4");
  await expect(page.locator(".cartpage-item")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await expect(amount).toContainText("4");
  const { cart } = await (
    await page.request.get(`${MOCK}/store/carts/${cartId}`)
  ).json();
  expect(cart.items[0].quantity).toBe(4);
});

test("Drawer: Fehler erscheint als Hinweis, der Fokus bleibt", async ({
  page,
}) => {
  await openWithCart(page, `${SHOP}/shop/`);
  await page.getByRole("button", { name: /^Pilzkorb, 1 Artikel/ }).click();
  await page.route("**/line-items/*", (route) =>
    route.fulfill({
      status: 400,
      json: { message: "Some variant does not have the required inventory" },
      headers: {
        "access-control-allow-origin": SHOP,
        "access-control-allow-credentials": "true",
      },
    }),
  );
  const more = page
    .getByRole("dialog")
    .getByRole("button", { name: "Menge erhöhen" });
  await more.click();
  await expect(page.locator(".toast")).toContainText("nicht mehr genug da");
  await expect(more).toBeFocused();
});
