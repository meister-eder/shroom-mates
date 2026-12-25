import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows";

/**
 * Uploaded images are stored with the full URL of the server they were
 * uploaded on. The database has moved to another host since, so point them to
 * the current one. The files moved along with the uploads volume.
 */
export default async function moveProductImages({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const backend = process.env.MEDUSA_BACKEND_URL;
  if (!backend) return;
  const { origin } = new URL(backend);

  const move = (url: string) => {
    const parsed = URL.canParse(url) ? new URL(url) : null;
    return parsed?.pathname.startsWith("/static/") ? `${origin}${parsed.pathname}` : url;
  };

  const { data: products } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "product",
    fields: ["id", "thumbnail", "images.id", "images.url"],
  });
  const changed = products.filter((p) =>
    [p.thumbnail, ...(p.images ?? []).map((i) => i.url)].some((url) => url && move(url) !== url),
  );

  for (const p of changed) {
    await updateProductsWorkflow(container).run({
      input: {
        selector: { id: p.id },
        update: {
          thumbnail: p.thumbnail ? move(p.thumbnail) : p.thumbnail,
          images: (p.images ?? []).map((i) => ({ id: i.id, url: move(i.url) })),
        },
      },
    });
  }
  logger.info(`Moved the images of ${changed.length} products to ${origin}`);
}
