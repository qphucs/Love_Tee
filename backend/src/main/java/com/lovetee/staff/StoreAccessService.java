package com.lovetee.staff;

import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.security.Roles;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;

/**
 * Data scope of the store team. A staff member always works on the store of their staff profile: the store is read
 * from staff_profiles, a store id sent by the client is never trusted (another store answers 403). An admin may work on
 * any store; selling at the counter needs a staff profile with a store, for admins too (pos_shifts.staff_id,
 * invoices.seller_staff_id).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StoreAccessService {

    private final StaffProfileRepository staffProfileRepository;
    private final StoreRepository storeRepository;

    /** The signed-in member of the store team; staffId / store are null for an admin without a staff profile. */
    public record StoreTeamMember(Integer accountId, String role, Integer staffId, String staffName, Store store) {

        public boolean isAdmin() {
            return Roles.isAdmin(role);
        }

        public Integer storeId() {
            return store == null ? null : store.getStoreId();
        }
    }

    public StoreTeamMember memberOf(AuthenticatedUser user) {
        if (!Roles.isStoreTeam(user.role())) {
            throw new ForbiddenException("Chức năng này dành cho nhân viên cửa hàng");
        }
        StaffProfile profile = staffProfileRepository.findWithStoreByAccountId(user.accountId()).orElse(null);
        if (Roles.STAFF.equals(user.role())
                && (profile == null || !Boolean.TRUE.equals(profile.getIsActive()) || profile.getStore() == null
                    || !Boolean.TRUE.equals(profile.getStore().getIsActive()))) {
            throw new ForbiddenException("Tài khoản nhân viên chưa được gán cửa hàng đang hoạt động, vui lòng liên hệ quản trị");
        }
        return profile == null
                ? new StoreTeamMember(user.accountId(), user.role(), null, null, null)
                : new StoreTeamMember(user.accountId(), user.role(), profile.getStaffId(), profile.getFullName(),
                        profile.getStore());
    }

    /**
     * Store the request works on. Staff: always their own store (another storeId is refused).
     * Admin: the requested store, otherwise their own store, otherwise the first active store.
     */
    public Store storeFor(AuthenticatedUser user, Integer requestedStoreId) {
        StoreTeamMember member = memberOf(user);
        if (!member.isAdmin()) {
            if (requestedStoreId != null && !Objects.equals(requestedStoreId, member.storeId())) {
                throw new ForbiddenException("Bạn chỉ được thao tác trên cửa hàng của mình");
            }
            return member.store();
        }
        if (requestedStoreId != null) {
            return storeRepository.findById(requestedStoreId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cửa hàng #" + requestedStoreId));
        }
        if (member.store() != null) {
            return member.store();
        }
        return storeRepository.findByIsActiveTrue().stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Chưa có cửa hàng nào đang hoạt động"));
    }

    /**
     * Store filter of a list (stock history, stock documents). Staff: always their own store (another storeId is
     * refused). Admin: the requested store, or null for every store.
     */
    public Integer storeFilterFor(AuthenticatedUser user, Integer requestedStoreId) {
        StoreTeamMember member = memberOf(user);
        if (member.isAdmin()) {
            return requestedStoreId;
        }
        if (requestedStoreId != null && !Objects.equals(requestedStoreId, member.storeId())) {
            throw new ForbiddenException("Bạn chỉ được thao tác trên cửa hàng của mình");
        }
        return member.storeId();
    }

    /** The seller at the counter: needs a staff profile with an active store (admins included). */
    public StoreTeamMember sellerOf(AuthenticatedUser user) {
        StoreTeamMember member = memberOf(user);
        if (member.staffId() == null || member.store() == null || !Boolean.TRUE.equals(member.store().getIsActive())) {
            throw new ForbiddenException("Bán tại quầy cần hồ sơ nhân viên gắn với một cửa hàng đang hoạt động");
        }
        return member;
    }
}
