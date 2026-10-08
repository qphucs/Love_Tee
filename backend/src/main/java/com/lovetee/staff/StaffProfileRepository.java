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

    /** Staff profile of an account with its store loaded (scope of the store team). */
    @Query("SELECT s FROM StaffProfile s LEFT JOIN FETCH s.store WHERE s.account.accountId = :accountId")
    Optional<StaffProfile> findWithStoreByAccountId(@Param("accountId") Integer accountId);

    boolean existsByStaffCode(String staffCode);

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
           "LEFT JOIN FETCH s.store st " +
           "WHERE (:keyword IS NULL OR TRIM(:keyword) = '' OR " +
           "   LOWER(s.staffCode) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "   LOWER(s.fullName) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "   LOWER(s.phone) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "   LOWER(a.email) LIKE LOWER(CONCAT('%', :keyword, '%'))) " +
           "AND (:isActive IS NULL OR s.isActive = :isActive) " +
           "AND (:positionName IS NULL OR TRIM(:positionName) = '' OR s.positionName = :positionName) " +
           "AND (:storeId IS NULL OR st.storeId = :storeId)")
    Page<StaffProfile> searchStaff(
            @Param("keyword") String keyword,
            @Param("isActive") Boolean isActive,
            @Param("positionName") String positionName,
            @Param("storeId") Integer storeId,
            Pageable pageable
    );

    @Query("SELECT s FROM StaffProfile s " +
           "LEFT JOIN FETCH s.account a " +
           "LEFT JOIN FETCH s.store st " +
           "WHERE (:keyword IS NULL OR TRIM(:keyword) = '' OR " +
           "   LOWER(s.staffCode) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "   LOWER(s.fullName) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "   LOWER(s.phone) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "   LOWER(a.email) LIKE LOWER(CONCAT('%', :keyword, '%'))) " +
           "AND (:isActive IS NULL OR s.isActive = :isActive) " +
           "AND (:positionName IS NULL OR TRIM(:positionName) = '' OR s.positionName = :positionName) " +
           "AND (:storeId IS NULL OR st.storeId = :storeId) " +
           "ORDER BY s.staffId DESC")
    List<StaffProfile> searchStaffList(
            @Param("keyword") String keyword,
            @Param("isActive") Boolean isActive,
            @Param("positionName") String positionName,
            @Param("storeId") Integer storeId
    );
}
