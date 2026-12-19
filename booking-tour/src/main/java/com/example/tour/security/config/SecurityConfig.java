package com.example.tour.security.config;

import com.example.tour.security.filter.JwtAuthenticationFilter;
import com.example.tour.security.service.UserDetailsServiceImpl;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;

    /** Domain frontend: máy bạn = http://localhost:3000, server = https://<app>.vercel.app */
    @Value("${app.frontend-url}")
    private String frontendUrl;

    /** Thêm domain khác nếu cần, cách nhau dấu phẩy, hỗ trợ dấu * (vd https://viettrip-*.vercel.app) */
    @Value("${app.cors.extra-origins:}")
    private String extraOrigins;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(smc -> smc.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // Cho phép truy cập vào các file tĩnh (CSS, JS, Images, HTML)
                        .requestMatchers("/avatars/**", "/uploads/**").permitAll()

                        // API công khai không cần đăng nhập
                        .requestMatchers("/api/auth/**", "/api/public/**").permitAll()

                        // Cần đăng nhập
                        .requestMatchers("/api/users/**").authenticated()

                        // Quản lý nhân viên: chỉ ADMIN.
                        .requestMatchers("/api/admin/staff/**").hasAnyRole("ADMIN")

                        // Các chức năng quản trị còn lại: ADMIN và STAFF
                        .requestMatchers("/api/admin/**").hasAnyRole("ADMIN", "STAFF")

                        // mở endpoint webhook (SePay không có JWT)
                        .requestMatchers("/api/webhooks/**").permitAll()
                        .requestMatchers("/api/payments/vnpay/**").permitAll()    // VNPAY return + IPN
                        .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()

                        // Còn lại đều cần xác thực
                        .anyRequest().authenticated()
                )
                .exceptionHandling(exception -> exception
                         // Chưa đăng nhập → 401
                        .authenticationEntryPoint(((request, response, authException) ->
                                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, authException.getMessage())))
                        // Đã đăng nhập nhưng không đủ quyền → 403
                        .accessDeniedHandler((request, response, accessDeniedException) ->
                                response.sendError(HttpServletResponse.SC_FORBIDDEN, accessDeniedException.getMessage()))
                )
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        List<String> origins = new ArrayList<>(List.of(
                frontendUrl.strip().replaceAll("/+$", ""),   // bỏ "/" cuối nếu lỡ gõ
                "http://localhost:3000",                      // Next.js dev
                "http://localhost:8080"                       // Swagger
        ));
        Arrays.stream(extraOrigins.split(","))
                .map(String::strip)
                .filter(s -> !s.isEmpty())
                .forEach(origins::add);

        CorsConfiguration configuration = new CorsConfiguration();
        // Patterns thay cho Origins: vẫn dùng được với allowCredentials=true và cho phép dấu *
        configuration.setAllowedOriginPatterns(origins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
