package com.lovetee.inventory.repository;

import com.lovetee.inventory.entity.StockDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StockDocumentRepository extends JpaRepository<StockDocument, Integer> {
}
