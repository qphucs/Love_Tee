package com.lovetee.custom.service;

import com.lovetee.custom.entity.CustomFeeRule;
import com.lovetee.custom.entity.CustomFeeRuleKey;
import com.lovetee.custom.entity.CustomPlacement;
import com.lovetee.custom.entity.CustomType;
import com.lovetee.custom.repository.CustomFeeRuleRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.EnumMap;
import java.util.Map;

/**
 * Estimated custom fee of a shirt from the active rows of custom_fee_rules:
 * print text / print image / print text + image / embroidery, plus the back-centre surcharge.
 * A disabled rule counts as 0 (logged). The backend always recomputes fees; prices from the client are ignored.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CustomFeeCalculator {

    private final CustomFeeRuleRepository feeRuleRepository;

    /** Active rules by key, read once per request so all shirts use the same prices. */
    public Map<CustomFeeRuleKey, BigDecimal> loadActiveFees() {
        Map<CustomFeeRuleKey, BigDecimal> fees = new EnumMap<>(CustomFeeRuleKey.class);
        for (CustomFeeRule rule : feeRuleRepository.findByIsActiveTrueOrderByRuleIdAsc()) {
            CustomFeeRuleKey.fromCode(rule.getRuleKey()).ifPresent(key -> fees.put(key, rule.getFeeAmount()));
        }
        return fees;
    }

    public static BigDecimal itemFee(Map<CustomFeeRuleKey, BigDecimal> activeFees, CustomType type,
                                     boolean hasText, boolean hasImage, CustomPlacement placement) {
        CustomFeeRuleKey baseKey;
        if (type == CustomType.EMBROIDERY) {
            baseKey = CustomFeeRuleKey.EMBROIDERY_TEXT;
        } else if (hasText && hasImage) {
            baseKey = CustomFeeRuleKey.PRINT_TEXT_IMAGE;
        } else if (hasImage) {
            baseKey = CustomFeeRuleKey.PRINT_IMAGE;
        } else {
            baseKey = CustomFeeRuleKey.PRINT_TEXT;
        }
        BigDecimal fee = feeOf(activeFees, baseKey);
        if (placement == CustomPlacement.BACK_CENTER) {
            fee = fee.add(feeOf(activeFees, CustomFeeRuleKey.SURCHARGE_BACK_CENTER));
        }
        return fee;
    }

    private static BigDecimal feeOf(Map<CustomFeeRuleKey, BigDecimal> activeFees, CustomFeeRuleKey key) {
        BigDecimal fee = activeFees.get(key);
        if (fee == null) {
            log.warn("Custom fee rule '{}' is disabled or missing; counted as 0", key.getCode());
            return BigDecimal.ZERO;
        }
        return fee;
    }
}
