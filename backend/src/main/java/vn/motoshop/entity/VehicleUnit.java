package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "vehicle_unit")
@Getter
@Setter
@NoArgsConstructor
public class VehicleUnit {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private ProductVariant variant;

  @Column(unique = true, nullable = false)
  private String chassisNumber;

  @Column(unique = true, nullable = false)
  private String engineNumber;

  @ManyToOne private OrderItem orderItem;
  private String status = "AVAILABLE";
  private Instant receivedAt = Instant.now();
}
