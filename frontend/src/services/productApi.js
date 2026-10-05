import apiClient from './apiClient';

// Public catalogue (no login needed). Each function returns the `data` part of the response.

export const getCategories = async () => (await apiClient.get('/categories')).data || [];

/**
 * params: keyword, categoryId, minPrice, maxPrice, size, color, gender, allowCustomization,
 *         sort (newest | price_asc | price_desc | name_asc), page (zero-based), pageSize.
 * Returns { items, page, size, totalItems, totalPages }.
 */
export const getProducts = async (params) => (await apiClient.get('/products', { params })).data;

export const getProductById = async (productId) => (await apiClient.get(`/products/${productId}`)).data;

export const productApi = { getCategories, getProducts, getProductById };

export default productApi;
