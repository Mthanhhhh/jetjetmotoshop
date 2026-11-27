package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "warranty_history")
@Getter
@Setter
@NoArgsConstructor
public class WarrantyHistory {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private WarrantyClaim claim;

  @ManyToOne(optional = false)
  private User actor;

  private String previousStatus;
  private String status;
  private String note;
  private Instant createdAt = Instant.now();
}
