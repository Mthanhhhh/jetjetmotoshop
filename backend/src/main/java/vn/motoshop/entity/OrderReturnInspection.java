package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "order_return_inspection")
@Getter
@Setter
@NoArgsConstructor
public class OrderReturnInspection {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private OrderItem orderItem;

  @ManyToOne(optional = false)
  private User inspectedBy;

  private String decision;
  private String reason;
  private Instant inspectedAt = Instant.now();
}
