package vn.motoshop.mongo;

import java.util.Optional;
import org.springframework.data.domain.*;
import org.springframework.data.mongodb.repository.MongoRepository;
import vn.motoshop.document.Article;

public interface ArticleRepository extends MongoRepository<Article, String> {
  Page<Article> findByStatusAndTypeIn(
      String status, java.util.List<String> types, Pageable pageable);

  Page<Article> findByStatus(String status, Pageable pageable);

  Optional<Article> findBySlug(String slug);

  Optional<Article> findBySlugAndStatus(String slug, String status);
}
