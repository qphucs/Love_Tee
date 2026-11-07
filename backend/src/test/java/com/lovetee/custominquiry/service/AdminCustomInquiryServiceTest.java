package com.lovetee.custominquiry.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.custominquiry.config.CustomInquiryProperties;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.InquiryDetail;
import com.lovetee.custominquiry.entity.CustomInquiry;
import com.lovetee.custominquiry.repository.CustomInquiryRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** The admin accepts or cancels (with a reason) a pending inquiry once; the customer is notified either way. */
class AdminCustomInquiryServiceTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 30, 10, 0);

    @TempDir
    Path privateDir;

    private CustomInquiry inquiry;
    private NotificationService notifications;
    private AdminCustomInquiryService service;

    @BeforeEach
    void setUp() {
        inquiry = CustomInquiry.builder().inquiryId(5).inquiryCode("LTC000005").customerId(1L).status(CustomInquiry.PENDING)
                .quantityType("couple").description("In chữ").contactName("Nguyễn Văn A").contactPhone("0912345678")
                .zaloPhone("0912345678").createdAt(NOW.minusHours(30)).updatedAt(NOW.minusHours(30)).build();
        CustomInquiryRepository inquiries = mock(CustomInquiryRepository.class);
        when(inquiries.findForUpdate(5)).thenReturn(Optional.of(inquiry));
        when(inquiries.findById(5)).thenReturn(Optional.of(inquiry));
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findById(1L)).thenReturn(Optional.of(CustomerProfile.builder().customerId(1L).accountId(10).build()));
        AccountDirectory directory = mock(AccountDirectory.class);
        when(directory.displayNames(any())).thenReturn(new java.util.HashMap<>(Map.of(1, "Admin LoveTee")));
        notifications = mock(NotificationService.class);
        CustomInquiryProperties properties = new CustomInquiryProperties(10, 20, 3, "0399182294", privateDir.toString());
        Clock clock = Clock.fixed(NOW.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(), ZoneId.of("Asia/Ho_Chi_Minh"));
        service = new AdminCustomInquiryService(inquiries, customers, new InquiryImageStorage(properties), notifications,
                directory, properties, clock);
    }

    @Test
    void aPendingInquiryWaitingMoreThanADayIsOverdue() {
        assertThat(service.getDetail(5).overdue()).isTrue();
        inquiry.setCreatedAt(NOW.minusHours(2));
        assertThat(service.getDetail(5).overdue()).isFalse();
    }

    @Test
    void acceptingNotifiesTheCustomerWithTheirPhoneAndTheHotlineOnce() {
        InquiryDetail detail = service.accept(1, 5);

        assertThat(detail.status()).isEqualTo(CustomInquiry.ACCEPTED);
        assertThat(detail.statusLabel()).isEqualTo("Đã tiếp nhận");
        assertThat(detail.processedByName()).isEqualTo("Admin LoveTee");
        assertThat(detail.processedAt()).isEqualTo(NOW);
        assertThat(detail.overdue()).isFalse();
        verify(notifications).notify(eq(10), eq(NotificationType.CUSTOM_INQUIRY_ACCEPTED),
                eq("Yêu cầu custom LTC000005 đã được tiếp nhận"),
                argThat(content -> content.contains("0912 345 678") && content.contains("0399 182 294")),
                eq(NotificationRefType.CUSTOM_INQUIRY), eq(5L));

        assertThatThrownBy(() -> service.accept(1, 5)).isInstanceOf(ConflictException.class).hasMessageContaining("đã được xử lý");
        assertThatThrownBy(() -> service.cancel(1, 5, "Không làm được")).isInstanceOf(ConflictException.class);
        verify(notifications, times(1)).notify(anyInt(), any(), anyString(), anyString(), any(), anyLong());
    }

    @Test
    void cancellingNeedsAReasonThatTheCustomerReceives() {
        assertThatThrownBy(() -> service.cancel(1, 5, "  ab ")).isInstanceOf(BadRequestException.class);
        assertThat(inquiry.getStatus()).isEqualTo(CustomInquiry.PENDING);

        InquiryDetail detail = service.cancel(1, 5, " Mẫu in vi phạm bản quyền ");

        assertThat(detail.status()).isEqualTo(CustomInquiry.CANCELLED);
        assertThat(detail.cancelReason()).isEqualTo("Mẫu in vi phạm bản quyền");
        verify(notifications).notify(eq(10), eq(NotificationType.CUSTOM_INQUIRY_CANCELLED),
                eq("Yêu cầu custom LTC000005 chưa thể thực hiện"),
                argThat(content -> content.contains("Lý do: Mẫu in vi phạm bản quyền") && content.contains("0399 182 294")),
                eq(NotificationRefType.CUSTOM_INQUIRY), eq(5L));
    }
}
