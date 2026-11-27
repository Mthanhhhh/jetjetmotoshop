package vn.motoshop.dto;

import java.time.Instant;
import vn.motoshop.document.Article;

public record AdminArticleDto(
    String id,
    String slug,
    String title,
    String type,
    String content,
    String status,
    Instant createdAt) {
  public static AdminArticleDto from(Article a) {
    return new AdminArticleDto(
        a.getId(),
        a.getSlug(),
        a.getTitle(),
        a.getType(),
        a.getContent(),
        a.getStatus(),
        a.getCreatedAt());
  }
}
