package com.lovetee.auth.dto;

/** Whether "Tiếp tục với Google" is shown, and the public Client ID the button needs. */
public record GoogleConfigResponse(boolean enabled, String clientId) {
}
