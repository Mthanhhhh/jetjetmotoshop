package vn.motoshop.dto;

import com.fasterxml.jackson.annotation.JsonCreator;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;

public record ProductColor(
    @NotBlank @Size(max = 80) String name,
    @NotBlank @Pattern(regexp = "[a-z0-9][a-z0-9_-]{0,39}") String code,
    @Pattern(regexp = "#[0-9a-fA-F]{6}") String hex,
    @Size(max = 1000) @Pattern(regexp = "^(https?://|/).*") String image,
    @Size(max = 20)
        List<@NotBlank @Size(max = 1000) @Pattern(regexp = "^(https?://|/).*") String> gallery) {
  public ProductColor {
    gallery = gallery == null ? List.of() : List.copyOf(gallery);
  }

  /** Stable across reads/reordering; does not rewrite legacy Mongo documents. */
  public static ProductColor legacy(String name) {
    String slug =
        Normalizer.normalize(
                name.strip().toLowerCase(Locale.ROOT).replace('đ', 'd'), Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .replaceAll("[^a-z0-9]+", "-")
            .replaceAll("^-|-$", "");
    var common = Map.of("den", "black", "do", "red", "trang", "white", "xanh-duong", "blue");
    String code = common.get(slug);
    if (code == null) {
      String hash =
          UUID.nameUUIDFromBytes(name.getBytes(StandardCharsets.UTF_8)).toString().substring(0, 8);
      code =
          (slug.isEmpty() ? "color" : slug.substring(0, Math.min(25, slug.length()))) + "-" + hash;
    }
    String hex =
        Map.of("black", "#242831", "red", "#bc303b", "white", "#eeeeee", "blue", "#2469ac")
            .get(code);
    return new ProductColor(name, code, hex, null, List.of());
  }

  @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
  public static ProductColor fromJson(Object value) {
    if (value instanceof String name) return legacy(name);
    if (!(value instanceof Map<?, ?> map))
      throw new IllegalArgumentException("Màu phải là object hoặc tên màu cũ");
    Object rawGallery = map.get("gallery");
    if (rawGallery != null
        && (!(rawGallery instanceof List<?> list)
            || list.stream().anyMatch(v -> !(v instanceof String))))
      throw new IllegalArgumentException("gallery màu phải là danh sách URL");
    return new ProductColor(
        text(map, "name"),
        text(map, "code"),
        text(map, "hex"),
        text(map, "image"),
        rawGallery == null
            ? List.of()
            : ((List<?>) rawGallery).stream().map(String.class::cast).toList());
  }

  private static String text(Map<?, ?> map, String key) {
    Object value = map.get(key);
    if (value != null && !(value instanceof String))
      throw new IllegalArgumentException("Trường màu phải là chuỗi: " + key);
    return (String) value;
  }
}
