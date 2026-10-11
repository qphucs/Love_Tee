package com.lovetee.v2.shop;

import com.lovetee.account.dto.ChangePasswordRequest;
import com.lovetee.account.dto.CurrentUserResponse;
import com.lovetee.account.dto.UpdateProfileRequest;
import com.lovetee.account.service.AccountService;
import com.lovetee.auth.dto.AuthResponse;
import com.lovetee.auth.dto.LoginRequest;
import com.lovetee.auth.dto.RefreshTokenRequest;
import com.lovetee.auth.dto.RegisterRequest;
import com.lovetee.auth.service.AuthService;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;

/** API v2: sign up / in, tokens and the signed-in account. Same services as v1 (AuthController, MeController). */
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class AuthV2Controller {

    private final AuthService authService;
    private final AccountService accountService;
    private final SecurityUtils securityUtils;

    /** 201: the customer account is created and signed in (same tokens as a login). */
    @PostMapping("/auth/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/me")).body(authService.register(request));
    }

    @PostMapping("/auth/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/auth/refresh")
    public AuthResponse refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return authService.refreshToken(request);
    }

    /** Tokens are stateless: the client signs out by discarding them. */
    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout() {
        // nothing kept on the server
    }

    @GetMapping("/me")
    public CurrentUserResponse me() {
        return accountService.getCurrentUser(securityUtils.getCurrentAccountId());
    }

    @PutMapping("/me/profile")
    public CurrentUserResponse updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        return accountService.updateProfile(securityUtils.getCurrentAccountId(), request);
    }

    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        accountService.changePassword(securityUtils.getCurrentAccountId(), request);
    }
}
