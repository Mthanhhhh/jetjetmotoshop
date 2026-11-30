package vn.motoshop.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "business_expense")
@Getter
@Setter
@NoArgsConstructor
public class BusinessExpense {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private Order order;

  @Column(precision = 15, scale = 2)
  private BigDecimal amount;

  @Column(columnDefinition = "text")
  private String category;

  @Column(columnDefinition = "text")
  private String note;

  @ManyToOne(fetch = FetchType.LAZY)
  private User actor;

  private Instant createdAt = Instant.now();
}
