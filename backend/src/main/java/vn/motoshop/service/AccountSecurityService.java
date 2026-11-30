package vn.motoshop.service;

import jakarta.persistence.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.entity.*;
import vn.motoshop.exception.ApiException;
import vn.motoshop.security.CurrentUser;

@Service
@Transactional
public class AccountSecurityService {
  private final EntityManager db;
  private final PasswordEncoder encoder;
  private final CurrentUser current;
  private final NotificationService notifications;

  @org.springframework.beans.factory.annotation.Value("${app.public-url:http://127.0.0.1:5173}")
  private String publicUrl;

  public AccountSecurityService(
      EntityManager db,
      PasswordEncoder encoder,
      CurrentUser current,
      NotificationService notifications) {
    this.db = db;
    this.encoder = encoder;
    this.current = current;
    this.notifications = notifications;
  }

  private void change(User u, String password) {
    if (password == null
        || password.length() < 8
        || password.getBytes(StandardCharsets.UTF_8).length > 72)
      throw ApiException.conflict("Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte");
    if (encoder.matches(password, u.getPasswordHash()))
      throw ApiException.conflict("Mật khẩu mới phải khác mật khẩu cũ");
    u.setPasswordHash(encoder.encode(password));
    u.setCredentialsChangedAt(Instant.now());
    db.createQuery(
            "update RefreshToken t set t.revokedAt=:now where t.user.id=:id and t.revokedAt is"
                + " null")
        .setParameter("now", Instant.now())
        .setParameter("id", u.getId())
        .executeUpdate();
    db.createQuery(
            "update PasswordReset p set p.usedAt=:now where p.user.id=:id and p.usedAt is null")
        .setParameter("now", Instant.now())
        .setParameter("id", u.getId())
        .executeUpdate();
  }

  @PreAuthorize("isAuthenticated()")
  public void changePassword(String old, String next) {
    var u = db.find(User.class, current.id(), LockModeType.PESSIMISTIC_WRITE);
    if (!encoder.matches(old, u.getPasswordHash()))
      throw ApiException.conflict("Mật khẩu hiện tại không đúng");
    change(u, next);
  }

  public void request(String email) {
    var user =
        db.createQuery(
                "select u from User u where lower(u.email)=:email and u.enabled=true", User.class)
            .setParameter("email", email.trim().toLowerCase(Locale.ROOT))
            .getResultStream()
            .findFirst()
            .orElse(null);
    if (user == null) return;
    db.lock(user, LockModeType.PESSIMISTIC_WRITE);
    var recent =
        db.createQuery(
                "select count(p) from PasswordReset p where p.user=:u and p.createdAt>:at",
                Long.class)
            .setParameter("u", user)
            .setParameter("at", Instant.now().minus(Duration.ofMinutes(10)))
            .getSingleResult();
    if (recent > 0) return;
    var p = new PasswordReset();
    p.setId(UUID.randomUUID());
    p.setUser(user);
    p.setCreatedAt(Instant.now());
    byte[] bytes = new byte[32];
    new java.security.SecureRandom().nextBytes(bytes);
    String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    p.setTokenHash(RefreshTokenService.hash(token));
    p.setExpiresAt(Instant.now().plus(Duration.ofMinutes(15)));
    p.setVerificationNote("SELF_SERVICE_EMAIL");
    db.persist(p);
    notifications.sendPrivate(
        user,
        "Đặt lại mật khẩu MotoShop",
        "Yêu cầu khôi phục đã được ghi nhận. Khi email được kết nối, liên kết đặt lại sẽ có hiệu"
            + " lực 15 phút. Nếu chưa nhận được, vui lòng liên hệ cửa hàng.",
        "/tai-khoan",
        "Bạn vừa yêu cầu đặt lại mật khẩu MotoShop. Liên kết một lần, hiệu lực 15 phút:\n"
            + publicUrl
            + "/khoi-phuc-mat-khau?token="
            + token
            + "\nNếu không phải bạn yêu cầu, hãy bỏ qua email này.");
  }

  public record Pending(UUID id, String username, String email, Instant at) {}

  @PreAuthorize("hasRole('ADMIN')")
  @Transactional(readOnly = true)
  public List<Pending> pending() {
    return db
        .createQuery(
            "select p from PasswordReset p join fetch p.user where p.usedAt is null and"
                + " (p.expiresAt is null or p.expiresAt>:now) order by p.createdAt desc",
            PasswordReset.class)
        .setParameter("now", Instant.now())
        .setMaxResults(100)
        .getResultList()
        .stream()
        .map(
            p ->
                new Pending(
                    p.getId(), p.getUser().getUsername(), p.getUser().getEmail(), p.getCreatedAt()))
        .toList();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public String issue(UUID id, String note) {
    if (note == null || note.isBlank() || note.length() > 1000)
      throw ApiException.conflict("Cần ghi cách đã xác minh chủ tài khoản");
    var p = db.find(PasswordReset.class, id, LockModeType.PESSIMISTIC_WRITE);
    if (p == null || p.getUsedAt() != null || !p.getUser().isEnabled())
      throw ApiException.notFound();
    byte[] bytes = new byte[32];
    new java.security.SecureRandom().nextBytes(bytes);
    String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    p.setTokenHash(RefreshTokenService.hash(token));
    p.setExpiresAt(Instant.now().plus(Duration.ofMinutes(15)));
    p.setIssuedBy(db.getReference(User.class, current.id()));
    p.setVerificationNote(note.trim());
    return token;
  }

  public void reset(String raw, String password) {
    if (raw == null || !raw.matches("[A-Za-z0-9_-]{43}"))
      throw ApiException.conflict("Liên kết không hợp lệ hoặc đã hết hạn");
    var found =
        db.createQuery("select p from PasswordReset p where p.tokenHash=:hash", PasswordReset.class)
            .setParameter("hash", RefreshTokenService.hash(raw))
            .getResultStream()
            .findFirst()
            .orElseThrow(ApiException::notFound);
    var u = db.find(User.class, found.getUser().getId(), LockModeType.PESSIMISTIC_WRITE);
    db.refresh(found, LockModeType.PESSIMISTIC_WRITE);
    if (found.getUsedAt() != null
        || found.getExpiresAt() == null
        || !found.getExpiresAt().isAfter(Instant.now())
        || !u.isEnabled()) throw ApiException.conflict("Liên kết không hợp lệ hoặc đã hết hạn");
    change(u, password);
    found.setUsedAt(Instant.now());
  }
}
