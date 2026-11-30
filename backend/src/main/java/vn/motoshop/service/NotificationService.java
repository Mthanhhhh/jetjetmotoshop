package vn.motoshop.service;

import jakarta.persistence.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.entity.*;
import vn.motoshop.exception.ApiException;

@Service
public class NotificationService {
  private final EntityManager db;
  private final ObjectProvider<JavaMailSender> mail;
  private final byte[] key;
  private final String sender;

  public NotificationService(
      EntityManager db,
      ObjectProvider<JavaMailSender> mail,
      @Value("${app.security.jwt-secret}") String secret,
      @Value("${app.mail.from:noreply@localhost}") String sender)
      throws Exception {
    this.db = db;
    this.mail = mail;
    this.sender = sender;
    this.key = MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
  }

  @Transactional
  public Long send(User user, String title, String content, String link) {
    return sendPrivate(user, title, content, link, content + (link == null ? "" : "\n" + link));
  }

  @Transactional
  public Long sendPrivate(User user, String title, String content, String link, String emailBody) {
    var n = new StoreNotification();
    n.setRecipient(user);
    n.setTitle(title);
    n.setContent(content);
    n.setLink(link);
    n.setEmailStatus(
        user.getEmail() == null || user.getEmail().isBlank()
            ? "NONE"
            : mail.getIfAvailable() == null ? "UNCONFIGURED" : "PENDING");
    n.setEncryptedEmailBody(encrypt(emailBody));
    n.setNextAttemptAt(Instant.now());
    db.persist(n);
    return n.getId();
  }

  private String encrypt(String text) {
    try {
      byte[] iv = new byte[12];
      new SecureRandom().nextBytes(iv);
      var c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
      return Base64.getEncoder().encodeToString(iv)
          + ":"
          + Base64.getEncoder().encodeToString(c.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      throw new IllegalStateException("Không mã hóa được thư", e);
    }
  }

  private String decrypt(String text) throws Exception {
    var p = text.split(":", 2);
    var c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(
        Cipher.DECRYPT_MODE,
        new SecretKeySpec(key, "AES"),
        new GCMParameterSpec(128, Base64.getDecoder().decode(p[0])));
    return new String(c.doFinal(Base64.getDecoder().decode(p[1])), StandardCharsets.UTF_8);
  }

  @Scheduled(fixedDelayString = "${app.mail.poll-ms:10000}")
  @Transactional
  public void deliver() {
    var transport = mail.getIfAvailable();
    if (transport == null) return;
    var rows =
        db.createNativeQuery(
                "select * from store_notification where email_status in"
                    + " ('PENDING','RETRY','UNCONFIGURED') and next_attempt_at<=now() order by id"
                    + " limit 20 for update skip locked",
                StoreNotification.class)
            .getResultList();
    for (Object value : rows) {
      var n = (StoreNotification) value;
      try {
        var m = new SimpleMailMessage();
        m.setFrom(sender);
        m.setTo(n.getRecipient().getEmail());
        m.setSubject(n.getTitle());
        m.setText(decrypt(n.getEncryptedEmailBody()));
        transport.send(m);
        n.setEmailStatus("SENT");
        n.setEncryptedEmailBody(null);
        n.setLastError(null);
      } catch (Exception ex) {
        n.setAttempts(n.getAttempts() + 1);
        n.setEmailStatus(n.getAttempts() >= 8 ? "FAILED" : "RETRY");
        n.setLastError(ex.getClass().getSimpleName());
        n.setNextAttemptAt(
            Instant.now().plusSeconds(Math.min(3600, 30L * (1L << Math.min(n.getAttempts(), 7)))));
      }
    }
  }

  @Transactional
  public void retry(Long id) {
    var n = db.find(StoreNotification.class, id, LockModeType.PESSIMISTIC_WRITE);
    if (n == null) throw ApiException.notFound();
    if (n.getEncryptedEmailBody() == null)
      throw ApiException.conflict("Thư đã gửi hoặc không còn nội dung");
    n.setEmailStatus("PENDING");
    n.setAttempts(0);
    n.setNextAttemptAt(Instant.now());
  }
}
