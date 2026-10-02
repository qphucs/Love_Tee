package com.lovetee.checkout;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.voucher.dto.VoucherDTO.VoucherValidateRequest;
import com.lovetee.voucher.dto.VoucherDTO.VoucherValidateResponse;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.InvoiceVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.service.VoucherService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class CheckoutController {

    @Autowired
    private VoucherService voucherService;
    
    @Autowired
    private InvoiceRepository invoiceRepository;
    
    @Autowired
    private VoucherRepository voucherRepository;
    
    @Autowired
    private CustomerVoucherRepository customerVoucherRepository;
    
    @Autowired
    private InvoiceVoucherRepository invoiceVoucherRepository;

    private Integer getCurrentCustomerId() {
        return 1;
    }

    @PostMapping("/checkout/preview")
    public ApiResponse<Object> preview(@RequestBody CheckoutDTO.CheckoutPreviewRequest request) {
        // Mock subtotal and customization fee since we don't have cart_items logic
        BigDecimal subtotalAmount = new BigDecimal("500000"); // Mocked
        BigDecimal customizationFee = BigDecimal.ZERO; // Mocked
        BigDecimal shippingFee = request.getShippingFee() != null ? request.getShippingFee() : new BigDecimal("30000");

        BigDecimal totalDiscountAmount = BigDecimal.ZERO;
        List<CheckoutDTO.AppliedVoucher> appliedVouchers = new ArrayList<>();
        
        Integer coupleId = 1; // Mock couple ID
        boolean hasPercentOrFixed = false;
        
        if (request.getVoucherCodes() != null) {
            for (String code : request.getVoucherCodes()) {
                VoucherValidateRequest valReq = new VoucherValidateRequest();
                valReq.setCode(code);
                valReq.setSubtotalAmount(subtotalAmount);
                valReq.setShippingFee(shippingFee);
                valReq.setCoupleId(coupleId);
                
                VoucherValidateResponse valRes = voucherService.validateVoucher(valReq, getCurrentCustomerId());
                if (valRes.getValid()) {
                    // Check policy: only one percent/fixed
                    if (("percent".equals(valRes.getDiscountType()) || "fixed".equals(valRes.getDiscountType()))) {
                        if (hasPercentOrFixed) continue; // Skip if already applied one
                        hasPercentOrFixed = true;
                    }
                    
                    totalDiscountAmount = totalDiscountAmount.add(valRes.getDiscountAmount());
                    
                    CheckoutDTO.AppliedVoucher applied = new CheckoutDTO.AppliedVoucher();
                    applied.setVoucherId(valRes.getVoucherId());
                    applied.setCustomerVoucherId(valRes.getCustomerVoucherId());
                    applied.setCode(valRes.getCode());
                    applied.setDiscountAmount(valRes.getDiscountAmount());
                    appliedVouchers.add(applied);
                }
            }
        }
        
        BigDecimal grandTotal = subtotalAmount.add(customizationFee).add(shippingFee).subtract(totalDiscountAmount);
        if (grandTotal.compareTo(BigDecimal.ZERO) < 0) grandTotal = BigDecimal.ZERO;

        CheckoutDTO.CheckoutPreviewResponse response = new CheckoutDTO.CheckoutPreviewResponse();
        response.setSubtotalAmount(subtotalAmount);
        response.setCustomizationFee(customizationFee);
        response.setShippingFee(shippingFee);
        response.setDiscountAmount(totalDiscountAmount);
        response.setGrandTotal(grandTotal);
        response.setAppliedVouchers(appliedVouchers);
        
        return ApiResponse.success(response);
    }

    @PostMapping("/invoices")
    @Transactional
    public ApiResponse<Object> createInvoice(@RequestBody CheckoutDTO.CreateInvoiceRequest request) {
        BigDecimal subtotalAmount = new BigDecimal("500000");
        BigDecimal customizationFee = BigDecimal.ZERO;
        BigDecimal shippingFee = request.getShippingFee() != null ? request.getShippingFee() : new BigDecimal("30000");

        BigDecimal totalDiscountAmount = BigDecimal.ZERO;
        List<CheckoutDTO.AppliedVoucher> appliedVouchers = new ArrayList<>();
        
        boolean hasPercentOrFixed = false;
        
        if (request.getVoucherCodes() != null) {
            for (String code : request.getVoucherCodes()) {
                VoucherValidateRequest valReq = new VoucherValidateRequest();
                valReq.setCode(code);
                valReq.setSubtotalAmount(subtotalAmount);
                valReq.setShippingFee(shippingFee);
                valReq.setCoupleId(request.getCoupleId());
                
                VoucherValidateResponse valRes = voucherService.validateVoucher(valReq, getCurrentCustomerId());
                if (!valRes.getValid()) {
                    throw new RuntimeException("Voucher " + code + " is invalid: " + valRes.getMessage());
                }
                
                if (("percent".equals(valRes.getDiscountType()) || "fixed".equals(valRes.getDiscountType()))) {
                    if (hasPercentOrFixed) throw new RuntimeException("Only one percent or fixed voucher allowed");
                    hasPercentOrFixed = true;
                }
                
                totalDiscountAmount = totalDiscountAmount.add(valRes.getDiscountAmount());
                
                CheckoutDTO.AppliedVoucher applied = new CheckoutDTO.AppliedVoucher();
                applied.setVoucherId(valRes.getVoucherId());
                applied.setCustomerVoucherId(valRes.getCustomerVoucherId());
                applied.setCode(valRes.getCode());
                applied.setDiscountAmount(valRes.getDiscountAmount());
                appliedVouchers.add(applied);
            }
        }
        
        BigDecimal grandTotal = subtotalAmount.add(customizationFee).add(shippingFee).subtract(totalDiscountAmount);
        if (grandTotal.compareTo(BigDecimal.ZERO) < 0) grandTotal = BigDecimal.ZERO;
        
        Invoice invoice = new Invoice();
        invoice.setInvoiceCode("INV-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        invoice.setCustomerId(getCurrentCustomerId());
        invoice.setSubtotalAmount(subtotalAmount);
        invoice.setCustomizationFee(customizationFee);
        invoice.setShippingFee(shippingFee);
        invoice.setDiscountAmount(totalDiscountAmount);
        invoice.setGrandTotal(grandTotal);
        invoice = invoiceRepository.save(invoice);
        
        for (CheckoutDTO.AppliedVoucher av : appliedVouchers) {
            Voucher voucher = voucherRepository.findById(av.getVoucherId()).orElseThrow();
            CustomerVoucher cv = customerVoucherRepository.findById(av.getCustomerVoucherId()).orElseThrow();
            
            // Update CV
            cv.setStatus("used");
            cv.setUsedAt(LocalDateTime.now());
            customerVoucherRepository.save(cv);
            
            // Update Voucher used count
            voucher.setUsedCount(voucher.getUsedCount() + 1);
            voucherRepository.save(voucher);
            
            // Create Invoice Voucher
            InvoiceVoucher iv = new InvoiceVoucher();
            iv.setInvoiceId(invoice.getInvoiceId());
            iv.setVoucher(voucher);
            iv.setCustomerVoucher(cv);
            iv.setDiscountAmount(av.getDiscountAmount());
            invoiceVoucherRepository.save(iv);
        }

        return ApiResponse.success(invoice);
    }

    @GetMapping("/me/invoices")
    public ApiResponse<Object> getMyInvoices() {
        return ApiResponse.success(null);
    }

    @GetMapping("/me/invoices/{invoiceId}")
    public ApiResponse<Object> getMyInvoice(@PathVariable String invoiceId) {
        return ApiResponse.success(null);
    }

    @PutMapping("/me/invoices/{invoiceId}/cancel")
    public ApiResponse<Object> cancelMyInvoice(@PathVariable String invoiceId) {
        return ApiResponse.success(null);
    }
}
