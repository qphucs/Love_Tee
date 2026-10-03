const fs = require('fs');
const path = require('path');

const baseDir = 'D:/Love_Tee/backend/src/main/java/com/lovetee';

const write = (filePath, content) => {
    const fullPath = path.join(baseDir, filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content);
};

// Repositories
write('category/CategoryRepository.java', `package com.lovetee.category;
import org.springframework.data.jpa.repository.JpaRepository;
public interface CategoryRepository extends JpaRepository<Category, Integer> {
}`);

write('product/ProductRepository.java', `package com.lovetee.product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
public interface ProductRepository extends JpaRepository<Product, Integer>, JpaSpecificationExecutor<Product> {
}`);

write('product/ProductImageRepository.java', `package com.lovetee.product;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ProductImageRepository extends JpaRepository<ProductImage, Integer> {
}`);

write('product/ProductVariantRepository.java', `package com.lovetee.product;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ProductVariantRepository extends JpaRepository<ProductVariant, Integer> {
}`);

write('store/StoreInventoryRepository.java', `package com.lovetee.store;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface StoreInventoryRepository extends JpaRepository<StoreInventory, Integer> {
    Optional<StoreInventory> findByStoreIdAndVariantId(Integer storeId, Integer variantId);
}`);

// Services & DTOs
write('category/CategoryService.java', `package com.lovetee.category;
import org.springframework.stereotype.Service;
import java.util.List;
@Service
public class CategoryService {
    private final CategoryRepository repo;
    public CategoryService(CategoryRepository repo) { this.repo = repo; }
    public List<Category> getAll() { return repo.findAll(); }
    public Category create(Category cat) { return repo.save(cat); }
    public Category update(Integer id, Category cat) { cat.setCategoryId(id); return repo.save(cat); }
    public void delete(Integer id) { repo.deleteById(id); }
}`);

write('product/ProductDTO.java', `package com.lovetee.product;
import lombok.Data;
import java.math.BigDecimal;
import java.util.List;
import com.lovetee.category.Category;
@Data
public class ProductDTO {
    private Integer productId;
    private String productName;
    private String slug;
    private Integer categoryId;
    private String categoryName;
    private String description;
    private BigDecimal priceBase;
    private Boolean allowCustomization;
    private String thumbnailUrl;
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    private Integer totalStock;
    private Boolean isActive;
    private Category category;
    private List<ProductImage> images;
    private List<ProductVariantDTO> variants;
}
`);

write('product/ProductVariantDTO.java', `package com.lovetee.product;
import lombok.Data;
import java.math.BigDecimal;
@Data
public class ProductVariantDTO {
    private Integer variantId;
    private String sku;
    private String barcode;
    private String gender;
    private String size;
    private String color;
    private BigDecimal price;
    private BigDecimal priceOverride;
    private Integer stockQuantity;
    private Boolean isActive;
}`);

// DTO and mapping for Product Service
write('product/ProductService.java', `package com.lovetee.product;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.stream.Collectors;
@Service
public class ProductService {
    private final ProductRepository productRepo;
    public ProductService(ProductRepository productRepo) { this.productRepo = productRepo; }
    
    public List<ProductDTO> getProducts() {
        return productRepo.findAll().stream().map(p -> {
            ProductDTO dto = new ProductDTO();
            dto.setProductId(p.getProductId());
            dto.setProductName(p.getProductName());
            dto.setSlug(p.getSlug());
            dto.setPriceBase(p.getPriceBase());
            dto.setAllowCustomization(p.getAllowCustomization());
            dto.setIsActive(p.getIsActive());
            if(p.getCategory() != null) {
                dto.setCategoryId(p.getCategory().getCategoryId());
                dto.setCategoryName(p.getCategory().getCategoryName());
            }
            return dto;
        }).collect(Collectors.toList());
    }
    
    public ProductDTO getProduct(Integer id) {
        Product p = productRepo.findById(id).orElse(null);
        if(p == null) return null;
        ProductDTO dto = new ProductDTO();
        dto.setProductId(p.getProductId());
        dto.setProductName(p.getProductName());
        dto.setSlug(p.getSlug());
        dto.setDescription(p.getDescription());
        dto.setPriceBase(p.getPriceBase());
        dto.setAllowCustomization(p.getAllowCustomization());
        dto.setCategory(p.getCategory());
        dto.setImages(p.getImages());
        // Variants need to be mapped properly, but we simplify here
        return dto;
    }
}
`);

console.log("Backend files generated");
