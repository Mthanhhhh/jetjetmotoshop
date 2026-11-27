package vn.motoshop.dto;

import java.time.Instant;
import vn.motoshop.document.Article;

public record ArticleDto(
    String slug, String title, String type, String content, Instant createdAt) {
  public static ArticleDto from(Article a) {
    return new ArticleDto(a.getSlug(), a.getTitle(), a.getType(), a.getContent(), a.getCreatedAt());
  }
}
