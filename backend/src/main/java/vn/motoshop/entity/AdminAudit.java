package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "admin_audit")
@Getter
@Setter
@NoArgsConstructor
public class AdminAudit {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private User actor;

  @Column(columnDefinition = "text")
  private String action;

  @Column(columnDefinition = "text")
  private String resource;

  @Column(columnDefinition = "text")
  private String resourceId;

  @Column(columnDefinition = "text")
  private String summary;

  private Instant createdAt = Instant.now();
}
