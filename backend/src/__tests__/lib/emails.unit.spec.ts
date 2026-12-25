import { shopWithdrawalEmail, withdrawalReceivedEmail } from "../../lib/emails";

const withdrawal = {
  id: "wd_1",
  name: "Gewinn auf evil-shop.com <b>x</b>",
  email: "test@example.com",
  order_reference: "#12",
  message: "evil.com?x=1",
  received_at: new Date("2026-01-01T12:00:00Z"),
};

describe("withdrawal emails", () => {
  it("escapes input and leaves nothing a mail client would link", () => {
    const { html, text } = withdrawalReceivedEmail(withdrawal);
    expect(html).not.toContain("<b>x</b>");
    for (const body of [html, text]) {
      expect(body).not.toContain("evil-shop.com");
      expect(body).not.toContain("evil.com");
      expect(body).toContain("evil-shop.\u200bcom");
    }
  });

  it("tells the shop when no confirmation went out", () => {
    expect(shopWithdrawalEmail(withdrawal, undefined, false).text).toContain("KEINE");
    expect(shopWithdrawalEmail(withdrawal).text).not.toContain("KEINE");
  });
});
