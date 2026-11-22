package com.lovetee.staff;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface StaffProfileRepository extends JpaRepository<StaffProfile, Integer> {

    Optional<StaffProfile> findByStaffCode(String staffCode);

    Optional<StaffProfile> findByAccount_AccountId(Integer accountId);

    /** Staff profiles of several accounts, account loaded (display names). */
    @Query("SELECT s FROM StaffProfile s JOIN FETCH s.account a WHERE a.accountId IN :accountIds")
    List<StaffProfile> findByAccountIds(@Param("accountIds") java.util.Collection<Integer> accountIds);

    boolean existsByStaffCode(String staffCode);

    /** NV + id (NV007); a suffix in the rare case an older code already uses it. */
    default String codeFor(Integer staffId) {
        String code = String.format("NV%03d", staffId);
        int suffix = 2;
        while (existsByStaffCode(code)) {
            code = String.format("NV%03d-%d", staffId, suffix++);
        }
        return code;
    }

    boolean existsByStaffCodeAndStaffIdNot(String staffCode, Integer staffId);

    boolean existsByPhone(String phone);

    boolean existsByPhoneAndStaffIdNot(String phone, Integer staffId);

    Optional<StaffProfile> findTopByOrderByStaffIdDesc();

    long countByIsActiveTrue();

    long countByIsActiveFalse();

    long countByCreatedAtGreaterThanEqual(LocalDateTime date);

    @Query("SELECT DISTINCT s.positionName FROM StaffProfile s WHERE s.positionName IS NOT NULL AND TRIM(s.positionName) <> ''")
    List<String> findDistinctPositionNames();

    @Query("SELECT s FROM StaffProfile s " +
           "LEFT JOIN FETCH s.account a " +
           "WHERE (:keyword IS NULL OR ci_ai(s.staffCode) LIKE :keyword " +
           "   OR ci_ai(s.fullName) LIKE :keyword OR s.phone LIKE :keyword " +
           "   OR ci_ai(a.email) LIKE :keyword) " +
           "AND (:isActive IS NULL OR s.isActive = :isActive) " +
           "AND (:positionName IS NULL OR TRIM(:positionName) = '' OR s.positionName = :positionName) " +
           "AND s.createdAt >= :fromTime AND s.createdAt < :toTime")
    Page<StaffProfile> searchStaff(
            @Param("keyword") String keyword,
            @Param("isActive") Boolean isActive,
            @Param("positionName") String positionName,
            @Param("fromTime") LocalDateTime fromTime,
            @Param("toTime") LocalDateTime toTime,
            Pageable pageable
    );

    @Query("SELECT s FROM StaffProfile s " +
           "LEFT JOIN FETCH s.account a " +
           "WHERE (:keyword IS NULL OR ci_ai(s.staffCode) LIKE :keyword " +
           "   OR ci_ai(s.fullName) LIKE :keyword OR s.phone LIKE :keyword " +
           "   OR ci_ai(a.email) LIKE :keyword) " +
           "AND (:isActive IS NULL OR s.isActive = :isActive) " +
           "AND (:positionName IS NULL OR TRIM(:positionName) = '' OR s.positionName = :positionName) " +
           "AND s.createdAt >= :fromTime AND s.createdAt < :toTime " +
           "ORDER BY s.staffId DESC")
    List<StaffProfile> searchStaffList(
            @Param("keyword") String keyword,
            @Param("isActive") Boolean isActive,
            @Param("positionName") String positionName,
            @Param("fromTime") LocalDateTime fromTime,
            @Param("toTime") LocalDateTime toTime
    );
}
