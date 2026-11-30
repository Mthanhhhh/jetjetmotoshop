package vn.motoshop.service;

import jakarta.persistence.EntityManager;
import jakarta.servlet.http.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.ai.chat.ChatOwnership;
import vn.motoshop.entity.User;
import vn.motoshop.exception.ApiException;
import vn.motoshop.security.CurrentUser;

@Service
public class ChatHandoffService {
  private final ChatOwnership ownership;
  private final CurrentUser current;
  private final JdbcTemplate db;
  private final EntityManager entities;
  private final NotificationService notifications;

  public ChatHandoffService(
      ChatOwnership ownership,
      CurrentUser current,
      JdbcTemplate db,
      EntityManager entities,
      NotificationService notifications) {
    this.ownership = ownership;
    this.current = current;
    this.db = db;
    this.entities = entities;
    this.notifications = notifications;
  }

  @Transactional
  public Long handoff(
      UUID conversationId,
      UUID anonymousId,
      String name,
      String phone,
      HttpServletRequest request,
      HttpServletResponse response) {
    if (conversationId == null
        || name == null
        || name.isBlank()
        || name.length() > 150
        || phone == null
        || !phone.matches("[+0-9 .()-]{8,20}"))
      throw ApiException.conflict("Cần họ tên và số điện thoại để cửa hàng liên hệ");
    String owner = ownership.owner(anonymousId, request, response, false);
    var conversation = ownership.history(owner, conversationId, 0, 1).getFirst();
    db.queryForObject(
        "select pg_advisory_xact_lock(?)",
        Object.class,
        conversationId.getMostSignificantBits() ^ conversationId.getLeastSignificantBits());
    var found =
        db.queryForList(
            "select id from customer_ticket where conversation_id=? and status"
                + " in('OPEN','IN_PROGRESS') order by id desc limit 1",
            conversationId.toString());
    if (!found.isEmpty()) return ((Number) found.getFirst().get("id")).longValue();
    Long id =
        db.queryForObject(
            "insert into"
                + " customer_ticket(customer_id,conversation_id,contact_name,contact_phone,subject,status,created_at,updated_at)"
                + " values(?,?,?,?,?,'OPEN',now(),now()) returning id",
            Long.class,
            current.optionalId(),
            conversationId.toString(),
            name,
            phone,
            "Tiếp nhận tư vấn từ AI");
    String transcript =
        conversation.getMessages().stream()
            .filter(
                m ->
                    m.type().equals("USER")
                        || m.type().equals("ASSISTANT")
                            && (m.calls() == null || m.calls().isEmpty()))
            .map(
                m ->
                    (m.type().equals("USER") ? "Khách: " : "Tư vấn: ")
                        + Objects.toString(m.text(), ""))
            .reduce("", (a, b) -> a + "\n" + b);
    if (transcript.length() > 24000) transcript = transcript.substring(transcript.length() - 24000);
    db.update(
        "insert into ticket_message(ticket_id,content,created_at) values(?,?,now())",
        id,
        "Nội dung khách đồng ý chuyển cho quản lý:\n" + transcript);
    for (User admin :
        entities
            .createQuery(
                "select u from User u where u.role='ROLE_ADMIN' and u.enabled=true", User.class)
            .getResultList())
      notifications.send(
          admin,
          "Tư vấn cần tiếp nhận #" + id,
          name + " · " + phone,
          "/admin/commerce?tab=tickets");
    return id;
  }
}
