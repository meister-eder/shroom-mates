import { isPrivate, withoutPersonalData } from "../../api/order-privacy";
import { orderPlacedEmail, shipmentEmail } from "../../lib/emails";
import { legalTextsForOrder } from "../../lib/legal-texts";
import { PRODUCT_TEXTS } from "../../lib/product-texts";

const legal = legalTextsForOrder("https://shop.example/");

describe("legal texts in the order confirmation", () => {
  it("contain the withdrawal instructions, the model form and the terms", () => {
    const { html, text } = orderPlacedEmail({ id: "order_1", currency_code: "eur" }, legal);
    for (const body of [html, text]) {
      expect(body).toContain("binnen vierzehn Tagen ohne Angabe von Gründen");
      expect(body).toContain("Muster-Widerrufsformular");
      expect(body).toContain("§ 10 Schlussbestimmungen");
      expect(body).toContain("https://shop.example/widerruf/");
    }
  });

  it("leave no Markdown or draft markup behind", () => {
    for (const { html, text } of legal) {
      expect(html).not.toMatch(/&lt;|<mark|^#|\]\(|\\\*|\*\*/m);
      expect(text).not.toMatch(/<|^#|\]\(|\\\*|\*\*/m);
    }
  });
});

describe("order privacy", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");

  it("hides personal data after a day, and when the age is unknown", () => {
    expect(isPrivate("2026-12-24T12:00:01Z", now)).toBe(false);
    expect(isPrivate("2026-12-24T12:00:00Z", now)).toBe(true);
    expect(isPrivate(undefined, now)).toBe(true);
  });

  it("removes it at any depth and keeps items and totals", () => {
    const body = {
      order: {
        id: "order_1",
        email: "a@b.de",
        total: 29.9,
        cart: { shipping_address: { city: "Leipzig" } },
        shipping_address: { first_name: "A" },
        items: [{ title: "Growkit", quantity: 1, order: { billing_address: {} } }],
      },
    };
    expect(withoutPersonalData(body)).toEqual({
      order: { id: "order_1", total: 29.9, items: [{ title: "Growkit", quantity: 1, order: {} }] },
    });
  });
});

describe("product texts", () => {
  it("make no health claims and use no dashes as punctuation", () => {
    const all = JSON.stringify(PRODUCT_TEXTS);
    expect(all).not.toMatch(/ [–—] |bioverfügbar|wirkung|immunsystem|gesund(?!heit)|hochdosiert|heilt/i);
  });
});

describe("pickup orders", () => {
  const order = {
    id: "order_1",
    display_id: 9,
    currency_code: "eur",
    shipping_methods: [{ name: "Abholung in Leipzig" }],
    shipping_address: { first_name: "Mara", address_1: "Testweg 1" },
  };

  it("get the farm address and no tracking promise", () => {
    const { html, text } = orderPlacedEmail(order);
    for (const body of [html, text]) {
      expect(body).toContain("Franz-Flemming-Straße 25");
      expect(body).not.toMatch(/Sendungsnummer|Testweg|Versand/);
    }
  });

  it("are announced as ready instead of shipped", () => {
    const { subject, text } = shipmentEmail(order, [{ number: "1", url: "https://x" }]);
    expect(subject).toContain("liegt bereit");
    expect(text).not.toMatch(/unterwegs|https/);
    expect(shipmentEmail({ ...order, shipping_methods: [{ name: "Standard Versand" }] }, []).subject).toContain("unterwegs");
  });
});
