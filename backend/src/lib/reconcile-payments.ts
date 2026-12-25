import type { MedusaContainer } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  PaymentActions,
} from "@medusajs/framework/utils";
import { processPaymentWorkflowId } from "@medusajs/medusa/core-flows";
import { type PaymentProblem, paymentRefundedEmail, shopPaymentAlertEmail } from "./emails";
import { sendEmailsOnce } from "./notify";

const SUMUP_PROVIDER_ID = "pp_sumup_sumup";
const MINUTE = 60 * 1000;
/** Younger payments are left to the browser and the webhook. */
const MIN_AGE = 10 * MINUTE;
const MAX_AGE = 48 * 60 * MINUTE;
const PAGE = 200;
/** Upper bound per run, so a flood of abandoned checkouts can't block it. */
const MAX_PAGES = 10;

/**
 * SumUp takes the money before Medusa creates the order. Normally the browser
 * or the webhook completes the order right after. This closes the gaps:
 *
 * 1. Checkouts that were paid without either arriving (tab closed while the
 *    backend was restarting) are completed now.
 * 2. Paid carts without an order (e.g. sold out in the meantime): Medusa
 *    refunds those silently, so tell the customer and the shop. If there was no
 *    full refund, alert the shop.
 */
export async function reconcilePayments(container: MedusaContainer, now = Date.now()) {
  const created_at = { $gte: new Date(now - MAX_AGE), $lte: new Date(now - MIN_AGE) };
  await completeMissedPayments(container, created_at);
  await reportPaymentsWithoutOrder(container, created_at);
}

type Range = { $gte: Date; $lte: Date };
type Page = { take: number; skip: number; order: { created_at: "DESC" } };

/** Reads everything before processing, which changes what the filter matches. */
async function allPages<T>(load: (page: Page) => Promise<{ data: T[] }>): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data } = await load({
      take: PAGE,
      skip: page * PAGE,
      order: { created_at: "DESC" },
    });
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

async function completeMissedPayments(container: MedusaContainer, created_at: Range) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const payments = container.resolve(Modules.PAYMENT);
  const workflows = container.resolve(Modules.WORKFLOW_ENGINE);

  // Newest first: a paid one is most likely among those.
  const sessions = await allPages((pagination) =>
    query.graph({
      entity: "payment_session",
      fields: ["id", "data", "payment.id"],
      filters: { provider_id: SUMUP_PROVIDER_ID, authorized_at: null, created_at } as object,
      pagination,
    }),
  );

  for (const session of sessions) {
    const checkoutId = session.data?.id;
    if (session.payment || typeof checkoutId !== "string") continue;
    try {
      // Same path as a real webhook: the provider asks SumUp for the status.
      const event = await payments.getWebhookActionAndData({
        provider: "sumup_sumup",
        payload: { data: { id: checkoutId }, rawData: "", headers: {} },
      });
      if (event.action !== PaymentActions.SUCCESSFUL) continue;
      logger.warn(`Reconcile: session ${session.id} is paid but was never processed, completing it`);
      await workflows.run(processPaymentWorkflowId, { input: event });
    } catch (error) {
      logger.error(`Reconcile: session ${session.id} failed: ${(error as Error)?.message ?? error}`);
    }
  }
}

async function reportPaymentsWithoutOrder(container: MedusaContainer, created_at: Range) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);

  const payments = await allPages((pagination) =>
    query.graph({
      entity: "payment",
      fields: [
        "id",
        "amount",
        "currency_code",
        "captured_at",
        "data",
        "payment_collection_id",
        "refunds.amount",
      ],
      filters: { provider_id: SUMUP_PROVIDER_ID, created_at } as object,
      pagination,
    }),
  );
  const captured = payments.filter((p) => p.captured_at);
  if (!captured.length) return;

  const collectionIds = captured.map((p) => p.payment_collection_id);
  const { data: withOrder } = await query.graph({
    entity: "order_payment_collection",
    fields: ["payment_collection_id", "order_id"],
    filters: { payment_collection_id: collectionIds } as object,
  });
  const { data: withCart } = await query.graph({
    entity: "cart_payment_collection",
    fields: ["payment_collection_id", "cart.id", "cart.email", "cart.shipping_address.first_name"],
    filters: { payment_collection_id: collectionIds } as object,
  });

  for (const payment of captured) {
    const collectionId = payment.payment_collection_id;
    const refunded = (payment.refunds ?? []).reduce((sum, r) => sum + Number(r?.amount ?? 0), 0);
    const isRefunded = refunded >= Number(payment.amount) - 0.005;
    const hasOrder = withOrder.some((l) => l.payment_collection_id === collectionId);
    // A refunded attempt can be followed by a second, successful one on the
    // same cart. Only the refund of an order itself is the shop's own doing.
    if (hasOrder) continue;

    const cart = withCart.find((l) => l.payment_collection_id === collectionId)?.cart;
    const problem: PaymentProblem = {
      paymentId: payment.id,
      transactionCode: String(payment.data?.transaction_code ?? ""),
      amount: Number(payment.amount),
      currency: payment.currency_code,
      refunded: isRefunded,
      email: cart?.email ?? null,
      firstName: cart?.shipping_address?.first_name ?? null,
    };
    const state = isRefunded ? "refunded" : "open";
    try {
      await sendEmailsOnce(container, [
        {
          to: process.env.SHOP_NOTIFICATION_EMAIL || "hey@shroom-mates.de",
          channel: "email",
          template: "shop-payment-alert",
          content: shopPaymentAlertEmail(problem),
          data: { payment_id: payment.id },
          // Sent once per payment and state, however often the job runs.
          idempotency_key: `payment-alert:${payment.id}:${state}`,
        },
        ...(isRefunded && problem.email
          ? [
              {
                to: problem.email,
                channel: "email",
                template: "payment-refunded",
                content: paymentRefundedEmail(problem),
                data: { payment_id: payment.id },
                idempotency_key: `payment-refunded:${payment.id}`,
              },
            ]
          : []),
      ]);
    } catch (error) {
      logger.error(`Reconcile: alert for payment ${payment.id} failed: ${(error as Error)?.message ?? error}`);
    }
  }
}
