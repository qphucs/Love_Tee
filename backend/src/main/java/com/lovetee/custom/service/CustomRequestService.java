package com.lovetee.custom.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.storage.StorageService;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.custom.config.CustomProperties;
import com.lovetee.custom.dto.request.CustomRequestPayload;
import com.lovetee.custom.dto.response.*;
import com.lovetee.custom.entity.*;
import com.lovetee.custom.mapper.CustomRequestMapper;
import com.lovetee.custom.repository.CustomFeeRuleRepository;
import com.lovetee.custom.repository.CustomRequestHistoryRepository;
import com.lovetee.custom.repository.CustomRequestRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.security.Roles;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Customer side of Custom Couple T-shirt requests (create, edit/resubmit, cancel, read). */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CustomRequestService {

    static final String UPLOAD_FOLDER = "custom-requests";
    private static final int MAX_PAGE_SIZE = 50;

    private final CustomRequestRepository customRequestRepository;
    private final CustomRequestHistoryRepository historyRepository;
    private final CustomFeeRuleRepository feeRuleRepository;
    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final CoupleRepository coupleRepository;
    private final CustomRequestValidator validator;
    private final CustomFeeCalculator feeCalculator;
    private final RequestCodeGenerator requestCodeGenerator;
    private final CustomRequestWorkflow workflow;
    private final CustomRequestMapper mapper;
    private final StorageService storageService;
    private final CustomProperties properties;

    // ------------------------------------------------------------------ options

    @Transactional(readOnly = true)
    public CustomOptionsResponse getOptions() {
        return new CustomOptionsResponse(
                Arrays.stream(CustomType.values())
                        .map(type -> new CustomOptionsResponse.Option(type.getCode(), type.getLabel())).toList(),
                Arrays.stream(CustomPlacement.values())
                        .map(placement -> new CustomOptionsResponse.PlacementOption(placement.getCode(), placement.getLabel(),
                                placement.getAllowedTypes().stream().map(CustomType::getCode).toList()))
                        .toList(),
                Arrays.stream(CustomFont.values())
                        .map(font -> new CustomOptionsResponse.FontOption(font.getKey(), font.getLabel(),
                                font.getCssFamily(), font.getGoogleFontUrl()))
                        .toList(),
                Arrays.stream(CustomTextColor.values())
                        .map(color -> new CustomOptionsResponse.ColorOption(color.getHex(), color.getLabel())).toList(),
                feeRuleRepository.findByIsActiveTrueOrderByRuleIdAsc().stream()
                        .map(rule -> new CustomOptionsResponse.FeeOption(rule.getRuleKey(), rule.getRuleName(), rule.getFeeAmount()))
                        .toList(),
                new CustomOptionsResponse.Limits(CustomRequestValidator.MAX_ITEMS, properties.maxTextPrint(),
                        properties.maxTextEmbroidery(), properties.maxImageMb(), properties.maxPreviewMb(),
                        properties.minImagePx(), List.of("image/jpeg", "image/png", "image/webp"),
                        properties.maxOpenRequestsPerCustomer(), properties.quoteValidDays(),
                        CustomRequestValidator.MAX_CUSTOMER_NOTE, CustomRequestValidator.MAX_WEARER_LABEL));
    }

    // ------------------------------------------------------------------ create

    public CustomRequestCreatedResponse create(AuthenticatedUser user, CustomRequestPayload payload,
                                               Map<Integer, CustomRequestValidator.UploadedFile> images,
                                               Map<Integer, CustomRequestValidator.UploadedFile> previews) {
        Long customerId = requireCustomerId(user);
        // Lock the customer row: two simultaneous submissions cannot both pass the open-request limit.
        customerProfileRepository.findForUpdate(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        ensureOpenRequestLimit(customerId);

        Product product = productRepository.findById(payload.getProductId()).orElse(null);
        List<CustomRequestValidator.ValidatedItem> items = validator.validate(payload, product,
                loadVariants(payload), images, previews, Map.of());
        Integer coupleId = validateCouple(payload.getCoupleId(), customerId);

        Map<CustomFeeRuleKey, BigDecimal> fees = feeCalculator.loadActiveFees();
        UploadedFileCleanup files = UploadedFileCleanup.register(storageService);

        CustomRequest request = CustomRequest.builder()
                .requestCode(requestCodeGenerator.nextCode())
                .customerId(customerId)
                .coupleId(coupleId)
                .productId(product.getProductId())
                .product(product)
                .status(CustomRequestStatus.SUBMITTED)
                .customerNote(trimToNull(payload.getCustomerNote()))
                .build();
        for (CustomRequestValidator.ValidatedItem validated : items) {
            CustomRequestItem item = new CustomRequestItem();
            applyItem(item, validated, fees, files);
            request.addItem(item);
        }
        request.setEstimatedFee(sumItemFees(request));
        customRequestRepository.save(request);

        workflow.record(request, null, CustomRequestStatus.SUBMITTED, user.accountId(), "Khách gửi yêu cầu");
        return new CustomRequestCreatedResponse(request.getCustomRequestId(), request.getRequestCode(),
                request.getStatus().getCode(), request.getEstimatedFee());
    }

    // ------------------------------------------------------------------ edit / resubmit

    /**
     * submitted → edit content (status unchanged); revision_required / expired → edit and resubmit
     * (revision_count + 1, quote cleared). Items without a new file keep their current image.
     */
    public CustomRequestCreatedResponse update(AuthenticatedUser user, Long customRequestId, CustomRequestPayload payload,
                                               Map<Integer, CustomRequestValidator.UploadedFile> images,
                                               Map<Integer, CustomRequestValidator.UploadedFile> previews) {
        Long customerId = requireCustomerId(user);
        CustomRequest request = lockOwnRequest(customerId, customRequestId);
        CustomRequestStatus from = request.getStatus();
        CustomRequestStatusPolicy.Action action = from == CustomRequestStatus.SUBMITTED
                ? CustomRequestStatusPolicy.Action.EDIT : CustomRequestStatusPolicy.Action.RESUBMIT;
        CustomRequestStatusPolicy.requireAllowed(workflow.contextOf(request), CustomRequestStatusPolicy.Actor.CUSTOMER, action);

        if (!Objects.equals(payload.getProductId(), request.getProductId())) {
            throw new BadRequestException("Không thể đổi sản phẩm của yêu cầu, hãy tạo yêu cầu mới",
                    List.of(new FieldErrorResponse("productId", "Không thể đổi sản phẩm của yêu cầu")));
        }
        if (from == CustomRequestStatus.EXPIRED) {
            // an expired request is not "open"; resubmitting it makes it open again
            customerProfileRepository.findForUpdate(customerId);
            ensureOpenRequestLimit(customerId);
        }

        Map<Integer, CustomRequestItem> existing = request.getItems().stream()
                .collect(Collectors.toMap(CustomRequestItem::getDisplayOrder, Function.identity()));
        Map<Integer, String> existingImages = new HashMap<>();
        existing.forEach((order, item) -> existingImages.put(order, item.getImageUrl()));

        List<CustomRequestValidator.ValidatedItem> items = validator.validate(payload, request.getProduct(),
                loadVariants(payload), images, previews, existingImages);
        Integer coupleId = validateCouple(payload.getCoupleId(), customerId);

        Map<CustomFeeRuleKey, BigDecimal> fees = feeCalculator.loadActiveFees();
        UploadedFileCleanup files = UploadedFileCleanup.register(storageService);

        Set<Integer> keptOrders = new HashSet<>();
        for (CustomRequestValidator.ValidatedItem validated : items) {
            keptOrders.add(validated.displayOrder());
            CustomRequestItem item = existing.get(validated.displayOrder());
            if (item == null) {
                item = new CustomRequestItem();
                request.addItem(item);
            }
            applyItem(item, validated, fees, files);
        }
        // shirts removed (couple set → one shirt)
        for (CustomRequestItem item : new ArrayList<>(request.getItems())) {
            if (!keptOrders.contains(item.getDisplayOrder())) {
                if (item.getItemId() != null && customRequestRepository.countInvoiceLinesOfItem(item.getItemId()) > 0) {
                    throw new ConflictException("Không thể bỏ áo " + item.getDisplayOrder()
                            + " vì áo này đã nằm trong một hóa đơn trước đó");
                }
                files.deleteAfterCommit(item.getImageUrl());
                files.deleteAfterCommit(item.getPreviewUrl());
                request.getItems().remove(item);
            }
        }

        request.setCoupleId(coupleId);
        request.setCustomerNote(trimToNull(payload.getCustomerNote()));
        request.setEstimatedFee(sumItemFees(request));

        if (action == CustomRequestStatusPolicy.Action.RESUBMIT) {
            request.setRevisionCount(request.getRevisionCount() + 1);
            request.setExtraFee(BigDecimal.ZERO);
            request.setApprovedAt(null);
            request.setQuoteExpiresAt(null);
            workflow.record(request, from, CustomRequestStatus.SUBMITTED, user.accountId(), "Khách sửa và gửi lại yêu cầu");
        } else {
            workflow.record(request, from, CustomRequestStatus.SUBMITTED, user.accountId(), "Khách cập nhật nội dung yêu cầu");
        }
        return new CustomRequestCreatedResponse(request.getCustomRequestId(), request.getRequestCode(),
                request.getStatus().getCode(), request.getEstimatedFee());
    }

    // ------------------------------------------------------------------ cancel

    public CustomRequestDetailResponse cancel(AuthenticatedUser user, Long customRequestId, String reason) {
        Long customerId = requireCustomerId(user);
        CustomRequest request = lockOwnRequest(customerId, customRequestId);
        CustomRequestStatus from = request.getStatus();
        CustomRequestStatusPolicy.requireAllowed(workflow.contextOf(request), CustomRequestStatusPolicy.Actor.CUSTOMER,
                CustomRequestStatusPolicy.Action.CANCEL);
        String note = trimToNull(reason) == null ? "Khách hủy yêu cầu" : "Khách hủy: " + reason.trim();
        workflow.record(request, from, CustomRequestStatus.CANCELLED, user.accountId(), note);
        return mapper.toDetail(request, workflow.contextOf(request), CustomRequestStatusPolicy.Actor.CUSTOMER);
    }

    // ------------------------------------------------------------------ read

    @Transactional(readOnly = true)
    public PageResponse<CustomRequestSummaryResponse> getMyRequests(AuthenticatedUser user, List<String> statusCodes,
                                                                    int page, int size) {
        Long customerId = requireCustomerId(user);
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "updatedAt").and(Sort.by(Sort.Direction.DESC, "customRequestId")));
        List<CustomRequestStatus> statuses = parseStatuses(statusCodes);
        Page<CustomRequest> result = statuses.isEmpty()
                ? customRequestRepository.findByCustomerId(customerId, pageRequest)
                : customRequestRepository.findByCustomerIdAndStatusIn(customerId, statuses, pageRequest);
        List<CustomRequestSummaryResponse> items = mapper.toSummaries(result.getContent(), false);
        return PageResponse.<CustomRequestSummaryResponse>builder()
                .items(items).page(result.getNumber()).size(result.getSize())
                .totalItems(result.getTotalElements()).totalPages(result.getTotalPages()).build();
    }

    /** Detail for the owner customer or any admin-area account; other customers get 404. */
    @Transactional(readOnly = true)
    public CustomRequestDetailResponse getDetail(AuthenticatedUser user, Long customRequestId) {
        CustomRequest request = findVisibleRequest(user, customRequestId);
        return mapper.toDetail(request, workflow.contextOf(request), actorOf(user));
    }

    @Transactional(readOnly = true)
    public List<CustomRequestHistoryResponse> getHistories(AuthenticatedUser user, Long customRequestId) {
        CustomRequest request = findVisibleRequest(user, customRequestId);
        return mapper.toHistories(historyRepository.findByCustomRequestIdOrderByCreatedAtAscHistoryIdAsc(
                request.getCustomRequestId()));
    }

    // ------------------------------------------------------------------ helpers

    static CustomRequestStatusPolicy.Actor actorOf(AuthenticatedUser user) {
        if (user.isCustomer()) {
            return CustomRequestStatusPolicy.Actor.CUSTOMER;
        }
        return Roles.ADMIN.equals(user.role()) || Roles.MANAGER.equals(user.role())
                ? CustomRequestStatusPolicy.Actor.STAFF
                : CustomRequestStatusPolicy.Actor.VIEW_ONLY_STAFF;
    }

    private CustomRequest findVisibleRequest(AuthenticatedUser user, Long customRequestId) {
        Optional<CustomRequest> request = user.isCustomer()
                ? customRequestRepository.findByCustomRequestIdAndCustomerId(customRequestId, user.customerId())
                : Roles.isAdminArea(user.role()) ? customRequestRepository.findById(customRequestId) : Optional.empty();
        // Someone else's request is reported exactly like a missing one.
        return request.orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
    }

    private CustomRequest lockOwnRequest(Long customerId, Long customRequestId) {
        return customRequestRepository.findForUpdate(customRequestId)
                .filter(request -> Objects.equals(request.getCustomerId(), customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
    }

    private void ensureOpenRequestLimit(Long customerId) {
        long open = customRequestRepository.countByCustomerIdAndStatusIn(customerId, CustomRequestStatus.OPEN);
        if (open >= properties.maxOpenRequestsPerCustomer()) {
            throw new ConflictException("Bạn đang có " + open + " yêu cầu chờ xử lý (tối đa "
                    + properties.maxOpenRequestsPerCustomer() + "). Vui lòng chờ shop phản hồi hoặc hủy bớt yêu cầu.");
        }
    }

    private Map<Long, ProductVariant> loadVariants(CustomRequestPayload payload) {
        List<Long> ids = payload.getItems() == null ? List.of() : payload.getItems().stream()
                .map(CustomRequestPayload.Item::getVariantId).filter(Objects::nonNull).distinct().toList();
        return variantRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(ProductVariant::getVariantId, Function.identity()));
    }

    /** Optional couple: must be active and the customer must be its owner or partner. */
    private Integer validateCouple(Integer coupleId, Long customerId) {
        if (coupleId == null) {
            return null;
        }
        Couple couple = coupleRepository.findById(coupleId).orElse(null);
        boolean member = couple != null && (Objects.equals(couple.getOwnerCustomerId(), customerId.intValue())
                || Objects.equals(couple.getPartnerCustomerId(), customerId.intValue()));
        if (!member || !"active".equals(couple.getStatus())) {
            throw new BadRequestException("Hồ sơ cặp đôi không hợp lệ",
                    List.of(new FieldErrorResponse("coupleId", "Hồ sơ cặp đôi không tồn tại hoặc không còn hoạt động")));
        }
        return coupleId;
    }

    private void applyItem(CustomRequestItem item, CustomRequestValidator.ValidatedItem validated,
                           Map<CustomFeeRuleKey, BigDecimal> fees, UploadedFileCleanup files) {
        item.setDisplayOrder(validated.displayOrder());
        item.setWearerLabel(validated.wearerLabel());
        item.setVariant(validated.variant());
        item.setCustomType(validated.customType());
        item.setPlacement(validated.placement());
        item.setTextContent(validated.textContent());
        item.setFontStyle(validated.hasText() ? validated.fontStyle() : null);
        item.setTextColor(validated.hasText() ? validated.textColor() : null);

        if (validated.removeExistingImage()) {
            files.deleteAfterCommit(item.getImageUrl());
            item.setImageUrl(null);
        }
        if (validated.newImage() != null) {
            item.setImageUrl(files.store(validated.newImage().content(), UPLOAD_FOLDER,
                    validated.newImage().format().getExtension()));
        }
        if (validated.newPreview() != null) {
            files.deleteAfterCommit(item.getPreviewUrl());
            item.setPreviewUrl(files.store(validated.newPreview().content(), UPLOAD_FOLDER, "png"));
        }
        item.setEstimatedItemFee(CustomFeeCalculator.itemFee(fees, validated.customType(), validated.hasText(),
                validated.hasImage(), validated.placement()));
    }

    private static BigDecimal sumItemFees(CustomRequest request) {
        return request.getItems().stream().map(CustomRequestItem::getEstimatedItemFee)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    static List<CustomRequestStatus> parseStatuses(List<String> codes) {
        if (codes == null) {
            return List.of();
        }
        List<CustomRequestStatus> statuses = new ArrayList<>();
        for (String raw : codes) {
            for (String code : raw.split(",")) {
                if (!code.isBlank()) {
                    statuses.add(CustomRequestStatus.fromCode(code.trim())
                            .orElseThrow(() -> new BadRequestException("Trạng thái không hợp lệ: " + code.trim())));
                }
            }
        }
        return statuses;
    }

    private static Long requireCustomerId(AuthenticatedUser user) {
        if (user.customerId() == null) {
            throw new ForbiddenException("Chức năng này chỉ dành cho tài khoản khách hàng");
        }
        return user.customerId();
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

}
