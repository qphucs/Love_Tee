package com.lovetee.couple.service;

import com.lovetee.couple.dto.response.CoupleRankingItemResponse;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * Public ranking of the couples that have been together the longest (by love days, from paired_at).
 * Only active couples count; a couple with no name is shown as "Cặp đôi ẩn danh".
 */
@Service
@RequiredArgsConstructor
public class CoupleRankingService {

    static final int MAX_LIMIT = 10;
    private static final String ANONYMOUS_NAME = "Cặp đôi ẩn danh";

    private final CoupleRepository coupleRepository;
    private final LoveDayCalculator loveDayCalculator;

    @Transactional(readOnly = true)
    public List<CoupleRankingItemResponse> top(int limit) {
        int size = Math.max(1, Math.min(limit, MAX_LIMIT));
        List<Couple> couples = coupleRepository.findRankingCandidates(PageRequest.of(0, size));
        var now = loveDayCalculator.now();
        List<CoupleRankingItemResponse> rows = new ArrayList<>();
        int rank = 1;
        for (Couple couple : couples) {
            String name = couple.getCoupleName() == null || couple.getCoupleName().isBlank()
                    ? ANONYMOUS_NAME : couple.getCoupleName().trim();
            rows.add(new CoupleRankingItemResponse(rank++, name, LoveDayCalculator.loveDays(couple.getPairedAt(), now)));
        }
        return rows;
    }
}
