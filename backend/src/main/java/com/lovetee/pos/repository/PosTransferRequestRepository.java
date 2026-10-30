package com.lovetee.pos.repository;

import com.lovetee.pos.entity.PosTransferRequest;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface PosTransferRequestRepository extends JpaRepository<PosTransferRequest, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM PosTransferRequest t WHERE t.transferCode = :code")
    Optional<PosTransferRequest> findByCodeForUpdate(@Param("code") String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM PosTransferRequest t WHERE t.transferId = :id")
    Optional<PosTransferRequest> findForUpdate(@Param("id") Integer id);
}
