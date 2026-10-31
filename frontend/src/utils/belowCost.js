// A sale price under the cost (giá vốn) is refused by the backend (409, message "Giá bán thấp hơn giá vốn ...") unless
// the admin confirms selling at a loss. save(confirmBelowCost) sends the request; the confirmation box is shown once
// and the request sent again with confirmBelowCost = true. Resolves to null when the admin gives up.
const BELOW_COST = 'Giá bán thấp hơn giá vốn';

export const isBelowCost = (error) => error?.status === 409 && String(error.message || '').startsWith(BELOW_COST);

export const saveConfirmingLoss = async (save, confirm) => {
  try {
    return await save(false);
  } catch (error) {
    if (!isBelowCost(error)) throw error;
    const ok = await confirm({
      title: 'Bán dưới giá vốn?',
      message: `${error.message.replace(/\. Xác nhận.*$/, '')}. Bán với giá này sẽ lỗ (xả hàng, hàng lỗi...).`,
      confirmText: 'Vẫn lưu, bán dưới giá vốn',
      tone: 'warning',
    });
    return ok ? save(true) : null;
  }
};
