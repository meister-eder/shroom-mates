import { expect, test } from "@playwright/test";
import growkitsPage from "../fixtures/growkits-page.json" with { type: "json" };
import { WEB } from "../visual/routes";

/**
 * CMS-Vorschau: /vorschau/render/ rendert die echte Seitenkomponente mit den
 * Daten aus dem Editor. Fixture = Frontmatter von
 * apps/web/src/content/growkits-page/content.md (bei Schema-Änderungen anpassen).
 */
const URL = `${WEB}/vorschau/render/`;
const JSON_HEADERS = { "Content-Type": "application/json", "X-Preview": "1" };
const payload = (data: unknown) =>
  JSON.stringify({ file: "growkits-page", data });

test.describe("CMS-Vorschau", () => {
  test("rendert die Seite mit geänderter Überschrift", async ({ request }) => {
    const res = await request.post(URL, {
      headers: JSON_HEADERS,
      data: payload({ ...growkitsPage, heroHeadline: "Vorschau-Testzeile" }),
    });
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("Vorschau-Testzeile");
    expect(html).toContain('id="kits"');
    expect(html).toContain('<base href="/">');
    expect(html).not.toMatch(/<script/i);
    expect(res.headers()["content-security-policy"]).toContain("sandbox;");
    expect(res.headers()["x-robots-tag"]).toBe("noindex");
    expect(res.headers()["cache-control"]).toBe("no-store");
  });

  test("ohne X-Preview: 400", async ({ request }) => {
    const res = await request.post(URL, {
      headers: { "Content-Type": "application/json" },
      data: payload(growkitsPage),
    });
    expect(res.status()).toBe(400);
  });

  test("ungültige Daten: 422 mit deutscher Meldung", async ({ request }) => {
    const res = await request.post(URL, {
      headers: JSON_HEADERS,
      data: payload({ ...growkitsPage, heroHeadline: undefined }),
    });
    expect(res.status()).toBe(422);
    expect((await res.json()).error).toContain("heroHeadline");
  });

  test("neues, noch nicht gespeichertes Bild: Platzhalter", async ({
    request,
  }) => {
    const res = await request.post(URL, {
      headers: JSON_HEADERS,
      data: payload({
        ...growkitsPage,
        heroImage: "blob:http://localhost/neu",
      }),
    });
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain("data:image/svg+xml");
  });

  test("bösartiger Inhalt blockiert den Server nicht", async ({ request }) => {
    for (const tag of ["<img ", "<script ", "<base "]) {
      const guide = {
        ...growkitsPage.guide,
        intro: [tag.repeat(Math.floor(200_000 / tag.length))],
      };
      const start = Date.now();
      const res = await request.post(URL, {
        headers: JSON_HEADERS,
        data: payload({ ...growkitsPage, guide }),
      });
      expect(res.status()).toBe(200);
      expect(Date.now() - start, tag).toBeLessThan(2000);
    }
  });

  test("zu große Anfrage: abgelehnt, auch ohne Content-Length", async ({
    request,
  }) => {
    const big = payload({ ...growkitsPage, title: "x".repeat(300 * 1024) });
    const res = await request.post(URL, { headers: JSON_HEADERS, data: big });
    expect(res.status()).toBe(413);

    // Ein Stream als Body wird ohne Content-Length (chunked) gesendet.
    const chunk = new TextEncoder().encode("x".repeat(64 * 1024));
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < 160) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const status = await fetch(URL, {
      method: "POST",
      headers: JSON_HEADERS,
      body,
      duplex: "half",
    } as RequestInit)
      .then((r) => r.status)
      .catch(() => "connection closed");
    expect([413, "connection closed"]).toContain(status);
  });
});
