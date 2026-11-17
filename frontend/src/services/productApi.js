import { apiV2 } from './apiClient';

// Public catalogue through API v2 (no login needed).

export const getCategories = async () => (await apiV2.get('/categories')) || [];

/** Sort values of GET /api/v2/products (createdAt,desc is the default). */
export const PRODUCT_SORTS = ['createdAt,desc', 'price,asc', 'price,desc', 'name,asc'];

/**
 * params: keyword, categoryId, minPrice, maxPrice, clothingSize, color, gender, allowCustomization,
 *         sort (one of PRODUCT_SORTS), page (zero-based), size (page size, 12 by default).
 * Returns { items, page, size, totalItems, totalPages }.
 */
export const getProducts = (params) => apiV2.get('/products', { params });

export const getProductById = (productId) => apiV2.get(`/products/${productId}`);
export const getProductColors = async () => (await apiV2.get('/product-colors')) || [];
export const getProductSizes = async () => (await apiV2.get('/product-sizes')) || [];

export const productApi = { getCategories, getProducts, getProductById, getProductColors, getProductSizes };

export default productApi;
