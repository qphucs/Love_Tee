/** Labels of variant.gender (male / female / unisex) shown to customers: "Nam", "Nữ", "Unisex". */
export const GENDER_LABELS = { male: 'Nam', female: 'Nữ', unisex: 'Unisex' };

/** "Nam" / "Nữ" for a line of the cart or the checkout; null for unisex or when the API does not say. */
export const genderTag = (gender) => (gender && gender !== 'unisex' ? GENDER_LABELS[gender] || null : null);
