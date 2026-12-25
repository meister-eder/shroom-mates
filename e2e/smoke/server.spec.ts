import { expect, test } from "@playwright/test";
import { OUTAGE_PORT } from "../servers";
import { MOCK, WEB } from "../visual/routes";

const OUTAGE = `http://localhost:${OUTAGE_PORT}`;

for (const path of [
  "/shop/",
  "/shop/lions-mane-tinktur/",
  "/shop/order/order_x/",
]) {
  test(`Backend-Ausfall: ${path} antwortet mit 503`, async ({ request }) => {
    const res = await request.get(`${OUTAGE}${path}`);
    expect(res.status()).toBe(503);
    expect(res.headers()["retry-after"]).toBeTruthy();
    expect(await res.text()).toContain("Hier hakt es gerade.");
  });
}

test("Backend-Ausfall: leerer Pilzkorb bleibt nicht im Ladezustand", async ({
  page,
}) => {
  await page.goto(`${OUTAGE}/shop/cart/`);
  await expect(
    page.getByRole("heading", { name: "Hier wächst noch nichts." }).first(),
  ).toBeVisible();
});

test("/_image: nur eigene Uploads, begrenzte Größe und Formate", async ({
  request,
}) => {
  const status = async (href: string, rest: string) =>
    (
      await request.get(
        `${WEB}/_image/?href=${encodeURIComponent(href)}&${rest}`,
      )
    ).status();
  const upload = `${MOCK}/static/a.jpg`;
  expect(await status(upload, "w=300&f=webp")).toBe(200);
  expect(await status(upload, "w=300&f=svg")).toBe(400);
  expect(await status(upload, "w=300&f=avif")).toBe(400);
  expect(await status(`${MOCK}/store/products`, "w=300&f=webp")).toBe(403);
  expect(await status("http://localhost:8000/", "w=300&f=webp")).toBe(403);

  // Ein Original mit 3000 x 4000 px wird höchstens 1600 px groß ausgeliefert.
  const shop = await (await request.get(`${WEB}/shop/`)).text();
  const large = shop.match(/_astro%2Fschneidebrett\.[^&]+?\.jpg/)?.[0];
  expect(large).toBeTruthy();
  const png = await (
    await request.get(`${WEB}/_image/?href=%2F${large}&w=6000&h=8000&f=png`)
  ).body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 1600]);
});

test("Alle /_image-Adressen des Shops funktionieren", async ({ request }) => {
  for (const path of [
    "/shop/",
    "/shop/rosenseitling-growkit/",
    "/gibt-es-nicht/",
  ]) {
    const html = await (await request.get(`${WEB}${path}`)).text();
    const urls = new Set(
      [...html.matchAll(/\/_image\/\?[^" ,]+/g)].map(([u]) =>
        u.replaceAll("&amp;", "&").replaceAll("&#38;", "&"),
      ),
    );
    expect(urls.size, path).toBeGreaterThan(0);
    for (const url of urls)
      expect((await request.get(`${WEB}${url}`)).status(), url).toBe(200);
  }
});
