/** Free pickup at the farm. A normal shipping option; mails and shop recognise it by name. */
export const PICKUP_OPTION = {
  name: "Abholung in Leipzig",
  type: {
    label: "Abholung",
    description: "Kostenlos in der Glasfabrik Leutzsch. Wir schreiben dir, sobald alles bereitliegt.",
    code: "pickup",
  },
};

export const PICKUP_ADDRESS = ["shroom-mates, Glasfabrik", "Franz-Flemming-Straße 25", "04179 Leipzig"];

export const isPickup = (order: {
  shipping_methods?: Array<{ name?: string | null } | null> | null;
}) => /abhol/i.test(order.shipping_methods?.[0]?.name ?? "");
