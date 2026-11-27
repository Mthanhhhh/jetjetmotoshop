package vn.motoshop.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "cash_adjustment")
@Getter
@Setter
@NoArgsConstructor
public class CashAdjustment {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne private Payment payment;
  @ManyToOne private Refund refund;
  @ManyToOne private Payment replacementPayment;
  @ManyToOne private Refund replacementRefund;

  @ManyToOne(optional = false)
  private Order order;

  @ManyToOne(optional = false)
  private User actor;

  private String reason;

  @Column(unique = true, nullable = false)
  private String requestKey;

  @Column(precision = 15, scale = 2)
  private BigDecimal replacementAmount;

  private Instant createdAt = Instant.now();
}
