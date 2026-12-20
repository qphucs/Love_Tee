package com.lovetee.myaccount.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.TooManyRequestsException;
import com.lovetee.common.storage.StorageService;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.entity.LoveIdChange;
import com.lovetee.myaccount.repository.LoveIdChangeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Email / phone changes ask for the password and stay unique; ID LoveTee: format, uniqueness, change rules. */
class MyProfileServiceTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final PasswordEncoder ENCODER = new BCryptPasswordEncoder(4);

    private final AccountRepository accounts = mock(AccountRepository.class);
    private final CustomerProfileRepository profiles = mock(CustomerProfileRepository.class);
    private final LoveIdChangeRepository changes = mock(LoveIdChangeRepository.class);
    private final List<LoveIdChange> changeRows = new ArrayList<>();
    private final Clock clock = Clock.fixed(LocalDateTime.of(2026, 10, 21, 10, 0).atZone(VN).toInstant(), VN);
    private Account account;
    private CustomerProfile me;
    private LoveIdService loveIdService;
    private MyProfileService service;

    @BeforeEach
    void setUp() {
        account = new Account();
        account.setAccountId(5);
        account.setEmail("cus1@gmail.com");
        account.setRole("customer");
        account.setPasswordHash(ENCODER.encode("matkhau123"));
        me = CustomerProfile.builder().customerId(1L).accountId(5).customerCode("CUS001").fullName("Nguyễn Trọng Anh")
                .email("cus1@gmail.com").phone("0901234567").loveId("LT-ABC234").build();
        when(accounts.findById(5)).thenReturn(Optional.of(account));
        when(profiles.findById(1L)).thenReturn(Optional.of(me));
        when(profiles.findForUpdate(1L)).thenReturn(Optional.of(me));
        when(profiles.findByLoveId(anyString())).thenAnswer(call -> call.getArgument(0).equals(me.getLoveId()) ? Optional.of(me) : Optional.empty());
        when(profiles.existsByLoveId(anyString())).thenAnswer(call -> call.getArgument(0).equals(me.getLoveId()));
        when(profiles.save(any(CustomerProfile.class))).thenAnswer(call -> call.getArgument(0));
        when(changes.save(any(LoveIdChange.class))).thenAnswer(call -> {
            changeRows.add(call.getArgument(0));
            return call.getArgument(0);
        });
        when(changes.countByCustomerIdAndChangedAtGreaterThanEqual(eq(1L), any())).thenAnswer(call -> changeRows.stream()
                .filter(row -> !row.getChangedAt().isBefore(call.getArgument(1))).count());
        PasswordConfirmation confirmation = new PasswordConfirmation(accounts, ENCODER);
        loveIdService = new LoveIdService(profiles, changes, confirmation, clock);
        service = new MyProfileService(profiles, accounts, confirmation, loveIdService, mock(StorageService.class));
    }

    @Test
    void aGoogleAccountWithoutPasswordIsAskedToSetOneFirst() {
        account.setHasPassword(false);

        assertThatThrownBy(() -> service.changePhone(5, 1L, "0987654321", "anything"))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("đặt mật khẩu");
        assertThat(me.getPhone()).isEqualTo("0901234567");
    }

    @Test
    void theProfileShowsEmailAndPhoneMasked() {
        var view = service.profile(1L);
        assertThat(view.emailMasked()).isEqualTo("cu***1@gmail.com");
        assertThat(view.phoneMasked()).isEqualTo("090****567");
        assertThat(view.loveId()).isEqualTo("LT-ABC234");
        assertThat(view.loveIdChangesLeftToday()).isEqualTo(3);
    }

    @Test
    void changingTheEmailNeedsTheRightPassword() {
        assertThatThrownBy(() -> service.changeEmail(5, 1L, "moi@gmail.com", "sai-mat-khau"))
                .isInstanceOf(BadRequestException.class).hasMessage("Mật khẩu hiện tại không đúng");
        assertThat(account.getEmail()).isEqualTo("cus1@gmail.com");
    }

    @Test
    void theNewEmailIsAlsoTheSignInEmail() {
        service.changeEmail(5, 1L, " Moi@Gmail.com ", "matkhau123");
        assertThat(account.getEmail()).isEqualTo("moi@gmail.com");
        assertThat(me.getEmail()).isEqualTo("moi@gmail.com");
        verify(accounts).save(account);
    }

    @Test
    void anEmailUsedByAnotherAccountIsRefused() {
        when(accounts.existsByEmailAndAccountIdNot("cus2@gmail.com", 5)).thenReturn(true);
        assertThatThrownBy(() -> service.changeEmail(5, 1L, "cus2@gmail.com", "matkhau123")).isInstanceOf(ConflictException.class);
        assertThat(account.getEmail()).isEqualTo("cus1@gmail.com");
    }

    @Test
    void changingThePhoneNeedsThePasswordAndAFreeNumber() {
        assertThatThrownBy(() -> service.changePhone(5, 1L, "0912345678", "khong-dung"))
                .isInstanceOf(BadRequestException.class);
        when(profiles.existsByPhoneAndCustomerIdNot("0912345678", 1L)).thenReturn(true);
        assertThatThrownBy(() -> service.changePhone(5, 1L, "0912345678", "matkhau123"))
                .isInstanceOf(ConflictException.class).hasMessageContaining("khách hàng khác");
        assertThat(me.getPhone()).isEqualTo("0901234567");

        service.changePhone(5, 1L, "0987654321", "matkhau123");
        assertThat(me.getPhone()).isEqualTo("0987654321");
    }

    @Test
    void loveIdsHaveTheRightFormatAndAreHardToConfuse() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 5000; i++) {
            String id = LoveIdGenerator.next();
            assertThat(LoveIdGenerator.isValid(id)).as(id).isTrue();
            assertThat(id.substring(3)).doesNotContain("0", "O", "1", "I", "L");
            seen.add(id);
        }
        assertThat(seen).hasSizeGreaterThan(4990); // 31^6 values: collisions are rare (the service checks anyway)
        assertThat(LoveIdGenerator.normalize(" lt-abc 234 ")).isEqualTo("LT-ABC234");
        assertThat(LoveIdGenerator.normalize("abc234")).isEqualTo("LT-ABC234");
    }

    @Test
    void anOnlineCustomerGetsAnIdOnceAndAWalkInCustomerNone() {
        CustomerProfile online = CustomerProfile.builder().customerId(7L).accountId(9).build();
        loveIdService.assignIfMissing(online);
        String first = online.getLoveId();
        assertThat(LoveIdGenerator.isValid(first)).isTrue();
        loveIdService.assignIfMissing(online);
        assertThat(online.getLoveId()).isEqualTo(first);

        CustomerProfile walkIn = CustomerProfile.builder().customerId(8L).build();
        loveIdService.assignIfMissing(walkIn);
        assertThat(walkIn.getLoveId()).isNull();
    }

    @Test
    void afterAChangeTheOldIdFindsNobody() {
        String newId = loveIdService.regenerate(5, 1L, "matkhau123");

        assertThat(newId).isNotEqualTo("LT-ABC234").matches(LoveIdGenerator.FORMAT);
        assertThat(profiles.findByLoveId("LT-ABC234")).isEmpty();
        assertThat(profiles.findByLoveId(newId)).contains(me);
        assertThat(changeRows).singleElement().satisfies(row -> {
            assertThat(row.getOldLoveId()).isEqualTo("LT-ABC234");
            assertThat(row.getNewLoveId()).isEqualTo(newId);
        });
    }

    @Test
    void theIdChangesAtMostThreeTimesADayAndNeedsThePassword() {
        assertThatThrownBy(() -> loveIdService.regenerate(5, 1L, "sai")).isInstanceOf(BadRequestException.class);
        for (int i = 0; i < LoveIdService.MAX_CHANGES_PER_DAY; i++) {
            loveIdService.regenerate(5, 1L, "matkhau123");
        }
        String before = me.getLoveId();
        assertThatThrownBy(() -> loveIdService.regenerate(5, 1L, "matkhau123"))
                .isInstanceOf(TooManyRequestsException.class).hasMessageContaining("3 lần");
        assertThat(me.getLoveId()).isEqualTo(before);
        assertThat(loveIdService.changesLeftToday(1L)).isZero();
    }

    // ------------------------------------------------ phone filled from the first order

    @Test
    void googleAccountWithoutPhoneGetsTheOrderReceiverPhone() {
        me.setPhone(null);
        assertThat(service.fillPhoneIfMissing(1L, " 0399182294 ")).isTrue();
        assertThat(me.getPhone()).isEqualTo("0399182294");
    }

    @Test
    void existingPhoneIsNeverReplacedByAnOrder() {
        me.setPhone("0911111111");
        assertThat(service.fillPhoneIfMissing(1L, "0399182294")).isFalse();
        assertThat(me.getPhone()).isEqualTo("0911111111");
    }

    @Test
    void phoneOfAnotherCustomerIsNotTaken() {
        me.setPhone(null);
        when(profiles.existsByPhoneAndCustomerIdNot("0399182294", 1L)).thenReturn(true);
        assertThat(service.fillPhoneIfMissing(1L, "0399182294")).isFalse();
        assertThat(me.getPhone()).isNull();
    }

    @Test
    void invalidNumberIsIgnored() {
        me.setPhone(null);
        assertThat(service.fillPhoneIfMissing(1L, "12345")).isFalse();
        assertThat(me.getPhone()).isNull();
    }
}
