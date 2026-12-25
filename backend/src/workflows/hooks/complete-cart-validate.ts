import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils";
import { completeCartWorkflow } from "@medusajs/medusa/core-flows";
import { manualPaymentAllowed } from "../../lib/payment";
import { validateCartForCompletion } from "./validate-cart-for-completion";

completeCartWorkflow.hooks.validate(async ({ cart }, { container }) => {
  validateCartForCompletion(cart, { manualAllowed: manualPaymentAllowed() });
  if (cart.completed_at || !cart.payment_collection?.id) return;

  // An earlier attempt can have been paid and automatically refunded. Medusa
  // still treats its session as authorized and would create an order for money
  // that has already been returned.
  const { data: payments } = await container
    .resolve(ContainerRegistrationKeys.QUERY)
    .graph({
      entity: "payment",
      fields: ["payment_session_id", "refunds.id"],
      filters: { payment_collection_id: cart.payment_collection.id },
    });
  const sessionIds = (cart.payment_collection.payment_sessions ?? []).map(
    (s: { id: string }) => s?.id,
  );
  const reused = payments.some(
    (p) => p.refunds?.length && sessionIds.includes(p.payment_session_id),
  );
  if (reused) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "The payment has been refunded. Please start the payment again.",
    );
  }
});
