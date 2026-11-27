package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "fulfillment_event")
@Getter
@Setter
@NoArgsConstructor
public class FulfillmentEvent {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private Order order;

  @ManyToOne(optional = false)
  private User actor;

  private String type;
  private String reason;
  private Instant createdAt = Instant.now();
}
