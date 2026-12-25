import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, ProductStatus } from "@medusajs/framework/utils";
import {
  createShippingOptionsWorkflow,
  updateProductsWorkflow,
  updateProductVariantsWorkflow,
} from "@medusajs/medusa/core-flows";
import { PICKUP_OPTION } from "../lib/pickup";
import { PRODUCT_TEXTS } from "../lib/product-texts";

/** Old seed prices; a price changed in the admin since is left alone. */
const OLD_KIT_PRICES: Record<string, number> = {
  "lions-mane-growkit": 19.95,
  "white-pearl-growkit": 14.95,
  "rosenseitling-growkit": 14.95,
};
const KIT_PRICE = 25;

/**
 * Growkits cost 25 €, orders can be picked up, and the Reishi-Cordyceps tincture
 * is taken off sale (Cordyceps militaris is an unauthorised novel food in the
 * EU). Runs once per database.
 */
export default async function pricesPickupCordyceps({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const imageBase = `${(process.env.MEDUSA_BACKEND_URL || "http://localhost:9000").replace(/\/+$/, "")}/static/seed`;

  const { data: products } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "status", "metadata", "images.url", "variants.id", "variants.prices.*"],
  });

  for (const product of products) {
    const old = OLD_KIT_PRICES[product.handle];
    if (!old) continue;
    const { schwierigkeit } = PRODUCT_TEXTS[product.handle as "white-pearl-growkit"].metadata;
    if (!product.metadata?.schwierigkeit) {
      await updateProductsWorkflow(container).run({
        input: { products: [{ id: product.id, metadata: { ...product.metadata, schwierigkeit } }] },
      });
    }
    // `prices` comes from the pricing module and is missing in the variant type
    const variants = product.variants as unknown as {
      id: string;
      prices?: { amount: number; currency_code: string }[];
    }[];
    for (const variant of variants) {
      const price = variant.prices?.find((p) => p.currency_code === "eur");
      if (price?.amount !== old) continue;
      await updateProductVariantsWorkflow(container).run({
        input: {
          product_variants: [
            { id: variant.id, prices: [{ amount: KIT_PRICE, currency_code: "eur" }] },
          ],
        },
      });
      logger.info(`${product.handle}: ${old} -> ${KIT_PRICE} EUR`);
    }
  }

  const cordyceps = products.find((p) => p.handle === "reishi-cordyceps-tinktur");
  if (cordyceps?.status === ProductStatus.PUBLISHED) {
    await updateProductsWorkflow(container).run({
      input: { products: [{ id: cordyceps.id, status: ProductStatus.DRAFT }] },
    });
    logger.info("reishi-cordyceps-tinktur: set to draft");
  }

  // Its second photo also shows the Cordyceps bottle
  const lionsMane = products.find((p) => p.handle === "lions-mane-tinktur");
  if (lionsMane?.images?.some((i) => i?.url?.endsWith("/static/seed/tinkturen.jpeg"))) {
    const url = `${imageBase}/tinktur-lions-mane.jpg`;
    await updateProductsWorkflow(container).run({
      input: { products: [{ id: lionsMane.id, thumbnail: url, images: [{ url }] }] },
    });
  }

  const { data: options } = await query.graph({
    entity: "shipping_option",
    fields: ["name", "service_zone_id", "shipping_profile_id", "provider_id"],
  });
  const standard = options.find((o) => /standard/i.test(o.name));
  if (standard && !options.some((o) => o.name === PICKUP_OPTION.name)) {
    await createShippingOptionsWorkflow(container).run({
      input: [
        {
          name: PICKUP_OPTION.name,
          type: PICKUP_OPTION.type,
          price_type: "flat",
          provider_id: standard.provider_id,
          service_zone_id: standard.service_zone_id,
          shipping_profile_id: standard.shipping_profile_id,
          prices: [{ currency_code: "eur", amount: 0 }],
          rules: [
            { attribute: "enabled_in_store", value: "true", operator: "eq" },
            { attribute: "is_return", value: "false", operator: "eq" },
          ],
        },
      ],
    });
    logger.info(`Shipping option created: ${PICKUP_OPTION.name}`);
  }
}
