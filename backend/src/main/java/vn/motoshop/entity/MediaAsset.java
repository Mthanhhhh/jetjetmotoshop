package vn.motoshop.entity;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.*;

@Entity
@Table(name = "media_asset")
@Getter
@Setter
@NoArgsConstructor
public class MediaAsset {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(nullable = false, length = 100)
  private String cloudName;

  @Column(nullable = false)
  private String publicId;

  @Column(nullable = false, length = 1000)
  private String secureUrl;

  @Column(length = 1000)
  private String legacyPath;

  @Column(nullable = false, length = 64)
  private String checksum;

  @Column(nullable = false, length = 30)
  private String purpose;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private User uploadedBy;

  private long bytes;
  private int width;
  private int height;

  @Column(nullable = false, length = 20)
  private String format;

  private Instant createdAt;
}
