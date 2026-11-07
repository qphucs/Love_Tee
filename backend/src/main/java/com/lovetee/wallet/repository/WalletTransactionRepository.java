package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.WalletTransaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface WalletTransactionRepository extends JpaRepository<WalletTransaction, Integer> {

    /** History of one wallet; type / dates null = no filter. */
    @Query("""
            SELECT t FROM WalletTransaction t
            WHERE t.customerId = :customerId
              AND (:type IS NULL OR t.type = :type)
              AND (:from IS NULL OR t.createdAt >= :from)
              AND (:to IS NULL OR t.createdAt < :to)
            """)
    Page<WalletTransaction> search(@Param("customerId") Long customerId, @Param("type") String type,
                                   @Param("from") LocalDateTime from, @Param("to") LocalDateTime to, Pageable pageable);

    @Query("SELECT COALESCE(SUM(t.amount), 0) FROM WalletTransaction t WHERE t.customerId = :customerId AND t.type IN :types")
    BigDecimal sumByTypes(@Param("customerId") Long customerId, @Param("types") Collection<String> types);

    List<WalletTransaction> findByReferenceTypeAndReferenceIdOrderByWalletTransactionIdAsc(String referenceType, Integer referenceId);
}
