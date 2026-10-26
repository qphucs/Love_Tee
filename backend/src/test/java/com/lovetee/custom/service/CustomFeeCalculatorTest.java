package com.lovetee.custom.service;

import com.lovetee.custom.entity.CustomFeeRuleKey;
import com.lovetee.custom.entity.CustomPlacement;
import com.lovetee.custom.entity.CustomType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.EnumMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class CustomFeeCalculatorTest {

    private static Map<CustomFeeRuleKey, BigDecimal> defaultFees() {
        Map<CustomFeeRuleKey, BigDecimal> fees = new EnumMap<>(CustomFeeRuleKey.class);
        fees.put(CustomFeeRuleKey.PRINT_TEXT, new BigDecimal("30000"));
        fees.put(CustomFeeRuleKey.PRINT_IMAGE, new BigDecimal("50000"));
        fees.put(CustomFeeRuleKey.PRINT_TEXT_IMAGE, new BigDecimal("60000"));
        fees.put(CustomFeeRuleKey.EMBROIDERY_TEXT, new BigDecimal("80000"));
        fees.put(CustomFeeRuleKey.SURCHARGE_BACK_CENTER, new BigDecimal("10000"));
        return fees;
    }

    @Test
    void printTextOnly() {
        assertThat(CustomFeeCalculator.itemFee(defaultFees(), CustomType.PRINT, true, false, CustomPlacement.FRONT_CENTER))
                .isEqualByComparingTo("30000");
    }

    @Test
    void printImageOnly() {
        assertThat(CustomFeeCalculator.itemFee(defaultFees(), CustomType.PRINT, false, true, CustomPlacement.CHEST_LEFT))
                .isEqualByComparingTo("50000");
    }

    @Test
    void printTextAndImage() {
        assertThat(CustomFeeCalculator.itemFee(defaultFees(), CustomType.PRINT, true, true, CustomPlacement.FRONT_CENTER))
                .isEqualByComparingTo("60000");
    }

    @Test
    void embroidery() {
        assertThat(CustomFeeCalculator.itemFee(defaultFees(), CustomType.EMBROIDERY, true, false, CustomPlacement.CHEST_LEFT))
                .isEqualByComparingTo("80000");
    }

    @Test
    void backCentreAddsTheSurcharge() {
        assertThat(CustomFeeCalculator.itemFee(defaultFees(), CustomType.PRINT, true, true, CustomPlacement.BACK_CENTER))
                .isEqualByComparingTo("70000");
    }

    @Test
    void scenarioOneCoupleSetIs60000Plus80000() {
        BigDecimal shirt1 = CustomFeeCalculator.itemFee(defaultFees(), CustomType.PRINT, true, true, CustomPlacement.FRONT_CENTER);
        BigDecimal shirt2 = CustomFeeCalculator.itemFee(defaultFees(), CustomType.EMBROIDERY, true, false, CustomPlacement.CHEST_LEFT);
        assertThat(shirt1.add(shirt2)).isEqualByComparingTo("140000");
    }

    @Test
    void disabledRulesCountAsZero() {
        Map<CustomFeeRuleKey, BigDecimal> fees = defaultFees();
        fees.remove(CustomFeeRuleKey.PRINT_TEXT);
        fees.remove(CustomFeeRuleKey.SURCHARGE_BACK_CENTER);
        assertThat(CustomFeeCalculator.itemFee(fees, CustomType.PRINT, true, false, CustomPlacement.BACK_CENTER))
                .isEqualByComparingTo("0");
    }

    @Test
    void newPriceIsUsedWhenTheRuleChanges() {
        Map<CustomFeeRuleKey, BigDecimal> fees = defaultFees();
        fees.put(CustomFeeRuleKey.PRINT_TEXT, new BigDecimal("35000"));
        assertThat(CustomFeeCalculator.itemFee(fees, CustomType.PRINT, true, false, CustomPlacement.FRONT_CENTER))
                .isEqualByComparingTo("35000");
    }
}
