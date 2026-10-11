package com.lovetee.security;

import com.lovetee.account.AccountRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.jwt.JwtAuthenticationFilter;
import com.lovetee.security.jwt.JwtService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
public class SecurityConfig {

    private static final String ADMIN = "ADMIN";
    private static final String STAFF = "STAFF";
    private static final String CUSTOMER = "CUSTOMER";

    @Bean
    public SecurityFilterChain filterChain(
            HttpSecurity http,
            JwtService jwtService,
            AccountRepository accountRepository,
            CustomerProfileRepository customerProfileRepository,
            SecurityErrorHandler securityErrorHandler) throws Exception {

        JwtAuthenticationFilter jwtFilter =
                new JwtAuthenticationFilter(jwtService, accountRepository, customerProfileRepository);

        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .httpBasic(basic -> basic.disable())
                .formLogin(form -> form.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(securityErrorHandler)
                        .accessDeniedHandler(securityErrorHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/error").permitAll()

                        // Guest: authentication and catalogue browsing
                        .requestMatchers("/api/v1/auth/**", "/api/v2/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/products/**",
                                "/api/v1/categories/**",
                                "/api/v1/product-bundles/**",
                                "/api/v1/milestones",
                                "/api/v1/custom-requests/options",
                                "/api/v2/products/**",
                                "/api/v2/categories/**",
                                "/api/v2/milestones").permitAll()
                        // Uploaded custom images/previews: random UUID names; uploading itself requires login
                        .requestMatchers(HttpMethod.GET, "/uploads/**").permitAll()

                        // Admin area: the whole system, admin only
                        .requestMatchers("/api/v1/admin/**", "/api/v2/admin/**").hasRole(ADMIN)
                        // Store counter: POS, invoices, stock and customers. Staff are limited to their own store
                        // by the services (the store always comes from staff_profiles, never from the request).
                        .requestMatchers("/api/v1/pos/**", "/api/v1/staff/**", "/api/v2/pos/**", "/api/v2/staff/**")
                        .hasAnyRole(STAFF, ADMIN)

                        // Any signed-in account: own account information
                        .requestMatchers("/api/v1/me", "/api/v1/me/profile", "/api/v1/me/password").authenticated()
                        .requestMatchers("/api/v1/me/notifications/**").authenticated()
                        .requestMatchers("/api/v2/me", "/api/v2/me/profile", "/api/v2/me/password",
                                "/api/v2/me/notifications/**").authenticated()
                        // Custom request detail/timeline: owner customer or admin (checked in the service)
                        .requestMatchers(HttpMethod.GET, "/api/v1/custom-requests/*", "/api/v1/custom-requests/*/histories").authenticated()

                        // Customer only: shopping, orders, vouchers, couple features
                        .requestMatchers(
                                "/api/v1/cart/**",
                                "/api/v1/checkout/**",
                                "/api/v1/invoices/**",
                                "/api/v1/me/**",
                                "/api/v1/vouchers/**",
                                "/api/v1/couples/**",
                                "/api/v1/couple-milestone-rewards/**",
                                "/api/v1/custom-requests/**",
                                "/api/v1/payment-transactions/**",
                                "/api/v2/cart/**",
                                "/api/v2/checkout/**",
                                "/api/v2/me/**",
                                "/api/v2/vouchers/**",
                                "/api/v2/couples/**",
                                "/api/v2/couple-rewards/**").hasRole(CUSTOMER)

                        .anyRequest().authenticated())
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        configuration.setAllowedOrigins(List.of(
                "http://localhost:5173",
                "http://localhost:5174",
                "http://127.0.0.1:5173",
                "http://localhost:3000",
                "http://localhost:8080"));

        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));

        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"));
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
