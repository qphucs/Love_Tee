package com.lovetee.voucher.service;

import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherDiscountType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Optional;

/** The gift item of a gift voucher: name, image and units that can still be promised (stock - pending orders). */
@Component
@RequiredArgsConstructor
public class VoucherGifts {

    private final ProductVariantRepository variantRepository;
    private final StockQuery stockQuery;
    private final ProductMapper productMapper;

    /** available: 0 when the gift item is switched off or deleted. */
    public record Gift(Integer variantId, Long productId, String name, String sku, String imageUrl, int quantity,
                       int available, boolean active) {
    }

    public Optional<Gift> of(Voucher voucher) {
        if (voucher == null || voucher.discountTypeEnum() != VoucherDiscountType.GIFT || voucher.getGiftVariantId() == null) {
            return Optional.empty();
        }
        int quantity = voucher.getGiftQuantity() == null ? 1 : voucher.getGiftQuantity();
        return ofVariant(voucher.getGiftVariantId(), quantity);
    }

    public Optional<Gift> ofVariant(Integer variantId, int quantity) {
        return variantRepository.findById(variantId.longValue()).map(variant -> toGift(variant, quantity));
    }

    public Gift toGift(ProductVariant variant, int quantity) {
        Product product = variant.getProduct();
        boolean active = Boolean.TRUE.equals(variant.getIsActive()) && Boolean.TRUE.equals(product.getIsActive())
                && product.getDeletedAt() == null && Boolean.TRUE.equals(product.getIsGift());
        int available = active ? stockQuery.findOne(variant.getVariantId().intValue()).map(row -> row.available()).orElse(0) : 0;
        return new Gift(variant.getVariantId().intValue(), product.getProductId(), product.getProductName(),
                variant.getSku(), productMapper.thumbnailUrlOf(product), quantity, available, active);
    }

    /** Units that can be promised for the voucher (null for vouchers that are not gift vouchers). */
    public Integer available(Voucher voucher) {
        if (voucher == null || voucher.discountTypeEnum() != VoucherDiscountType.GIFT) {
            return null;
        }
        return of(voucher).map(Gift::available).orElse(0);
    }
}
