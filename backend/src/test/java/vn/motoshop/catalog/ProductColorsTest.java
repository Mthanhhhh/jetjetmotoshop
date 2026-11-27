package vn.motoshop.catalog;

import static org.assertj.core.api.Assertions.*;

import java.util.*;
import org.bson.Document;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.core.convert.*;
import org.springframework.data.mongodb.core.mapping.MongoMappingContext;
import vn.motoshop.config.ProductColorMongoConfig;
import vn.motoshop.document.ProductDetails;
import vn.motoshop.dto.ProductColor;
import vn.motoshop.service.ProductColorService;

class ProductColorsTest {
  static ProductColor color(String name, String code) {
    return new ProductColor(
        name, code, "#112233", "/art/colors/scooter-" + code + ".svg", List.of());
  }

  @Test
  void legacyStringsReadWithoutRewritingAndObjectsRoundTrip() throws Exception {
    var conversions =
        MongoCustomConversions.create(
            a -> a.registerConverter(new ProductColorMongoConfig.LegacyColorReader()));
    var context = new MongoMappingContext();
    context.setSimpleTypeHolder(conversions.getSimpleTypeHolder());
    context.afterPropertiesSet();
    var converter = new MappingMongoConverter(NoOpDbRefResolver.INSTANCE, context);
    converter.setCustomConversions(conversions);
    converter.afterPropertiesSet();
    var raw =
        new Document("_id", "product-1")
            .append("productId", 1L)
            .append("colors", List.of("Đen", "Đỏ"));
    var details = converter.read(ProductDetails.class, raw);
    assertThat(details.getColors()).extracting(ProductColor::code).containsExactly("black", "red");
    assertThat(raw.getList("colors", String.class)).containsExactly("Đen", "Đỏ");
    var written = new Document();
    converter.write(details, written);
    assertThat(written.getList("colors", Document.class).getFirst().getString("name"))
        .isEqualTo("Đen");
    assertThat(converter.read(ProductDetails.class, written).getColors())
        .isEqualTo(details.getColors());
  }

  @Test
  void bothJacksonImportAndHttpReadLegacyAndNewColors() throws Exception {
    String data = "[\"Đen\",{\"name\":\"Đỏ\",\"code\":\"red\",\"hex\":\"#bc303b\",\"gallery\":[]}]";
    var oldMapper = new com.fasterxml.jackson.databind.ObjectMapper();
    var httpMapper = tools.jackson.databind.json.JsonMapper.builder().build();
    assertThat(oldMapper.readValue(data, ProductColor[].class))
        .extracting(ProductColor::code)
        .containsExactly("black", "red");
    assertThat(httpMapper.readValue(data, ProductColor[].class))
        .extracting(ProductColor::code)
        .containsExactly("black", "red");
    assertThat(ProductColor.legacy("Xanh rêu nhạt").code())
        .isEqualTo(ProductColor.legacy("Xanh rêu nhạt").code());
  }

  @Test
  void selectionValidationAndLegacyDefaultAreExplicit() {
    var black = color("Đen", "black");
    var red = color("Đỏ", "red");
    assertThat(ProductColorService.resolve(List.of(black, red), "red")).isEqualTo(red);
    assertThat(ProductColorService.resolve(List.of(black, red), null)).isEqualTo(black);
    assertThat(ProductColorService.resolve(List.of(), null)).isNull();
    assertThatThrownBy(() -> ProductColorService.resolve(List.of(), "red"))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> ProductColorService.resolve(List.of(black), "red"))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> ProductColorService.validate(List.of(black, black)))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> ProductColorService.validate(List.of(color("Đỏ", "RED?"))))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
