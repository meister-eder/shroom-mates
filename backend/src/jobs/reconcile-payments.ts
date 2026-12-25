import type { MedusaContainer } from "@medusajs/framework/types";
import { reconcilePayments } from "../lib/reconcile-payments";

/** Safety net behind the SumUp webhook, see lib/reconcile-payments. */
export default async function reconcilePaymentsJob(container: MedusaContainer) {
  await reconcilePayments(container);
}

export const config = {
  name: "reconcile-payments",
  schedule: "*/10 * * * *",
};
