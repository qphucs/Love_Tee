package com.lovetee.product;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
public class ProductService {
    @Autowired
    private ProductRepository productRepository;

    public List<Map<String, Object>> getAllCategories() {
        return productRepository.findAllCategories();
    }

    public List<Map<String, Object>> getAllProducts() {
        return productRepository.findAllProducts();
    }

    public Map<String, Object> getProductById(String id) {
        List<Map<String, Object>> products = productRepository.findProductById(id);
        return products.isEmpty() ? null : products.get(0);
    }
    
    public List<Map<String, Object>> getAllBundles() {
        return productRepository.findAllBundles();
    }
}
