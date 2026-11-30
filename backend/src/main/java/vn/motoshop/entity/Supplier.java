package vn.motoshop.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "supplier")
@Getter
@Setter
@NoArgsConstructor
public class Supplier {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Version private Long version;

  @Column(columnDefinition = "text")
  private String name;

  @Column(columnDefinition = "text")
  private String phone;

  @Column(columnDefinition = "text")
  private String email;

  @Column(columnDefinition = "text")
  private String address;

  private boolean active = true;
}
