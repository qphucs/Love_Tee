package com.lovetee.checkout.dto;

import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReceiverInfoResponse {
    private String receiverName;
    private String receiverPhone;
    private String receiverFullAddress;
}
