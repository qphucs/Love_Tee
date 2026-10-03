import apiClient from './apiClient';

export const getCategories = () => {
  return apiClient.get('/categories');
};

export const getProducts = (params) => {
  return apiClient.get('/products', { params });
};

export const getProductById = (productId) => {
  return apiClient.get(`/products/${productId}`);
};
