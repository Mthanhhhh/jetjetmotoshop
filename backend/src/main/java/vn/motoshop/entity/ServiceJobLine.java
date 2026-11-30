package vn.motoshop.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.*;

@Entity
@Table(name = "service_job_line")
@Getter
@Setter
@NoArgsConstructor
public class ServiceJobLine {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private ServiceJob job;

  @ManyToOne(fetch = FetchType.LAZY)
  private ProductVariant variant;

  @Column(columnDefinition = "text")
  private String description;

  private int quantity;

  @Column(precision = 15, scale = 2)
  private BigDecimal unitPrice;

  @Column(precision = 15, scale = 2)
  private BigDecimal unitCost;
}
