package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "appointment")
@Getter
@Setter
@NoArgsConstructor
public class Appointment {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private User customer;

  @ManyToOne(fetch = FetchType.LAZY)
  private Product product;

  @Column(columnDefinition = "text")
  private String customerName;

  @Column(columnDefinition = "text")
  private String phone;

  @Column(columnDefinition = "text")
  private String kind;

  @Column(columnDefinition = "text")
  private String status = "REQUESTED";

  private Instant startsAt;
  private Instant endsAt;

  @Column(columnDefinition = "text")
  private String note;

  @ManyToOne(fetch = FetchType.LAZY)
  private User handledBy;
}
