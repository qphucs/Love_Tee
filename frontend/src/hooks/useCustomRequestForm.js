import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getProductById } from '../services/productApi';
import coupleApi from '../services/coupleApi';
import customRequestApi, { buildCustomRequestForm } from '../services/customRequestApi';
import { assetUrl } from '../services/apiClient';
import { viewOfPlacement } from '../components/custom/shirtRendering';
import {
  DEFAULT_LIMITS, checkImageFile, coupleSuggestion, firstItemWithError, hasImage, itemFee, maxTextLength, validateForm,
} from '../pages/custom/designer/customFormRules';

const emptyItem = (order) => ({
  wearerLabel: order === 1 ? 'Anh' : 'Em',
  color: '',
  variantId: null,
  customType: 'print',
  placement: 'front_center',
  textContent: '',
  fontStyle: 'be_vietnam_pro',
  textColor: '',
  imageFile: null,
  imageObjectUrl: null,
  existingImageUrl: null,
  removeImage: false,
});

/**
 * State and actions of the custom design page (/custom/:productId, ?edit={id}).
 * previewRefs: refs of the two CustomShirtPreview components, used to export the PNG previews on submit.
 */
export function useCustomRequestForm(productId, editId) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [options, setOptions] = useState(null);
  const [product, setProduct] = useState(null);
  const [couples, setCouples] = useState([]);
  const [editRequest, setEditRequest] = useState(null);

  const [mode, setModeState] = useState('couple');
  const [items, setItems] = useState([emptyItem(1), emptyItem(2)]);
  const [coupleId, setCoupleIdState] = useState('');
  const [customerNote, setCustomerNoteState] = useState('');
  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState(null);
  const objectUrls = useRef(new Set());

  const limits = useMemo(() => ({ ...DEFAULT_LIMITS, ...(options?.limits || {}) }), [options]);
  const feeByKey = useMemo(
    () => Object.fromEntries((options?.feeRules || []).map((rule) => [rule.ruleKey, Number(rule.feeAmount)])),
    [options]
  );
  const placementTypes = useMemo(
    () => Object.fromEntries((options?.placements || []).map((placement) => [placement.code, placement.customTypes])),
    [options]
  );
  const variants = useMemo(() => product?.variants || [], [product]);
  const variantsById = useMemo(() => new Map(variants.map((variant) => [variant.variantId, variant])), [variants]);
  const colors = useMemo(() => [...new Set(variants.map((variant) => variant.color))], [variants]);
  const activeCouples = useMemo(() => couples.filter((couple) => couple.status === 'active'), [couples]);
  const visibleItems = mode === 'couple' ? items : items.slice(0, 1);

  // ------------------------------------------------------------------ loading
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [optionData, productData, coupleData, requestData] = await Promise.all([
        customRequestApi.getOptions(),
        getProductById(productId),
        coupleApi.getMyCouple().then((couple) => (couple ? [couple] : [])).catch(() => []),
        editId ? customRequestApi.getDetail(editId) : Promise.resolve(null),
      ]);
      setOptions(optionData);
      setProduct(productData);
      setCouples(coupleData);
      setEditRequest(requestData);

      const productVariants = productData?.variants || [];
      const firstInStock = productVariants.find((variant) => variant.stockQuantity > 0) || productVariants[0];
      if (requestData) {
        const loadedItems = requestData.items.map((item) => ({
          ...emptyItem(item.displayOrder),
          wearerLabel: item.wearerLabel || '',
          color: item.variant.color,
          variantId: item.variant.variantId,
          customType: item.customType,
          placement: item.placement,
          textContent: item.textContent || '',
          fontStyle: item.fontStyle || 'be_vietnam_pro',
          textColor: item.textColor || '',
          existingImageUrl: assetUrl(item.imageUrl),
        }));
        setModeState(loadedItems.length === 2 ? 'couple' : 'single');
        setItems(loadedItems.length === 2 ? loadedItems : [loadedItems[0], { ...emptyItem(2), color: firstInStock?.color || '', variantId: firstInStock?.variantId ?? null }]);
        setCoupleIdState(requestData.couple?.coupleId ? String(requestData.couple.coupleId) : '');
        setCustomerNoteState(requestData.customerNote || '');
      } else {
        const defaults = { color: firstInStock?.color || '', variantId: firstInStock?.variantId ?? null };
        setItems([{ ...emptyItem(1), ...defaults }, { ...emptyItem(2), ...defaults }]);
        const active = coupleData.filter((couple) => couple.status === 'active');
        setCoupleIdState(active[0] ? String(active[0].coupleId) : '');
      }
      setDirty(false);
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }, [productId, editId]);

  useEffect(() => {
    load();
  }, [load]);

  // Revoke local image URLs when the page is left.
  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // ------------------------------------------------------------------ editing
  const touch = () => {
    setDirty(true);
    setSubmitError('');
  };

  const clearErrors = (prefix) =>
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(prefix))));

  const updateItem = useCallback((index, changes) => {
    touch();
    clearErrors(`items[${index}]`);
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      const next = { ...item, ...changes };
      if (changes.customType === 'embroidery') {
        // embroidery has no image and cannot be on the back
        if (next.imageObjectUrl) {
          URL.revokeObjectURL(next.imageObjectUrl);
          objectUrls.current.delete(next.imageObjectUrl);
        }
        if (next.existingImageUrl) next.removeImage = true;
        next.imageFile = null;
        next.imageObjectUrl = null;
        next.existingImageUrl = null;
        if (next.placement === 'back_center') next.placement = 'chest_left';
      }
      return next;
    }));
  }, []);

  /** Colour change keeps the size when that size exists (and is in stock) in the new colour. */
  const selectColor = useCallback((index, color) => {
    const currentSize = variantsById.get(items[index]?.variantId)?.size;
    const sameColor = variants.filter((variant) => variant.color === color);
    const next = sameColor.find((variant) => variant.size === currentSize && variant.stockQuantity > 0)
      || sameColor.find((variant) => variant.stockQuantity > 0)
      || sameColor[0];
    updateItem(index, { color, variantId: next?.variantId ?? null });
  }, [items, variants, variantsById, updateItem]);

  const selectImage = useCallback(async (index, file) => {
    const problem = await checkImageFile(file, limits);
    if (problem) {
      setErrors((current) => ({ ...current, [`items[${index}].image`]: problem }));
      return false;
    }
    const url = URL.createObjectURL(file);
    objectUrls.current.add(url);
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      if (item.imageObjectUrl) {
        URL.revokeObjectURL(item.imageObjectUrl);
        objectUrls.current.delete(item.imageObjectUrl);
      }
      return { ...item, imageFile: file, imageObjectUrl: url, removeImage: Boolean(item.existingImageUrl) || item.removeImage };
    }));
    touch();
    clearErrors(`items[${index}]`);
    return true;
  }, [limits]);

  const removeImage = useCallback((index) => {
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      if (item.imageObjectUrl) {
        URL.revokeObjectURL(item.imageObjectUrl);
        objectUrls.current.delete(item.imageObjectUrl);
      }
      return { ...item, imageFile: null, imageObjectUrl: null, removeImage: Boolean(item.existingImageUrl) || item.removeImage, existingImageUrl: null };
    }));
    touch();
  }, []);

  /** "Áo 2 giống Áo 1": type, placement, font and text colour (never the size). */
  const copyFirstToSecond = useCallback(() => {
    const first = items[0];
    updateItem(1, {
      customType: first.customType,
      placement: first.placement,
      fontStyle: first.fontStyle,
      textColor: first.textColor,
    });
  }, [items, updateItem]);

  const suggestFromCouple = useCallback((index) => {
    const couple = activeCouples.find((item) => String(item.coupleId) === String(coupleId)) || activeCouples[0];
    if (!couple) return;
    updateItem(index, { textContent: coupleSuggestion(couple, maxTextLength(items[index].customType, limits)) });
  }, [activeCouples, coupleId, items, limits, updateItem]);

  const setMode = (value) => { touch(); setModeState(value); };
  const setCoupleId = (value) => { touch(); setCoupleIdState(value); };
  const setCustomerNote = (value) => { touch(); setCustomerNoteState(value); };

  // ------------------------------------------------------------------ prices
  const pricing = useMemo(() => {
    const lines = visibleItems.map((item) => {
      const variant = variantsById.get(item.variantId);
      return { shirtPrice: Number(variant?.price || 0), customFee: itemFee(item, feeByKey) };
    });
    const goods = lines.reduce((sum, line) => sum + line.shirtPrice, 0);
    const fees = lines.reduce((sum, line) => sum + line.customFee, 0);
    return { lines, goods, fees, total: goods + fees };
  }, [visibleItems, variantsById, feeByKey]);

  // ------------------------------------------------------------------ submit
  const validate = useCallback(() => {
    const found = validateForm({ items: visibleItems, customerNote }, limits, variantsById, placementTypes);
    setErrors(found);
    return found;
  }, [visibleItems, customerNote, limits, variantsById, placementTypes]);

  /** previewRefs: [ref of shirt 1, ref of shirt 2]. Returns { errorIndex } when validation fails. */
  const submit = useCallback(async (previewRefs) => {
    const found = validate();
    if (Object.keys(found).length) {
      return { errorIndex: firstItemWithError(found), errors: found };
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        productId: Number(productId),
        coupleId: coupleId ? Number(coupleId) : null,
        customerNote: customerNote.trim() || null,
        items: visibleItems.map((item, index) => ({
          displayOrder: index + 1,
          wearerLabel: item.wearerLabel.trim() || null,
          variantId: item.variantId,
          customType: item.customType,
          placement: item.placement,
          textContent: item.textContent.trim() || null,
          fontStyle: item.textContent.trim() ? item.fontStyle : null,
          textColor: item.textContent.trim() ? item.textColor || null : null,
          removeImage: item.removeImage && !item.imageFile ? true : undefined,
        })),
      };
      const files = {};
      for (const [index, item] of visibleItems.entries()) {
        const order = index + 1;
        if (item.imageFile) files[`item${order}Image`] = item.imageFile;
        const ref = previewRefs[index]?.current;
        if (ref?.canExport()) {
          try {
            const blob = await ref.toBlob(viewOfPlacement(item.placement));
            files[`item${order}Preview`] = new File([blob], `item${order}-preview.png`, { type: 'image/png' });
          } catch {
            // the preview is a convenience; the request is still valid without it
          }
        }
      }
      const form = buildCustomRequestForm(payload, files);
      const response = editId ? await customRequestApi.update(editId, form) : await customRequestApi.create(form);
      setDirty(false);
      setResult(response);
      return { result: response };
    } catch (err) {
      const serverErrors = Object.fromEntries((err.fieldErrors || []).map((error) => [error.field, error.message]));
      if (Object.keys(serverErrors).length) setErrors(serverErrors);
      setSubmitError(err.message);
      return { errorIndex: firstItemWithError(serverErrors), errors: serverErrors };
    } finally {
      setSubmitting(false);
    }
  }, [validate, productId, coupleId, customerNote, visibleItems, editId]);

  return {
    loading, loadError, reload: load, options, product, editRequest, limits, feeByKey, placementTypes,
    variants, variantsById, colors, activeCouples,
    mode, setMode, items, visibleItems, updateItem, selectColor, selectImage, removeImage, copyFirstToSecond,
    suggestFromCouple, coupleId, setCoupleId, customerNote, setCustomerNote,
    errors, dirty, pricing, submitting, submitError, submit, result, hasImage,
  };
}

export default useCustomRequestForm;
