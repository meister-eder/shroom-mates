export const isProductInStock = (productVariant: {
  manage_inventory: boolean | null;
  allow_backorder: boolean | null;
  inventory_quantity?: number | null;
}) => {
  if (!productVariant.manage_inventory || productVariant.allow_backorder) {
    return true;
  }
  // Oversold variants have a negative quantity.
  return (productVariant.inventory_quantity ?? 0) > 0;
};
