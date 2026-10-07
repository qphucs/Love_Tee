import { assetUrl } from '../../services/apiClient';

/** Item of a custom request API response -> props item of CustomShirtPreview. */
export const toPreviewItem = (item) =>
  item
    ? {
        customType: item.customType,
        placement: item.placement,
        textContent: item.textContent,
        fontStyle: item.fontStyle,
        textColor: item.textColor,
        imageSrc: assetUrl(item.imageUrl),
        previewUrl: item.previewUrl,
      }
    : null;

/** Colour of an item (detail responses nest it in variant, summaries keep it flat). */
export const itemColor = (item) => item?.variant?.color || item?.color || '';
