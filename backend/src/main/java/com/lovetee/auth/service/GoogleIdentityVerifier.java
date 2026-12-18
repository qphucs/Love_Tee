package com.lovetee.auth.service;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.lovetee.common.exception.UnauthorizedException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Checks the ID token that the "Tiếp tục với Google" button hands to the browser: Google's signature, issued for this
 * shop's Client ID (aud), by accounts.google.com, not expired. Google's public keys are fetched and cached by the library.
 */
@Slf4j
@Component
public class GoogleIdentityVerifier {

    /** What the shop keeps from a verified Google account. */
    public record GoogleUser(String sub, String email, boolean emailVerified, String name, String picture) {
    }

    private final String clientId;
    private final GoogleIdTokenVerifier verifier;

    public GoogleIdentityVerifier(@Value("${lovetee.google.client-id:}") String clientId) {
        this.clientId = clientId == null ? "" : clientId.trim();
        this.verifier = this.clientId.isEmpty() ? null
                : new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                .setAudience(List.of(this.clientId))
                .build();
    }

    public boolean enabled() {
        return verifier != null;
    }

    /** The shop's Client ID (public: the browser needs it to show the button); empty when Google sign-in is off. */
    public String clientId() {
        return clientId;
    }

    /** The account behind a valid token; 401 for anything else (forged, expired, for another site). */
    public GoogleUser verify(String credential) {
        GoogleIdToken token;
        try {
            token = verifier.verify(credential);
        } catch (Exception e) {
            log.warn("Google ID token could not be checked: {}", e.getMessage());
            token = null;
        }
        if (token == null) {
            throw new UnauthorizedException("Đăng nhập Google không hợp lệ hoặc đã hết hạn, vui lòng thử lại");
        }
        GoogleIdToken.Payload payload = token.getPayload();
        return new GoogleUser(payload.getSubject(), payload.getEmail(), Boolean.TRUE.equals(payload.getEmailVerified()),
                (String) payload.get("name"), (String) payload.get("picture"));
    }
}
