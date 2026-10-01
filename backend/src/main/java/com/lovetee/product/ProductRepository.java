package com.lovetee.product;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

@Repository
public class ProductRepository {
    @Autowired
    private JdbcTemplate jdbcTemplate;

    public List<Map<String, Object>> findAllCategories() {
        return jdbcTemplate.queryForList("SELECT category_id AS id, category_name AS name, slug, parent_id AS parentId, is_active AS isActive FROM categories");
    }

    public List<Map<String, Object>> findAllProducts() {
        return jdbcTemplate.queryForList("SELECT product_id AS id, category_id AS categoryId, product_name AS name, slug, description, price_base AS priceBase, allow_customization AS allowCustomization, is_active AS isActive, created_at AS createdAt, updated_at AS updatedAt FROM products WHERE deleted_at IS NULL");
    }

    public List<Map<String, Object>> findProductById(String id) {
        return jdbcTemplate.queryForList("SELECT product_id AS id, category_id AS categoryId, product_name AS name, slug, description, price_base AS priceBase, allow_customization AS allowCustomization, is_active AS isActive FROM products WHERE product_id = ? AND deleted_at IS NULL", id);
    }
    
    public List<Map<String, Object>> findAllBundles() {
        return jdbcTemplate.queryForList("SELECT bundle_id AS id, bundle_name AS name, bundle_price AS price, is_active AS isActive FROM product_bundles");
    }
}
