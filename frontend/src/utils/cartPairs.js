// Cart lines grouped for display: a single shirt, or the two lines of a pair ("Áo cặp", same pairGroupId).

/**
 * Rows in the order of the lines: { type: 'single', key, item } or { type: 'pair', key, lines: [áo 1, áo 2] }.
 * A pair whose partner is missing (should not happen) is shown as a single line.
 */
export const groupCartLines = (items = []) => {
  const rows = [];
  const placed = new Set();
  items.forEach((item) => {
    if (!item.pairGroupId) {
      rows.push({ type: 'single', key: `item-${item.cartItemId}`, item });
      return;
    }
    if (placed.has(item.pairGroupId)) return;
    placed.add(item.pairGroupId);
    const lines = items.filter((other) => other.pairGroupId === item.pairGroupId)
      .sort((a, b) => a.cartItemId - b.cartItemId);
    if (lines.length === 2) rows.push({ type: 'pair', key: `pair-${item.pairGroupId}`, lines });
    else lines.forEach((line) => rows.push({ type: 'single', key: `item-${line.cartItemId}`, item: line }));
  });
  return rows;
};

/** A line can be ticked: available, and both lines of its pair available (a pair is ordered whole). */
export const isLineSelectable = (item, items = []) => {
  if (item.available === false) return false;
  if (!item.pairGroupId) return true;
  return items.filter((other) => other.pairGroupId === item.pairGroupId).every((other) => other.available !== false);
};

/** Number of shirts in the cart lines (a pair line of quantity n holds n shirts of its variant). */
export const shirtCount = (items = []) => items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
