package com.lovetee.product;
import com.lovetee.product.entity.Product;
import com.lovetee.product.repository.ProductRepository;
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
    
    public ProductDTO getProduct(Long id) {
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
