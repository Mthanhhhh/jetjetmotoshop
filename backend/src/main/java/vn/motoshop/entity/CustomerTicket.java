package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "customer_ticket")
@Getter
@Setter
@NoArgsConstructor
public class CustomerTicket {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private User customer;

  @ManyToOne(fetch = FetchType.LAZY)
  private Order order;

  @ManyToOne(fetch = FetchType.LAZY)
  private VehicleUnit vehicle;

  @Column(columnDefinition = "text")
  private String conversationId;

  @Column(columnDefinition = "text")
  private String subject;

  @Column(columnDefinition = "text")
  private String status = "OPEN";

  private Instant createdAt = Instant.now();
  private Instant updatedAt = Instant.now();

  @ManyToOne(fetch = FetchType.LAZY)
  private User handledBy;
}
