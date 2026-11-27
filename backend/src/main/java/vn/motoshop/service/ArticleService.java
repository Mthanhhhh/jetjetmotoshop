package vn.motoshop.service;

import org.springframework.data.domain.*;
import org.springframework.stereotype.Service;
import vn.motoshop.dto.ArticleDto;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.exception.ApiException;
import vn.motoshop.mongo.ArticleRepository;

@Service
public class ArticleService {
  private final ArticleRepository articles;

  public ArticleService(ArticleRepository articles) {
    this.articles = articles;
  }

  public PageResponse<ArticleDto> list(int page, int size) {
    return PageResponse.of(
        articles
            .findByStatus(
                "ACTIVE",
                PageRequest.of(page, size, Sort.by("createdAt").descending().and(Sort.by("slug"))))
            .map(ArticleDto::from));
  }

  public PageResponse<ArticleDto> list(int page, int size, String kind) {
    if (kind == null) return list(page, size);
    if (!java.util.Set.of("news", "policies").contains(kind))
      throw new IllegalArgumentException("Nhóm bài viết không hợp lệ");
    var types =
        kind.equals("news") ? java.util.List.of("ARTICLE") : java.util.List.of("POLICY", "FAQ");
    return PageResponse.of(
        articles
            .findByStatusAndTypeIn(
                "ACTIVE",
                types,
                PageRequest.of(page, size, Sort.by("createdAt").descending().and(Sort.by("slug"))))
            .map(ArticleDto::from));
  }

  public ArticleDto get(String slug) {
    return ArticleDto.from(
        articles.findBySlugAndStatus(slug, "ACTIVE").orElseThrow(ApiException::notFound));
  }
}
