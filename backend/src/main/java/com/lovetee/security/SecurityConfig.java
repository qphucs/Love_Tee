package com.lovetee.security;

import com.lovetee.account.AccountRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.jwt.JwtAuthenticationFilter;
import com.lovetee.security.jwt.JwtService;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AuthorizeHttpRequestsConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.Clock;
import java.util.Arrays;
import java.util.List;
import com.lovetee.account.service.AdminProfileService;

@Configuration
public class SecurityConfig {

    /** Comma-separated origins of the frontends allowed by CORS (lovetee.cors.allowed-origins). */
    @Value("${lovetee.cors.allowed-origins}")
    private String allowedOrigins;

    private static final String ADMIN = "ADMIN";
    private static final String STAFF = "STAFF";
    private static final String CUSTOMER = "CUSTOMER";

    @Bean
    public SecurityFilterChain filterChain(
            HttpSecurity http,
            JwtService jwtService,
            AccountRepository accountRepository,
            CustomerProfileRepository customerProfileRepository,
            AdminProfileService adminProfileService,
            Clock clock,
            SecurityErrorHandler securityErrorHandler) throws Exception {

        JwtAuthenticationFilter jwtFilter =
                new JwtAuthenticationFilter(jwtService, accountRepository, customerProfileRepository, adminProfileService, clock);

        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .httpBasic(basic -> basic.disable())
                .formLogin(form -> form.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(securityErrorHandler)
                        .accessDeniedHandler(securityErrorHandler))
                .authorizeHttpRequests(auth -> {
                    auth.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                            .requestMatchers("/error").permitAll();

                    // every API rule, in order: ApiAccessRules (the API documentation reads the same list)
                    ApiAccessRules.RULES.forEach(rule -> apply(rule, auth));
                    auth.anyRequest().authenticated();
                })
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    private static void apply(ApiAccessRules.Rule rule,
                              AuthorizeHttpRequestsConfigurer<HttpSecurity>.AuthorizationManagerRequestMatcherRegistry auth) {
        String[] patterns = rule.patterns().toArray(String[]::new);
        var matched = rule.method() == null ? auth.requestMatchers(patterns) : auth.requestMatchers(rule.method(), patterns);
        switch (rule.access()) {
            case PUBLIC -> matched.permitAll();
            case AUTHENTICATED -> matched.authenticated();
            case CUSTOMER -> matched.hasAnyRole(CUSTOMER, ADMIN);
            case STORE_TEAM -> matched.hasAnyRole(STAFF, ADMIN);
            case ADMIN -> matched.hasRole(ADMIN);
        }
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        if (origins.isEmpty()) {
            configuration.setAllowedOriginPatterns(List.of("*"));
        } else {
            configuration.setAllowedOriginPatterns(List.of(
                    "http://localhost:*",
                    "http://127.0.0.1:*",
                    "https://*.vercel.app",
                    "*"
            ));
        }

        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));

        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With",
                // sent by the web app when the API is reached through an ngrok tunnel (skips its browser warning page)
                "ngrok-skip-browser-warning"));
        // Location: address of a resource created through API v2 (201)
        configuration.setExposedHeaders(List.of("Authorization", "Content-Disposition", "Location"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
