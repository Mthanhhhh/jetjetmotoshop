package vn.motoshop.security;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.servlet.http.Cookie;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.Stream;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import tools.jackson.databind.json.JsonMapper;
import vn.motoshop.api.AuthController;
import vn.motoshop.repository.RefreshTokenRepository;
import vn.motoshop.repository.UserRepository;
import vn.motoshop.service.DemoUserSeeder;
import vn.motoshop.service.ProductFacade;
import vn.motoshop.service.RefreshTokenService;
import vn.motoshop.service.UserAdminService;

@org.springframework.test.annotation.DirtiesContext(
    classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@vn.motoshop.config.CloudDatabaseTest
class SecurityIntegrationTest {
  static final String PASSWORD = UUID.randomUUID() + "-test";
  static final String SECRET =
      Base64.getEncoder()
          .encodeToString(
              UUID.randomUUID().toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));

  @DynamicPropertySource
  static void config(DynamicPropertyRegistry r) {
    vn.motoshop.config.ExternalTestDatabases.configure(r, SecurityIntegrationTest.class);
    r.add("spring.ai.model.embedding", () -> "none");
    r.add("app.vector.enabled", () -> false);
    r.add("app.security.jwt-secret", () -> SECRET);
    r.add("app.security.seed-demo-users", () -> true);
    r.add("app.security.demo-users-password", () -> PASSWORD);
    r.add("app.security.cookie-secure", () -> true);
  }

  @Autowired org.springframework.context.ApplicationContext context;
  @Autowired MockMvc mvc;
  @Autowired org.springframework.security.web.FilterChainProxy springSecurityFilterChain;
  @Autowired JwtService jwt;
  @Autowired UserRepository users;
  @Autowired RefreshTokenRepository tokens;
  @Autowired AuthRateLimiter limiter;
  @Autowired JdbcTemplate jdbc;
  @Autowired RefreshTokenService refreshService;
  @Autowired PasswordEncoder passwordEncoder;
  @Autowired DemoUserSeeder seeder;
  @Autowired ApiAccessPolicy policy;
  @Autowired RequestMappingHandlerMapping requestMappingHandlerMapping;
  @Autowired ProductFacade facade;
  @Autowired UserAdminService adminUsers;
  final JsonMapper json = JsonMapper.builder().build();

  @BeforeEach
  void resetLimitsAndFixtures() {
    limiter.clear();
    jdbc.update("update users set enabled=true,role='ROLE_CUSTOMER' where username='customer2'");
  }

  private record Session(String access, String refresh) {}

  private Session login(String username) throws Exception {
    var result =
        mvc.perform(
                post("/api/auth/login")
                    .contentType("application/json")
                    .content(
                        json.writeValueAsString(
                            Map.of("username", username, "password", PASSWORD))))
            .andExpect(status().isOk())
            .andReturn();
    var header = result.getResponse().getHeader("Set-Cookie");
    assertThat(header).isNotNull();
    return new Session(
        json.readTree(result.getResponse().getContentAsString()).get("accessToken").asText(),
        header.split(";", 2)[0].split("=", 2)[1]);
  }

  private String bearer(String username) {
    return "Bearer " + jwt.issue(users.findByUsernameIgnoreCase(username).orElseThrow().getId());
  }

  private MockHttpServletRequestBuilder refresh(String raw) {
    return post("/api/auth/refresh")
        .header("X-Requested-With", "MotoShop")
        .cookie(new Cookie(AuthController.COOKIE, raw));
  }

  @Test
  void acceptanceRolesAndHierarchy() throws Exception {
    var customer = login("customer1");
    var seller = login("seller1");
    var admin = login("admin1");
    mvc.perform(get("/api/admin/products"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.fieldErrors").isArray());
    mvc.perform(get("/api/admin/products").header("Authorization", "Bearer " + customer.access()))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/admin/products").header("Authorization", "Bearer " + seller.access()))
        .andExpect(status().isOk());
    mvc.perform(get("/api/admin/products").header("Authorization", "Bearer " + admin.access()))
        .andExpect(status().isOk());
    mvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + seller.access()))
        .andExpect(status().isOk());
    mvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + admin.access()))
        .andExpect(status().isOk())
        .andExpect(
            content()
                .string(
                    org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.containsString("passwordHash"))));
    mvc.perform(get("/api/me").header("Authorization", "Bearer " + customer.access()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value("customer1"));
  }

  @Test
  void registerNeverAcceptsRoleOrEnabledFromClient() throws Exception {
    var body =
        Map.of(
            "username",
            "new_customer",
            "email",
            "new_customer@example.test",
            "password",
            PASSWORD,
            "fullName",
            "Khách mới",
            "role",
            "ROLE_ADMIN",
            "enabled",
            false);
    mvc.perform(
            post("/api/auth/register")
                .contentType("application/json")
                .content(json.writeValueAsString(body)))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.role").value("ROLE_CUSTOMER"))
        .andExpect(jsonPath("$.enabled").value(true));
    var u = users.findByUsernameIgnoreCase("new_customer").orElseThrow();
    assertThat(passwordEncoder.matches(PASSWORD, u.getPasswordHash())).isTrue();
  }

  @Test
  void seedIsExplicitAndDoesNotResetExistingUsers() {
    long count = users.count();
    var hash = users.findByUsernameIgnoreCase("admin1").orElseThrow().getPasswordHash();
    seeder.run(new org.springframework.boot.DefaultApplicationArguments(new String[0]));
    assertThat(users.count()).isEqualTo(count);
    assertThat(users.findByUsernameIgnoreCase("admin1").orElseThrow().getPasswordHash())
        .isEqualTo(hash);
    assertThat(passwordEncoder.matches(PASSWORD, hash)).isTrue();
    assertThat(users.findByUsernameIgnoreCase("locked").orElseThrow().isEnabled()).isFalse();
    assertThatThrownBy(() -> new DemoUserSeeder(users, passwordEncoder, ""))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void lockedLoginAndExistingAccessAndRefreshAreRejected() throws Exception {
    mvc.perform(
            post("/api/auth/login")
                .contentType("application/json")
                .content(
                    json.writeValueAsString(Map.of("username", "locked", "password", PASSWORD))))
        .andExpect(status().isUnauthorized());
    var customer = login("customer2");
    var id = users.findByUsernameIgnoreCase("customer2").orElseThrow().getId();
    mvc.perform(
            patch("/api/admin/users/" + id + "/enabled")
                .header("Authorization", bearer("admin1"))
                .contentType("application/json")
                .content("{\"enabled\":false}"))
        .andExpect(status().isOk());
    mvc.perform(get("/api/me").header("Authorization", "Bearer " + customer.access()))
        .andExpect(status().isUnauthorized());
    mvc.perform(refresh(customer.refresh())).andExpect(status().isUnauthorized());
    mvc.perform(
            patch("/api/admin/users/" + id + "/enabled")
                .header("Authorization", bearer("admin1"))
                .contentType("application/json")
                .content("{\"enabled\":true}"))
        .andExpect(status().isOk());
    mvc.perform(get("/api/me").header("Authorization", "Bearer " + customer.access()))
        .andExpect(status().isOk());
  }

  @Test
  void changingRoleAffectsExistingAccessAndAdminCannotDisableOrDemoteSelf() throws Exception {
    var customer = login("customer2");
    var id = users.findByUsernameIgnoreCase("customer2").orElseThrow().getId();
    var admin = users.findByUsernameIgnoreCase("admin1").orElseThrow();
    mvc.perform(
            patch("/api/admin/users/" + id + "/role")
                .header("Authorization", bearer("admin1"))
                .contentType("application/json")
                .content("{\"role\":\"ROLE_ADMIN\"}"))
        .andExpect(status().isOk());
    mvc.perform(get("/api/admin/products").header("Authorization", "Bearer " + customer.access()))
        .andExpect(status().isOk());
    mvc.perform(
            patch("/api/admin/users/" + admin.getId() + "/enabled")
                .header("Authorization", bearer("admin1"))
                .contentType("application/json")
                .content("{\"enabled\":false}"))
        .andExpect(status().isConflict());
    mvc.perform(
            patch("/api/admin/users/" + admin.getId() + "/role")
                .header("Authorization", bearer("admin1"))
                .contentType("application/json")
                .content("{\"role\":\"ROLE_CUSTOMER\"}"))
        .andExpect(status().isConflict());
  }

  @Test
  void expiredRefreshAndInvalidIssuerOrAudienceAreRejected() throws Exception {
    var session = login("customer1");
    jdbc.update(
        "update refresh_token set created_at=current_timestamp-interval '8"
            + " days',expires_at=current_timestamp-interval '1 day' where token_hash=?",
        RefreshTokenService.hash(session.refresh()));
    mvc.perform(refresh(session.refresh())).andExpect(status().isUnauthorized());
    var encoder =
        NimbusJwtEncoder.withSecretKey(
                new javax.crypto.spec.SecretKeySpec(
                    Base64.getDecoder().decode(SECRET), "HmacSHA256"))
            .algorithm(MacAlgorithm.HS256)
            .build();
    for (var values :
        List.of(List.of("other-issuer", "motoshop-api"), List.of("motoshop", "other-audience"))) {
      var claims =
          JwtClaimsSet.builder()
              .issuer(values.get(0))
              .subject(users.findByUsernameIgnoreCase("customer1").orElseThrow().getId().toString())
              .audience(List.of(values.get(1)))
              .issuedAt(Instant.now())
              .expiresAt(Instant.now().plusSeconds(600))
              .build();
      var token =
          encoder
              .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
              .getTokenValue();
      mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
          .andExpect(status().isUnauthorized());
    }
  }

  private String signed(String secret, Instant expiry) {
    var encoder =
        NimbusJwtEncoder.withSecretKey(
                new javax.crypto.spec.SecretKeySpec(
                    Base64.getDecoder().decode(secret), "HmacSHA256"))
            .algorithm(MacAlgorithm.HS256)
            .build();
    var claims =
        JwtClaimsSet.builder()
            .issuer("motoshop")
            .subject(users.findByUsernameIgnoreCase("customer1").orElseThrow().getId().toString())
            .audience(List.of("motoshop-api"))
            .issuedAt(expiry.minusSeconds(1800))
            .expiresAt(expiry)
            .build();
    return encoder
        .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
        .getTokenValue();
  }

  @Test
  void expiredWrongSignatureAndMalformedTokensFail() throws Exception {
    String wrong =
        Base64.getEncoder()
            .encodeToString(
                UUID.randomUUID().toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
    for (String token :
        List.of(
            signed(SECRET, Instant.now().minusSeconds(5)),
            signed(wrong, Instant.now().plusSeconds(600)),
            "invalid.jwt"))
      mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
          .andExpect(status().isUnauthorized())
          .andExpect(jsonPath("$.status").value(401));
  }

  @Test
  void refreshRotatesStoresOnlyHashAndLogoutRevokes() throws Exception {
    var session = login("customer1");
    String hash = RefreshTokenService.hash(session.refresh());
    assertThat(
            jdbc.queryForObject(
                "select token_hash from refresh_token where token_hash=?", String.class, hash))
        .isEqualTo(hash)
        .isNotEqualTo(session.refresh());
    var rotated = mvc.perform(refresh(session.refresh())).andExpect(status().isOk()).andReturn();
    var cookie = rotated.getResponse().getHeader("Set-Cookie");
    assertThat(cookie)
        .contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth", "Max-Age=604800");
    String next = cookie.split(";", 2)[0].split("=", 2)[1];
    assertThat(next).isNotEqualTo(session.refresh());
    mvc.perform(refresh(session.refresh())).andExpect(status().isUnauthorized());
    mvc.perform(
            post("/api/auth/logout")
                .header("X-Requested-With", "MotoShop")
                .cookie(new Cookie(AuthController.COOKIE, next)))
        .andExpect(status().isNoContent())
        .andExpect(
            header().string("Set-Cookie", org.hamcrest.Matchers.containsString("Max-Age=0")));
    mvc.perform(refresh(next)).andExpect(status().isUnauthorized());
  }

  @Test
  void simultaneousRefreshOnlySucceedsOnce() throws Exception {
    var session = login("customer1");
    var barrier = new CyclicBarrier(2);
    try (var pool = Executors.newFixedThreadPool(2)) {
      Callable<Boolean> task =
          () -> {
            barrier.await();
            try {
              refreshService.rotate(session.refresh());
              return true;
            } catch (vn.motoshop.exception.ApiException ex) {
              return false;
            }
          };
      var a = pool.submit(task);
      var b = pool.submit(task);
      assertThat(List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(true, false);
    }
  }

  @Test
  void cookieEndpointsRequireHeaderAndCorsIsRestricted() throws Exception {
    var s = login("customer1");
    for (String path : List.of("refresh", "logout"))
      mvc.perform(post("/api/auth/" + path).cookie(new Cookie(AuthController.COOKIE, s.refresh())))
          .andExpect(status().isForbidden())
          .andExpect(jsonPath("$.fieldErrors").isArray());
    mvc.perform(refresh(s.refresh()).header("Origin", "https://evil.example"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.status").value(403));
    mvc.perform(
            options("/api/auth/refresh")
                .header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "X-Requested-With"))
        .andExpect(status().isOk())
        .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
    mvc.perform(refresh(s.refresh()).header("Origin", "http://localhost:5173"))
        .andExpect(status().isOk());
  }

  @Test
  void bruteForceLimitsUsernameAndIpAndAuthEndpoint() throws Exception {
    for (int i = 0; i < 5; i++)
      mvc.perform(
              post("/api/auth/login")
                  .with(
                      r -> {
                        r.setRemoteAddr("192.0.2.5");
                        return r;
                      })
                  .contentType("application/json")
                  .content(
                      json.writeValueAsString(
                          Map.of("username", "customer1", "password", "wrong"))))
          .andExpect(status().isUnauthorized());
    mvc.perform(
            post("/api/auth/login")
                .with(
                    r -> {
                      r.setRemoteAddr("192.0.2.6");
                      return r;
                    })
                .contentType("application/json")
                .content(
                    json.writeValueAsString(Map.of("username", "customer1", "password", PASSWORD))))
        .andExpect(status().isTooManyRequests());
    mvc.perform(
            post("/api/auth/login")
                .with(
                    r -> {
                      r.setRemoteAddr("192.0.2.5");
                      return r;
                    })
                .contentType("application/json")
                .content(
                    json.writeValueAsString(Map.of("username", "customer2", "password", PASSWORD))))
        .andExpect(status().isTooManyRequests());
    for (int i = 0; i < 60; i++)
      mvc.perform(
              post("/api/auth/logout")
                  .with(
                      r -> {
                        r.setRemoteAddr("192.0.2.100");
                        return r;
                      })
                  .header("X-Requested-With", "MotoShop"))
          .andExpect(status().isNoContent());
    mvc.perform(
            post("/api/auth/logout")
                .with(
                    r -> {
                      r.setRemoteAddr("192.0.2.100");
                      return r;
                    })
                .header("X-Requested-With", "MotoShop"))
        .andExpect(status().isTooManyRequests());
  }

  @Test
  void methodSecurityCannotBeBypassedAndHierarchyWorks() {
    var customer = new ShopPrincipal(users.findByUsernameIgnoreCase("customer1").orElseThrow());
    try {
      SecurityContextHolder.getContext()
          .setAuthentication(
              new UsernamePasswordAuthenticationToken(customer, null, customer.getAuthorities()));
      assertThatThrownBy(() -> facade.get("1", true))
          .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
      assertThatThrownBy(() -> adminUsers.list(0, 20))
          .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
      var admin = new ShopPrincipal(users.findByUsernameIgnoreCase("admin1").orElseThrow());
      SecurityContextHolder.getContext()
          .setAuthentication(
              new UsernamePasswordAuthenticationToken(admin, null, admin.getAuthorities()));
      assertThat(facade.get("1", true).id()).isEqualTo(1L);
    } finally {
      SecurityContextHolder.clearContext();
    }
  }

  record Matrix(String method, String path, Set<String> roles) {}

  static Stream<Matrix> matrix() {
    return Stream.of(
        new Matrix("GET", "/api/products", Set.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")),
        new Matrix("GET", "/api/articles", Set.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")),
        new Matrix(
            "GET", "/api/products/1/reviews", Set.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")),
        new Matrix("POST", "/api/track/events", Set.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")),
        new Matrix("GET", "/api/recommendations", Set.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")),
        new Matrix("POST", "/api/chat", Set.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")),
        new Matrix("GET", "/api/cart", Set.of("CUSTOMER")),
        new Matrix("POST", "/api/orders", Set.of("CUSTOMER")),
        new Matrix("POST", "/api/products/1/reviews", Set.of("CUSTOMER")),
        new Matrix("POST", "/api/consultations", Set.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")),
        new Matrix("DELETE", "/api/admin/products/1", Set.of("ADMIN")),
        new Matrix("POST", "/api/admin/articles", Set.of("ADMIN")),
        new Matrix("PUT", "/api/admin/articles/test", Set.of("ADMIN")),
        new Matrix("DELETE", "/api/admin/articles/test", Set.of("ADMIN")),
        new Matrix("PATCH", "/api/admin/users/1/role", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/analytics/top-products", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/analytics/top-keywords", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/analytics/recommendation-ctr", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/products", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/orders/stats", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/articles", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/consultations", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/users", Set.of("ADMIN")),
        new Matrix("GET", "/api/admin/analytics/funnel", Set.of("ADMIN")),
        new Matrix("POST", "/api/admin/import/products", Set.of("ADMIN")),
        new Matrix("POST", "/api/admin/ai/reindex", Set.of("ADMIN")),
        new Matrix("POST", "/api/admin/import/products", Set.of("ADMIN")));
  }

  @ParameterizedTest
  @MethodSource("matrix")
  void roleMatrix(Matrix row) {
    var request = new org.springframework.mock.web.MockHttpServletRequest(row.method(), row.path());
    request.setServletPath(row.path());
    var rule = policy.match(request).orElseThrow();
    for (String role : List.of("GUEST", "CUSTOMER", "SELLER", "ADMIN")) {
      org.springframework.security.core.Authentication auth =
          role.equals("GUEST")
              ? null
              : new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                  "matrix",
                  null,
                  List.of(
                      new org.springframework.security.core.authority.SimpleGrantedAuthority(
                          "ROLE_" + role)));
      var result =
          rule.manager(
                  org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl
                      .fromHierarchy(""))
              .authorize(
                  () -> auth,
                  new org.springframework.security.web.access.intercept.RequestAuthorizationContext(
                      request));
      assertThat(result.isGranted())
          .as(row.method() + " " + row.path() + " " + role)
          .isEqualTo(row.roles().contains(role));
    }
  }

  @Test
  void everyApiMappingHasAnExplicitPolicyAndUnknownPathsDeny() throws Exception {
    assertThat(context.getBeansOfType(JwtAuthenticationFilter.class)).isEmpty();
    int checked = 0;
    for (var entry : requestMappingHandlerMapping.getHandlerMethods().entrySet()) {
      for (String pattern : entry.getKey().getPatternValues())
        if (pattern.startsWith("/api/")) {
          var methods = entry.getKey().getMethodsCondition().getMethods();
          assertThat(methods).as(pattern).isNotEmpty();
          for (var method : methods) {
            String concrete = pattern.replaceAll("\\{[^}]+}", "1");
            var request =
                new org.springframework.mock.web.MockHttpServletRequest(method.name(), concrete);
            request.setServletPath(concrete);
            assertThat(policy.match(request)).as(method + " " + pattern).isPresent();
            checked++;
          }
        }
    }
    assertThat(checked).isGreaterThan(20);
    mvc.perform(get("/api/unclassified")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/unclassified").with(user("admin").roles("ADMIN")))
        .andExpect(status().isForbidden());
  }

  // Chỉ có trong test: chứng minh matcher cho endpoint giai đoạn sau, không triển khai nghiệp vụ.
  @org.springframework.boot.test.context.TestComponent
  @RestController
  static class FuturePolicyProbe {
    @GetMapping({
      "/api/products",
      "/api/articles",
      "/api/admin/products",
      "/api/admin/users",
      "/api/products/{id}/reviews",
      "/api/recommendations",
      "/api/cart",
      "/api/admin/orders/stats",
      "/api/admin/articles",
      "/api/admin/consultations",
      "/api/admin/analytics/funnel"
    })
    Map<String, String> read() {
      return Map.of("scope", "test-only");
    }

    @PostMapping({
      "/api/track/events",
      "/api/chat",
      "/api/orders",
      "/api/products/{id}/reviews",
      "/api/consultations",
      "/api/admin/ai/reindex",
      "/api/admin/import/products"
    })
    Map<String, String> write() {
      return Map.of("scope", "test-only");
    }
  }
}
