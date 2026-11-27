package vn.motoshop.recommendation;

import static org.assertj.core.api.Assertions.*;

import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import vn.motoshop.ai.config.VectorProperties;
import vn.motoshop.document.UserProfile;
import vn.motoshop.entity.Brand;
import vn.motoshop.entity.Category;
import vn.motoshop.entity.Product;
import vn.motoshop.entity.ProductStatus;
import vn.motoshop.entity.ProductType;

class RecommendationRankerTest {
  RecommendationRanker ranker = new RecommendationRanker(new VectorProperties());

  Product p(long id, long brand) {
    var p = new Product();
    p.setId(id);
    p.setStatus(ProductStatus.ACTIVE);
    p.setStockQuantity(2);
    p.setPrice(new BigDecimal("1000000"));
    p.setProductType(ProductType.ACCESSORY);
    var b = new Brand();
    b.setId(brand);
    p.setBrand(b);
    var c = new Category();
    c.setId(brand);
    p.setCategory(c);
    return p;
  }

  RecommendationRanker.Candidate c(Product p, double score) {
    return new RecommendationRanker.Candidate(p, score, 0, false, "demo");
  }

  @Test
  void profileChangesRankingAndNegativeScoresDoNotBecomePreference() {
    var a = p(1, 1);
    var b = p(2, 2);
    var profile = new UserProfile();
    profile.setBrandScores(Map.of("1", 4.0, "2", -2.0));
    profile.setCategoryScores(Map.of("1", 4.0));
    var ranked = ranker.rank(List.of(c(b, 0.8), c(a, 0.8)), profile, Set.of(), null, 10);
    assertThat(ranked.getFirst().candidate().product().getId()).isEqualTo(1L);
    assertThat(ranked.getFirst().score()).isGreaterThan(ranked.getLast().score());
  }

  @Test
  void filtersOutOfStockArchivedPurchasedBikeAndViewedProduct() {
    var zero = p(1, 1);
    zero.setStockQuantity(0);
    var archive = p(2, 1);
    archive.setStatus(ProductStatus.ARCHIVED);
    var bike = p(3, 2);
    bike.setProductType(ProductType.MOTORBIKE);
    var viewed = p(4, 2);
    var accessory = p(5, 3);
    assertThat(
            ranker.rank(
                List.of(c(zero, 1), c(archive, 1), c(bike, 1), c(viewed, 1), c(accessory, 0.5)),
                null,
                Set.of(3L, 5L),
                4L,
                10))
        .extracting(r -> r.candidate().product().getId())
        .containsExactly(5L);
  }

  @Test
  void atMostThreeSameBrandInARow() {
    var inputs = new ArrayList<RecommendationRanker.Candidate>();
    for (long i = 1; i <= 5; i++) inputs.add(c(p(i, 1), 1));
    inputs.add(c(p(6, 2), 0.1));
    var ranked = ranker.rank(inputs, null, Set.of(), null, 10);
    assertThat(ranked).hasSize(6);
    assertThat(ranked.get(3).candidate().product().getBrand().getId()).isEqualTo(2L);
  }
}
