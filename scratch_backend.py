import os

base_package = "D:/Love_Tee/backend/src/main/java/com/lovetee/product"
category_package = "D:/Love_Tee/backend/src/main/java/com/lovetee/category"
inventory_package = "D:/Love_Tee/backend/src/main/java/com/lovetee/store"

os.makedirs(base_package, exist_ok=True)
os.makedirs(category_package, exist_ok=True)
os.makedirs(inventory_package, exist_ok=True)

# Generate JPA Entities
category_entity = """package com.lovetee.category;

import jakarta.persistence.*;
import lombok.*;
import java.util.List;

@Entity
@Table(name = "categories")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Category {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "category_id")
    private Integer categoryId;

    @Column(name = "category_name")
    private String categoryName;

    private String slug;

    @Column(name = "parent_id")
    private Integer parentId;

    @Column(name = "is_active")
    private Boolean isActive;
}
"""

product_entity = """package com.lovetee.product;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import com.lovetee.category.Category;

@Entity
@Table(name = "products")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "product_id")
    private Integer productId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private Category category;

    @Column(name = "product_name")
    private String productName;

    private String slug;
    private String description;

    @Column(name = "price_base")
    private BigDecimal priceBase;

    @Column(name = "allow_customization")
    private Boolean allowCustomization;

    @Column(name = "is_active")
    private Boolean isActive;

    @Column(name = "created_at", insertable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;
    
    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<ProductImage> images;
    
    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<ProductVariant> variants;
}
"""

product_image_entity = """package com.lovetee.product;

import jakarta.persistence.*;
import lombok.*;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "product_images")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductImage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "image_id")
    private Integer imageId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id")
    @JsonIgnore
    private Product product;

    @Column(name = "image_url")
    private String imageUrl;

    @Column(name = "is_thumbnail")
    private Boolean isThumbnail;

    @Column(name = "display_order")
    private Integer displayOrder;
}
"""

product_variant_entity = """package com.lovetee.product;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Entity
@Table(name = "product_variants")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductVariant {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "variant_id")
    private Integer variantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id")
    @JsonIgnore
    private Product product;

    private String sku;
    private String barcode;
    private String gender;
    private String size;
    private String color;

    @Column(name = "price_override")
    private BigDecimal priceOverride;

    @Column(name = "weight_g")
    private Integer weightG;

    @Column(name = "is_active")
    private Boolean isActive;
}
"""

store_inventory_entity = """package com.lovetee.store;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "store_inventories")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StoreInventory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "inventory_id")
    private Integer inventoryId;

    @Column(name = "store_id")
    private Integer storeId;

    @Column(name = "variant_id")
    private Integer variantId;

    @Column(name = "stock_quantity")
    private Integer stockQuantity;

    @Column(name = "shelf_location")
    private String shelfLocation;
}
"""

with open(f"{category_package}/Category.java", "w") as f: f.write(category_entity)
with open(f"{base_package}/Product.java", "w") as f: f.write(product_entity)
with open(f"{base_package}/ProductImage.java", "w") as f: f.write(product_image_entity)
with open(f"{base_package}/ProductVariant.java", "w") as f: f.write(product_variant_entity)
with open(f"{inventory_package}/StoreInventory.java", "w") as f: f.write(store_inventory_entity)

print("Entities created!")
