package vn.motoshop.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.*;

@Entity
@Table(name = "purchase_receipt_line")
@Getter
@Setter
@NoArgsConstructor
public class PurchaseReceiptLine {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private PurchaseReceipt receipt;

  @ManyToOne(fetch = FetchType.LAZY)
  private ProductVariant variant;

  private int quantity;

  @Column(precision = 15, scale = 2)
  private BigDecimal unitCost;

  @Column(columnDefinition = "text")
  private String vehicleSerialsJson;
}
