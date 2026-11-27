package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "inventory_check")
@Getter
@Setter
@NoArgsConstructor
public class InventoryCheck {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private Product product;

  @ManyToOne private ProductVariant variant;

  @ManyToOne(optional = false)
  private User actor;

  private int beforeQuantity;
  private int countedQuantity;
  private int productBefore;
  private int productAfter;
  private String reason;
  private Instant createdAt = Instant.now();
}
