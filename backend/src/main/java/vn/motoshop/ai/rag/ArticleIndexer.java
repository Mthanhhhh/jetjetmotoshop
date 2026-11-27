package vn.motoshop.ai.rag;

import java.util.*;
import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import vn.motoshop.document.Article;

@Service
public class ArticleIndexer {
  private final ObjectProvider<VectorStore> store;

  public ArticleIndexer(ObjectProvider<VectorStore> store) {
    this.store = store;
  }

  public void index(Article article) {
    var vector = store.getIfAvailable();
    if (vector == null) return;
    var b = new FilterExpressionBuilder();
    var filter = b.eq("sourceId", article.getId()).build();
    if (!"ACTIVE".equals(article.getStatus())) {
      vector.delete(filter);
      return;
    }
    if (!Set.of("ARTICLE", "FAQ", "POLICY").contains(article.getType())) return;
    var chunks =
        TokenTextSplitter.builder()
            .build()
            .apply(List.of(new Document(article.getTitle() + "\n" + article.getContent())));
    var docs = new ArrayList<Document>();
    for (int i = 0; i < chunks.size(); i++)
      docs.add(
          Document.builder()
              .id(DocumentIds.of("article-" + article.getId() + "-" + i))
              .text(chunks.get(i).getText())
              .metadata(
                  Map.of(
                      "type",
                      article.getType(),
                      "sourceId",
                      article.getId(),
                      "slug",
                      article.getSlug(),
                      "title",
                      article.getTitle(),
                      "status",
                      "ACTIVE",
                      "chunk",
                      i))
              .build());
    // Embed trước khi gỡ chunk cũ để lỗi provider không xóa nội dung đang có.
    vector.add(docs);
    if (docs.isEmpty()) vector.delete(filter);
    else {
      b = new FilterExpressionBuilder();
      vector.delete(b.and(b.eq("sourceId", article.getId()), b.gte("chunk", docs.size())).build());
    }
  }
}
