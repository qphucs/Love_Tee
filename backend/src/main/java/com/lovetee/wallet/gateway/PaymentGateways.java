package com.lovetee.wallet.gateway;

import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.wallet.config.PaymentProperties;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Every PaymentGateway by provider name; the active one (app.payment.provider) issues the top-up instructions. */
@Component
public class PaymentGateways {

    private final Map<String, PaymentGateway> byProvider;
    private final PaymentProperties properties;

    public PaymentGateways(List<PaymentGateway> gateways, PaymentProperties properties) {
        this.byProvider = gateways.stream().collect(Collectors.toMap(PaymentGateway::provider, Function.identity()));
        this.properties = properties;
        if (!byProvider.containsKey(properties.provider())) {
            throw new IllegalStateException("app.payment.provider không hợp lệ: " + properties.provider()
                    + " (chọn " + byProvider.keySet() + ")");
        }
    }

    public PaymentGateway active() {
        return byProvider.get(properties.provider());
    }

    /** 404 for an unknown provider name. */
    public PaymentGateway get(String provider) {
        PaymentGateway gateway = provider == null ? null : byProvider.get(provider.toLowerCase(java.util.Locale.ROOT));
        if (gateway == null) {
            throw new ResourceNotFoundException("Không có cổng thanh toán " + provider);
        }
        return gateway;
    }

    public boolean isDemo() {
        return properties.isDemo();
    }
}
