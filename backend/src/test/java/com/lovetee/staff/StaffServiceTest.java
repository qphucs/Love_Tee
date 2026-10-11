package com.lovetee.staff;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.staff.dto.CreateStaffRequest;
import com.lovetee.staff.dto.StaffDtos.ResetPasswordRequest;
import com.lovetee.staff.dto.StaffResponse;
import com.lovetee.staff.dto.UpdateStaffRequest;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Staff = role staff in an active store, generated code, fixed email, "nghỉ việc" locks the account. */
class StaffServiceTest {

    private final StaffProfileRepository staffRepository = mock(StaffProfileRepository.class);
    private final AccountRepository accountRepository = mock(AccountRepository.class);
    private final StoreRepository storeRepository = mock(StoreRepository.class);
    private final PosShiftRepository shiftRepository = mock(PosShiftRepository.class);
    private final SecurityUtils securityUtils = mock(SecurityUtils.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private StaffService service;
    private Store open;
    private Store closed;
    private StaffProfile pos1;

    @BeforeEach
    void setUp() {
        service = new StaffService(staffRepository, accountRepository, storeRepository, encoder, shiftRepository,
                mock(StaffQuery.class), securityUtils, Clock.systemDefaultZone());
        open = Store.builder().storeId(1).storeName("LoveTee Flagship").storeCode("ST-HN-01").isActive(true).build();
        closed = Store.builder().storeId(9).storeName("Cửa hàng cũ").storeCode("CH009").isActive(false).build();
        when(storeRepository.findById(1)).thenReturn(Optional.of(open));
        when(storeRepository.findById(9)).thenReturn(Optional.of(closed));
        when(accountRepository.save(any(Account.class))).thenAnswer(call -> {
            Account account = call.getArgument(0);
            if (account.getAccountId() == null) {
                account.setAccountId(50);
            }
            return account;
        });
        when(staffRepository.saveAndFlush(any(StaffProfile.class))).thenAnswer(call -> {
            StaffProfile staff = call.getArgument(0);
            if (staff.getStaffId() == null) {
                staff.setStaffId(12);
            }
            return staff;
        });
        when(staffRepository.save(any(StaffProfile.class))).thenAnswer(call -> call.getArgument(0));
        when(encoder.encode(anyString())).thenAnswer(call -> "hash:" + call.getArgument(0));
        Account account = new Account();
        account.setAccountId(3);
        account.setEmail("pos1@lovetee.com");
        account.setRole("staff");
        account.setStatus("active");
        pos1 = StaffProfile.builder().staffId(2).staffCode("POS001").fullName("Lê Thu Ngân").account(account).store(open).isActive(true).build();
        when(staffRepository.findById(2)).thenReturn(Optional.of(pos1));
        when(securityUtils.getCurrentAccountId()).thenReturn(1);
    }

    @Test
    void aNewStaffMemberIsAStaffAccountWithAGeneratedCode() {
        StaffResponse created = service.createStaff(create(1));
        assertThat(created.getStaffCode()).isEqualTo("NV012");
        assertThat(created.getRole()).isEqualTo("staff");
        assertThat(created.getStoreId()).isEqualTo(1);
    }

    @Test
    void aStaffMemberNeedsAnActiveStore() {
        assertThatThrownBy(() -> service.createStaff(create(null))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.createStaff(create(9))).isInstanceOf(ConflictException.class).hasMessageContaining("ngừng hoạt động");
    }

    @Test
    void theSignInEmailNeverChanges() {
        UpdateStaffRequest request = UpdateStaffRequest.builder().fullName("Lê Thu Ngân").email("khac@lovetee.com").storeId(1).build();
        assertThatThrownBy(() -> service.updateStaff(2, request)).isInstanceOf(BadRequestException.class).hasMessageContaining("email");
    }

    @Test
    void leavingLocksTheAccount() {
        service.updateStaffStatus(2, false);
        assertThat(pos1.getIsActive()).isFalse();
        assertThat(pos1.getAccount().getStatus()).isEqualTo("blocked");
    }

    @Test
    void nobodyLeavesWithAnOpenShift() {
        when(shiftRepository.findOpenByStaffId(2)).thenReturn(Optional.of(PosShift.builder().shiftId(5).build()));
        assertThatThrownBy(() -> service.updateStaffStatus(2, false)).isInstanceOf(ConflictException.class).hasMessageContaining("ca #5");
        assertThat(pos1.getAccount().getStatus()).isEqualTo("active");
    }

    @Test
    void theAdminCannotSendThemselfAway() {
        when(securityUtils.getCurrentAccountId()).thenReturn(3);
        assertThatThrownBy(() -> service.updateStaffStatus(2, false)).isInstanceOf(ConflictException.class);
    }

    @Test
    void comingBackNeedsAnActiveStore() {
        pos1.setIsActive(false);
        pos1.setStore(closed);
        assertThatThrownBy(() -> service.updateStaffStatus(2, true)).isInstanceOf(ConflictException.class);
    }

    @Test
    void theNewPasswordIsTypedTwice() {
        ResetPasswordRequest request = new ResetPasswordRequest();
        request.setNewPassword("abcdef");
        request.setConfirmPassword("abcdeg");
        assertThatThrownBy(() -> service.resetPassword(2, request)).isInstanceOf(BadRequestException.class);
        request.setConfirmPassword("abcdef");
        service.resetPassword(2, request);
        assertThat(pos1.getAccount().getPasswordHash()).isEqualTo("hash:abcdef");
    }

    private static CreateStaffRequest create(Integer storeId) {
        return CreateStaffRequest.builder().fullName("Ngô Văn Bán").email("ban@lovetee.com").phone("0912345678")
                .password("123456").confirmPassword("123456").storeId(storeId).build();
    }
}
