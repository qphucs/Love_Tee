package com.lovetee.staff;

import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.security.Roles;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The signed-in member of the shop team (staff and admin). One shop: every member sees every counter invoice and
 * every online order; the other limits of the staff role (no refund, no disposal, customers: name and phone only) are
 * checked where they apply. Selling at the counter needs an active staff profile (pos_shifts.staff_id,
 * invoices.seller_staff_id): every admin gets one automatically (AdminProfileService).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StaffAccessService {

    private final StaffProfileRepository staffProfileRepository;

    /** staffId / staffName are null for an admin without a staff profile. */
    public record StaffMember(Integer accountId, String role, Integer staffId, String staffName) {

        public boolean isAdmin() {
            return Roles.isAdmin(role);
        }
    }

    public StaffMember memberOf(AuthenticatedUser user) {
        if (!Roles.isStoreTeam(user.role())) {
            throw new ForbiddenException("Chức năng này dành cho nhân viên cửa hàng");
        }
        StaffProfile profile = staffProfileRepository.findByAccount_AccountId(user.accountId()).orElse(null);
        if (Roles.STAFF.equals(user.role()) && (profile == null || !Boolean.TRUE.equals(profile.getIsActive()))) {
            throw new ForbiddenException("Tài khoản nhân viên chưa có hồ sơ đang làm việc, vui lòng liên hệ quản trị");
        }
        return profile == null
                ? new StaffMember(user.accountId(), user.role(), null, null)
                : new StaffMember(user.accountId(), user.role(), profile.getStaffId(), profile.getFullName());
    }

    /** The seller at the counter: needs a staff profile (admins included). */
    public StaffMember sellerOf(AuthenticatedUser user) {
        StaffMember member = memberOf(user);
        if (member.staffId() == null) {
            throw new ForbiddenException("Bán tại quầy cần hồ sơ nhân viên; tài khoản này chưa có");
        }
        return member;
    }
}
