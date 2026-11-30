package vn.motoshop.security;

import jakarta.servlet.DispatcherType;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.expression.method.*;
import org.springframework.security.access.hierarchicalroles.*;
import org.springframework.security.authentication.*;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.*;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.*;
import org.springframework.web.filter.CorsFilter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  AuthenticationManager authenticationManager(
      CustomUserDetailsService users, PasswordEncoder encoder) {
    var provider = new DaoAuthenticationProvider(users);
    provider.setPasswordEncoder(encoder);
    return new ProviderManager(provider);
  }

  @Bean
  static RoleHierarchy roleHierarchy() {
    return RoleHierarchyImpl.fromHierarchy("");
  }

  @Bean
  static MethodSecurityExpressionHandler methodSecurityExpressionHandler(RoleHierarchy hierarchy) {
    var handler = new DefaultMethodSecurityExpressionHandler();
    handler.setRoleHierarchy(hierarchy);
    return handler;
  }

  @Bean
  CorsFilter corsFilter(
      @Value("${app.security.cors-origins}") List<String> origins, SecurityErrorHandler errors) {
    var config = new CorsConfiguration();
    config.setAllowedOrigins(origins);
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
    config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With"));
    config.setAllowCredentials(true);
    config.setMaxAge(600L);
    var source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", config);
    var filter = new CorsFilter(source);
    var delegate = new DefaultCorsProcessor();
    filter.setCorsProcessor(
        (configuration, request, response) -> {
          if (CorsUtils.isCorsRequest(request) && configuration != null) {
            HttpMethod method =
                CorsUtils.isPreFlightRequest(request)
                    ? HttpMethod.valueOf(request.getHeader("Access-Control-Request-Method"))
                    : HttpMethod.valueOf(request.getMethod());
            var headers =
                Collections.list(request.getHeaders("Access-Control-Request-Headers")).stream()
                    .flatMap(v -> Arrays.stream(v.split(",")))
                    .map(String::trim)
                    .toList();
            if (configuration.checkOrigin(request.getHeader("Origin")) == null
                || configuration.checkHttpMethod(method) == null
                || (CorsUtils.isPreFlightRequest(request)
                    && configuration.checkHeaders(headers) == null)) {
              errors.write(request, response, 403, "Nguồn hoặc yêu cầu CORS không được phép");
              return false;
            }
          }
          return delegate.processRequest(configuration, request, response);
        });
    return filter;
  }

  @Bean
  org.springframework.boot.web.servlet.FilterRegistrationBean<CorsFilter> corsRegistration(
      CorsFilter corsFilter) {
    var registration =
        new org.springframework.boot.web.servlet.FilterRegistrationBean<>(corsFilter);
    registration.setEnabled(false);
    return registration;
  }

  private HttpSecurity base(HttpSecurity http, SecurityErrorHandler errors) throws Exception {
    return http.csrf(c -> c.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(c -> c.disable())
        .formLogin(c -> c.disable())
        .httpBasic(c -> c.disable())
        .logout(c -> c.disable())
        .anonymous(a -> a.authorities("ROLE_GUEST"))
        .exceptionHandling(e -> e.authenticationEntryPoint(errors).accessDeniedHandler(errors));
  }

  @Bean
  @Order(1)
  SecurityFilterChain api(
      HttpSecurity http,
      ApiAccessPolicy policy,
      RoleHierarchy hierarchy,
      JwtService jwt,
      CustomUserDetailsService users,
      SecurityErrorHandler errors,
      AuthRateLimiter limiter,
      vn.motoshop.tracking.service.TrackingRateLimiter trackingLimiter)
      throws Exception {
    base(http, errors)
        .securityMatcher("/api/**")
        .cors(c -> {})
        .authorizeHttpRequests(
            auth -> {
              for (var rule : policy.rules())
                auth.requestMatchers(rule.matcher()).access(rule.manager(hierarchy));
              auth.anyRequest().denyAll();
            })
        .addFilterBefore(
            new JwtAuthenticationFilter(jwt, users, errors),
            UsernamePasswordAuthenticationFilter.class)
        .addFilterBefore(new AuthRequestFilter(limiter, errors), JwtAuthenticationFilter.class)
        .addFilterBefore(
            new vn.motoshop.tracking.service.TrackingRequestFilter(trackingLimiter, errors),
            JwtAuthenticationFilter.class);
    return http.build();
  }

  @Bean
  @Order(2)
  SecurityFilterChain actuator(
      HttpSecurity http,
      JwtService jwt,
      CustomUserDetailsService users,
      SecurityErrorHandler errors)
      throws Exception {
    base(http, errors)
        .securityMatcher("/actuator/**")
        .authorizeHttpRequests(
            a ->
                a.requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**")
                    .permitAll()
                    .anyRequest()
                    .hasRole("ADMIN"))
        .addFilterBefore(
            new JwtAuthenticationFilter(jwt, users, errors),
            UsernamePasswordAuthenticationFilter.class);
    return http.build();
  }

  @Bean
  @Order(3)
  SecurityFilterChain other(
      HttpSecurity http,
      JwtService jwt,
      CustomUserDetailsService users,
      SecurityErrorHandler errors,
      @Value("${app.security.docs-public:false}") boolean docsPublic)
      throws Exception {
    base(http, errors)
        .authorizeHttpRequests(
            a -> {
              a.dispatcherTypeMatchers(DispatcherType.ERROR)
                  .permitAll()
                  .requestMatchers(
                      HttpMethod.GET,
                      "/images/**",
                      "/catalog/**",
                      "/catalog-presentation/**",
                      "/uploads/**")
                  .permitAll();
              if (docsPublic)
                a.requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**")
                    .permitAll();
              else
                a.requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**")
                    .hasRole("ADMIN");
              a.anyRequest().denyAll();
            })
        .addFilterBefore(
            new JwtAuthenticationFilter(jwt, users, errors),
            UsernamePasswordAuthenticationFilter.class);
    return http.build();
  }
}
