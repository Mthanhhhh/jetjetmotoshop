package vn.motoshop.service;

import jakarta.persistence.EntityManager;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.motoshop.entity.*;
import vn.motoshop.security.ShopPrincipal;

@Service
public class AdminAuditService {
  private final EntityManager db;

  public AdminAuditService(EntityManager db) {
    this.db = db;
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void record(String action, String path, int status) {
    var a = SecurityContextHolder.getContext().getAuthentication();
    if (a == null
        || !(a.getPrincipal() instanceof ShopPrincipal p)
        || a.getAuthorities().stream().noneMatch(r -> r.getAuthority().equals("ROLE_ADMIN")))
      return;
    var event = new AdminAudit();
    event.setActor(db.getReference(User.class, p.getId()));
    event.setAction(action);
    event.setResource(path);
    event.setSummary("HTTP " + status);
    db.persist(event);
  }
}
