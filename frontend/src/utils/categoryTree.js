// Categories have two levels: top-level categories and their sub-categories (parentId).

const byName = (a, b) => a.categoryName.localeCompare(b.categoryName, 'vi');

/**
 * Categories in tree order: each top-level category followed by its sub-categories, both sorted by name.
 * Every item gets `depth` (0 or 1). A sub-category whose parent is not in the list (e.g. the shop only lists active
 * categories) is shown at the top level.
 */
export const toCategoryTree = (categories = []) => {
  const ids = new Set(categories.map((category) => category.categoryId));
  const isTop = (category) => !category.parentId || !ids.has(category.parentId);
  return categories.filter(isTop).sort(byName).flatMap((top) => [
    { ...top, depth: 0 },
    ...categories.filter((child) => !isTop(child) && child.parentId === top.categoryId).sort(byName)
      .map((child) => ({ ...child, depth: 1 })),
  ]);
};

/** Label of a category in a <select>: sub-categories indented under their parent. */
export const categoryOptionLabel = (category) => `${category.depth ? '   ↳ ' : ''}${category.categoryName}`;

/** Top-level categories only (shop showcase). */
export const topLevelCategories = (categories = []) => toCategoryTree(categories).filter((category) => !category.depth);
