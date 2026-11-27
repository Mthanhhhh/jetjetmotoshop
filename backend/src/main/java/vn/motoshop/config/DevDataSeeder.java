package vn.motoshop.config;

import java.time.Instant;
import java.util.*;
import org.springframework.boot.*;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.*;
import org.springframework.stereotype.Component;
import vn.motoshop.document.Article;
import vn.motoshop.document.ProductDetails;
import vn.motoshop.entity.Product;
import vn.motoshop.entity.ProductType;
import vn.motoshop.mongo.ArticleRepository;
import vn.motoshop.mongo.ProductDetailsRepository;
import vn.motoshop.repository.ProductRepository;

@Component
@Profile("dev")
public class DevDataSeeder implements ApplicationRunner {
  private final ProductRepository products;
  private final ProductDetailsRepository details;
  private final ArticleRepository articles;

  public DevDataSeeder(
      ProductRepository products, ProductDetailsRepository details, ArticleRepository articles) {
    this.products = products;
    this.details = details;
    this.articles = articles;
  }

  public void run(ApplicationArguments args) {
    if (details.count() == 0) {
      int page = 0;
      Page<Product> batch;
      do {
        batch = products.findAll(PageRequest.of(page++, 100, Sort.by("id")));
        var docs =
            batch.stream()
                .filter(p -> p.getSku().startsWith("DEMO-"))
                .map(
                    p -> {
                      var d = new ProductDetails();
                      d.setId("product-" + p.getId());
                      d.setProductId(p.getId());
                      d.setDescription(
                          "Sản phẩm minh họa hư cấu cho học tập; không phải giá hoặc thông số chính"
                              + " thức của hãng.");
                      if (p.getProductType() == ProductType.MOTORBIKE) {
                        d.setSpecs(
                            p.getCategory().getId() == 4
                                ? Map.of(
                                    "motorPowerW",
                                    "1500",
                                    "battery",
                                    "Minh họa",
                                    "fuelType",
                                    "Điện")
                                : Map.of(
                                    "engineCc",
                                    "110",
                                    "transmission",
                                    "Tự động (demo)",
                                    "weightKg",
                                    "100",
                                    "fuelType",
                                    "Xăng"));
                      } else {
                        d.setSpecs(
                            p.getCategory().getId() == 5
                                ? Map.of(
                                    "size",
                                    "L",
                                    "material",
                                    "ABS (demo)",
                                    "certification",
                                    "Minh họa")
                                : p.getCategory().getId() == 10
                                    ? Map.of("viscosity", "10W-40", "volume", "1 lít (demo)")
                                    : Map.of(
                                        "material",
                                        "Vật liệu minh họa",
                                        "warranty",
                                        "6 tháng (demo)"));
                        d.setCompatibleModels(List.of((p.getId() - 21) % 20 + 1));
                      }
                      if (p.getProductType() == ProductType.MOTORBIKE) {
                        d.setDescription(
                            "Xe minh họa phục vụ đi học, đi làm hằng ngày; chi phí vận hành thấp,"
                                + " gọn nhẹ, phù hợp sinh viên. Dữ liệu hư cấu, không phải thông số"
                                + " hãng.");
                        d.setFeatures(
                            List.of(
                                "Tiết kiệm nhiên liệu trong tình huống demo",
                                "Dễ di chuyển trong phố"));
                      } else if (p.getCategory().getId() == 5) {
                        d.setDescription(
                            "Trang bị bảo vệ đầu cho người đi xe, kính chắn hạn chế nước bắn, giữ"
                                + " tầm nhìn khi thời tiết ẩm ướt. Mô tả minh họa hư cấu.");
                      }
                      String art =
                          p.getProductType() == ProductType.MOTORBIKE
                              ? "scooter"
                              : p.getCategory().getId() == 5 ? "helmet" : "accessory";
                      d.setColors(
                          List.of(
                              new vn.motoshop.dto.ProductColor(
                                  "Đen",
                                  "black",
                                  "#242831",
                                  "/art/colors/" + art + "-black.svg",
                                  List.of("/art/colors/" + art + "-black-detail.svg")),
                              new vn.motoshop.dto.ProductColor(
                                  "Đỏ",
                                  "red",
                                  "#bc303b",
                                  "/art/colors/" + art + "-red.svg",
                                  List.of("/art/colors/" + art + "-red-detail.svg"))));
                      if (d.getFeatures().isEmpty())
                        d.setFeatures(List.of("Dữ liệu demo phục vụ môn học"));
                      d.setTags(List.of("demo"));
                      return d;
                    })
                .toList();
        details.saveAll(docs);
      } while (batch.hasNext());
    }
    if (articles.count() == 0) {
      var titles =
          List.of(
              "Giới thiệu MotoShop",
              "Chính sách bảo hành",
              "Chính sách đổi trả",
              "Hướng dẫn trả góp",
              "Giờ mở cửa",
              "Hướng dẫn chọn xe",
              "Chọn mũ bảo hiểm",
              "Bảo dưỡng xe máy",
              "Chính sách giao hàng",
              "Đặt cọc xe máy",
              "Câu hỏi thường gặp",
              "Liên hệ cửa hàng");
      for (int i = 0; i < titles.size(); i++) {
        var a = new Article();
        a.setId("demo-article-" + i);
        a.setSlug("bai-viet-demo-" + (i + 1));
        a.setTitle(titles.get(i));
        a.setType(i == 10 ? "FAQ" : i >= 1 && i <= 4 ? "POLICY" : "ARTICLE");
        a.setStatus("ACTIVE");
        a.setCreatedAt(Instant.now());
        a.setContent(
            titles.get(i)
                + " — Nội dung minh họa hư cấu cho học tập. Vui lòng liên hệ cửa hàng để xác nhận"
                + " chính sách thực tế.");
        articles.save(a);
      }
    }
  }
}
