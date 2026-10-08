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
    private static final String MANAGER = "MANAGER";
    private static final String POS_STAFF = "POS_STAFF";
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
                        .requestMatchers("/api/v1/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/products/**",
                                "/api/v1/categories/**",
                                "/api/v1/product-bundles/**",
                                "/api/v1/milestones",
                                "/api/v1/custom-requests/options").permitAll()
                        // Uploaded custom images/previews: random UUID names; uploading itself requires login
                        .requestMatchers(HttpMethod.GET, "/uploads/**").permitAll()

                        // Admin area: staff management is ADMIN only, the rest is shared with manager / POS staff
                        .requestMatchers("/api/v1/admin/staff/**").hasRole(ADMIN)
                        // Custom requests: everyone in the admin area reads, only manager/admin decide and set fees
                        .requestMatchers(HttpMethod.PUT, "/api/v1/admin/custom-requests/*/status").hasAnyRole(ADMIN, MANAGER)
                        .requestMatchers("/api/v1/admin/custom-fee-rules/**").hasAnyRole(ADMIN, MANAGER)
                        // Vouchers / Love Day: everyone in the admin area reads, only manager/admin create and change
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/vouchers/**", "/api/v1/admin/milestones/**").hasAnyRole(ADMIN, MANAGER)
                        .requestMatchers(HttpMethod.PUT, "/api/v1/admin/vouchers/**", "/api/v1/admin/milestones/**",
                                "/api/v1/admin/couple-milestone-rewards/**").hasAnyRole(ADMIN, MANAGER)
                        .requestMatchers("/api/v1/admin/**", "/api/v1/pos/**").hasAnyRole(ADMIN, MANAGER, POS_STAFF)

                        // Any signed-in account: own account information
                        .requestMatchers("/api/v1/me", "/api/v1/me/profile", "/api/v1/me/password").authenticated()
                        .requestMatchers("/api/v1/me/notifications/**").authenticated()
                        // Custom request detail/timeline: owner customer or admin area (checked in the service, 404 otherwise)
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
                                "/api/v1/payment-transactions/**").hasRole(CUSTOMER)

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
        configuration.setExposedHeaders(List.of("Authorization", "Content-Disposition"));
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
