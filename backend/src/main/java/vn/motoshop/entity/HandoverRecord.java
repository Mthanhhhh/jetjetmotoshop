package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "handover_record")
@Getter
@Setter
@NoArgsConstructor
public class HandoverRecord {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private Order order;

  @ManyToOne(fetch = FetchType.LAZY)
  private User actor;

  @Column(columnDefinition = "text")
  private String receiverName;

  @Column(columnDefinition = "text")
  private String receiverPhone;

  @Column(columnDefinition = "text")
  private String checklistJson;

  @Column(columnDefinition = "text")
  private String documents;

  @Column(columnDefinition = "text")
  private String accessories;

  @Column(columnDefinition = "text")
  private String note;

  private boolean accepted;
  private Instant createdAt = Instant.now();
}
