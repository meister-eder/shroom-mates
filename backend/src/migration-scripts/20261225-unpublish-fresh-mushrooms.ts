import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, ProductStatus } from "@medusajs/framework/utils";
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows";

const FRESH = ["lions-mane", "pioppino", "black-pearl-auster", "white-pearl-auster"];

/**
 * Fresh mushrooms are sold on request only, not in the shop. Runs once per
 * database (medusa db:migrate); drafts can be published again in the admin.
 */
export default async function unpublishFreshMushrooms({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const { data: products } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "product",
    fields: ["id", "handle"],
    filters: { handle: FRESH, status: ProductStatus.PUBLISHED },
  });
  if (!products.length) return;

  await updateProductsWorkflow(container).run({
    input: {
      selector: { id: products.map((p) => p.id) },
      update: { status: ProductStatus.DRAFT },
    },
  });
  logger.info(`Set to draft: ${products.map((p) => p.handle).join(", ")}`);
}
