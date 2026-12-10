package com.lovetee.promotion.repository;

import com.lovetee.promotion.entity.Promotion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface PromotionRepository extends JpaRepository<Promotion, Integer> {

    /** Enabled campaigns running at now, with their products. */
    @Query("select distinct p from Promotion p left join fetch p.productIds "
            + "where p.isActive = true and p.startsAt <= :now and p.endsAt > :now")
    List<Promotion> findRunning(@Param("now") LocalDateTime now);

    /**
     * Enabled campaigns (other than excludeId) whose window overlaps [startsAt, endsAt) and that hold one of the
     * products.
     */
    @Query("select distinct p from Promotion p join p.productIds pid "
            + "where p.isActive = true and pid in :productIds and p.startsAt < :endsAt and p.endsAt > :startsAt "
            + "and (:excludeId is null or p.promotionId <> :excludeId)")
    List<Promotion> findOverlapping(@Param("productIds") Collection<Long> productIds,
                                    @Param("startsAt") LocalDateTime startsAt,
                                    @Param("endsAt") LocalDateTime endsAt,
                                    @Param("excludeId") Integer excludeId);

    /** Campaigns holding a product (newest start first), for the product form. */
    @Query("select p from Promotion p join p.productIds pid where pid = :productId order by p.startsAt desc")
    List<Promotion> findByProduct(@Param("productId") Long productId);
}
