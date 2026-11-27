package vn.motoshop.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "payment")
@Getter
@Setter
@NoArgsConstructor
public class Payment {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(optional = false)
  private Order order;

  @ManyToOne(optional = false)
  private User collectedBy;

  @Column(precision = 15, scale = 2)
  private BigDecimal amount;

  private String method = "CASH";

  @Column(unique = true, nullable = false)
  private String receiptKey;

  private Instant collectedAt = Instant.now();
}
