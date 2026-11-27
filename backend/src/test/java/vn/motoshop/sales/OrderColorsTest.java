package vn.motoshop.sales;

import static org.assertj.core.api.Assertions.*;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.motoshop.document.Cart;
import vn.motoshop.dto.OrderDto;
import vn.motoshop.entity.*;

class OrderColorsTest {
  @Test
  void orderKeepsPurchasedColorSizeAndPriceWhenCatalogChanges() {
    var user = new User();
    user.setId(7L);
    var product = new Product();
    product.setId(1L);
    product.setName("New catalog name");
    var variant = new ProductVariant();
    variant.setId(3L);
    variant.setColorName("New color");
    var order = new Order();
    order.setId(19L);
    order.setUser(user);
    var item = new OrderItem();
    item.setId(4L);
    item.setOrder(order);
    item.setProduct(product);
    item.setVariant(variant);
    item.setProductNameSnapshot("Helmet at purchase");
    item.setColorCode("black");
    item.setColorName("Black at purchase");
    item.setSizeSnapshot("L");
    item.setSkuSnapshot("HELMET-L");
    item.setQuantity(2);
    item.setUnitPrice(new BigDecimal("120"));
    var result = OrderDto.from(order, List.of(item)).items().getFirst();
    assertThat(result.productNameSnapshot()).isEqualTo("Helmet at purchase");
    assertThat(result.colorName()).isEqualTo("Black at purchase");
    assertThat(result.size()).isEqualTo("L");
    assertThat(result.subtotal()).isEqualByComparingTo("240");
  }

  @Test
  void twoSizesOfSameColorHaveDifferentCartKeys() {
    var first = new Cart.Key(1L, "black", 10L);
    var second = new Cart.Key(1L, "black", 11L);
    assertThat(first).isNotEqualTo(second);
    assertThat(first.compareTo(second)).isNegative();
  }
}
