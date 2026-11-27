package vn.motoshop.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import vn.motoshop.document.ProductDetails;
import vn.motoshop.entity.Product;
import vn.motoshop.entity.ProductStatus;
import vn.motoshop.entity.ProductType;

public record ProductDto(
    Long id,
    String sku,
    String name,
    String slug,
    ProductType type,
    ReferenceDto brand,
    ReferenceDto category,
    BigDecimal price,
    int stockQuantity,
    ProductStatus status,
    String thumbnailUrl,
    Long version,
    Instant createdAt,
    Instant updatedAt,
    boolean detailsAvailable,
    String description,
    Map<String, String> specs,
    List<String> features,
    List<String> gallery,
    List<ProductColor> colors,
    List<Long> compatibleModels,
    List<String> tags,
    String seoTitle,
    String seoDescription,
    long reviewCount,
    double avgRating,
    ProductDetails.CatalogSource source,
    Map<String, String> specLabels,
    ProductDetails.MediaSource imageSource) {
  public record ReferenceDto(Long id, String name, String slug) {}

  private static List<ProductColor> catalogColors(Product p, ProductDetails d) {
    var variants = p.getVariants();
    if (variants == null || variants.isEmpty())
      return d == null || d.getColors() == null ? List.of() : d.getColors();
    var result = new LinkedHashMap<String, ProductColor>();
    var repeatedNames =
        variants.stream()
            .filter(v -> v.isActive() && v.getColorCode() != null)
            .collect(
                java.util.stream.Collectors.groupingBy(
                    v -> v.getColorName() == null ? v.getColorCode() : v.getColorName(),
                    java.util.stream.Collectors.counting()));
    for (var variant : variants) {
      if (!variant.isActive() || variant.getColorCode() == null) continue;
      var media =
          d == null || d.getColors() == null
              ? null
              : d.getColors().stream()
                  .filter(c -> variant.getColorCode().equals(c.code()))
                  .findFirst()
                  .orElse(null);
      result.putIfAbsent(
          variant.getColorCode(),
          new ProductColor(
              repeatedNames.getOrDefault(variant.getColorName(), 0L) > 1
                      && variant.getName() != null
                  ? variant.getName().substring(0, Math.min(80, variant.getName().length()))
                  : variant.getColorName() == null
                      ? variant.getColorCode()
                      : variant.getColorName(),
              variant.getColorCode(),
              media == null ? null : media.hex(),
              media == null ? null : media.image(),
              media == null ? List.of() : media.gallery()));
    }
    return List.copyOf(result.values());
  }

  public static ProductDto from(Product p, ProductDetails d) {
    return new ProductDto(
        p.getId(),
        p.getSku(),
        p.getName(),
        p.getSlug(),
        p.getProductType(),
        new ReferenceDto(p.getBrand().getId(), p.getBrand().getName(), p.getBrand().getSlug()),
        new ReferenceDto(
            p.getCategory().getId(), p.getCategory().getName(), p.getCategory().getSlug()),
        p.getPrice(),
        p.getStockQuantity(),
        p.getStatus(),
        p.getThumbnailUrl(),
        p.getVersion(),
        p.getCreatedAt(),
        p.getUpdatedAt(),
        d != null,
        d == null ? null : d.getDescription(),
        d == null ? Map.of() : d.getSpecs(),
        d == null ? List.of() : d.getFeatures(),
        d == null ? List.of() : d.getGallery(),
        catalogColors(p, d).stream()
            .map(
                c -> {
                  if (p.getSku().startsWith("DEMO-")
                      && c.image() == null
                      && Set.of("black", "red", "white", "blue").contains(c.code())) {
                    String art =
                        p.getProductType() == ProductType.MOTORBIKE
                            ? "scooter"
                            : p.getName().toLowerCase(Locale.ROOT).contains("mũ")
                                ? "helmet"
                                : "accessory";
                    String path = "/art/colors/" + art + "-" + c.code();
                    return new ProductColor(
                        c.name(), c.code(), c.hex(), path + ".svg", List.of(path + "-detail.svg"));
                  }
                  return c;
                })
            .toList(),
        d == null ? List.of() : d.getCompatibleModels(),
        d == null ? List.of() : d.getTags(),
        d == null ? null : d.getSeoTitle(),
        d == null ? null : d.getSeoDescription(),
        d == null ? 0 : d.getReviewCount(),
        d == null ? 0 : d.getAvgRating(),
        d == null ? null : d.getSource(),
        d == null || d.getSpecLabels() == null ? Map.of() : d.getSpecLabels(),
        d == null ? null : d.getImageSource());
  }
}
