package vn.motoshop.service;

import java.util.*;
import org.springframework.stereotype.Service;
import vn.motoshop.dto.ProductColor;
import vn.motoshop.mongo.ProductDetailsRepository;

@Service
public class ProductColorService {
  private final ProductDetailsRepository details;

  public ProductColorService(ProductDetailsRepository details) {
    this.details = details;
  }

  public List<ProductColor> colors(Long id) {
    return details
        .findByProductId(id)
        .map(d -> d.getColors() == null ? List.<ProductColor>of() : d.getColors())
        .orElse(List.of());
  }

  public ProductColor resolve(Long id, String code) {
    return resolve(colors(id), code);
  }

  public static ProductColor resolve(List<ProductColor> colors, String code) {
    if (colors.isEmpty()) {
      if (code != null) throw new IllegalArgumentException("Sản phẩm không có tùy chọn màu");
      return null;
    }
    // Old carts/clients had no code: use the first color, never silently replace an explicit stale
    // code.
    if (code == null) return colors.getFirst();
    return colors.stream()
        .filter(c -> c.code().equals(code))
        .findFirst()
        .orElseThrow(() -> new IllegalArgumentException("Mã màu không thuộc sản phẩm"));
  }

  public static void validate(List<ProductColor> colors) {
    if (colors == null) return;
    if (colors.size() > 100 || colors.stream().anyMatch(Objects::isNull))
      throw new IllegalArgumentException("Danh sách màu không hợp lệ");
    if (colors.stream().map(ProductColor::code).distinct().count() != colors.size())
      throw new IllegalArgumentException("Mã màu không được trùng trong một sản phẩm");
    try (var factory = jakarta.validation.Validation.buildDefaultValidatorFactory()) {
      var validator = factory.getValidator();
      if (colors.stream().anyMatch(c -> !validator.validate(c).isEmpty()))
        throw new IllegalArgumentException("Tên/mã/hex/URL của màu không hợp lệ");
    }
  }
}
