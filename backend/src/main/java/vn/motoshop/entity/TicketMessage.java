package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "ticket_message")
@Getter
@Setter
@NoArgsConstructor
public class TicketMessage {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @ManyToOne(fetch = FetchType.LAZY)
  private CustomerTicket ticket;

  @ManyToOne(fetch = FetchType.LAZY)
  private User author;

  @Column(columnDefinition = "text")
  private String content;

  private Instant createdAt = Instant.now();
}
