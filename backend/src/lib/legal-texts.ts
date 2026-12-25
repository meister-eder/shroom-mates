import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The legal texts of the website (packages/ui/src/legal/*.md) for the order
 * confirmation: buyers must get them on a durable medium (§ 312f BGB).
 * In the image they are copied to ./legal (backend/Dockerfile).
 */
const DIRS = [join(process.cwd(), "legal"), join(process.cwd(), "../packages/ui/src/legal")];

export type LegalText = { title: string; html: string; text: string };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Open points stay visible in drafts: <mark …>offen: X</mark> becomes "[offen: X]". */
const plain = (md: string) => md.replace(/<mark[^>]*>(.*?)<\/mark>/g, "[$1]").replace(/\\\*/g, "*");

/** Covers the Markdown these texts use: headings, lists, links and paragraphs. */
export function renderLegal(title: string, md: string, siteUrl: string): LegalText {
  const abs = (href: string) => (href.startsWith("/") ? siteUrl.replace(/\/+$/, "") + href : href);
  const inline = (s: string) =>
    esc(s).replace(LINK, (_, label: string, href: string) => `<a href="${abs(href)}">${label}</a>`);

  const html: string[] = [];
  const text: string[] = [];
  for (const block of plain(md).split(/\n\s*\n/)) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) continue;

    const flush = (kind: "p" | "ol" | "ul" | "h", items: string[]) => {
      if (kind === "h") html.push(`<p style="margin:16px 0 4px;font-weight:700;">${inline(items[0])}</p>`);
      else if (kind === "p") html.push(`<p style="margin:0 0 8px;">${items.map(inline).join("<br>")}</p>`);
      else
        html.push(
          `<${kind} style="margin:0 0 8px;padding-left:20px;">${items.map((i) => `<li>${inline(i)}</li>`).join("")}</${kind}>`,
        );
    };

    let kind: "p" | "ol" | "ul" | "h" | null = null;
    let items: string[] = [];
    for (const line of lines) {
      const [next, value]: ["p" | "ol" | "ul" | "h", string] = /^#+\s/.test(line)
        ? ["h", line.replace(/^#+\s+/, "")]
        : /^\d+\.\s/.test(line)
          ? ["ol", line.replace(/^\d+\.\s+/, "")]
          : /^-\s/.test(line)
            ? ["ul", line.replace(/^-\s+/, "")]
            : ["p", line];
      if (kind && (next !== kind || next === "h")) {
        flush(kind, items);
        items = [];
      }
      kind = next;
      items.push(value);
    }
    if (kind) flush(kind, items);

    text.push(
      lines
        .map((l) => l.replace(/^#+\s+/, ""))
        .join("\n")
        .replace(LINK, (_, label: string, href: string) => `${label} (${abs(href)})`),
    );
  }
  return { title, html: html.join("\n"), text: text.join("\n\n") };
}

/** Withdrawal instructions (with model form) and terms, as sent to buyers. */
export function legalTextsForOrder(siteUrl: string): LegalText[] {
  const dir = DIRS.find((d) => existsSync(join(d, "agb.md")));
  if (!dir) throw new Error(`Legal texts not found in ${DIRS.join(" or ")}`);
  const read = (name: string) => readFileSync(join(dir, `${name}.md`), "utf8");
  return [
    renderLegal("Widerrufsbelehrung", read("widerruf"), siteUrl),
    renderLegal("Allgemeine Geschäftsbedingungen", read("agb"), siteUrl),
  ];
}
