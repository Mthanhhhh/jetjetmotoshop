package vn.motoshop.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "service_job")
@Getter
@Setter
@NoArgsConstructor
public class ServiceJob {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private User customer;

  @ManyToOne(fetch = FetchType.LAZY)
  private VehicleUnit vehicle;

  @Column(columnDefinition = "text")
  private String kind;

  @Column(columnDefinition = "text")
  private String status = "REQUESTED";

  private int odometer;

  @Column(columnDefinition = "text")
  private String issue;

  @Column(columnDefinition = "text")
  private String resolution;

  @Column(precision = 15, scale = 2)
  private BigDecimal laborFee = BigDecimal.ZERO;

  @Column(precision = 15, scale = 2)
  private BigDecimal amountReceived = BigDecimal.ZERO;

  private Instant scheduledAt;
  private Instant createdAt = Instant.now();
  private Instant completedAt;
  private Instant nextDueAt;

  @ManyToOne(fetch = FetchType.LAZY)
  private User handledBy;
}
