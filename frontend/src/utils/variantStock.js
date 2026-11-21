// Stock helpers of a product variant (item of GET /products/{id} → variants).

/** Units that can still be ordered of a variant (stock minus the quantity held for pending online orders). */
export const unitsLeft = (variant) => Number(variant?.availableQuantity ?? variant?.stockQuantity ?? 0);

/** Price a customer pays for one unit of the variant. */
export const variantPrice = (variant, fallback) => variant?.priceOverride ?? variant?.price ?? fallback;
