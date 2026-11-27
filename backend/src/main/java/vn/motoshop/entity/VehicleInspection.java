package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "vehicle_inspection")
@Getter
@Setter
@NoArgsConstructor
public class VehicleInspection {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private VehicleUnit vehicleUnit;

  @ManyToOne(optional = false)
  private User inspectedBy;

  private String previousStatus;
  private String status;
  private String reason;
  private Instant inspectedAt = Instant.now();
}
