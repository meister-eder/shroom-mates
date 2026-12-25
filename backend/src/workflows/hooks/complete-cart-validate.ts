import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
  PaymentActions,
} from "@medusajs/framework/utils";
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
      fields: ["payment_session_id", "provider_id", "captured_at", "data", "refunds.id"],
      filters: { payment_collection_id: cart.payment_collection.id },
    });
  const sessionIds = (cart.payment_collection.payment_sessions ?? []).map(
    (s: { id: string }) => s?.id,
  );
  const current = payments.filter((p) => sessionIds.includes(p.payment_session_id));
  let reused = current.some((p) => p.refunds?.length);

  // Refunds made in the SumUp dashboard are unknown to Medusa, which returns
  // the stored payment without asking SumUp again.
  for (const p of current) {
    if (reused || p.provider_id !== "pp_sumup_sumup" || !p.captured_at) continue;
    try {
      const { action } = await container.resolve(Modules.PAYMENT).getWebhookActionAndData({
        provider: "sumup_sumup",
        payload: { data: { id: p.data?.id }, rawData: "", headers: {} },
      });
      reused = action !== PaymentActions.SUCCESSFUL;
    } catch (error) {
      // Rejecting makes Medusa refund the payment, so never do it on a guess.
      container
        .resolve(ContainerRegistrationKeys.LOGGER)
        .warn(`Payment status check before completing cart ${cart.id} failed: ${error}`);
    }
  }
  if (reused) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "The payment has been refunded. Please start the payment again.",
    );
  }
});
