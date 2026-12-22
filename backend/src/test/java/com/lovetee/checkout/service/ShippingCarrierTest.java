package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class ShippingCarrierTest {

    @Test
    void findsACarrierByCodeOrByNameIgnoringCase() {
        assertThat(ShippingCarrier.find("GHN")).contains(ShippingCarrier.GHN);
        assertThat(ShippingCarrier.find(" ghtk ")).contains(ShippingCarrier.GHTK);
        assertThat(ShippingCarrier.find("giao hàng nhanh")).contains(ShippingCarrier.GHN);
        assertThat(ShippingCarrier.find("Giao Hàng Tiết Kiệm")).contains(ShippingCarrier.GHTK);
    }

    @Test
    void anythingElseIsNotACarrier() {
        assertThat(ShippingCarrier.find(null)).isEmpty();
        assertThat(ShippingCarrier.find("  ")).isEmpty();
        assertThat(ShippingCarrier.find("Shipper tự do")).isEmpty();
        assertThat(ShippingCarrier.find("Viettel Post")).isEmpty();
    }

    @Test
    void trackingCodeIsCarrierDayAndInvoiceNumber() {
        Invoice invoice = Invoice.builder().invoiceId(13L).build();
        assertThat(ShippingCarrier.GHN.trackingCode(invoice, LocalDate.of(2026, 10, 30))).isEqualTo("GHN261030000013");
        assertThat(ShippingCarrier.GHTK.trackingCode(Invoice.builder().invoiceId(1234567L).build(), LocalDate.of(2027, 1, 5)))
                .isEqualTo("GHTK2701051234567");
    }

    @Test
    void codesAreDistinctSoNoTwoCarriersShareATrackingPrefix() {
        Set<String> codes = new HashSet<>();
        Arrays.stream(ShippingCarrier.values()).forEach(carrier -> assertThat(codes.add(carrier.getCode())).isTrue());
    }
}
