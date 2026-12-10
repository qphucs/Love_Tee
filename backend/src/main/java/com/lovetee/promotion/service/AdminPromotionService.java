package com.lovetee.promotion.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.product.entity.Product;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.product.service.ProductPricing;
import com.lovetee.promotion.dto.AdminPromotionResponse;
import com.lovetee.promotion.dto.PromotionUpsertRequest;
import com.lovetee.promotion.entity.Promotion;
import com.lovetee.promotion.repository.PromotionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * "Chương trình giảm giá" of the admin. A campaign takes one percentage (1-90) off the original price of its products
 * during [startsAt, endsAt); vouchers apply on top of that price. Rules:
 * <ul>
 *   <li>a product is in at most one enabled campaign at a time (overlapping windows refused on save and on switch-on);</li>
 *   <li>ended: read only; running: the name, the end (still in the future) and the products may change, not the
 *       percentage nor the start; upcoming: everything;</li>
 *   <li>only a campaign not started yet may be deleted, the others are switched off.</li>
 * </ul>
 * Every change clears the cache of {@link ActivePromotions} so prices follow at once.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminPromotionService {

    public static final String UPCOMING = "upcoming";
    public static final String RUNNING = "running";
    public static final String ENDED = "ended";
    public static final String OFF = "off";
    private static final int MAX_PAGE_SIZE = 100;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final PromotionRepository promotionRepository;
    private final ProductRepository productRepository;
    private final ProductMapper productMapper;
    private final ActivePromotions activePromotions;
    private final SecurityUtils securityUtils;
    private final Clock clock;

    // ------------------------------------------------------------------ read

    /** keyword: name or code; state: upcoming | running | ended | off (empty = all). Newest start first. */
    @Transactional(readOnly = true)
    public PageResponse<AdminPromotionResponse> search(String keyword, String state, int page, int size) {
        LocalDateTime now = now();
        String text = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        String wanted = state == null ? "" : state.trim().toLowerCase(Locale.ROOT);
        if (!wanted.isEmpty() && !List.of(UPCOMING, RUNNING, ENDED, OFF).contains(wanted)) {
            throw new BadRequestException("Trạng thái không hợp lệ: " + state);
        }
        List<AdminPromotionResponse> all = promotionRepository.findAll().stream()
                .filter(p -> text.isEmpty() || p.getPromotionName().toLowerCase(Locale.ROOT).contains(text)
                        || p.code().toLowerCase(Locale.ROOT).contains(text))
                .filter(p -> wanted.isEmpty() || wanted.equals(stateOf(p, now)))
                .sorted(Comparator.comparing(Promotion::getStartsAt).reversed()
                        .thenComparing(Promotion::getPromotionId, Comparator.reverseOrder()))
                .map(p -> toResponse(p, now, null))
                .toList();
        return PageResponse.slice(all, Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
    }

    @Transactional(readOnly = true)
    public AdminPromotionResponse get(Integer promotionId) {
        Promotion promotion = find(promotionId);
        return toResponse(promotion, now(), items(promotion));
    }

    /** Campaigns that hold a product, newest first (shown read-only in the product form). */
    @Transactional(readOnly = true)
    public List<AdminPromotionResponse> ofProduct(Long productId) {
        LocalDateTime now = now();
        return promotionRepository.findByProduct(productId).stream()
                .filter(p -> !ENDED.equals(stateOf(p, now)))
                .map(p -> toResponse(p, now, null))
                .toList();
    }

    // ------------------------------------------------------------------ write

    public AdminPromotionResponse create(PromotionUpsertRequest request) {
        LocalDateTime now = now();
        Set<Long> productIds = validate(request);
        Promotion promotion = new Promotion();
        promotion.setPromotionName(request.getName().trim());
        promotion.setDiscountPercent(request.getDiscountPercent());
        promotion.setStartsAt(minute(request.getStartsAt()));
        promotion.setEndsAt(minute(request.getEndsAt()));
        promotion.setIsActive(request.getIsActive() == null || request.getIsActive());
        promotion.setProductIds(new LinkedHashSet<>(productIds));
        promotion.setCreatedAt(now);
        promotion.setCreatedByAccountId(currentAccountId());
        if (!promotion.getEndsAt().isAfter(now)) {
            throw fieldError("endsAt", "Thời gian kết thúc phải ở tương lai");
        }
        if (promotion.getIsActive()) {
            refuseOverlap(promotion);
        }
        Promotion saved = promotionRepository.saveAndFlush(promotion);
        activePromotions.invalidate();
        return toResponse(saved, now, items(saved));
    }

    public AdminPromotionResponse update(Integer promotionId, PromotionUpsertRequest request) {
        LocalDateTime now = now();
        Promotion promotion = find(promotionId);
        Set<Long> productIds = validate(request);
        String state = timeState(promotion, now);
        if (ENDED.equals(state)) {
            throw new ConflictException("Chương trình " + promotion.code() + " đã kết thúc, chỉ xem được");
        }
        LocalDateTime startsAt = minute(request.getStartsAt());
        LocalDateTime endsAt = minute(request.getEndsAt());
        if (RUNNING.equals(state)) {
            List<String> locked = new ArrayList<>();
            if (!Objects.equals(promotion.getDiscountPercent(), request.getDiscountPercent())) {
                locked.add("phần trăm giảm");
            }
            if (!promotion.getStartsAt().truncatedTo(ChronoUnit.MINUTES).equals(startsAt)) {
                locked.add("thời gian bắt đầu");
            }
            if (!locked.isEmpty()) {
                throw new ConflictException("Chương trình đang diễn ra, không đổi được " + String.join(", ", locked)
                        + ". Hãy tắt chương trình này và tạo chương trình mới.");
            }
            startsAt = promotion.getStartsAt();
        }
        if (!endsAt.isAfter(now)) {
            throw fieldError("endsAt", "Thời gian kết thúc phải ở tương lai");
        }
        promotion.setPromotionName(request.getName().trim());
        promotion.setDiscountPercent(request.getDiscountPercent());
        promotion.setStartsAt(startsAt);
        promotion.setEndsAt(endsAt);
        promotion.getProductIds().clear();
        promotion.getProductIds().addAll(productIds);
        if (request.getIsActive() != null) {
            promotion.setIsActive(request.getIsActive());
        }
        promotion.setUpdatedAt(now);
        if (Boolean.TRUE.equals(promotion.getIsActive())) {
            refuseOverlap(promotion);
        }
        Promotion saved = promotionRepository.saveAndFlush(promotion);
        activePromotions.invalidate();
        return toResponse(saved, now, items(saved));
    }

    public AdminPromotionResponse setStatus(Integer promotionId, boolean active) {
        LocalDateTime now = now();
        Promotion promotion = find(promotionId);
        if (active && ENDED.equals(timeState(promotion, now))) {
            throw new ConflictException("Chương trình " + promotion.code() + " đã kết thúc, không bật lại được");
        }
        if (active) {
            refuseOverlap(promotion);
        }
        promotion.setIsActive(active);
        promotion.setUpdatedAt(now);
        Promotion saved = promotionRepository.saveAndFlush(promotion);
        activePromotions.invalidate();
        return toResponse(saved, now, null);
    }

    public void delete(Integer promotionId) {
        Promotion promotion = find(promotionId);
        if (!UPCOMING.equals(timeState(promotion, now()))) {
            throw new ConflictException("Chỉ xoá được chương trình chưa bắt đầu. Hãy tắt chương trình "
                    + promotion.code() + " nếu không muốn áp dụng nữa.");
        }
        promotionRepository.delete(promotion);
        activePromotions.invalidate();
    }

    // ------------------------------------------------------------------ rules

    /** Field checks beyond the annotations; returns the product ids (existing, not deleted, no duplicates). */
    private Set<Long> validate(PromotionUpsertRequest request) {
        if (!minute(request.getEndsAt()).isAfter(minute(request.getStartsAt()))) {
            throw fieldError("endsAt", "Thời gian kết thúc phải sau thời gian bắt đầu");
        }
        Set<Long> ids = request.getProductIds().stream().filter(Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (ids.isEmpty()) {
            throw fieldError("productIds", "Vui lòng chọn ít nhất một sản phẩm");
        }
        Map<Long, Product> found = productRepository.findAllById(ids).stream()
                .filter(product -> product.getDeletedAt() == null && !Boolean.TRUE.equals(product.getIsGift()))
                .collect(Collectors.toMap(Product::getProductId, Function.identity()));
        List<Long> missing = ids.stream().filter(id -> !found.containsKey(id)).toList();
        if (!missing.isEmpty()) {
            throw fieldError("productIds", "Không tìm thấy sản phẩm #" + missing.stream().map(String::valueOf)
                    .collect(Collectors.joining(", #")));
        }
        return ids;
    }

    /** A product may be in one enabled campaign at a time: 409 naming the products and the campaigns in the way. */
    private void refuseOverlap(Promotion promotion) {
        List<Promotion> others = promotionRepository.findOverlapping(promotion.getProductIds(),
                promotion.getStartsAt(), promotion.getEndsAt(), promotion.getPromotionId());
        if (others.isEmpty()) {
            return;
        }
        Set<Long> clashing = new LinkedHashSet<>();
        others.forEach(other -> other.getProductIds().stream()
                .filter(promotion.getProductIds()::contains).forEach(clashing::add));
        Map<Long, String> names = productRepository.findAllById(clashing).stream()
                .collect(Collectors.toMap(Product::getProductId, Product::getProductName));
        String products = clashing.stream().map(id -> names.getOrDefault(id, "#" + id)).limit(5)
                .collect(Collectors.joining(", ")) + (clashing.size() > 5 ? "…" : "");
        String campaigns = others.stream().map(other -> other.code() + " (" + other.getStartsAt().format(DATE)
                + " - " + other.getEndsAt().format(DATE) + ")").collect(Collectors.joining(", "));
        throw new ConflictException("Sản phẩm " + products + " đã thuộc chương trình " + campaigns
                + " trùng thời gian. Mỗi sản phẩm chỉ ở một chương trình đang bật tại một thời điểm.");
    }

    /** upcoming | running | ended by the clock only (ignores on/off). */
    static String timeState(Promotion promotion, LocalDateTime now) {
        if (!promotion.getEndsAt().isAfter(now)) {
            return ENDED;
        }
        return promotion.getStartsAt().isAfter(now) ? UPCOMING : RUNNING;
    }

    /** What the admin sees: off when switched off (and not ended), else by the clock. */
    static String stateOf(Promotion promotion, LocalDateTime now) {
        String byTime = timeState(promotion, now);
        return !ENDED.equals(byTime) && !Boolean.TRUE.equals(promotion.getIsActive()) ? OFF : byTime;
    }

    private static String labelOf(String state) {
        return switch (state) {
            case UPCOMING -> "Sắp diễn ra";
            case RUNNING -> "Đang diễn ra";
            case ENDED -> "Đã kết thúc";
            default -> "Đã tắt";
        };
    }

    // ------------------------------------------------------------------ mapping

    private List<AdminPromotionResponse.Item> items(Promotion promotion) {
        if (promotion.getProductIds().isEmpty()) {
            return List.of();
        }
        return productRepository.findAllById(promotion.getProductIds()).stream()
                .sorted(Comparator.comparing(Product::getProductName, String.CASE_INSENSITIVE_ORDER))
                .map(product -> new AdminPromotionResponse.Item(product.getProductId(), product.getProductCode(),
                        product.getProductName(), productMapper.thumbnailUrlOf(product), product.getIsActive(),
                        product.getPriceBase(),
                        ProductPricing.afterPercent(product.getPriceBase(), promotion.getDiscountPercent())))
                .toList();
    }

    private static AdminPromotionResponse toResponse(Promotion promotion, LocalDateTime now,
                                                     List<AdminPromotionResponse.Item> items) {
        String state = stateOf(promotion, now);
        String byTime = timeState(promotion, now);
        boolean ended = ENDED.equals(byTime);
        boolean started = !UPCOMING.equals(byTime);
        return new AdminPromotionResponse(promotion.getPromotionId(), promotion.code(), promotion.getPromotionName(),
                promotion.getDiscountPercent(), promotion.getStartsAt(), promotion.getEndsAt(),
                promotion.getIsActive(), state, labelOf(state), promotion.getProductIds().size(), started, started,
                ended, !started, promotion.getCreatedAt(), promotion.getUpdatedAt(), items);
    }

    // ------------------------------------------------------------------ helpers

    private Promotion find(Integer promotionId) {
        return promotionRepository.findById(promotionId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy chương trình #" + promotionId));
    }

    private Integer currentAccountId() {
        try {
            return securityUtils.getCurrentAccountId();
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static BadRequestException fieldError(String field, String message) {
        return new BadRequestException(message, List.of(new FieldErrorResponse(field, message)));
    }

    /** Date pickers send minutes; stored windows are whole minutes. */
    private static LocalDateTime minute(LocalDateTime value) {
        return value.truncatedTo(ChronoUnit.MINUTES);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
