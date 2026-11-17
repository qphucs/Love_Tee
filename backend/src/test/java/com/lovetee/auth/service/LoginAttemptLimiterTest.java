package com.lovetee.auth.service;

import com.lovetee.common.exception.TooManyRequestsException;
import com.lovetee.common.exception.UnauthorizedException;
import com.lovetee.wallet.service.MutableClock;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class LoginAttemptLimiterTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    private MutableClock clock;
    private LoginAttemptLimiter limiter;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(LocalDateTime.of(2026, 11, 3, 9, 0), VN);
        limiter = new LoginAttemptLimiter(clock, false);
    }

    private static HttpServletRequest from(String ip) {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn(ip);
        return request;
    }

    private void wrongLogin(String email, String ip) {
        assertThatThrownBy(() -> limiter.attempt(email, from(ip), () -> {
            throw new UnauthorizedException("Email hoặc mật khẩu không đúng");
        })).isInstanceOf(UnauthorizedException.class).hasMessage("Email hoặc mật khẩu không đúng");
    }

    private String goodLogin(String email, String ip) {
        return limiter.attempt(email, from(ip), () -> "token");
    }

    @Test
    void fiveWrongLoginsStillGet401ButTheSixthAttemptIsRefusedWith429() {
        for (int i = 0; i < 5; i++) {
            wrongLogin("a@lovetee.vn", "1.1.1.1");
        }

        assertThatThrownBy(() -> goodLogin("a@lovetee.vn", "1.1.1.1"))
                .isInstanceOf(TooManyRequestsException.class)
                .hasMessageContaining("Bạn đã đăng nhập sai quá nhiều lần")
                .hasMessageContaining("15 phút");
    }

    @Test
    void theLimitIsCheckedBeforeThePasswordSoThePasswordCheckIsNotRunWhileBlocked() {
        for (int i = 0; i < 5; i++) {
            wrongLogin("a@lovetee.vn", "1.1.1.1");
        }
        boolean[] ran = {false};

        assertThatThrownBy(() -> limiter.attempt("a@lovetee.vn", from("1.1.1.1"), () -> {
            ran[0] = true;
            return "token";
        })).isInstanceOf(TooManyRequestsException.class);
        assertThat(ran[0]).isFalse();
    }

    @Test
    void afterFifteenMinutesTheEmailMayTryAgain() {
        for (int i = 0; i < 5; i++) {
            wrongLogin("a@lovetee.vn", "1.1.1.1");
        }

        clock.advance(Duration.ofMinutes(14));
        assertThatThrownBy(() -> goodLogin("a@lovetee.vn", "1.1.1.1")).isInstanceOf(TooManyRequestsException.class);

        clock.advance(Duration.ofMinutes(1));
        assertThat(goodLogin("a@lovetee.vn", "1.1.1.1")).isEqualTo("token");
    }

    @Test
    void aGoodLoginClearsTheCounterOfThatEmail() {
        for (int i = 0; i < 4; i++) {
            wrongLogin("a@lovetee.vn", "1.1.1.1");
        }
        goodLogin("a@lovetee.vn", "1.1.1.1");

        for (int i = 0; i < 5; i++) {
            wrongLogin("a@lovetee.vn", "1.1.1.1");
        }
        assertThatThrownBy(() -> goodLogin("a@lovetee.vn", "1.1.1.1")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    void twoEmailsDoNotAffectEachOther() {
        for (int i = 0; i < 5; i++) {
            wrongLogin("a@lovetee.vn", "1.1.1.1");
        }

        assertThat(goodLogin("b@lovetee.vn", "2.2.2.2")).isEqualTo("token");
    }

    @Test
    void upperAndLowerCaseOrSpacesOfTheSameEmailShareOneCounter() {
        wrongLogin("A@LoveTee.vn", "1.1.1.1");
        wrongLogin("a@lovetee.VN", "1.1.1.2");
        wrongLogin(" a@lovetee.vn ", "1.1.1.3");
        wrongLogin("a@lovetee.vn", "1.1.1.4");
        wrongLogin("A@lovetee.vn", "1.1.1.5");

        assertThatThrownBy(() -> goodLogin("a@LOVETEE.vn", "1.1.1.6")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    void anIpIsBlockedAfterTwentyWrongLoginsEvenWhenEveryEmailIsDifferent() {
        for (int i = 0; i < 20; i++) {
            wrongLogin("user" + i + "@lovetee.vn", "9.9.9.9");
        }

        assertThatThrownBy(() -> goodLogin("new@lovetee.vn", "9.9.9.9")).isInstanceOf(TooManyRequestsException.class);
        assertThat(goodLogin("new@lovetee.vn", "8.8.8.8")).isEqualTo("token");
    }

    @Test
    void theIpLimitIsLiftedAfterFifteenMinutes() {
        for (int i = 0; i < 20; i++) {
            wrongLogin("user" + i + "@lovetee.vn", "9.9.9.9");
        }

        clock.advance(Duration.ofMinutes(15));

        assertThat(goodLogin("new@lovetee.vn", "9.9.9.9")).isEqualTo("token");
    }

    @Test
    void aGoodLoginDoesNotClearTheIpCounter() {
        for (int i = 0; i < 19; i++) {
            wrongLogin("user" + i + "@lovetee.vn", "9.9.9.9");
        }
        goodLogin("me@lovetee.vn", "9.9.9.9");
        wrongLogin("other@lovetee.vn", "9.9.9.9");

        assertThatThrownBy(() -> goodLogin("me@lovetee.vn", "9.9.9.9")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    void forwardedForIsIgnoredUnlessTheShopTrustsItsProxy() {
        HttpServletRequest request = from("10.0.0.1");
        when(request.getHeader("X-Forwarded-For")).thenReturn("203.0.113.7");

        assertThat(limiter.clientIp(request)).isEqualTo("10.0.0.1");
        assertThat(new LoginAttemptLimiter(clock, true).clientIp(request)).isEqualTo("203.0.113.7");
    }

    @Test
    void aClientCannotPickItsAddressBySendingTheHeaderItself() {
        HttpServletRequest request = from("127.0.0.1");
        // the client sent "1.2.3.4"; the proxy appended the address it really saw
        when(request.getHeader("X-Forwarded-For")).thenReturn("1.2.3.4, 203.0.113.7");

        assertThat(new LoginAttemptLimiter(clock, true).clientIp(request)).isEqualTo("203.0.113.7");
    }

    @Test
    void whenTrustedButTheHeaderIsMissingTheSocketAddressIsUsed() {
        HttpServletRequest request = from("10.0.0.1");

        assertThat(new LoginAttemptLimiter(clock, true).clientIp(request)).isEqualTo("10.0.0.1");
    }

    @Test
    void expiredCountersAreSweptSoTheMapsDoNotGrowForEver() {
        for (int i = 0; i < 50; i++) {
            wrongLogin("user" + i + "@lovetee.vn", "7.7.7." + i);
        }

        clock.advance(Duration.ofMinutes(16));
        goodLogin("someone@lovetee.vn", "6.6.6.6");

        assertThat(sizeOf("byEmail")).isZero();
        assertThat(sizeOf("byIp")).isZero();
    }

    private int sizeOf(String field) {
        try {
            var f = LoginAttemptLimiter.class.getDeclaredField(field);
            f.setAccessible(true);
            return ((java.util.Map<?, ?>) f.get(limiter)).size();
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }
}
