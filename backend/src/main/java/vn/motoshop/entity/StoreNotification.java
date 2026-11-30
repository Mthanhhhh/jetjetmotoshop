package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "store_notification")
@Getter
@Setter
@NoArgsConstructor
public class StoreNotification {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private User recipient;

  @Column(columnDefinition = "text")
  private String title;

  @Column(columnDefinition = "text")
  private String content;

  @Column(columnDefinition = "text")
  private String link;

  private Instant createdAt = Instant.now();
  private Instant readAt;

  @Column(columnDefinition = "text")
  private String emailStatus = "NONE";

  private int attempts;
  private Instant nextAttemptAt;

  @Column(columnDefinition = "text")
  private String lastError;

  @Column(columnDefinition = "text")
  private String encryptedEmailBody;
}
