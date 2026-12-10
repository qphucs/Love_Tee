package com.lovetee.voucher.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.voucher.dto.request.VoucherUpsertRequest;
import com.lovetee.voucher.dto.response.AdminVoucherResponse;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.repository.VoucherUsageQuery;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Codes typed or generated and never changed; a used / issued voucher only extends, raises its limit or turns on/off. */
class AdminVoucherServiceTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 11, 9, 0);

    private final VoucherRepository voucherRepository = mock(VoucherRepository.class);
    private final CustomerVoucherRepository customerVoucherRepository = mock(CustomerVoucherRepository.class);
    private final MilestoneRepository milestoneRepository = mock(MilestoneRepository.class);
    private final com.lovetee.product.repository.ProductVariantRepository variantRepository =
            mock(com.lovetee.product.repository.ProductVariantRepository.class);
    private AdminVoucherService service;
    private Voucher used;

    @BeforeEach
    void setUp() {
        service = new AdminVoucherService(voucherRepository, customerVoucherRepository, milestoneRepository,
                mock(VoucherUsageQuery.class), mock(VoucherService.class), variantRepository, Clock.fixed(NOW.atZone(VN).toInstant(), VN));
        when(voucherRepository.saveAndFlush(any(Voucher.class))).thenAnswer(call -> {
            Voucher voucher = call.getArgument(0);
            if (voucher.getVoucherId() == null) {
                voucher.setVoucherId(42);
            }
            return voucher;
        });
        when(customerVoucherRepository.countByVoucher(any(), any())).thenReturn(List.of());
        used = new Voucher();
        used.setVoucherId(7);
        used.setCode("LOVE10");
        used.setTitle("Giảm 10%");
        used.setDiscountType("percent");
        used.setDiscountValue(new BigDecimal("10"));
        used.setMaxDiscountAmount(new BigDecimal("50000"));
        used.setMinInvoiceValue(new BigDecimal("300000"));
        used.setUsageLimit(100);
        used.setUsedCount(3);
        used.setStartDate(NOW.minusDays(10));
        used.setEndDate(NOW.plusDays(10));
        used.setIsActive(true);
        when(voucherRepository.findById(7)).thenReturn(Optional.of(used));
    }

    @Test
    void anEmptyCodeIsGenerated() {
        AdminVoucherResponse created = service.create(request(null));
        assertThat(created.code()).isEqualTo("VC000042");
    }

    @Test
    void aTypedCodeIsKeptUpperCase() {
        assertThat(service.create(request("tet2027")).code()).isEqualTo("TET2027");
    }

    @Test
    void aPercentVoucherNeedsAMaximumDiscount() {
        VoucherUpsertRequest request = request(null);
        request.setMaxDiscountAmount(null);
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(BadRequestException.class).hasMessageContaining("tối đa");
    }

    @Test
    void theEndMustBeAfterTheStart() {
        VoucherUpsertRequest request = request(null);
        request.setEndDate(request.getStartDate().minusDays(1));
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void theCodeNeverChanges() {
        VoucherUpsertRequest request = copyOf(used);
        request.setCode("LOVE20");
        assertThatThrownBy(() -> service.update(7, request)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void aUsedVoucherCanBeExtendedAndGetAHigherLimit() {
        VoucherUpsertRequest request = copyOf(used);
        request.setEndDate(NOW.plusDays(40));
        request.setUsageLimit(200);
        AdminVoucherResponse updated = service.update(7, request);
        assertThat(updated.endDate()).isEqualTo(NOW.plusDays(40));
        assertThat(updated.usageLimit()).isEqualTo(200);
    }

    @Test
    void aUsedVoucherKeepsItsValueAndConditions() {
        VoucherUpsertRequest request = copyOf(used);
        request.setDiscountValue(new BigDecimal("20"));
        request.setMinInvoiceValue(BigDecimal.ZERO);
        assertThatThrownBy(() -> service.update(7, request)).isInstanceOf(ConflictException.class)
                .hasMessageContaining("giá trị giảm").hasMessageContaining("giá trị đơn tối thiểu");
        assertThat(used.getDiscountValue()).isEqualByComparingTo("10");
    }

    @Test
    void aUsedVoucherCannotEndEarlierNorLowerItsLimit() {
        VoucherUpsertRequest earlier = copyOf(used);
        earlier.setEndDate(NOW.plusDays(5));
        assertThatThrownBy(() -> service.update(7, earlier)).isInstanceOf(ConflictException.class).hasMessageContaining("gia hạn");
        VoucherUpsertRequest lower = copyOf(used);
        lower.setUsageLimit(50);
        assertThatThrownBy(() -> service.update(7, lower)).isInstanceOf(ConflictException.class).hasMessageContaining("tăng");
    }

    @Test
    void anIssuedVoucherIsLockedToo() {
        used.setUsedCount(0);
        when(customerVoucherRepository.existsByVoucherVoucherId(7)).thenReturn(true);
        VoucherUpsertRequest request = copyOf(used);
        request.setTitle("Tên mới");
        assertThatThrownBy(() -> service.update(7, request)).isInstanceOf(ConflictException.class).hasMessageContaining("tên voucher");
    }

    @Test
    void aGiftVoucherNeedsAGiftItemSwitchedOn() {
        VoucherUpsertRequest request = request(null);
        request.setDiscountType("gift");
        request.setDiscountValue(null);
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("chọn quà");

        request.setGiftVariantId(5);
        com.lovetee.product.entity.Product shirt = com.lovetee.product.entity.Product.builder().productId(1L)
                .productName("Áo").isGift(false).isActive(true).build();
        when(variantRepository.findById(5L)).thenReturn(Optional.of(com.lovetee.product.entity.ProductVariant.builder()
                .variantId(5L).isActive(true).product(shirt).build()));
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("không tồn tại");

        shirt.setIsGift(true);
        AdminVoucherResponse created = service.create(request);
        assertThat(created.group()).isEqualTo("gift");
        assertThat(created.discountValue()).isEqualByComparingTo("0");
        assertThat(created.maxDiscountAmount()).isNull();
    }

    @Test
    void aFreeShippingVoucherIsOnlineOnlyAndHasNoValue() {
        VoucherUpsertRequest request = request(null);
        request.setDiscountType("free_shipping");
        request.setDiscountValue(null);
        request.setMaxDiscountAmount(new BigDecimal("30000"));
        request.setChannel("pos");
        AdminVoucherResponse created = service.create(request);
        assertThat(created.channel()).isEqualTo("online");
        assertThat(created.group()).isEqualTo("shipping");
        assertThat(created.discountValue()).isEqualByComparingTo("0");
    }

    @Test
    void aFixedVoucherStillNeedsItsAmount() {
        VoucherUpsertRequest request = request(null);
        request.setDiscountType("fixed");
        request.setDiscountValue(null);
        request.setMaxDiscountAmount(null);
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("giá trị giảm");
    }

    @Test
    void theChannelAndFirstOrderAreLockedOnceUsed() {
        VoucherUpsertRequest request = copyOf(used);
        request.setChannel("pos");
        request.setFirstOrderOnly(true);
        assertThatThrownBy(() -> service.update(7, request)).isInstanceOf(ConflictException.class)
                .hasMessageContaining("kênh áp dụng").hasMessageContaining("chỉ đơn đầu tiên");
    }

    private static VoucherUpsertRequest request(String code) {
        VoucherUpsertRequest request = new VoucherUpsertRequest();
        request.setCode(code);
        request.setTitle("Tết 2027");
        request.setDiscountType("percent");
        request.setDiscountValue(new BigDecimal("15"));
        request.setMaxDiscountAmount(new BigDecimal("80000"));
        request.setMinInvoiceValue(new BigDecimal("200000"));
        request.setUsageLimit(500);
        request.setStartDate(NOW.plusDays(1));
        request.setEndDate(NOW.plusDays(30));
        return request;
    }

    private static VoucherUpsertRequest copyOf(Voucher voucher) {
        VoucherUpsertRequest request = new VoucherUpsertRequest();
        request.setCode(voucher.getCode());
        request.setTitle(voucher.getTitle());
        request.setDiscountType(voucher.getDiscountType());
        request.setDiscountValue(voucher.getDiscountValue());
        request.setMaxDiscountAmount(voucher.getMaxDiscountAmount());
        request.setMinInvoiceValue(voucher.getMinInvoiceValue());
        request.setUsageLimit(voucher.getUsageLimit());
        request.setIsCoupleOnly(voucher.getIsCoupleOnly());
        request.setIsPublic(voucher.getIsPublic());
        request.setStartDate(voucher.getStartDate());
        request.setEndDate(voucher.getEndDate());
        return request;
    }
}
