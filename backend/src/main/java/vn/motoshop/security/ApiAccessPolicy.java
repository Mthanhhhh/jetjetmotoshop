package vn.motoshop.security;

import java.util.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.authorization.*;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;

@Component
public class ApiAccessPolicy {
  public enum Access {
    PUBLIC,
    AUTHENTICATED,
    CUSTOMER,
    ADMIN
  }

  public record Rule(HttpMethod method, String pattern, Access access) {
    public RequestMatcher matcher() {
      return PathPatternRequestMatcher.withDefaults().matcher(method, pattern);
    }

    public AuthorizationManager<RequestAuthorizationContext> manager(RoleHierarchy hierarchy) {
      if (access == Access.PUBLIC) return SingleResultAuthorizationManager.permitAll();
      if (access == Access.AUTHENTICATED) return AuthenticatedAuthorizationManager.authenticated();
      var manager =
          AuthorityAuthorizationManager.<RequestAuthorizationContext>hasRole(access.name());
      manager.setRoleHierarchy(hierarchy);
      return manager;
    }
  }

  private final List<Rule> rules;

  public ApiAccessPolicy() {
    var r = new ArrayList<Rule>();
    for (String p :
        List.of("/api/auth/register", "/api/auth/login", "/api/auth/refresh", "/api/auth/logout"))
      r.add(new Rule(HttpMethod.POST, p, Access.PUBLIC));
    for (String p :
        List.of(
            "/api/products/**",
            "/api/brands",
            "/api/categories",
            "/api/articles/**",
            "/api/recommendations",
            "/api/media/urls")) r.add(new Rule(HttpMethod.GET, p, Access.PUBLIC));
    for (String p :
        List.of(
            "/api/track/events",
            "/api/track/consent",
            "/api/chat",
            "/api/chat/handoff",
            "/api/consultations")) r.add(new Rule(HttpMethod.POST, p, Access.PUBLIC));
    r.add(new Rule(HttpMethod.GET, "/api/chat/history", Access.PUBLIC));
    r.add(new Rule(HttpMethod.DELETE, "/api/chat/*", Access.PUBLIC));
    for (String p : List.of("/api/auth/password/request", "/api/auth/password/reset"))
      r.add(new Rule(HttpMethod.POST, p, Access.PUBLIC));
    r.add(new Rule(HttpMethod.POST, "/api/me/password", Access.AUTHENTICATED));
    r.add(new Rule(HttpMethod.GET, "/api/me", Access.AUTHENTICATED));
    r.add(new Rule(HttpMethod.PATCH, "/api/me", Access.AUTHENTICATED));
    r.add(new Rule(HttpMethod.DELETE, "/api/me/tracking", Access.AUTHENTICATED));
    r.add(new Rule(null, "/api/me/commerce/notifications/**", Access.AUTHENTICATED));
    r.add(new Rule(null, "/api/me/commerce/tickets/**", Access.AUTHENTICATED));
    r.add(new Rule(HttpMethod.POST, "/api/products/*/reviews", Access.CUSTOMER));
    r.add(new Rule(HttpMethod.GET, "/api/orders/*/cash-ledger", Access.AUTHENTICATED));
    r.add(new Rule(HttpMethod.GET, "/api/orders/*/documents", Access.AUTHENTICATED));
    for (String p : List.of("/api/cart/**", "/api/orders/**"))
      r.add(new Rule(null, p, Access.CUSTOMER));
    for (String p :
        List.of("/api/admin/users/**", "/api/admin/analytics/**", "/api/admin/import/**"))
      r.add(new Rule(null, p, Access.ADMIN));
    r.add(new Rule(HttpMethod.POST, "/api/admin/ai/reindex", Access.ADMIN));
    for (String p :
        List.of(
            "/api/admin/products/**",
            "/api/admin/orders/**",
            "/api/admin/articles/**",
            "/api/admin/consultations/**")) r.add(new Rule(null, p, Access.ADMIN));
    r.add(new Rule(null, "/api/admin/**", Access.ADMIN));
    r.add(new Rule(null, "/api/me/**", Access.CUSTOMER));
    r.add(new Rule(null, "/api/order-items/**", Access.CUSTOMER));
    rules = List.copyOf(r);
  }

  public List<Rule> rules() {
    return rules;
  }

  public Optional<Rule> match(jakarta.servlet.http.HttpServletRequest request) {
    return rules.stream().filter(r -> r.matcher().matches(request)).findFirst();
  }
}
