package vn.motoshop.config;

import jakarta.servlet.http.*;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.*;
import vn.motoshop.service.AdminAuditService;

@Configuration
public class AdminAuditConfig implements WebMvcConfigurer {
  private final AdminAuditService audit;

  public AdminAuditConfig(AdminAuditService audit) {
    this.audit = audit;
  }

  public void addInterceptors(InterceptorRegistry registry) {
    registry
        .addInterceptor(
            new HandlerInterceptor() {
              public void afterCompletion(
                  HttpServletRequest request,
                  HttpServletResponse response,
                  Object handler,
                  Exception ex) {
                if (!java.util.Set.of("GET", "HEAD", "OPTIONS").contains(request.getMethod())) {
                  try {
                    audit.record(
                        request.getMethod(), request.getRequestURI(), response.getStatus());
                  } catch (RuntimeException e) {
                    org.slf4j.LoggerFactory.getLogger(AdminAuditConfig.class)
                        .error("Không lưu được nhật ký quản trị: {}", e.getClass().getSimpleName());
                  }
                }
              }
            })
        .addPathPatterns("/api/admin/**");
  }
}
