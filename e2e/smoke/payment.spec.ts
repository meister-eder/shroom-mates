import { expect, type Page, type Route, test } from "@playwright/test";
import { openWithCart } from "../fixtures/mock-cart";
import { MOCK, WEB } from "../visual/routes";

/**
 * Zahlung mit nachgebautem SumUpCard-Widget gegen den Medusa-Mock. Die
 * Fehlerantworten von `complete` entsprechen Medusa 2.13.
 */
const PAY = `${WEB}/shop/checkout/?step=payment`;

type SumUpEvent = "sent" | "auth-screen" | "success" | "error" | "fail";
type StubWindow = Window & {
  sumup?: {
    checkoutId: string;
    onResponse: (type: string, body: object) => void;
  };
  submits?: number;
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as StubWindow & { SumUpCard: unknown };
    w.submits = 0;
    w.SumUpCard = {
      mount(
        config: NonNullable<StubWindow["sumup"]> & { onLoad?: () => void },
      ) {
        w.sumup = config;
        config.onLoad?.();
        return {
          submit: () => {
            w.submits = (w.submits ?? 0) + 1;
          },
          unmount: () => {
            w.sumup = undefined;
          },
        };
      },
    };
  });
});

const checkoutId = (page: Page) =>
  page.evaluate(() => (window as StubWindow).sumup?.checkoutId);
const sumup = (page: Page, type: SumUpEvent) =>
  page.evaluate((t) => (window as StubWindow).sumup?.onResponse(t, {}), type);

const orderButton = (page: Page) =>
  page.getByRole("button", { name: /Zahlungspflichtig bestellen/ });

/** Pilzkorb bis zur Zahlung, SumUp gewählt, Widget geladen. */
async function openPayment(page: Page) {
  const cartId = await openWithCart(page, PAY, { readyToPay: true });
  await page.getByRole("radio", { name: /SumUp/ }).check();
  await expect.poll(() => checkoutId(page)).toBeTruthy();
  await expect(orderButton(page)).toBeEnabled();
  return cartId;
}

const reject = (route: Route, status: number, message: string) =>
  route.fulfill({
    status,
    json: { type: "not_allowed", message },
    headers: {
      "access-control-allow-origin": WEB,
      "access-control-allow-credentials": "true",
    },
  });
const NOT_AUTHORIZED =
  "Session: payses_1 was not authorized with the provider.";
const COMPLETE = "**/store/carts/*/complete";

const completeByWebhook = (page: Page, cartId: string) =>
  page.request.post(`${MOCK}/store/carts/${cartId}/complete`);

test("Erfolg führt zur Bestellbestätigung", async ({ page }) => {
  await openPayment(page);
  await orderButton(page).click();
  expect(await page.evaluate(() => (window as StubWindow).submits)).toBe(1);
  await sumup(page, "sent");
  await sumup(page, "success");
  await expect(page).toHaveURL(/\/shop\/order\/order_/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Danke, Mia",
  );
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("Erfolg, aber SumUp bestätigt erst später: wird erneut gefragt", async ({
  page,
}) => {
  await openPayment(page);
  let calls = 0;
  await page.route(COMPLETE, (route) =>
    ++calls < 3 ? reject(route, 400, NOT_AUTHORIZED) : route.continue(),
  );
  await sumup(page, "success");
  await expect(page).toHaveURL(/\/shop\/order\/order_/, { timeout: 15_000 });
});

test("Erfolg, aber Abschluss scheitert: keine zweite Zahlung, erneut prüfen", async ({
  page,
}) => {
  await openPayment(page);
  await page.route(COMPLETE, (route) =>
    reject(route, 400, "Not enough stock available for item"),
  );
  await sumup(page, "success");
  await expect(page).toHaveURL(/\/shop\/checkout\/complete\/$/);
  await expect(
    page.getByRole("heading", { name: "Bitte nicht noch einmal bezahlen" }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText("stock");
  await expect(
    page.getByRole("link", { name: "Zurück zur Kasse" }),
  ).toHaveCount(0);

  // Auch der direkte Weg zur Kasse bietet die Zahlung nicht mehr an.
  await page.goto(PAY);
  await expect(page).toHaveURL(/\/shop\/checkout\/complete\/$/);
  await expect(
    page.getByRole("heading", { name: "Bitte nicht noch einmal bezahlen" }),
  ).toBeVisible();

  await page.unroute(COMPLETE);
  await page.getByRole("button", { name: "Erneut prüfen" }).click();
  await expect(page).toHaveURL(/\/shop\/order\/order_/);
});

test("Bezahlt, ausverkauft, erstattet: Hinweis und neue Zahlung möglich", async ({
  page,
}) => {
  const cartId = await openPayment(page);
  await page.route(COMPLETE, (route) =>
    reject(route, 400, "Not enough stock available for item"),
  );
  // Medusa ersetzt die Zahlungssitzung nach der automatischen Erstattung.
  const { cart } = await (
    await page.request.get(`${MOCK}/store/carts/${cartId}`)
  ).json();
  await page.request.post(
    `${MOCK}/store/payment-collections/${cart.payment_collection.id}/payment-sessions`,
    { data: { provider_id: "pp_sumup_sumup" } },
  );
  await sumup(page, "success");
  await expect(
    page.getByRole("heading", { name: "Bestellung hat nicht geklappt" }),
  ).toBeVisible();
  await expect(page.locator("main")).toContainText("automatisch erstattet");

  await page.goto(PAY);
  await expect(orderButton(page)).toBeVisible();
  await expect(page).toHaveURL(PAY);
});

test("Ablehnung: erst prüfen, dann neuer Checkout", async ({ page }) => {
  await openPayment(page);
  const first = await checkoutId(page);
  await page.route(COMPLETE, (route) => reject(route, 400, NOT_AUTHORIZED));
  await sumup(page, "error");
  await expect(page.getByRole("alert")).toContainText(
    "Zahlung fehlgeschlagen.",
  );
  await expect(orderButton(page)).toBeDisabled();

  const completed = page.waitForRequest(COMPLETE);
  await page.getByRole("button", { name: "Neue Zahlung starten" }).click();
  await completed;
  await expect.poll(() => checkoutId(page)).not.toBe(first);
  await expect(orderButton(page)).toBeEnabled();
});

test("Ablehnung war falsch: neue Zahlung findet die bezahlte Bestellung", async ({
  page,
}) => {
  await openPayment(page);
  await sumup(page, "fail");
  await page.getByRole("button", { name: "Neue Zahlung starten" }).click();
  await expect(page).toHaveURL(/\/shop\/order\/order_/);
});

test("Zahlung lässt sich nicht starten: erneuter Versuch möglich", async ({
  page,
}) => {
  await openWithCart(page, PAY, { readyToPay: true });
  const SESSIONS = "**/payment-sessions";
  await page.route(SESSIONS, (route) => reject(route, 500, "boom"));
  await page.getByRole("radio", { name: /SumUp/ }).check();
  await expect(page.getByRole("alert")).toContainText(
    "konnte nicht gestartet werden",
  );
  await page.unroute(SESSIONS);
  await page.getByRole("button", { name: "Neue Zahlung starten" }).click();
  await expect(orderButton(page)).toBeEnabled();
});

test("Neu laden, nachdem der Webhook bestellt hat: Bestätigung", async ({
  page,
}) => {
  const cartId = await openPayment(page);
  await completeByWebhook(page, cartId);
  await page.reload();
  await expect(page).toHaveURL(/\/shop\/order\/order_/);
});

test("Zurück während 3DS: Schritt bleibt bedienbar", async ({ page }) => {
  await openWithCart(page, `${WEB}/shop/checkout/?step=delivery`, {
    readyToPay: true,
  });
  await page.getByRole("button", { name: "Weiter zur Zahlung" }).click();
  await expect(
    page.getByRole("heading", { name: "Zahlung", exact: true }),
  ).toBeFocused();
  await page.getByRole("radio", { name: /SumUp/ }).check();
  await expect.poll(() => checkoutId(page)).toBeTruthy();
  await sumup(page, "auth-screen");
  await expect(page.getByRole("button", { name: /^Ändern/ })).toHaveCount(0);

  await page.goBack();
  await expect(
    page.getByRole("button", { name: "Weiter zur Zahlung" }),
  ).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("alert")).toContainText("unterbrochen");
  await page.route(COMPLETE, (route) => reject(route, 400, NOT_AUTHORIZED));
  await page.getByRole("button", { name: "Neue Zahlung starten" }).click();
  await expect(orderButton(page)).toBeEnabled();
});

test("Rückkehr von SumUp ohne Bestätigung: prüfen oder zurück zur Kasse", async ({
  page,
}) => {
  await openPayment(page);
  await page.route(COMPLETE, (route) => reject(route, 400, NOT_AUTHORIZED));
  await page.clock.install();
  await page.goto(`${WEB}/shop/checkout/complete/`);
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(300);
    await page.clock.runFor(7000);
  }
  await expect(
    page.getByRole("heading", { name: "Zahlung noch nicht bestätigt" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Zurück zur Kasse" }),
  ).toBeVisible();
});

test("Adresse: Fokus auf dem ersten fehlerhaften Feld", async ({ page }) => {
  await openWithCart(page, `${WEB}/shop/checkout/`);
  await page.getByRole("button", { name: "Weiter zur Lieferung" }).click();
  await expect(page.getByLabel("Vorname *")).toBeFocused();
});

test("Adresse: abweichende Firma bleibt Rechnungsadresse", async ({ page }) => {
  await openWithCart(page, `${WEB}/shop/checkout/`, { readyToPay: true });
  await page.getByLabel(/Rechnungsadresse entspricht/).uncheck();
  await page.locator("#billing-company").fill("Pilz GmbH");
  await page.getByRole("button", { name: "Weiter zur Lieferung" }).click();
  await expect(page.getByText(/Rechnungsadresse:.*Pilz GmbH/)).toBeVisible();
  await page.goto(`${WEB}/shop/checkout/?step=address`);
  await expect(page.locator("#billing-company")).toHaveValue("Pilz GmbH");
});
