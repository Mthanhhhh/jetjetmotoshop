package vn.motoshop;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@org.springframework.test.annotation.DirtiesContext(
    classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
@org.springframework.security.test.context.support.WithMockUser(roles = "ADMIN")
// Opt-in: databases riêng, không dùng dữ liệu ứng dụng hoặc Docker.
@vn.motoshop.config.CloudDatabaseTest
class ContextStartupTest {
  @DynamicPropertySource
  static void databases(DynamicPropertyRegistry registry) {
    vn.motoshop.config.ExternalTestDatabases.configure(registry, ContextStartupTest.class);
    registry.add(
        "app.security.jwt-secret",
        () ->
            java.util.Base64.getEncoder()
                .encodeToString(
                    java.util
                        .UUID
                        .randomUUID()
                        .toString()
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    registry.add("app.security.seed-demo-users", () -> false);
    registry.add("spring.ai.model.embedding", () -> "none");
    registry.add("app.vector.enabled", () -> false);
  }

  @Autowired vn.motoshop.service.ProductFacade facade;
  @Autowired vn.motoshop.repository.ProductRepository products;

  @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
  vn.motoshop.mongo.ProductDetailsRepository details;

  @Autowired org.springframework.context.ApplicationContext applicationContext;
  @Autowired vn.motoshop.security.JwtService jwt;

  private String catalogBearer() {
    jdbc.update(
        "insert into users(username,email,password_hash,full_name,role,enabled) values"
            + " ('catalog_test_seller','catalog_test@example.test','test-only','Catalog"
            + " test','ROLE_ADMIN',true) on conflict (username) do nothing");
    return jwt.issue(
        jdbc.queryForObject(
            "select id from users where username='catalog_test_seller'", Long.class));
  }

  @Autowired JdbcTemplate jdbc;
  @Autowired MongoTemplate mongoTemplate;
  @LocalServerPort int port;

  @Test
  void contextStartsWithBothDatabasesAndMigration() throws Exception {
    assertThat(applicationContext.getBean(jakarta.persistence.EntityManagerFactory.class).getMetamodel().getEntities()).hasSize(21);
    assertThat(jdbc.queryForObject("select to_regclass(quote_ident(current_schema())||'.admin_audit') is null", Boolean.class)).isTrue();
    assertThat(applicationContext.getBeansOfType(vn.motoshop.service.DemoUserSeeder.class))
        .isEmpty();
    assertThat(jdbc.queryForObject("select count(*) from application_baseline", Integer.class))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from pg_extension where extname = 'vector'", Integer.class))
        .isEqualTo(1);
    assertThat(mongoTemplate.executeCommand("{ping:1}").getDouble("ok")).isEqualTo(1.0);
    var response =
        HttpClient.newHttpClient()
            .send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/actuator/health"))
                    .GET()
                    .build(),
                HttpResponse.BodyHandlers.ofString());
    assertThat(response.statusCode()).isEqualTo(200);
    var health = tools.jackson.databind.json.JsonMapper.builder().build().readTree(response.body());
    assertThat(health.at("/status").asText()).isEqualTo("UP");
    assertThat(health.at("/components/db/status").asText()).isEqualTo("UP");
    assertThat(health.at("/components/mongo/status").asText()).isEqualTo("UP");
  }

  private vn.motoshop.dto.ProductRequest request(
      String sku,
      vn.motoshop.entity.ProductType type,
      java.util.Map<String, String> specs,
      Long version) {
    return new vn.motoshop.dto.ProductRequest(
        sku,
        "Sản phẩm " + sku,
        sku.toLowerCase(),
        type,
        1L,
        type == vn.motoshop.entity.ProductType.MOTORBIKE ? 2L : 5L,
        new java.math.BigDecimal("1000000"),
        5,
        null,
        version,
        "Demo",
        specs,
        java.util.List.of(),
        java.util.List.of(),
        java.util.List.of(),
        java.util.List.of(),
        java.util.List.of(),
        null,
        null);
  }

  @Test
  void seedComposesAndFilterWorks() {
    var dto = facade.get("1", false);
    assertThat(dto.price()).isPositive();
    assertThat(dto.stockQuantity()).isEqualTo(5);
    assertThat(dto.specs()).containsKey("engineCc");
    assertThat(facade.get(dto.slug(), false).id()).isEqualTo(1L);
    var page =
        facade.list(
            vn.motoshop.entity.ProductType.MOTORBIKE,
            1L,
            null,
            new java.math.BigDecimal("29000000"),
            new java.math.BigDecimal("45000000"),
            "Demo",
            0,
            100,
            "priceAsc",
            false);
    assertThat(page.content()).isNotEmpty();
    assertThat(page.content())
        .allSatisfy(
            x -> {
              assertThat(x.brand().id()).isEqualTo(1L);
              assertThat(x.price())
                  .isBetween(
                      new java.math.BigDecimal("29000000"), new java.math.BigDecimal("45000000"));
            });
    assertThat(facade.list(null, null, null, null, null, "%", 0, 20, "newest", false).content())
        .isEmpty();
  }

  @Test
  void createsDifferentSpecsAndRejectsStaleVersion() {
    var bike =
        facade.save(
            null,
            request(
                "TEST-BIKE",
                vn.motoshop.entity.ProductType.MOTORBIKE,
                java.util.Map.of("engineCc", "150"),
                null));
    var helmet =
        facade.save(
            null,
            request(
                "TEST-HELMET",
                vn.motoshop.entity.ProductType.ACCESSORY,
                java.util.Map.of("size", "L", "material", "ABS"),
                null));
    assertThat(bike.specs()).containsEntry("engineCc", "150");
    assertThat(helmet.specs()).containsEntry("size", "L").doesNotContainKey("engineCc");
    var updated =
        facade.save(
            bike.id(),
            request(
                "TEST-BIKE",
                vn.motoshop.entity.ProductType.MOTORBIKE,
                java.util.Map.of("engineCc", "155"),
                bike.version()));
    assertThat(updated.version()).isGreaterThan(bike.version());
    org.assertj.core.api.Assertions.assertThatThrownBy(
            () ->
                facade.save(
                    bike.id(),
                    request(
                        "TEST-BIKE",
                        vn.motoshop.entity.ProductType.MOTORBIKE,
                        java.util.Map.of(),
                        bike.version())))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
  }

  @Test
  void softDeletePreservesOrderForeignKey() {
    var p =
        facade.save(
            null,
            request(
                "TEST-ARCHIVE",
                vn.motoshop.entity.ProductType.ACCESSORY,
                java.util.Map.of("size", "M"),
                null));
    Long uid =
        jdbc.queryForObject(
            "insert into users(username,email,password_hash,full_name) values"
                + " ('testbuyer','buyer@example.test','test-only','Người mua demo') returning id",
            Long.class);
    Long oid =
        jdbc.queryForObject(
            "insert into"
                + " orders(user_id,order_type,customer_name,phone,address,total_amount)"
                + " values (?,'RETAIL','Demo','0900000000','Demo',1000000) returning id",
            Long.class,
            uid);
    jdbc.update(
        "insert into order_item(order_id,product_id,product_name_snapshot,unit_price,quantity)"
            + " values (?,?,?,1000000,1)",
        oid,
        p.id(),
        p.name());
    facade.archive(p.id());
    assertThat(products.findById(p.id()).orElseThrow().getStatus())
        .isEqualTo(vn.motoshop.entity.ProductStatus.ARCHIVED);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from order_item where product_id=?", Integer.class, p.id()))
        .isEqualTo(1);
    org.assertj.core.api.Assertions.assertThatThrownBy(() -> facade.get(p.id().toString(), false))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
  }

  @Test
  void mongoFailureLeavesDraftAndSyncRecovers() {
    org.mockito.Mockito.doThrow(
            new org.springframework.dao.DataAccessResourceFailureException("test unavailable"))
        .when(details)
        .save(org.mockito.ArgumentMatchers.any());
    try {
      org.assertj.core.api.Assertions.assertThatThrownBy(
              () ->
                  facade.save(
                      null,
                      request(
                          "TEST-DRAFT",
                          vn.motoshop.entity.ProductType.ACCESSORY,
                          java.util.Map.of("size", "L"),
                          null)))
          .isInstanceOf(vn.motoshop.exception.ApiException.class);
    } finally {
      org.mockito.Mockito.reset(details);
    }
    var draft = products.findBySku("TEST-DRAFT").orElseThrow();
    assertThat(draft.getStatus()).isEqualTo(vn.motoshop.entity.ProductStatus.DRAFT);
    var recovered =
        facade.save(
            draft.getId(),
            request(
                "TEST-DRAFT",
                vn.motoshop.entity.ProductType.ACCESSORY,
                java.util.Map.of("size", "L"),
                draft.getVersion()));
    assertThat(recovered.status()).isEqualTo(vn.motoshop.entity.ProductStatus.ACTIVE);
  }

  private java.net.http.HttpResponse<String> get(String path) throws Exception {
    return HttpClient.newHttpClient()
        .send(
            HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET().build(),
            HttpResponse.BodyHandlers.ofString());
  }

  @Test
  void publicApisSwaggerAndValidation() throws Exception {
    for (String path :
        java.util.List.of(
            "/api/products/1",
            "/api/products?brandId=1&minPrice=100&maxPrice=45000000",
            "/api/brands",
            "/api/categories",
            "/v3/api-docs",
            "/swagger-ui/index.html")) assertThat(get(path).statusCode()).as(path).isEqualTo(200);
    assertThat(get("/api/products?size=101").statusCode()).isEqualTo(400);
    var missing = get("/api/products/999999");
    assertThat(missing.statusCode()).isEqualTo(404);
    assertThat(missing.body()).contains("timestamp", "fieldErrors", "path");
    var invalid =
        HttpClient.newHttpClient()
            .send(
                HttpRequest.newBuilder(
                        URI.create("http://localhost:" + port + "/api/admin/products"))
                    .header("Authorization", "Bearer " + catalogBearer())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString("{}"))
                    .build(),
                HttpResponse.BodyHandlers.ofString());
    assertThat(invalid.statusCode()).isEqualTo(400);
    assertThat(invalid.body()).contains("fieldErrors", "sku");
  }

  @Autowired vn.motoshop.config.DevDataSeeder seeder;

  @Test
  void mongoIndexesAndSeedAreIdempotent() {
    long productCount = products.count(),
        detailCount = details.count();
    seeder.run(new org.springframework.boot.DefaultApplicationArguments(new String[0]));
    assertThat(products.count()).isEqualTo(productCount);
    assertThat(details.count()).isEqualTo(detailCount);
    assertThat(detailCount).isGreaterThanOrEqualTo(70);
    assertThat(mongoTemplate.indexOps(vn.motoshop.document.ProductDetails.class).getIndexInfo())
        .anySatisfy(
            index -> {
              assertThat(index.isUnique()).isTrue();
              assertThat(index.getIndexFields())
                  .anySatisfy(field -> assertThat(field.getKey()).isEqualTo("productId"));
            });
  }

  @Test
  void adminHttpCreateAndSoftDelete() throws Exception {
    String json =
        """
        {"sku":"HTTP-HELMET","name":"Mũ minh họa","slug":"mu-minh-hoa-http","type":"ACCESSORY",
         "brandId":1,"categoryId":5,"price":500000,"stockQuantity":3,"specs":{"size":"XL","material":"ABS"}}
        """;
    var client = HttpClient.newHttpClient();
    var created =
        client.send(
            HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/admin/products"))
                .header("Authorization", "Bearer " + catalogBearer())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build(),
            HttpResponse.BodyHandlers.ofString());
    assertThat(created.statusCode()).isEqualTo(201);
    var tree = tools.jackson.databind.json.JsonMapper.builder().build().readTree(created.body());
    assertThat(tree.at("/specs/size").asText()).isEqualTo("XL");
    long id = tree.get("id").asLong();
    assertThat(get("/api/products/" + id).statusCode()).isEqualTo(200);
    var deleted =
        client.send(
            HttpRequest.newBuilder(
                    URI.create("http://localhost:" + port + "/api/admin/products/" + id))
                .header("Authorization", "Bearer " + catalogBearer())
                .DELETE()
                .build(),
            HttpResponse.BodyHandlers.ofString());
    assertThat(deleted.statusCode()).isEqualTo(204);
    assertThat(get("/api/products/" + id).statusCode()).isEqualTo(404);
  }

  @Autowired vn.motoshop.service.ProductCoreService core;
  @Autowired vn.motoshop.service.ProductDetailsService detailWriter;

  @Test
  void mongoWriteHasNoSqlTransactionOrRowLock() {
    org.mockito.Mockito.doAnswer(
            invocation -> {
              assertThat(
                      org.springframework.transaction.support.TransactionSynchronizationManager
                          .isActualTransactionActive())
                  .isFalse();
              vn.motoshop.document.ProductDetails d = invocation.getArgument(0);
              try (var connection =
                  java.util.Objects.requireNonNull(jdbc.getDataSource()).getConnection()) {
                connection.setAutoCommit(false);
                try (var statement = connection.createStatement()) {
                  statement.execute("set local lock_timeout = '500ms'");
                  try (var query =
                      connection.prepareStatement(
                          "select status from product where id=? for update")) {
                    query.setLong(1, d.getProductId());
                    try (var rows = query.executeQuery()) {
                      assertThat(rows.next()).isTrue();
                      assertThat(rows.getString(1)).isEqualTo("DRAFT");
                    }
                  }
                } finally {
                  connection.rollback();
                }
              }
              // Fixture là document mới; ghi thật qua template để không gọi abstract method của spy
              // repository.
              return mongoTemplate.insert(d);
            })
        .when(details)
        .save(org.mockito.ArgumentMatchers.any());
    try {
      var result =
          facade.save(
              null,
              request(
                  "NO-SQL-LOCK",
                  vn.motoshop.entity.ProductType.ACCESSORY,
                  java.util.Map.of("size", "M"),
                  null));
      assertThat(result.status()).isEqualTo(vn.motoshop.entity.ProductStatus.ACTIVE);
    } finally {
      org.mockito.Mockito.reset(details);
    }
  }

  @Test
  void staleMongoWriterCannotOverwriteNewerDetailsOrActivate() {
    var initial =
        facade.save(
            null,
            request(
                "FENCED-WRITE",
                vn.motoshop.entity.ProductType.ACCESSORY,
                java.util.Map.of("size", "M"),
                null));
    var olderRequest =
        request(
            "FENCED-WRITE",
            vn.motoshop.entity.ProductType.ACCESSORY,
            java.util.Map.of("size", "L"),
            initial.version());
    var older = core.stage(initial.id(), olderRequest);
    var newerRequest =
        request(
            "FENCED-WRITE",
            vn.motoshop.entity.ProductType.ACCESSORY,
            java.util.Map.of("size", "XL"),
            older.version());
    var newer = core.stage(initial.id(), newerRequest);
    assertThat(newer.version()).isGreaterThan(older.version());
    detailWriter.write(newer, newerRequest);
    core.activate(newer);
    org.assertj.core.api.Assertions.assertThatThrownBy(
            () -> detailWriter.write(older, olderRequest))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    org.assertj.core.api.Assertions.assertThatThrownBy(() -> core.activate(older))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    assertThat(facade.get(initial.id().toString(), false).specs()).containsEntry("size", "XL");
  }

  @Test
  void existingMongoDocumentWithoutRevisionCanBeUpdated() {
    var seed =
        facade.save(
            null,
            request(
                "LEGACY-DETAIL",
                vn.motoshop.entity.ProductType.ACCESSORY,
                java.util.Map.of("size", "S"),
                null));
    mongoTemplate.updateFirst(
        org.springframework.data.mongodb.core.query.Query.query(
            org.springframework.data.mongodb.core.query.Criteria.where("productId").is(seed.id())),
        new org.springframework.data.mongodb.core.query.Update().unset("revision"),
        vn.motoshop.document.ProductDetails.class);
    var updated =
        facade.save(
            seed.id(),
            request(
                "LEGACY-DETAIL",
                vn.motoshop.entity.ProductType.ACCESSORY,
                java.util.Map.of("size", "L"),
                seed.version()));
    assertThat(updated.specs()).containsEntry("size", "L");
  }

  @Test
  void cloudTestsUseOwnedNamespacesAndCannotMutatePublicTables() {
    String schema = jdbc.queryForObject("select current_schema()", String.class);
    String role = jdbc.queryForObject("select current_user", String.class);
    assertThat(schema).startsWith("motoshop_test_").isNotEqualTo("public");
    assertThat(role).isEqualTo(schema);
    assertThat(mongoTemplate.getDb().getName()).isEqualTo(schema);
    assertThat(
            jdbc.queryForObject(
                "select has_schema_privilege(current_user,'public','CREATE')", Boolean.class))
        .isFalse();
    assertThat(
            jdbc.queryForObject(
                "select exists (select 1 from pg_tables where schemaname='public' and"
                    + " has_table_privilege(current_user,quote_ident(schemaname)||'.'||quote_ident(tablename),'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))",
                Boolean.class))
        .isFalse();
  }
  @Test
  void compactMongoMetadataPreservesPhotosCurrentReplyAndBasicCompatibility() {
    var detailsId = "compact-metadata-test";
    var reviewId = "compact-review-test";
    var photo = "https://res.cloudinary.com/example/image/upload/product.png";
    var product = new org.bson.Document("_id", detailsId).append("productId", 999991L)
        .append("source", new org.bson.Document("name", "Original source"))
        .append("imageSource", new org.bson.Document("url", "https://example.test/source"))
        .append("gallery", java.util.List.of(photo))
        .append("compatibleModels", java.util.List.of(1L))
        .append("fitments", java.util.List.of(new org.bson.Document("vehicleId", 2L).append("modelYear", 2025)));
    var review = new org.bson.Document("_id", reviewId).append("userId", 999991L).append("productId", 999991L)
        .append("adminReply", "Latest reply").append("images", java.util.List.of(photo))
        .append("replyHistory", java.util.List.of(new org.bson.Document("content", "Old reply")));
    try {
      mongoTemplate.getCollection("product_details").insertOne(product);
      mongoTemplate.getCollection("reviews").insertOne(review);
      mongoTemplate.getCollection("setup_state").deleteOne(new org.bson.Document("_id", "compact-domain-v18"));
      var cleanup = applicationContext.getBean(vn.motoshop.config.RetiredContentCleanup.class);
      cleanup.run(null);
      var after = mongoTemplate.getCollection("product_details").find(new org.bson.Document("_id", detailsId)).first();
      assertThat(after).doesNotContainKeys("source", "imageSource", "fitments");
      assertThat(after.getList("gallery", String.class)).containsExactly(photo);
      assertThat(after.getList("compatibleModels", Long.class)).containsExactly(1L, 2L);
      var latest = mongoTemplate.getCollection("reviews").find(new org.bson.Document("_id", reviewId)).first();
      assertThat(latest).doesNotContainKey("replyHistory");
      assertThat(latest.getString("adminReply")).isEqualTo("Latest reply");
      assertThat(latest.getList("images", String.class)).containsExactly(photo);
      cleanup.run(null);
      assertThat(mongoTemplate.getCollection("retired_feature_data").countDocuments(
          new org.bson.Document("_id", "product_details:" + detailsId))).isEqualTo(1);
    } finally {
      mongoTemplate.getCollection("product_details").deleteOne(new org.bson.Document("_id", detailsId));
      mongoTemplate.getCollection("reviews").deleteOne(new org.bson.Document("_id", reviewId));
    }
  }

}
