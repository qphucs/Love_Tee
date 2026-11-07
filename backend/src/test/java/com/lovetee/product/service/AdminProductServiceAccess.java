package com.lovetee.product.service;

import com.lovetee.product.entity.ProductVariant;

import java.util.List;

/** Test access to the package-private sale price rule of AdminProductService. */
public final class AdminProductServiceAccess {

    private AdminProductServiceAccess() {
    }

    public static void refuseBelowCost(List<ProductVariant> variants, Boolean confirmed) {
        AdminProductService.refuseBelowCost(variants, confirmed);
    }
}
