// Client-side copy of the backend rules (CustomRequestValidator / CustomFeeCalculator) for instant feedback.
// The backend validates and prices everything again.

export const DEFAULT_LIMITS = {
  maxItems: 2,
  maxTextPrint: 30,
  maxTextEmbroidery: 15,
  maxImageMb: 5,
  maxPreviewMb: 2,
  minImagePx: 300,
  acceptedImageTypes: ['image/jpeg', 'image/png', 'image/webp'],
  maxCustomerNote: 1000,
  maxWearerLabel: 50,
};

export const ACCEPTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

/** Characters as the backend counts them (code points, so emoji count once). */
export const textLength = (text) => [...(text || '').trim()].length;

export const maxTextLength = (customType, limits) =>
  customType === 'embroidery' ? limits.maxTextEmbroidery : limits.maxTextPrint;

export const hasImage = (item) => Boolean(item.imageFile || (item.existingImageUrl && !item.removeImage));

/** Estimated custom fee of one shirt from the active fee rules ({ ruleKey: amount }). */
export function itemFee(item, feeByKey) {
  const fee = (key) => Number(feeByKey[key] || 0);
  const text = Boolean(item.textContent?.trim());
  const image = hasImage(item);
  let amount;
  if (item.customType === 'embroidery') amount = fee('embroidery_text');
  else if (text && image) amount = fee('print_text_image');
  else if (image) amount = fee('print_image');
  else amount = fee('print_text');
  if (item.placement === 'back_center') amount += fee('surcharge_back_center');
  return amount;
}

/** Same field paths as the backend ("items[1].textContent") so server errors land on the same inputs. */
export function validateForm({ items, customerNote }, limits, variantsById, placementTypes) {
  const errors = {};
  if (customerNote && customerNote.trim().length > limits.maxCustomerNote) {
    errors.customerNote = `Ghi chú tối đa ${limits.maxCustomerNote} ký tự`;
  }
  items.forEach((item, index) => {
    const path = `items[${index}].`;
    if (item.wearerLabel && item.wearerLabel.trim().length > limits.maxWearerLabel) {
      errors[`${path}wearerLabel`] = `Tên người mặc tối đa ${limits.maxWearerLabel} ký tự`;
    }
    const variant = variantsById.get(item.variantId);
    if (!variant) errors[`${path}variantId`] = 'Vui lòng chọn màu và size';
    else if (variant.stockQuantity <= 0) errors[`${path}variantId`] = 'Size này đã hết hàng';

    if (!placementTypes[item.placement]?.includes(item.customType)) {
      errors[`${path}placement`] = 'Vị trí không áp dụng cho kiểu đã chọn';
    }
    const text = item.textContent?.trim();
    if (text) {
      const max = maxTextLength(item.customType, limits);
      if (textLength(text) > max) errors[`${path}textContent`] = `Tối đa ${max} ký tự`;
      if (!item.fontStyle) errors[`${path}fontStyle`] = 'Vui lòng chọn font chữ';
    }
    if (item.customType === 'embroidery' && hasImage(item)) {
      errors[`${path}image`] = 'Thêu chỉ áp dụng cho chữ, vui lòng bỏ ảnh';
    }
    if (!text && !hasImage(item)) {
      errors[`${path}textContent`] = 'Vui lòng nhập chữ hoặc chọn ảnh';
    }
  });
  return errors;
}

/** Index of the first shirt that has an error (to switch tab), or -1. */
export const firstItemWithError = (errors) => {
  const match = Object.keys(errors).map((key) => /^items\[(\d+)]/.exec(key)).find(Boolean);
  return match ? Number(match[1]) : -1;
};

/** Checks type, size and pixel size of a design image before upload. Resolves to an error message or null. */
export function checkImageFile(file, limits) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!limits.acceptedImageTypes.includes(file.type) || !ACCEPTED_IMAGE_EXTENSIONS.includes(extension)) {
    return Promise.resolve('Chỉ nhận ảnh JPG, PNG hoặc WEBP');
  }
  if (file.size > limits.maxImageMb * 1024 * 1024) {
    return Promise.resolve(`Ảnh vượt quá ${limits.maxImageMb}MB`);
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image.naturalWidth < limits.minImagePx || image.naturalHeight < limits.minImagePx
        ? `Ảnh quá nhỏ (${image.naturalWidth}x${image.naturalHeight}), cần tối thiểu ${limits.minImagePx}x${limits.minImagePx} px`
        : null);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('Không đọc được ảnh, file có thể bị hỏng');
    };
    image.src = url;
  });
}

/** "{coupleName} {dd.MM.yyyy}" cut to the allowed length. */
export function coupleSuggestion(couple, maxLength) {
  if (!couple) return '';
  const [year, month, day] = (couple.anniversaryDate || '').split('-');
  const date = year ? `${day}.${month}.${year}` : '';
  const full = [couple.coupleName, date].filter(Boolean).join(' ');
  return [...full].slice(0, maxLength).join('').trim();
}
