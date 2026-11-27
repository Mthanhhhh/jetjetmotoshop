package vn.motoshop.service;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import vn.motoshop.document.Article;
import vn.motoshop.dto.*;
import vn.motoshop.exception.ApiException;
import vn.motoshop.mongo.ArticleRepository;

@Service
@PreAuthorize("hasRole('ADMIN')")
public class AdminArticleService {
  private final ArticleRepository articles;

  public AdminArticleService(ArticleRepository articles) {
    this.articles = articles;
  }

  public PageResponse<AdminArticleDto> list(int page, int size) {
    return PageResponse.of(
        articles
            .findAll(
                PageRequest.of(page, size, Sort.by("createdAt").descending().and(Sort.by("id"))))
            .map(AdminArticleDto::from));
  }

  public AdminArticleDto get(String id) {
    return AdminArticleDto.from(articles.findById(id).orElseThrow(ApiException::notFound));
  }

  public AdminArticleDto save(String id, ArticleRequest r) {
    var a = id == null ? new Article() : articles.findById(id).orElseThrow(ApiException::notFound);
    var existing = articles.findBySlug(r.slug());
    if (existing.isPresent() && !existing.get().getId().equals(a.getId()))
      throw ApiException.conflict("Slug bài viết đã được sử dụng");
    if (id == null) {
      a.setId(UUID.randomUUID().toString());
      a.setCreatedAt(Instant.now());
    }
    a.setSlug(r.slug());
    a.setTitle(r.title().trim());
    a.setType(r.type());
    a.setContent(r.content());
    a.setStatus(r.status());
    return AdminArticleDto.from(articles.save(a));
  }

  public void archive(String id) {
    var a = articles.findById(id).orElseThrow(ApiException::notFound);
    a.setStatus("ARCHIVED");
    articles.save(a);
  }
}
