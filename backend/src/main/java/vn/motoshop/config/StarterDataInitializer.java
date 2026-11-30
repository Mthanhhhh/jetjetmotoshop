package vn.motoshop.config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.*;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.bson.Document;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import vn.motoshop.document.ProductDetails;
import vn.motoshop.dto.*;
import vn.motoshop.entity.*;
import vn.motoshop.mongo.ProductDetailsRepository;
import vn.motoshop.repository.*;
import vn.motoshop.security.ShopPrincipal;
import vn.motoshop.service.*;

/** Opt-in fixture installer for an empty database, using the same services as the application. */
@Component
@org.springframework.context.annotation.Profile("starter")
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.starter.enabled", havingValue = "true")
public class StarterDataInitializer implements ApplicationRunner {
  private final ProductRepository products;
  private final UserRepository users;
  private final BrandRepository brands;
  private final CategoryRepository categories;
  private final ProductDetailsRepository details;
  private final ProductFacade catalog;
  private final StoreBusinessService store;
  private final MongoTemplate mongo;
  private final JdbcTemplate sql;
  private final PasswordEncoder passwords;

  @Autowired
  @Qualifier("importObjectMapper")
  private ObjectMapper json;

  @Value("${app.project-root:..}")
  private String projectRoot;

  @Value("${app.starter.admin-password:}")
  private String adminPassword;

  @Value("${app.starter.customer-password:}")
  private String customerPassword;

  @Override
  public void run(ApplicationArguments args) throws Exception {
    Path root = Path.of(projectRoot).toAbsolutePath().normalize();
    Path file = root.resolve("data/starter/catalog.json");
    String hash = MediaService.hash(Files.readAllBytes(file));
    var states = mongo.getCollection("setup_state");
    var marker = states.find(new Document("_id", "starter-catalog-v1")).first();
    if (marker != null && !hash.equals(marker.getString("checksum")))
      throw new IllegalStateException(
          "Starter catalog changed; use the import workflow or a new database");
    if (marker != null && "DONE".equals(marker.getString("status"))) {
      report(root);
      return;
    }
    if (marker == null) {
      if (products.count() != 0 || users.count() != 0)
        throw new IllegalStateException(
            "Starter setup only accepts empty databases; existing data was preserved");
      if (adminPassword.length() < 12 || customerPassword.length() < 12)
        throw new IllegalStateException(
            "Setup must generate separate passwords of at least 12 characters");
      states.insertOne(
          new Document("_id", "starter-catalog-v1")
              .append("status", "RUNNING")
              .append("checksum", hash));
    }
    if (sql.queryForObject("select count(*) from orders", Long.class) != 0)
      throw new IllegalStateException(
          "Orders exist in an unfinished setup; refusing to reset stock");
    var admin = account("seller", "ROLE_ADMIN", "Quản lý chạy thử", adminPassword);
    account("customer", "ROLE_CUSTOMER", "Khách chạy thử", customerPassword);
    var previous = SecurityContextHolder.getContext();
    var context = SecurityContextHolder.createEmptyContext();
    var principal = new ShopPrincipal(admin);
    context.setAuthentication(
        new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    SecurityContextHolder.setContext(context);
    try {
      List<JsonNode> source = json.readValue(file.toFile(), new TypeReference<>() {});
      var bySku = new LinkedHashMap<String, Long>();
      var variantIds = new HashMap<String, Long>();
      for (var p : source) {
        String sku = p.path("sku").asText();
        var existing = products.findBySku(sku).orElse(null);
        Long id;
        if (existing == null || existing.getStatus() == ProductStatus.DRAFT) {
          Long brand = brand(p.path("brandSlug").asText(), p.path("brand").asText());
          Long category = category(p.path("categorySlug").asText(), p.path("category").asText());
          var request =
              new ProductRequest(
                  sku,
                  p.path("name").asText(),
                  p.path("slug").asText(),
                  ProductType.valueOf(p.path("productType").asText()),
                  brand,
                  category,
                  p.path("price").decimalValue(),
                  existing == null ? 0 : existing.getStockQuantity(),
                  p.path("thumbnailUrl").asText(),
                  existing == null ? null : existing.getVersion(),
                  p.path("description").asText(),
                  json.convertValue(p.path("specs"), new TypeReference<Map<String, String>>() {}),
                  json.convertValue(p.path("features"), new TypeReference<List<String>>() {}),
                  json.convertValue(p.path("images"), new TypeReference<List<String>>() {}),
                  json.convertValue(p.path("colors"), new TypeReference<List<ProductColor>>() {}),
                  List.of(),
                    List.of("public-source-catalog", "local-test-inventory"),
                  p.path("name").asText(),
                  p.path("description")
                      .asText()
                      .substring(0, Math.min(500, p.path("description").asText().length())));
          id = catalog.save(existing == null ? null : existing.getId(), request).id();
        } else id = existing.getId();
        bySku.put(sku, id);
        var current = store.adminVariants(id);
        for (var v : p.path("variants")) {
          String variantSku = v.path("sku").asText();
          var found =
              current.stream().filter(x -> x.sku().equals(variantSku)).findFirst().orElse(null);
          if (found == null) {
            var fallback =
                current.stream()
                    .filter(x -> x.sku().equals(sku + "-DEFAULT"))
                    .findFirst()
                    .orElse(null);
            found =
                store.saveVariant(
                    id,
                    fallback == null ? null : fallback.id(),
                    variantSku,
                    v.path("name")
                        .asText()
                        .substring(0, Math.min(150, v.path("name").asText().length())),
                    text(v, "colorCode"),
                    text(v, "colorName"),
                    text(v, "size"),
                    v.path("price").decimalValue(),
                    fallback == null ? 0 : fallback.stockQuantity(),
                    v.path("warrantyMonths").asInt(),
                    true);
            current = store.adminVariants(id);
          }
          variantIds.put(variantSku, found.id());
          int target = v.path("stockTarget").asInt();
          if ("MOTORBIKE".equals(p.path("productType").asText())) {
            for (int n = 1; n <= target; n++) {
              String chassis = "LOCALTEST-STARTER-" + variantSku + "-" + n;
              if (sql.queryForObject(
                      "select count(*) from vehicle_unit where chassis_number=?",
                      Long.class,
                      chassis)
                  == 0)
                store.receiveVehicle(
                    found.id(), chassis, "LOCALTEST-ENG-" + found.id() + "-" + n, true);
            }
          } else if (sql.queryForObject(
                  "select count(*) from stock_movement where variant_id=? and"
                      + " reason='STARTER_INITIAL_STOCK'",
                  Long.class,
                  found.id())
              == 0) {
            int delta = target - found.stockQuantity();
            if (delta != 0) store.adjustStock(found.id(), delta, "STARTER_INITIAL_STOCK");
          }
        }
        var d = details.findByProductId(id).orElseThrow();
        if (p.hasNonNull("source"))
          d.setSource(json.treeToValue(p.get("source"), ProductDetails.CatalogSource.class));
        if (p.hasNonNull("imageSource"))
          d.setImageSource(
              json.treeToValue(p.get("imageSource"), ProductDetails.MediaSource.class));
        if (p.hasNonNull("specLabels"))
          d.setSpecLabels(
              json.convertValue(p.get("specLabels"), new TypeReference<Map<String, String>>() {}));
        details.save(d);
        if (bySku.size() % 50 == 0)
          org.slf4j.LoggerFactory.getLogger(getClass())
              .info("Starter catalog: {}/{}", bySku.size(), source.size());
      }
      for (var p : source) {
        Long id = bySku.get(p.path("sku").asText());
        var compatible = new ArrayList<Long>();
        for (var s : p.path("compatibleSkus"))
          if (bySku.containsKey(s.asText())) compatible.add(bySku.get(s.asText()));
        var fitments = new ArrayList<ProductDetails.Fitment>();
        for (var f : p.path("starterFitments")) {
          Long vehicle = bySku.get(f.path("vehicleSku").asText());
          if (vehicle != null)
            fitments.add(
                new ProductDetails.Fitment(
                    vehicle,
                    f.path("modelYear").isNumber() ? f.path("modelYear").asInt() : null,
                    variantIds.get(f.path("variantSku").asText())));
        }
        mongo.updateFirst(
            Query.query(Criteria.where("productId").is(id)),
            new Update()
                .set("compatibleModels", compatible)
                .set("fitments", fitments)
                .inc("revision", 1),
            ProductDetails.class);
      }
      var articles = json.readTree(root.resolve("data/starter/articles.json").toFile());
      for (var a : articles) {
        Document article = Document.parse(json.writeValueAsString(a));
        var date = article.get("createdAt");
        if (date instanceof Document value && value.getString("$date") != null)
          article.put("createdAt", Date.from(Instant.parse(value.getString("$date"))));
        mongo
            .getCollection("articles")
            .replaceOne(
                new Document("_id", article.get("_id")),
                article,
                new com.mongodb.client.model.ReplaceOptions().upsert(true));
      }
      long expectedVariants = source.stream().mapToLong(p -> p.path("variants").size()).sum();
      if (products.count() != source.size()
          || sql.queryForObject("select count(*) from product_variant", Long.class)
              != expectedVariants
          || mongo.getCollection("product_details").countDocuments() != source.size())
        throw new IllegalStateException(
            "Starter catalog verification failed; resume setup to finish");
      states.updateOne(
          new Document("_id", "starter-catalog-v1"),
          new Document("$set", new Document("status", "DONE")));
      report(root);
    } finally {
      SecurityContextHolder.setContext(previous);
    }
  }

  private String text(JsonNode node, String field) {
    return node.path(field).isTextual() ? node.path(field).asText() : null;
  }

  private User account(String username, String role, String name, String password) {
    return users
        .findByUsernameIgnoreCase(username)
        .orElseGet(
            () -> {
              var user = new User();
              user.setUsername(username);
              user.setEmail(username + "@motoshop.example");
              user.setFullName(name);
              user.setRole(role);
              user.setEnabled(true);
              user.setCreatedAt(Instant.now());
              user.setPasswordHash(passwords.encode(password));
              return users.save(user);
            });
  }

  private Long brand(String slug, String name) {
    return brands
        .findBySlug(slug)
        .orElseGet(
            () -> {
              var value = new Brand();
              value.setName(name);
              value.setSlug(slug);
              return brands.save(value);
            })
        .getId();
  }

  private Long category(String slug, String name) {
    return categories
        .findBySlug(slug)
        .orElseGet(
            () -> {
              var value = new Category();
              value.setName(name);
              value.setSlug(slug);
              return categories.save(value);
            })
        .getId();
  }

  private void report(Path root) throws Exception {
    var result = new LinkedHashMap<String, Object>();
    result.put("status", "DONE");
    result.put("products", products.count());
    result.put("variants", sql.queryForObject("select count(*) from product_variant", Long.class));
    result.put(
        "stockDrifts",
        sql.queryForObject(
            "select count(*) from product p where p.stock_quantity<>(select"
                + " coalesce(sum(v.stock_quantity),0) from product_variant v where"
                + " v.product_id=p.id)",
            Long.class));
    Path directory = root.resolve(".runtime");
    Files.createDirectories(directory);
    Path temp = directory.resolve("starter-ready.tmp");
    json.writeValue(temp.toFile(), result);
    Files.move(temp, directory.resolve("starter-ready.json"), StandardCopyOption.REPLACE_EXISTING);
  }
}
