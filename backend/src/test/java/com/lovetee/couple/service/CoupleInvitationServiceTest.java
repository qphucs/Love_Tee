package com.lovetee.couple.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.exception.TooManyRequestsException;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
import com.lovetee.couple.dto.response.CoupleLookupResponse;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.service.MutableClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Invitations by ID LoveTee: masked lookup, 404 / own ID / 20 per hour, pending couple without phone. */
class CoupleInvitationServiceTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    private MutableClock clock;
    private CoupleRepository couples;
    private CustomerProfileRepository customers;
    private NotificationService notifications;
    private CoupleInvitationService service;

    private static CustomerProfile customer(long id, String name, String loveId) {
        return CustomerProfile.builder().customerId(id).accountId((int) id + 100).fullName(name).loveId(loveId)
                .status("active").build();
    }

    @BeforeEach
    void setUp() {
        clock = new MutableClock(LocalDateTime.of(2026, 10, 21, 10, 0), VN);
        couples = mock(CoupleRepository.class);
        customers = mock(CustomerProfileRepository.class);
        notifications = mock(NotificationService.class);
        CustomerProfile minh = customer(1, "Đặng Văn Minh", "LT-MNH226");
        CustomerProfile lan = customer(2, "Ngô Thị Lan", "LT-NGA226");
        when(customers.findForUpdate(1L)).thenReturn(Optional.of(minh));
        when(customers.findByLoveId("LT-MNH226")).thenReturn(Optional.of(minh));
        when(customers.findByLoveId("LT-NGA226")).thenReturn(Optional.of(lan));
        when(customers.findByLoveId("LT-KHA226")).thenReturn(Optional.of(CustomerProfile.builder().customerId(3L)
                .fullName("Bùi Anh Khoa").loveId("LT-KHA226").status("blocked").accountId(103).build()));
        when(couples.findActiveCoupleOfCustomer(anyInt())).thenReturn(Optional.empty());
        when(couples.findPendingOwnedBy(anyInt())).thenReturn(List.of());
        when(couples.save(any(Couple.class))).thenAnswer(call -> {
            Couple couple = call.getArgument(0);
            couple.setCoupleId(50);
            return couple;
        });
        service = new CoupleInvitationService(couples, customers, mock(CoupleViewAssembler.class), notifications,
                new LoveDayCalculator(clock), new CoupleLookupLimiter(clock));
    }

    private static CreateCoupleRequest invite(String loveId) {
        CreateCoupleRequest request = new CreateCoupleRequest();
        request.setCoupleName(" Minh & Lan ");
        request.setLoveId(loveId);
        return request;
    }

    @Test
    void lookupShowsOnlyTheMaskedNameAndAcceptsTheIdAsTyped() {
        CoupleLookupResponse found = service.lookup(1, " lt-nga 226 ");

        assertThat(found.loveId()).isEqualTo("LT-NGA226");
        assertThat(found.maskedName()).isEqualTo("Ngô T*** L***");
        assertThat(found.lookupsLeftThisHour()).isEqualTo(19);
    }

    @Test
    void unknownBlockedOrOwnIdsAreRefused() {
        assertThatThrownBy(() -> service.lookup(1, "LT-ZZZ999")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.lookup(1, "LT-KHA226")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.lookup(1, "LT-MNH226")).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("của chính bạn");
        assertThatThrownBy(() -> service.lookup(1, "0901234567")).isInstanceOf(BadRequestException.class);
    }

    @Test
    void atMostTwentyLookupsPerHourThenTheyComeBack() {
        for (int i = 0; i < 20; i++) {
            service.lookup(1, "LT-NGA226");
        }
        assertThatThrownBy(() -> service.lookup(1, "LT-NGA226")).isInstanceOf(TooManyRequestsException.class);
        // the invitation counts in the same limit
        assertThatThrownBy(() -> service.invite(1, invite("LT-NGA226"))).isInstanceOf(TooManyRequestsException.class);
        service.lookup(2, "LT-MNH226"); // another account is not affected

        clock.advance(Duration.ofMinutes(61));
        assertThat(service.lookup(1, "LT-NGA226").lookupsLeftThisHour()).isEqualTo(19);
    }

    @Test
    void anInvitationIsAPendingCoupleAttachedToTheIdWithoutPhone() {
        service.invite(1, invite("lt-nga226"));

        ArgumentCaptor<Couple> saved = ArgumentCaptor.forClass(Couple.class);
        verify(couples).save(saved.capture());
        assertThat(saved.getValue().getStatus()).isEqualTo("pending");
        assertThat(saved.getValue().getInvitedPhone()).isNull();
        assertThat(saved.getValue().getInvitedCustomerId()).isEqualTo(2);
        assertThat(saved.getValue().getCoupleName()).isEqualTo("Minh & Lan");
        assertThat(saved.getValue().getInviteExpiresAt()).isEqualTo(LocalDateTime.of(2026, 10, 28, 10, 0));
        verify(notifications).notify(eq(102), any(), eq("Bạn có lời mời ghép đôi"), contains("Minh & Lan"), isNull(), isNull());
    }

    @Test
    void someoneAlreadyInACoupleGetsNoNotificationAndTheInviterLearnsNothing() {
        when(couples.findActiveCoupleOfCustomer(2)).thenReturn(Optional.of(Couple.builder().coupleId(9).status("active").build()));

        service.invite(1, invite("LT-NGA226"));

        verify(couples).save(any(Couple.class));
        verifyNoInteractions(notifications);
    }

    @Test
    void oneCoupleAndOneInvitationAtATime() {
        when(couples.findPendingOwnedBy(1)).thenReturn(List.of(Couple.builder().coupleId(7).status("pending").build()));
        assertThatThrownBy(() -> service.invite(1, invite("LT-NGA226"))).isInstanceOf(ConflictException.class);

        when(couples.findPendingOwnedBy(1)).thenReturn(List.of());
        when(couples.findActiveCoupleOfCustomer(1)).thenReturn(Optional.of(Couple.builder().coupleId(8).status("active").build()));
        assertThatThrownBy(() -> service.invite(1, invite("LT-NGA226"))).isInstanceOf(ConflictException.class);
        verify(couples, never()).save(any());
    }
}
