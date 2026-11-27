package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "stock_movement")
@Getter
@Setter
@NoArgsConstructor
public class StockMovement {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private Product product;

  @ManyToOne private ProductVariant variant;
  @ManyToOne private User actor;
  private int quantity;
  private String reason;
  private Long orderId;
  private Instant createdAt = Instant.now();
}
