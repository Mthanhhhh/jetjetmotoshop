package vn.motoshop.service;

import java.math.*;
import java.util.List;
import vn.motoshop.entity.Promotion;

/** Một quy tắc giá dùng chung cho checkout và báo giá trong chat. */
public final class PromotionPricing {
  private PromotionPricing() {}

  public record Offer(BigDecimal discount, Promotion bestDiscount, Promotion gift) {}

  public static Offer select(BigDecimal price, List<Promotion> promotions) {
    BigDecimal discount = BigDecimal.ZERO;
    Promotion best = null, gift = null;
    for (var p : promotions) {
      if ("GIFT".equals(p.getType())) {
        if (gift == null) gift = p;
        continue;
      }
      var value =
          "PERCENTAGE".equals(p.getType())
              ? price
                  .multiply(p.getDiscountValue())
                  .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP)
              : p.getDiscountValue();
      if (value.compareTo(discount) > 0) {
        discount = value;
        best = p;
      }
    }
    return new Offer(discount.min(price), best, gift);
  }
}
