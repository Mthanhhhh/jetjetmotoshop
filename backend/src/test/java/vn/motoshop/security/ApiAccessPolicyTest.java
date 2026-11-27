package vn.motoshop.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authorization.AuthorizationResult;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.web.bind.annotation.*;

class ApiAccessPolicyTest {

  private final ApiAccessPolicy policy = new ApiAccessPolicy();
  private final RoleHierarchyImpl hierarchy = RoleHierarchyImpl.fromHierarchy("");

  @Test
  @DisplayName("POST /api/admin/import/products được ánh xạ tới Access.ADMIN")
  void importProductsPostEndpoint_matchesAdminAccess() {
    var req = new MockHttpServletRequest("POST", "/api/admin/import/products");
    var rule = policy.match(req);

    assertThat(rule).isPresent();
    assertThat(rule.get().access()).isEqualTo(ApiAccessPolicy.Access.ADMIN);
    assertThat(rule.get().pattern()).isEqualTo("/api/admin/import/**");
  }

  @ParameterizedTest
  @ValueSource(strings = {"GET", "POST", "PUT", "DELETE", "PATCH"})
  @DisplayName("Mọi HTTP method tới /api/admin/import/** đều khớp chính sách ADMIN")
  void importWildcard_matchesAllHttpMethods(String method) {
    var req = new MockHttpServletRequest(method, "/api/admin/import/products");
    var rule = policy.match(req);

    assertThat(rule).isPresent();
    assertThat(rule.get().access()).isEqualTo(ApiAccessPolicy.Access.ADMIN);
  }

  @Test
  @DisplayName("Chính sách ADMIN chỉ cho phép ADMIN, từ chối SELLER, CUSTOMER và GUEST")
  void adminImportRule_rejectsSellerCustomerAndGuest() {
    var req = new MockHttpServletRequest("POST", "/api/admin/import/products");
    var rule = policy.match(req).orElseThrow();
    var manager = rule.manager(hierarchy);
    var context = new RequestAuthorizationContext(req);

    // GUEST (chưa đăng nhập) -> Denied
    AuthorizationResult guestDecision = manager.authorize(() -> null, context);
    assertThat(guestDecision).isNotNull();
    assertThat(guestDecision.isGranted()).isFalse();

    // CUSTOMER -> Denied
    Authentication customerAuth =
        new UsernamePasswordAuthenticationToken(
            "cust", "", List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER")));
    AuthorizationResult custDecision = manager.authorize(() -> customerAuth, context);
    assertThat(custDecision).isNotNull();
    assertThat(custDecision.isGranted()).isFalse();

    // SELLER -> Denied
    Authentication sellerAuth =
        new UsernamePasswordAuthenticationToken(
            "seller", "", List.of(new SimpleGrantedAuthority("ROLE_SELLER")));
    AuthorizationResult sellerDecision = manager.authorize(() -> sellerAuth, context);
    assertThat(sellerDecision).isNotNull();
    assertThat(sellerDecision.isGranted()).isFalse();

    // ADMIN (thừa kế quyền SELLER) -> Granted
    Authentication adminAuth =
        new UsernamePasswordAuthenticationToken(
            "admin", "", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
    AuthorizationResult adminDecision = manager.authorize(() -> adminAuth, context);
    assertThat(adminDecision).isNotNull();
    assertThat(adminDecision.isGranted()).isTrue();
  }

  @Test
  @DisplayName(
      "Quét toàn bộ controller trong vn.motoshop.api: mọi mapping /api/** đều có policy rõ ràng")
  void scanAllControllerMappings_haveExplicitPolicy() {
    List<Class<?>> controllers =
        List.of(
            vn.motoshop.api.StoreController.class,
            vn.motoshop.api.WishlistController.class,
            vn.motoshop.api.ArticleController.class,
            vn.motoshop.api.AuthController.class,
            vn.motoshop.api.CartController.class,
            vn.motoshop.api.ChatController.class,
            vn.motoshop.api.ConsultationController.class,
            vn.motoshop.api.OrderController.class,
            vn.motoshop.api.ProductController.class,
            vn.motoshop.api.ReferenceController.class,
            vn.motoshop.api.ReviewController.class,
            vn.motoshop.api.TrackingController.class,
            vn.motoshop.api.UserController.class,
            vn.motoshop.api.VectorController.class,
            vn.motoshop.api.admin.AdminArticleController.class,
            vn.motoshop.api.admin.AdminOrderController.class,
            vn.motoshop.api.admin.AdminProductController.class,
            vn.motoshop.api.admin.AdminUserController.class,
            vn.motoshop.api.admin.ProductImportController.class,
            vn.motoshop.api.admin.TrackingAnalyticsController.class);

    int scanned = 0;
    for (Class<?> clazz : controllers) {
      String basePath = "";
      if (clazz.isAnnotationPresent(RequestMapping.class)) {
        String[] values = clazz.getAnnotation(RequestMapping.class).value();
        if (values.length > 0) basePath = values[0];
      }

      for (Method method : clazz.getDeclaredMethods()) {
        List<EndpointMapping> mappings = extractMappings(basePath, method);
        for (EndpointMapping m : mappings) {
          if (m.path.startsWith("/api/")) {
            String concrete = m.path.replaceAll("\\{[^}]+}", "1");
            var req = new MockHttpServletRequest(m.httpMethod, concrete);
            var match = policy.match(req);
            assertThat(match)
                .as(
                    "Chưa cấu hình ApiAccessPolicy cho endpoint: %s %s (controller %s)",
                    m.httpMethod, m.path, clazz.getSimpleName())
                .isPresent();
            scanned++;
          }
        }
      }
    }

    assertThat(scanned).isGreaterThan(25);
  }

  private record EndpointMapping(String httpMethod, String path) {}

  private List<EndpointMapping> extractMappings(String basePath, Method method) {
    List<EndpointMapping> result = new ArrayList<>();
    if (method.isAnnotationPresent(GetMapping.class)) {
      for (String path : getPaths(method.getAnnotation(GetMapping.class).value())) {
        result.add(new EndpointMapping("GET", combine(basePath, path)));
      }
    }
    if (method.isAnnotationPresent(PostMapping.class)) {
      for (String path : getPaths(method.getAnnotation(PostMapping.class).value())) {
        result.add(new EndpointMapping("POST", combine(basePath, path)));
      }
    }
    if (method.isAnnotationPresent(PutMapping.class)) {
      for (String path : getPaths(method.getAnnotation(PutMapping.class).value())) {
        result.add(new EndpointMapping("PUT", combine(basePath, path)));
      }
    }
    if (method.isAnnotationPresent(DeleteMapping.class)) {
      for (String path : getPaths(method.getAnnotation(DeleteMapping.class).value())) {
        result.add(new EndpointMapping("DELETE", combine(basePath, path)));
      }
    }
    if (method.isAnnotationPresent(PatchMapping.class)) {
      for (String path : getPaths(method.getAnnotation(PatchMapping.class).value())) {
        result.add(new EndpointMapping("PATCH", combine(basePath, path)));
      }
    }
    if (method.isAnnotationPresent(RequestMapping.class)) {
      var ann = method.getAnnotation(RequestMapping.class);
      RequestMethod[] reqMethods = ann.method();
      String[] paths = getPaths(ann.value());
      for (String path : paths) {
        if (reqMethods.length == 0) {
          result.add(new EndpointMapping("GET", combine(basePath, path)));
        } else {
          for (RequestMethod rm : reqMethods) {
            result.add(new EndpointMapping(rm.name(), combine(basePath, path)));
          }
        }
      }
    }
    return result;
  }

  private String[] getPaths(String[] values) {
    return (values == null || values.length == 0) ? new String[] {""} : values;
  }

  private String combine(String base, String sub) {
    if (base == null) base = "";
    if (sub == null) sub = "";
    if (base.endsWith("/") && sub.startsWith("/")) {
      return base + sub.substring(1);
    }
    if (!base.endsWith("/") && !sub.startsWith("/") && !base.isEmpty() && !sub.isEmpty()) {
      return base + "/" + sub;
    }
    return base + sub;
  }
}
