package com.lovetee.custominquiry.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.PayloadTooLargeException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.custominquiry.config.CustomInquiryProperties;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.CreatedView;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.InquiryRequest;
import com.lovetee.custominquiry.entity.CustomInquiry;
import com.lovetee.custominquiry.entity.CustomSample;
import com.lovetee.custominquiry.repository.CustomInquiryRepository;
import com.lovetee.custominquiry.repository.CustomSampleRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Sending an inquiry: private images, phones, one inquiry per form, limit of pending inquiries, own data only. */
class CustomInquiryServiceTest {

    private static final AuthenticatedUser CUSTOMER = new AuthenticatedUser(10, "cus1@gmail.com", "customer", 1L);
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 16, 'J', 'F', 'I', 'F'};
    private static final byte[] HEIC = {0, 0, 0, 24, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c', 0, 0, 0, 0};

    @TempDir
    Path privateDir;

    private final Map<Integer, CustomInquiry> rows = new LinkedHashMap<>();
    private CustomInquiryRepository inquiries;
    private CustomSampleRepository samples;
    private NotificationService notifications;
    private CustomInquiryService service;

    @BeforeEach
    void setUp() {
        inquiries = mock(CustomInquiryRepository.class);
        when(inquiries.saveAndFlush(any(CustomInquiry.class))).thenAnswer(call -> {
            CustomInquiry inquiry = call.getArgument(0);
            int id = rows.size() + 1;
            inquiry.setInquiryId(id);
            inquiry.setInquiryCode(String.format("LTC%06d", id));
            rows.put(id, inquiry);
            return inquiry;
        });
        when(inquiries.countByCustomerIdAndStatus(anyLong(), eq(CustomInquiry.PENDING))).thenAnswer(call -> rows.values().stream()
                .filter(row -> row.getCustomerId().equals(call.getArgument(0)) && CustomInquiry.PENDING.equals(row.getStatus())).count());
        when(inquiries.findByCustomerIdAndClientToken(anyLong(), anyString())).thenAnswer(call -> rows.values().stream()
                .filter(row -> row.getCustomerId().equals(call.getArgument(0)) && call.getArgument(1).equals(row.getClientToken()))
                .findFirst());
        when(inquiries.findByInquiryIdAndCustomerId(anyInt(), anyLong())).thenAnswer(call -> Optional.ofNullable(rows.get(call.<Integer>getArgument(0)))
                .filter(row -> row.getCustomerId().equals(call.getArgument(1))));

        samples = mock(CustomSampleRepository.class);
        when(samples.findById(1)).thenReturn(Optional.of(CustomSample.builder().sampleId(1).title("Áo đôi chữ ký")
                .imageUrl("/uploads/custom-samples/2026/10/a.jpg").isActive(true).build()));
        when(samples.findById(2)).thenReturn(Optional.of(CustomSample.builder().sampleId(2).title("Mẫu đã ẩn")
                .imageUrl("/uploads/custom-samples/2026/10/b.jpg").isActive(false).build()));

        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findForUpdate(anyLong())).thenAnswer(call -> Optional.of(CustomerProfile.builder()
                .customerId(call.getArgument(0)).accountId(10).build()));

        notifications = mock(NotificationService.class);
        CustomInquiryProperties properties = new CustomInquiryProperties(3, 1, 3, "0399182294", privateDir.toString());
        Clock clock = Clock.fixed(Instant.parse("2026-10-30T03:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
        service = new CustomInquiryService(inquiries, samples, customers, new InquiryImageStorage(properties),
                notifications, properties, clock);
    }

    private static InquiryRequest request() {
        InquiryRequest request = new InquiryRequest();
        request.setQuantityType("couple");
        request.setSizes("Áo 1: M · Áo 2: L");
        request.setCustomStyle("print_text");
        request.setDescription("  In chữ 'Mãi bên nhau' ở ngực trái  ");
        request.setContactName(" Nguyễn Văn A ");
        request.setContactPhone("+84 912.345.678");
        return request;
    }

    private static MultipartFile image(String name, byte[] content) {
        return new MockMultipartFile("images", name, "image/jpeg", content);
    }

    @Test
    void sendingStoresThePrivateImagesNormalisesPhonesAndTellsTheAdmins() throws Exception {
        CreatedView created = service.create(CUSTOMER, request(), List.of(image("a.jpg", JPEG), image("IMG_1.HEIC", HEIC)));

        assertThat(created.inquiryCode()).isEqualTo("LTC000001");
        assertThat(created.status()).isEqualTo(CustomInquiry.PENDING);
        CustomInquiry saved = rows.get(1);
        assertThat(saved.getContactPhone()).isEqualTo("0912345678");
        assertThat(saved.getZaloPhone()).as("empty Zalo = same as the phone").isEqualTo("0912345678");
        assertThat(saved.getDescription()).isEqualTo("In chữ 'Mãi bên nhau' ở ngực trái");
        assertThat(saved.getContactName()).isEqualTo("Nguyễn Văn A");
        assertThat(saved.getGroupSize()).isNull();
        assertThat(saved.getImages()).extracting("contentType").containsExactly("image/jpeg", "image/heic");
        assertThat(saved.getImages()).extracting("displayOrder").containsExactly(1, 2);
        // written in the private folder, under a generated name
        for (var image : saved.getImages()) {
            assertThat(image.getStorageKey()).startsWith("custom-inquiries/").doesNotContain("/a.jpg");
            assertThat(Files.exists(privateDir.resolve(image.getStorageKey()))).isTrue();
        }
        verify(notifications).notifyStaff(eq(NotificationType.CUSTOM_INQUIRY_SUBMITTED), contains("LTC000001"), anyString(),
                eq(NotificationRefType.CUSTOM_INQUIRY), eq(1L));
    }

    @Test
    void theSameFormSentTwiceCreatesOneInquiry() {
        InquiryRequest request = request();
        request.setClientToken("3f1c2d4e-0000-4000-8000-000000000001");

        CreatedView first = service.create(CUSTOMER, request, List.of());
        CreatedView second = service.create(CUSTOMER, request, List.of());

        assertThat(second.inquiryId()).isEqualTo(first.inquiryId());
        assertThat(rows).hasSize(1);
        verify(notifications, times(1)).notifyStaff(any(), anyString(), anyString(), any(), anyLong());
    }

    @Test
    void aCustomerHasAtMostThreePendingInquiries() {
        for (int i = 0; i < 3; i++) {
            service.create(CUSTOMER, request(), List.of());
        }
        assertThatThrownBy(() -> service.create(CUSTOMER, request(), List.of()))
                .isInstanceOf(ConflictException.class).hasMessageContaining("0399 182 294");

        rows.get(1).setStatus(CustomInquiry.ACCEPTED);
        assertThat(service.create(CUSTOMER, request(), List.of()).inquiryCode()).isEqualTo("LTC000004");
    }

    @Test
    void imagesAreCheckedByTheirContentCountAndSize() {
        assertThatThrownBy(() -> service.create(CUSTOMER, request(), List.of(image("x.jpg", "not an image".getBytes()))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Ảnh 1");
        assertThatThrownBy(() -> service.create(CUSTOMER, request(),
                List.of(image("1.jpg", JPEG), image("2.jpg", JPEG), image("3.jpg", JPEG), image("4.jpg", JPEG))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Tối đa 3 ảnh");
        byte[] big = Arrays.copyOf(JPEG, 1024 * 1024 + 1);
        assertThatThrownBy(() -> service.create(CUSTOMER, request(), List.of(image("big.jpg", big))))
                .isInstanceOf(PayloadTooLargeException.class).hasMessageContaining("1MB");
        assertThat(rows).isEmpty();
    }

    @Test
    void phonesGroupSizeAndSampleAreValidated() {
        InquiryRequest badPhone = request();
        badPhone.setContactPhone("12345");
        assertThatThrownBy(() -> service.create(CUSTOMER, badPhone, List.of())).isInstanceOf(BadRequestException.class);

        InquiryRequest badZalo = request();
        badZalo.setZaloPhone("0912");
        assertThatThrownBy(() -> service.create(CUSTOMER, badZalo, List.of())).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Zalo");

        InquiryRequest group = request();
        group.setQuantityType("group");
        assertThatThrownBy(() -> service.create(CUSTOMER, group, List.of())).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("số áo");

        InquiryRequest hidden = request();
        hidden.setSampleId(2);
        assertThatThrownBy(() -> service.create(CUSTOMER, hidden, List.of())).isInstanceOf(BadRequestException.class);

        InquiryRequest withSample = request();
        withSample.setSampleId(1);
        service.create(CUSTOMER, withSample, List.of());
        assertThat(rows.get(1).getSampleTitle()).isEqualTo("Áo đôi chữ ký");
        assertThat(rows.get(1).getSampleImageUrl()).isEqualTo("/uploads/custom-samples/2026/10/a.jpg");
    }

    @Test
    void aCustomerOnlyReadsOwnInquiriesAndImages() {
        service.create(CUSTOMER, request(), List.of(image("a.jpg", JPEG)));
        Integer imageId = 7;
        rows.get(1).getImages().get(0).setImageId(imageId);
        AuthenticatedUser other = new AuthenticatedUser(11, "cus2@gmail.com", "customer", 2L);

        assertThat(service.getMine(CUSTOMER, 1).processedByName()).isNull();
        assertThat(service.getMyImage(CUSTOMER, 1, imageId).contentType()).isEqualTo("image/jpeg");
        assertThatThrownBy(() -> service.getMine(other, 1)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.getMyImage(other, 1, imageId)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.getMyImage(CUSTOMER, 1, 99)).isInstanceOf(ResourceNotFoundException.class);
    }
}
