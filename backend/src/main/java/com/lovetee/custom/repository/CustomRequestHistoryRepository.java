package com.lovetee.custom.repository;

import com.lovetee.custom.entity.CustomRequestHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CustomRequestHistoryRepository extends JpaRepository<CustomRequestHistory, Long> {

    List<CustomRequestHistory> findByCustomRequestIdOrderByCreatedAtAscHistoryIdAsc(Long customRequestId);
}
