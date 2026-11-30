package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "purchase_receipt")
@Getter
@Setter
@NoArgsConstructor
public class PurchaseReceipt {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private Supplier supplier;

  @Column(columnDefinition = "text")
  private String reference;

  @Column(columnDefinition = "text")
  private String status = "DRAFT";

  @Column(columnDefinition = "text")
  private String note;

  @ManyToOne(fetch = FetchType.LAZY)
  private User actor;

  private Instant createdAt = Instant.now();
  private Instant receivedAt;
}
