import apiClient from './apiClient';

export const getAdminProducts = () => apiClient.get('/admin/products');
export const createProduct = (data) => apiClient.post('/admin/products', data);
export const updateProduct = (id, data) => apiClient.put(`/admin/products/${id}`, data);
export const deleteProduct = (id) => apiClient.delete(`/admin/products/${id}`);

export const createCategory = (data) => apiClient.post('/admin/categories', data);
export const updateCategory = (id, data) => apiClient.put(`/admin/categories/${id}`, data);
export const deleteCategory = (id) => apiClient.delete(`/admin/categories/${id}`);

export const addProductImage = (productId, data) => apiClient.post(`/admin/products/${productId}/images`, data);
export const deleteProductImage = (imageId) => apiClient.delete(`/admin/product-images/${imageId}`);

export const addVariant = (productId, data) => apiClient.post(`/admin/products/${productId}/variants`, data);
export const updateVariant = (variantId, data) => apiClient.put(`/admin/product-variants/${variantId}`, data);
export const deleteVariant = (variantId) => apiClient.delete(`/admin/product-variants/${variantId}`);

export const updateInventory = (data) => apiClient.put('/admin/inventories', data);
