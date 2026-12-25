import { expect, test } from "@playwright/test";
import { WEB } from "../visual/routes";

test.use({ viewport: { width: 390, height: 844 } });

test("Kasse wählt Standardversand vor, nicht die kostenlose Abholung", async ({
  page,
}) => {
  await page.goto(`${WEB}/shop/white-pearl-growkit/`);
  await page.locator('.buy-bar__add[aria-disabled="false"]').click();
  await page.getByRole("link", { name: "Zum Pilzkorb" }).click();
  await page.waitForURL("**/shop/cart/");
  await page.goto(`${WEB}/shop/checkout/`);
  await page.fill("#shipping-firstName", "Test");
  await page.fill("#shipping-lastName", "Person");
  await page.fill("#shipping-address", "Testweg 1");
  await page.fill("#shipping-postalCode", "04179");
  await page.fill("#shipping-city", "Leipzig");
  await page.fill("#checkout-email", "test@example.com");
  await page.locator('main button[type="submit"]').first().click();
  await expect(page.getByRole("radio", { name: /Standard/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Abholung/ })).not.toBeChecked();

  // Prices must not be cut off at the edge of the card
  const cut = await page
    .locator(".checkout-options .optcard")
    .evaluateAll(
      (cards) =>
        cards.filter(
          (c) =>
            c.getBoundingClientRect().right >
            (c.closest("section, .cstep")?.getBoundingClientRect().right ?? 0),
        ).length,
    );
  expect(cut).toBe(0);
});
