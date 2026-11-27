package vn.motoshop.document;

import java.time.Instant;
import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("articles")
@Getter
@Setter
@NoArgsConstructor
public class Article {
  @Id private String id;
  private String slug;
  private String title;
  private String type;
  private String content;
  private String status;
  private Instant createdAt;
}
