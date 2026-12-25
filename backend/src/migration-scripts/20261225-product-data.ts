import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, ProductStatus } from "@medusajs/framework/utils";
import {
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  updateProductsWorkflow,
} from "@medusajs/medusa/core-flows";
import { PRODUCT_TEXTS, type ProductText } from "../lib/product-texts";

/** Start of the old seed texts. A product whose text was edited since is left alone. */
const OLD: Record<string, { start: string; becomes?: keyof typeof PRODUCT_TEXTS }> = {
  "lions-mane": { start: "Hericium erinaceus — der Löwenmähnen-Pilz" },
  pioppino: { start: "Cyclocybe aegerita — der Pappel-Schüppling" },
  "black-pearl-auster": { start: "Pleurotus ostreatus var. — dunkelbraune" },
  "white-pearl-auster": { start: "Pleurotus ostreatus — hell-cremefarbene" },
  "lions-mane-growkit": { start: "Züchte deinen eigenen Lion's Mane" },
  // One product stood for two kits; it becomes the White Pearl kit
  "austernseitlinge-growkit": {
    start: "Züchte deine eigenen Austernpilze!",
    becomes: "white-pearl-growkit",
  },
  "lions-mane-tinktur": { start: "Hochdosierter Doppelextrakt" },
  "reishi-cordyceps-tinktur": { start: "Kraftvolle Kombination" },
  "getrockneter-pilz-mix": { start: "Perfekt zum verfeiner" },
};

/** First and second photo; until now several products shared one */
const IMAGES: Record<string, string[]> = {
  "lions-mane-growkit": ["lions_mane.jpg", "growkits.jpg"],
  "white-pearl-growkit": ["white_pearl.jpg", "growkits.jpg"],
  "lions-mane-tinktur": ["tinktur-lions-mane.jpg", "tinkturen.jpeg"],
  "reishi-cordyceps-tinktur": ["tinktur-reishi-cordyceps.jpg", "tinkturen.jpeg"],
};

/** Product texts in our own words and one growkit product per variety. Runs once per database. */
export default async function productData({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const image = (file: string) => ({
    url: `${(process.env.MEDUSA_BACKEND_URL || "http://localhost:9000").replace(/\/+$/, "")}/static/seed/${file}`,
  });

  const { data: products } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "handle",
      "description",
      "metadata",
      "categories.id",
      "sales_channels.id",
      "shipping_profile.id",
      "variants.prices.amount",
      "variants.prices.currency_code",
    ],
  });

  for (const product of products) {
    const old = OLD[product.handle];
    if (!old || !product.description?.startsWith(old.start)) continue;
    const handle = old.becomes ?? (product.handle as keyof typeof PRODUCT_TEXTS);
    const { metadata, ...text }: ProductText = PRODUCT_TEXTS[handle];
    const images = IMAGES[handle]?.map(image);
    // Without any price nobody can buy it: hide it until the admin has one
    const sellable = (product.variants as unknown as { prices?: unknown[] }[]).some(
      (v) => v.prices?.length,
    );
    await updateProductsWorkflow(container).run({
      input: {
        products: [
          {
            id: product.id,
            ...text,
            handle,
            metadata: { ...product.metadata, ...metadata },
            ...(images && { thumbnail: images[0].url, images }),
            ...(!sellable && { status: ProductStatus.DRAFT }),
          },
        ],
      },
    });
    logger.info(`Product text updated: ${handle}${sellable ? "" : " (no price, set to draft)"}`);
  }

  // The second kit, built from the product that covered both so far
  const both = products.find((p) => p.handle === "austernseitlinge-growkit");
  if (!both || products.some((p) => p.handle === "rosenseitling-growkit")) return;
  // `prices` comes from the pricing module and is missing in the variant type
  const [variant] = (both.variants ?? []) as unknown as {
    prices?: { amount: number; currency_code: string }[];
  }[];
  const price = variant?.prices?.find((p) => p.currency_code === "eur")?.amount;
  if (price == null) return;

  await createProductsWorkflow(container).run({
    input: {
      products: [
        {
          ...PRODUCT_TEXTS["rosenseitling-growkit"],
          handle: "rosenseitling-growkit",
          status: ProductStatus.PUBLISHED,
          category_ids: (both.categories ?? []).flatMap((c) => (c ? [c.id] : [])),
          sales_channels: (both.sales_channels ?? []).flatMap((c) => (c ? [{ id: c.id }] : [])),
          shipping_profile_id: both.shipping_profile?.id,
          thumbnail: image("rosenseitling.jpg").url,
          images: [image("rosenseitling.jpg"), image("growkits.jpg")],
          options: [{ title: "Größe", values: ["Standard"] }],
          variants: [
            {
              title: "Standard",
              sku: "GROWKIT-ROSENSEITLING",
              options: { Größe: "Standard" },
              prices: [{ amount: price, currency_code: "eur" }],
            },
          ],
        },
      ],
    },
  });

  // Stock 0: the mycelium dies in the cold, so it is not shipped in winter
  const { data: items } = await query.graph({
    entity: "inventory_item",
    fields: ["id"],
    filters: { sku: "GROWKIT-ROSENSEITLING" },
  });
  const { data: locations } = await query.graph({ entity: "stock_location", fields: ["id"] });
  if (items[0] && locations[0]) {
    await createInventoryLevelsWorkflow(container).run({
      input: {
        inventory_levels: [
          { inventory_item_id: items[0].id, location_id: locations[0].id, stocked_quantity: 0 },
        ],
      },
    });
  }
  logger.info("Product created: rosenseitling-growkit (stock 0 until spring)");
}
