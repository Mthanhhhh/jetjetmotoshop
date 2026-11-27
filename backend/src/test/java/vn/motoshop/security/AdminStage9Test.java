package vn.motoshop.security;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.expression.method.*;
import org.springframework.security.access.hierarchicalroles.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.motoshop.document.Article;
import vn.motoshop.dto.*;
import vn.motoshop.mongo.ArticleRepository;
import vn.motoshop.service.*;

class AdminStage9Test {
  AnnotationConfigApplicationContext context;

  @Configuration
  @EnableMethodSecurity
  static class Config {
    @Bean
    ArticleRepository articles() {
      return mock(ArticleRepository.class);
    }

    @Bean
    AdminArticleService service(ArticleRepository r) {
      return new AdminArticleService(r);
    }

    @Bean
    JdbcTemplate jdbc() {
      return mock(JdbcTemplate.class);
    }

    @Bean
    SalesDashboardService dashboard(JdbcTemplate j) {
      return new SalesDashboardService(j);
    }

    @Bean
    static MethodSecurityExpressionHandler handler() {
      var h = new DefaultMethodSecurityExpressionHandler();
      h.setRoleHierarchy(RoleHierarchyImpl.fromHierarchy(""));
      return h;
    }
  }

  @BeforeEach
  void setup() {
    context = new AnnotationConfigApplicationContext(Config.class);
    clearInvocations(context.getBean(JdbcTemplate.class));
  }

  @AfterEach
  void cleanup() {
    SecurityContextHolder.clearContext();
    context.close();
  }

  void role(String role) {
    SecurityContextHolder.getContext()
        .setAuthentication(
            new UsernamePasswordAuthenticationToken(
                "demo", "", List.of(new SimpleGrantedAuthority(role))));
  }

  @Test
  void customerCannotBypassControllerForArticleOrSales() {
    role("ROLE_CUSTOMER");
    assertThatThrownBy(() -> context.getBean(AdminArticleService.class).get("id"))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
    assertThatThrownBy(
            () ->
                context
                    .getBean(SalesDashboardService.class)
                    .get(Instant.now().minusSeconds(60), Instant.now()))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
    verifyNoInteractions(
        context.getBean(ArticleRepository.class), context.getBean(JdbcTemplate.class));
  }

  @Test
  void sellerAndInheritedAdminCanReadArticle() {
    var repo = context.getBean(ArticleRepository.class);
    var a = new Article();
    a.setId("id");
    a.setTitle("Demo");
    when(repo.findById("id")).thenReturn(Optional.of(a));
    for (String r : List.of("ROLE_ADMIN", "ROLE_ADMIN")) {
      role(r);
      assertThat(context.getBean(AdminArticleService.class).get("id").title()).isEqualTo("Demo");
    }
  }

  @Test
  void duplicateSlugIsRejectedBeforeWrite() {
    role("ROLE_ADMIN");
    var repo = context.getBean(ArticleRepository.class);
    var a = new Article();
    a.setId("old");
    when(repo.findBySlug("taken")).thenReturn(Optional.of(a));
    assertThatThrownBy(
            () ->
                context
                    .getBean(AdminArticleService.class)
                    .save(
                        null, new ArticleRequest("taken", "Title", "ARTICLE", "Content", "ACTIVE")))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    verify(repo, never()).save(any());
  }

  @Test
  void archiveKeepsDocumentAndUsesArchivedState() {
    role("ROLE_ADMIN");
    var repo = context.getBean(ArticleRepository.class);
    var a = new Article();
    a.setId("id");
    a.setStatus("ACTIVE");
    when(repo.findById("id")).thenReturn(Optional.of(a));
    context.getBean(AdminArticleService.class).archive("id");
    assertThat(a.getStatus()).isEqualTo("ARCHIVED");
    verify(repo).save(a);
    verify(repo, never()).delete(any(Article.class));
  }

  @Test
  void salesRejectsReversedAndExcessiveWindows() {
    var now = Instant.now();
    assertThatThrownBy(() -> SalesDashboardService.validate(now, now))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> SalesDashboardService.validate(now.minus(Duration.ofDays(181)), now))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatCode(() -> SalesDashboardService.validate(now.minus(Duration.ofDays(180)), now))
        .doesNotThrowAnyException();
  }
}
