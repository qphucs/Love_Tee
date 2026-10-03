package com.lovetee.voucher.service;

import com.lovetee.common.exception.GlobalExceptionHandler; // Might need a custom exception
import com.lovetee.voucher.dto.VoucherDTO.*;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.InvoiceVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.couple.CoupleMilestoneReward;
import com.lovetee.couple.CoupleMilestoneRewardRepository;
import com.lovetee.couple.Milestone;
import com.lovetee.couple.MilestoneRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class VoucherService {

    @Autowired
    private VoucherRepository voucherRepository;

    @Autowired
    private CustomerVoucherRepository customerVoucherRepository;

    @Autowired
    private InvoiceVoucherRepository invoiceVoucherRepository;
    
    @Autowired
    private MilestoneRepository milestoneRepository;
    
    @Autowired
    private CoupleMilestoneRewardRepository coupleMilestoneRewardRepository;

    public List<VoucherResponse> getAdminVouchers(String keyword, Boolean isActive, String discountType) {
        Specification<Voucher> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (keyword != null && !keyword.isEmpty()) {
                predicates.add(cb.or(
                        cb.like(root.get("code"), "%" + keyword + "%"),
                        cb.like(root.get("title"), "%" + keyword + "%")
                ));
            }
            if (isActive != null) {
                predicates.add(cb.equal(root.get("isActive"), isActive));
            }
            if (discountType != null && !discountType.isEmpty()) {
                predicates.add(cb.equal(root.get("discountType"), discountType));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        return voucherRepository.findAll(spec).stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    @Transactional
    public VoucherResponse createVoucher(VoucherCreateRequest request) {
        if (voucherRepository.findByCode(request.getCode()).isPresent()) {
            throw new RuntimeException("Code already exists");
        }
        validateVoucherData(request.getDiscountType(), request.getDiscountValue(), request.getMinInvoiceValue(), request.getUsageLimit(), request.getStartDate(), request.getEndDate());

        Voucher voucher = new Voucher();
        BeanUtils.copyProperties(request, voucher);
        voucher = voucherRepository.save(voucher);
        return mapToResponse(voucher);
    }

    @Transactional
    public VoucherResponse updateVoucher(Integer voucherId, VoucherUpdateRequest request) {
        Voucher voucher = voucherRepository.findById(voucherId)
                .orElseThrow(() -> new RuntimeException("Voucher not found"));

        Optional<Voucher> existing = voucherRepository.findByCode(request.getCode());
        if (existing.isPresent() && !existing.get().getVoucherId().equals(voucherId)) {
            throw new RuntimeException("Code already exists");
        }

        validateVoucherData(request.getDiscountType(), request.getDiscountValue(), request.getMinInvoiceValue(), request.getUsageLimit(), request.getStartDate(), request.getEndDate());

        BeanUtils.copyProperties(request, voucher);
        voucher.setVoucherId(voucherId);
        voucher = voucherRepository.save(voucher);
        return mapToResponse(voucher);
    }

    @Transactional
    public void updateVoucherStatus(Integer voucherId, Boolean isActive) {
        Voucher voucher = voucherRepository.findById(voucherId)
                .orElseThrow(() -> new RuntimeException("Voucher not found"));
        voucher.setIsActive(isActive);
        voucherRepository.save(voucher);
    }

    public List<CustomerVoucherResponse> getMyVouchers(Integer customerId, String status) {
        List<CustomerVoucher> cvs;
        if (status != null && !status.isEmpty()) {
            cvs = customerVoucherRepository.findByCustomerIdAndStatus(customerId, status);
        } else {
            cvs = customerVoucherRepository.findByCustomerId(customerId);
        }

        LocalDateTime now = LocalDateTime.now();
        return cvs.stream().map(cv -> {
            if ("available".equals(cv.getStatus()) && cv.getExpiresAt() != null && cv.getExpiresAt().isBefore(now)) {
                cv.setStatus("expired");
                // Option to save it here, or just return as expired
            }
            return mapToCustomerVoucherResponse(cv);
        }).collect(Collectors.toList());
    }

    public List<CustomerVoucherResponse> getAvailableVouchers(Integer customerId, BigDecimal subtotalAmount, Integer coupleId) {
        List<CustomerVoucher> allMyVouchers = customerVoucherRepository.findByCustomerIdAndStatus(customerId, "available");
        LocalDateTime now = LocalDateTime.now();
        List<CustomerVoucher> available = new ArrayList<>();

        for (CustomerVoucher cv : allMyVouchers) {
            Voucher v = cv.getVoucher();
            if (!v.getIsActive()) continue;
            if (cv.getExpiresAt() != null && cv.getExpiresAt().isBefore(now)) continue;
            if (now.isBefore(v.getStartDate()) || now.isAfter(v.getEndDate())) continue;
            if (v.getUsageLimit() > 0 && v.getUsedCount() >= v.getUsageLimit()) continue;
            if (subtotalAmount.compareTo(v.getMinInvoiceValue()) < 0) continue;
            if (v.getIsCoupleOnly() && (coupleId == null || !coupleId.equals(cv.getCoupleId()))) continue;
            available.add(cv);
        }

        return available.stream().map(this::mapToCustomerVoucherResponse).collect(Collectors.toList());
    }

    public VoucherValidateResponse validateVoucher(VoucherValidateRequest request, Integer customerId) {
        VoucherValidateResponse response = new VoucherValidateResponse();
        response.setCode(request.getCode());

        Optional<Voucher> optVoucher = voucherRepository.findByCode(request.getCode());
        if (optVoucher.isEmpty()) {
            return invalidResponse(response, "Không tìm thấy code");
        }
        Voucher v = optVoucher.get();

        if (!v.getIsActive()) return invalidResponse(response, "Voucher bị tắt");
        LocalDateTime now = LocalDateTime.now();
        if (now.isBefore(v.getStartDate()) || now.isAfter(v.getEndDate())) return invalidResponse(response, "Voucher chưa tới ngày hoặc hết hạn");
        if (v.getUsageLimit() > 0 && v.getUsedCount() >= v.getUsageLimit()) return invalidResponse(response, "Voucher đã hết lượt dùng");
        if (request.getSubtotalAmount().compareTo(v.getMinInvoiceValue()) < 0) return invalidResponse(response, "Chưa đạt giá trị tối thiểu");
        if (v.getIsCoupleOnly() && request.getCoupleId() == null) return invalidResponse(response, "Voucher chỉ dành cho couple");

        // Find customer voucher
        List<CustomerVoucher> cvs = customerVoucherRepository.findByCustomerIdAndStatus(customerId, "available");
        CustomerVoucher matchedCv = null;
        for (CustomerVoucher cv : cvs) {
            if (cv.getVoucher().getVoucherId().equals(v.getVoucherId())) {
                matchedCv = cv;
                break;
            }
        }
        if (matchedCv == null) return invalidResponse(response, "Bạn không sở hữu voucher này hoặc đã dùng");
        if (matchedCv.getExpiresAt() != null && matchedCv.getExpiresAt().isBefore(now)) return invalidResponse(response, "Voucher đã hết hạn");
        if (v.getIsCoupleOnly() && !request.getCoupleId().equals(matchedCv.getCoupleId())) return invalidResponse(response, "Voucher không thuộc couple này");

        BigDecimal discountAmount = calculateDiscount(v, request.getSubtotalAmount(), request.getShippingFee());

        response.setValid(true);
        response.setVoucherId(v.getVoucherId());
        response.setCustomerVoucherId(matchedCv.getCustomerVoucherId());
        response.setDiscountType(v.getDiscountType());
        response.setDiscountAmount(discountAmount);
        response.setMessage("Voucher hợp lệ");
        return response;
    }

    public BigDecimal calculateDiscount(Voucher v, BigDecimal subtotal, BigDecimal shippingFee) {
        BigDecimal amount = BigDecimal.ZERO;
        if ("percent".equals(v.getDiscountType())) {
            amount = subtotal.multiply(v.getDiscountValue()).divide(new BigDecimal(100));
            if (v.getMaxDiscountAmount() != null && amount.compareTo(v.getMaxDiscountAmount()) > 0) {
                amount = v.getMaxDiscountAmount();
            }
        } else if ("fixed".equals(v.getDiscountType())) {
            amount = v.getDiscountValue();
            if (amount.compareTo(subtotal) > 0) {
                amount = subtotal;
            }
        } else if ("free_shipping".equals(v.getDiscountType())) {
            amount = shippingFee;
            if (v.getMaxDiscountAmount() != null && amount.compareTo(v.getMaxDiscountAmount()) > 0) {
                amount = v.getMaxDiscountAmount();
            }
        } else if ("gift".equals(v.getDiscountType())) {
            amount = BigDecimal.ZERO;
        }
        return amount;
    }

    private VoucherValidateResponse invalidResponse(VoucherValidateResponse response, String message) {
        response.setValid(false);
        response.setMessage(message);
        return response;
    }

    private void validateVoucherData(String discountType, BigDecimal discountValue, BigDecimal minInvoiceValue, Integer usageLimit, LocalDateTime startDate, LocalDateTime endDate) {
        if (!List.of("percent", "fixed", "gift", "free_shipping").contains(discountType)) {
            throw new RuntimeException("Invalid discount type");
        }
        if (discountValue != null && discountValue.compareTo(BigDecimal.ZERO) < 0) throw new RuntimeException("Discount value must be >= 0");
        if (minInvoiceValue != null && minInvoiceValue.compareTo(BigDecimal.ZERO) < 0) throw new RuntimeException("Min invoice value must be >= 0");
        if (usageLimit != null && usageLimit < 0) throw new RuntimeException("Usage limit must be >= 0");
        if (endDate.isBefore(startDate)) throw new RuntimeException("End date must be after start date");
        if ("percent".equals(discountType) && (discountValue.compareTo(BigDecimal.ZERO) < 0 || discountValue.compareTo(new BigDecimal(100)) > 0)) {
            throw new RuntimeException("Percent discount must be between 0 and 100");
        }
    }

    private VoucherResponse mapToResponse(Voucher v) {
        VoucherResponse res = new VoucherResponse();
        BeanUtils.copyProperties(v, res);
        return res;
    }

    private CustomerVoucherResponse mapToCustomerVoucherResponse(CustomerVoucher cv) {
        CustomerVoucherResponse res = new CustomerVoucherResponse();
        BeanUtils.copyProperties(cv, res);
        res.setVoucher(mapToResponse(cv.getVoucher()));
        return res;
    }
    
    @Transactional
    public void claimMilestoneReward(Integer rewardId, Integer customerId, Integer coupleId) {
        CoupleMilestoneReward reward = coupleMilestoneRewardRepository.findByRewardIdAndCoupleId(rewardId, coupleId)
                .orElseThrow(() -> new RuntimeException("Reward not found or does not belong to your couple"));
        
        if (!"achieved".equals(reward.getStatus())) {
            throw new RuntimeException("Reward is not in achieved status");
        }
        
        Milestone milestone = reward.getMilestone();
        if ("voucher".equals(milestone.getRewardType()) && milestone.getVoucherId() != null) {
            Voucher voucher = voucherRepository.findById(milestone.getVoucherId())
                    .orElseThrow(() -> new RuntimeException("Voucher not found for this milestone"));
            
            CustomerVoucher cv = new CustomerVoucher();
            cv.setCustomerId(customerId);
            cv.setCoupleId(coupleId);
            cv.setVoucher(voucher);
            cv.setMilestoneId(milestone.getMilestoneId());
            cv.setStatus("available");
            cv.setAssignedAt(LocalDateTime.now());
            cv.setExpiresAt(LocalDateTime.now().plusDays(30)); // 30 days rule
            cv = customerVoucherRepository.save(cv);
            
            reward.setCustomerVoucherId(cv.getCustomerVoucherId());
        }
        
        reward.setStatus("claimed");
        reward.setClaimedAt(LocalDateTime.now());
        coupleMilestoneRewardRepository.save(reward);
    }
}
