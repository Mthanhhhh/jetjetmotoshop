package vn.motoshop.sales;

import static org.assertj.core.api.Assertions.*;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.*;
import vn.motoshop.dto.*;
import vn.motoshop.entity.*;
import vn.motoshop.repository.UserRepository;
import vn.motoshop.security.ShopPrincipal;
import vn.motoshop.service.*;

@SpringBootTest(
    properties = {
      "spring.flyway.enabled=false",
      "spring.jpa.hibernate.ddl-auto=validate",
      "spring.ai.model.chat=none",
      "spring.ai.model.embedding=none",
      "spring.ai.model.embedding.text=none",
      "app.vector.enabled=false",
      "app.security.seed-demo-users=false",
      "app.tracking.scheduling-enabled=false",
      "app.orders.outbox-delay=3600000",
      "app.security.jwt-secret=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
    })
@ActiveProfiles("test")
@org.springframework.test.annotation.DirtiesContext
class StoreBusinessIntegrationTest {
  static EmbeddedPostgres postgres;
  static String mongoDatabase =
      "motoshop_merge_test_" + UUID.randomUUID().toString().replace("-", "");

  private static String mongoUri(String database) {
    String configured = System.getenv("TEST_MONGODB_URI");
    var uri =
        java.net.URI.create(
            configured == null || configured.isBlank() ? "mongodb://127.0.0.1:27017" : configured);
    return uri.getScheme()
        + "://"
        + uri.getRawAuthority()
        + "/"
        + database
        + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery());
  }

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) throws Exception {
    postgres = EmbeddedPostgres.builder().setPort(0).start();
    try (var connection = postgres.getPostgresDatabase().getConnection()) {
      for (String file :
          List.of(
              "V2__core_schema.sql",
              "V4__sales_workflows.sql",
              "V8__order_item_colors.sql",
              "V9__store_business.sql",
              "V10__business_completion.sql",
              "V11__admin_and_account_workflows.sql",
              "V12__paid_order_line_uniqueness.sql",
              "V13__contact_only_prices.sql",
              "V14__variant_name_snapshot.sql",
              "V15__commerce_operations.sql",
              "V16__cloudinary_media.sql")) {
        try (var input =
                StoreBusinessIntegrationTest.class.getResourceAsStream("/db/migration/" + file);
            var statement = connection.createStatement()) {
          statement.execute(
              new String(Objects.requireNonNull(input).readAllBytes(), StandardCharsets.UTF_8));
        }
      }
    }
    registry.add("spring.datasource.url", () -> postgres.getJdbcUrl("postgres", "postgres"));
    registry.add("spring.datasource.username", () -> "postgres");
    registry.add("spring.datasource.password", () -> "");
    registry.add("spring.mongodb.uri", () -> mongoUri(mongoDatabase));
  }

  @Autowired JdbcTemplate jdbc;
  @Autowired UserRepository users;
  @Autowired StoreBusinessService store;
  @Autowired CartService carts;
  @Autowired CartStore cartStore;
  @Autowired CheckoutService checkout;
  @Autowired OrderService orders;
  @Autowired OutboxWorker outbox;
  @Autowired LifecycleService lifecycle;
  @Autowired ChatOrderService chatOrders;
  @Autowired AccountSecurityService accountSecurity;
  @Autowired org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;
  @Autowired vn.motoshop.security.JwtService jwt;
  @Autowired vn.motoshop.api.LifecycleController lifecycleApi;
  @Autowired vn.motoshop.service.ProductFacade catalog;
  @Autowired SalesDashboardService dashboard;
  @Autowired MongoTemplate mongo;
  @Autowired vn.motoshop.api.WishlistController wishlist;
  @Autowired vn.motoshop.api.StoreController api;
  Long customer, seller, product;
  Long variant;

  @BeforeEach
  void fixture() {
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    customer = user("c" + suffix, "ROLE_CUSTOMER");
    seller = user("s" + suffix, "ROLE_ADMIN");
    Long brand =
        jdbc.queryForObject(
            "insert into brand(name,slug) values (?,?) returning id",
            Long.class,
            "Brand" + suffix,
            "b" + suffix);
    Long category =
        jdbc.queryForObject(
            "insert into category(name,slug) values (?,?) returning id",
            Long.class,
            "Category" + suffix,
            "c" + suffix);
    product =
        jdbc.queryForObject(
            "insert into"
                + " product(sku,name,slug,product_type,brand_id,category_id,price,stock_quantity,status)"
                + " values (?,?,?,'ACCESSORY',?,?,100,5,'ACTIVE') returning id",
            Long.class,
            "SKU" + suffix,
            "Helmet" + suffix,
            "p" + suffix,
            brand,
            category);
    login(seller);
    variant =
        store
            .saveVariant(
                product,
                null,
                "V" + suffix,
                "Black L",
                "black",
                "Black",
                "L",
                new BigDecimal("120"),
                5,
                12,
                true)
            .id();
  }

  Long user(String name, String role) {
    return jdbc.queryForObject(
        "insert into users(username,email,password_hash,full_name,role,enabled) values"
            + " (?,?,?,'Test',?,true) returning id",
        Long.class,
        name,
        name + "@example.test",
        "test",
        role);
  }

  void login(Long id) {
    var principal = new ShopPrincipal(users.findById(id).orElseThrow());
    SecurityContextHolder.getContext()
        .setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
  }

  CheckoutRequest request(UUID key) {
    return new CheckoutRequest(
        key, OrderType.RETAIL, PaymentMethod.COD, "Customer", "0900000000", "Address", null);
  }

  OrderDto order(int quantity) {
    login(customer);
    carts.add(new CartRequests.Item(product, quantity, "black", variant));
    boolean bike =
        "MOTORBIKE"
            .equals(
                jdbc.queryForObject(
                    "select product_type from product where id=?", String.class, product));
    var key = UUID.randomUUID();
    return checkout.place(
        bike
            ? new CheckoutRequest(
                key,
                OrderType.RETAIL,
                PaymentMethod.COD,
                "Customer",
                "0900000000",
                "Store",
                null,
                null,
                "PICKUP",
                Instant.now().plusSeconds(3600))
            : request(key));
  }

  void complete(OrderDto order) {
    login(seller);
    store.collect(order.id(), order.totalAmount(), "receipt-" + order.id());
    orders.transition(order.id(), OrderStatus.CONFIRMED);
    if ("PICKUP".equals(order.fulfillmentMethod())) {
      orders.transition(order.id(), OrderStatus.READY_FOR_PICKUP);
      if (jdbc.queryForObject(
              "select count(*) from order_item i join product p on p.id=i.product_id where"
                  + " i.order_id=? and p.product_type='MOTORBIKE'",
              Long.class,
              order.id())
          > 0)
        commerce.handover(
            order.id(),
            new CommerceOperationsService.Handover(
                "Buyer", "0900000000", true, true, true, true, true, "Documents", "Tools", null));
    } else orders.transition(order.id(), OrderStatus.SHIPPING);
    orders.transition(order.id(), OrderStatus.DONE);
  }

  @AfterEach
  void clear() {
    SecurityContextHolder.clearContext();
  }

  @AfterAll
  static void cleanup() {
    try (var client = com.mongodb.client.MongoClients.create(mongoUri(mongoDatabase))) {
      if (!mongoDatabase.startsWith("motoshop_merge_test_")) throw new IllegalStateException();
      client.getDatabase(mongoDatabase).drop();
    }
    // EmbeddedPostgres installs a shutdown hook for its private data directory.
  }

  @Test
  void upgradePreflightRejectsBadLegacyMoneyThenRepairsDuplicateDefaults() throws Exception {
    String schema = "upgrade_test_" + UUID.randomUUID().toString().replace("-", "");
    try (var connection = postgres.getPostgresDatabase().getConnection();
        var statement = connection.createStatement()) {
      statement.execute("create schema " + schema);
      statement.execute("set search_path to " + schema + ",public");
      try {
        for (String file :
            List.of(
                "V2__core_schema.sql",
                "V4__sales_workflows.sql",
                "V8__order_item_colors.sql",
                "V9__store_business.sql")) {
          try (var input = getClass().getResourceAsStream("/db/migration/" + file)) {
            statement.execute(
                new String(Objects.requireNonNull(input).readAllBytes(), StandardCharsets.UTF_8));
          }
        }
        statement.execute(
            "insert into users(username,email,password_hash,full_name,role) values"
                + " ('legacy','legacy@example.test','test','Legacy','ROLE_CUSTOMER')");
        statement.execute(
            "insert into address(user_id,receiver_name,receiver_phone,full_address,default_address)"
                + " values"
                + " (1,'First','0900000000','First',true),(1,'Second','0900000000','Second',true)");
        statement.execute("insert into brand(name,slug) values ('Legacy','legacy')");
        statement.execute("insert into category(name,slug) values ('Legacy','legacy')");
        statement.execute(
            "insert into"
                + " product(sku,name,slug,product_type,brand_id,category_id,price,stock_quantity,status)"
                + " values ('LEGACY','Legacy','legacy','ACCESSORY',1,1,100,0,'ACTIVE')");
        statement.execute(
            "insert into"
                + " product_variant(product_id,sku,name,price,stock_quantity,warranty_months,active,version)"
                + " values (1,'LEGACY-V','Legacy',null,0,0,true,0)");
        String migration;
        try (var input =
            getClass().getResourceAsStream("/db/migration/V10__business_completion.sql")) {
          migration =
              new String(Objects.requireNonNull(input).readAllBytes(), StandardCharsets.UTF_8);
        }
        assertThatThrownBy(() -> statement.execute(migration))
            .isInstanceOf(java.sql.SQLException.class)
            .hasMessageContaining("repair product_variant");
        try (var rows =
            statement.executeQuery(
                "select to_regclass('" + schema + ".cash_adjustment') is null")) {
          rows.next();
          assertThat(rows.getBoolean(1)).isTrue();
        }
        statement.execute("update product_variant set price=100");
        statement.execute(migration);
        try (var rows =
            statement.executeQuery("select count(*) from address where default_address")) {
          rows.next();
          assertThat(rows.getInt(1)).isEqualTo(1);
        }
        try (var rows = statement.executeQuery("select price from product where id=1")) {
          rows.next();
          assertThat(rows.getBigDecimal(1)).isEqualByComparingTo("100");
        }
      } finally {
        if (!schema.startsWith("upgrade_test_"))
          throw new IllegalStateException("Invalid test schema");
        statement.execute("set search_path to public");
        statement.execute("drop schema " + schema + " cascade");
      }
    }
  }

  @Test
  void catalogUsesVariantPriceAndSqlColorIdentity() {
    login(seller);
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Long cheap =
        store
            .saveVariant(
                product,
                null,
                "CHEAP" + suffix,
                "Red M",
                "red",
                "Red",
                "M",
                new BigDecimal("80"),
                0,
                6,
                true)
            .id();
    var details = new vn.motoshop.document.ProductDetails();
    details.setId("product-" + product);
    details.setProductId(product);
    details.setColors(
        List.of(
            new ProductColor("Wrong color", "green", "#00ff00", "/green.png", List.of()),
            new ProductColor("Old label", "red", "#ff0000", "/red.png", List.of())));
    mongo.save(details);
    var shown = catalog.get(product.toString(), false);
    assertThat(shown.price()).isEqualByComparingTo("80");
    assertThat(shown.colors())
        .extracting(ProductColor::code)
        .containsExactlyInAnyOrder("black", "red");
    assertThat(
            shown.colors().stream()
                .filter(c -> c.code().equals("red"))
                .findFirst()
                .orElseThrow()
                .name())
        .isEqualTo("Red");
    assertThat(
            catalog
                .list(null, null, null, null, new BigDecimal("90"), null, 0, 100, "priceAsc", false)
                .content())
        .extracting(ProductDto::id)
        .contains(product);
    store.saveVariant(
        product,
        cheap,
        "CHEAP" + suffix,
        "Red M",
        "red",
        "Red",
        "M",
        new BigDecimal("140"),
        0,
        6,
        true);
    assertThat(catalog.get(product.toString(), false).price()).isEqualByComparingTo("120");
    assertThat(
            catalog
                .list(null, null, null, null, new BigDecimal("90"), null, 0, 100, "priceAsc", false)
                .content())
        .extracting(ProductDto::id)
        .doesNotContain(product);
  }

  @Test
  void addressesHaveOneDefaultAndCheckoutUsesIt() {
    login(customer);
    Long first = store.address(null, "First", "0900000000", "First address", false);
    Long second = store.address(null, "Second", "0900000001", "Second address", true);
    store.address(second, "Second", "0900000001", "Second address", true);
    assertThat(
            store.addresses().stream()
                .filter(StoreBusinessService.AddressView::defaultAddress)
                .toList())
        .hasSize(1);
    assertThatThrownBy(
            () -> jdbc.update("update address set default_address=true where id=?", first))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    store.deleteAddress(second);
    assertThat(store.addresses().getFirst().defaultAddress()).isTrue();
    carts.add(new CartRequests.Item(product, 1, "black", variant));
    var order =
        checkout.place(
            new CheckoutRequest(
                UUID.randomUUID(),
                OrderType.RETAIL,
                PaymentMethod.COD,
                "Ignored",
                "0900000000",
                null,
                null));
    assertThat(order.address()).isEqualTo("First address");
    assertThat(order.customerName()).isEqualTo("First");
  }

  private Long registeredBike() {
    jdbc.update("update product set product_type='MOTORBIKE' where id=?", product);
    login(seller);
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    return store.receiveVehicle(variant, "CH" + suffix, "EN" + suffix, false);
  }

  @Test
  void vehicleSelectionFiltersBeforePaginationInLargeInventory() {
    Long oldUnit = registeredBike();
    jdbc.update("update vehicle_unit set status='RETURN_INSPECTION' where id=?", oldUnit);
    String suffix = UUID.randomUUID().toString();
    jdbc.update(
        "insert into vehicle_unit(variant_id,chassis_number,engine_number,status,received_at)"
            + " select ?, ?||n, ?||n, 'AVAILABLE',now() from generate_series(1,105) n",
        variant,
        "CH" + suffix,
        "EN" + suffix);
    assertThat(api.vehicles(0, variant, List.of("AVAILABLE")))
        .hasSize(100)
        .allMatch(u -> u.variantId().equals(variant) && u.status().equals("AVAILABLE"));
    assertThat(api.vehicles(1, variant, List.of("AVAILABLE"))).hasSize(5);
    assertThat(api.vehicles(0, variant, List.of("RETURN_INSPECTION")))
        .extracting(v -> v.id())
        .containsExactly(oldUnit);
  }

  private OrderDto deliveredBike(Long unit) {
    var order = order(1);
    login(seller);
    store.assignVehicle(unit, order.items().getFirst().id());
    complete(order);
    return order;
  }

  @Test
  void returnedVehicleRepairsThenRestocksOnce() {
    Long unit = registeredBike();
    var order = deliveredBike(unit);
    login(customer);
    Long returned =
        store.requestReturn(order.items().getFirst().id(), 1, "Engine fault", List.of(unit));
    login(seller);
    store.resolveReturn(returned, true, false, "return-" + returned, true);
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(4);
    lifecycle.inspectVehicle(unit, "REPAIR", "Need replacement part");
    lifecycle.inspectVehicle(unit, "RESTOCK", "Repaired");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
    assertThatThrownBy(() -> lifecycle.inspectVehicle(unit, "RESTOCK", "Duplicate"))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from vehicle_inspection where vehicle_unit_id=?",
                Integer.class,
                unit))
        .isEqualTo(2);
  }

  @Test
  void scrappedVehicleStaysOutOfStock() {
    Long unit = registeredBike();
    var order = deliveredBike(unit);
    login(customer);
    Long returned = store.requestReturn(order.items().getFirst().id(), 1, "Unsafe", List.of(unit));
    login(seller);
    store.resolveReturn(returned, true, false, "unsafe-" + returned, true);
    lifecycle.inspectVehicle(unit, "SCRAP", "Frame damaged");
    assertThat(
            jdbc.queryForObject("select status from vehicle_unit where id=?", String.class, unit))
        .isEqualTo("SCRAPPED");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(4);
  }

  @Test
  void deliveryFailureRequiresReceiptAndInspectionBeforeRestock() {
    var order = order(2);
    login(seller);
    orders.transition(order.id(), OrderStatus.CONFIRMED);
    orders.transition(order.id(), OrderStatus.SHIPPING);
    lifecycle.reportFailure(order.id(), "Recipient refused");
    assertThat(orders.admin(order.id()).status()).isEqualTo("DELIVERY_FAILED");
    assertThatThrownBy(() -> lifecycle.inspectFailedOrder(order.id(), List.of()))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    lifecycle.receiveFailedOrder(order.id(), "Courier returned parcel");
    lifecycle.inspectFailedOrder(
        order.id(),
        List.of(
            new LifecycleService.LineDecision(
                order.items().getFirst().id(), "RESTOCK", "Undamaged")));
    assertThat(orders.admin(order.id()).status()).isEqualTo("CANCELLED");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
    assertThatThrownBy(() -> lifecycle.inspectFailedOrder(order.id(), List.of()))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from fulfillment_event where order_id=?",
                Integer.class,
                order.id()))
        .isEqualTo(3);
  }

  @Test
  void failedDamagedDeliveryDoesNotRestock() {
    var order = order(1);
    login(seller);
    orders.transition(order.id(), OrderStatus.CONFIRMED);
    orders.transition(order.id(), OrderStatus.SHIPPING);
    lifecycle.reportFailure(order.id(), "Parcel damaged");
    lifecycle.receiveFailedOrder(order.id(), "Broken helmet");
    lifecycle.inspectFailedOrder(
        order.id(),
        List.of(
            new LifecycleService.LineDecision(order.items().getFirst().id(), "SCRAP", "Unsafe")));
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(4);
  }

  @Test
  void pickupNoShowRequiresExpiredAppointment() {
    login(customer);
    carts.add(new CartRequests.Item(product, 1, "black", variant));
    var order =
        checkout.place(
            new CheckoutRequest(
                UUID.randomUUID(),
                OrderType.RETAIL,
                PaymentMethod.COD,
                "Customer",
                "0900000000",
                null,
                null,
                null,
                "PICKUP",
                Instant.now().plusSeconds(3600)));
    login(seller);
    orders.transition(order.id(), OrderStatus.CONFIRMED);
    orders.transition(order.id(), OrderStatus.READY_FOR_PICKUP);
    assertThatThrownBy(() -> lifecycle.reportFailure(order.id(), "No show"))
        .hasMessageContaining("chưa đến");
    jdbc.update("update orders set pickup_at=now()-interval '1 hour' where id=?", order.id());
    lifecycle.reportFailure(order.id(), "No show");
    lifecycle.receiveFailedOrder(order.id(), "Held goods");
    lifecycle.inspectFailedOrder(
        order.id(),
        List.of(
            new LifecycleService.LineDecision(order.items().getFirst().id(), "RESTOCK", "Unused")));
    assertThat(orders.admin(order.id()).status()).isEqualTo("CANCELLED");
  }

  @Test
  void warrantyMilestonesAreAuthorizedAndCannotBeSkipped() {
    var order = order(1);
    complete(order);
    login(customer);
    Long claim = store.warranty(order.items().getFirst().id(), null, "Broken");
    assertThatThrownBy(() -> lifecycle.warrantyTransition(claim, "RECEIVED", "Unauthorized"))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
    login(seller);
    assertThatThrownBy(() -> lifecycle.warrantyTransition(claim, "REPAIRED", "Skip"))
        .hasMessageContaining("không hợp lệ");
    for (String step :
        List.of("RECEIVED", "IN_REPAIR", "WAITING_PARTS", "IN_REPAIR", "REPAIRED", "RETURNED"))
      lifecycle.warrantyTransition(claim, step, "Work " + step);
    assertThat(
            jdbc.queryForObject(
                "select status from warranty_claim where id=?", String.class, claim))
        .isEqualTo("RETURNED");
    assertThat(
            jdbc.queryForObject(
                "select count(*) from warranty_history where claim_id=?", Integer.class, claim))
        .isEqualTo(7);
    assertThat(
            jdbc.queryForObject(
                "select handed_back_at is not null and received_at is not null and repaired_at is"
                    + " not null from warranty_claim where id=?",
                Boolean.class,
                claim))
        .isTrue();
  }

  @Test
  void campaignSnapshotSurvivesLaterEdits() {
    login(seller);
    Long promotion =
        store.promotion(
            null,
            product,
            "Original sale",
            "PERCENTAGE",
            new BigDecimal("10"),
            Instant.now().minusSeconds(5),
            Instant.now().plusSeconds(600),
            null,
            null,
            true);
    var order = order(1);
    login(seller);
    jdbc.update("update promotion set name='Changed',discount_value=50 where id=?", promotion);
    var applied = lifecycleApi.appliedPromotions(order.id()).getFirst();
    assertThat(applied.name()).isEqualTo("Original sale");
    assertThat(applied.discountValue()).isEqualByComparingTo("10");
    assertThat(applied.unitDiscount()).isEqualByComparingTo("12");
  }

  @Test
  void refundCorrectionLinksReturnAndCanSettleDifference() {
    var order = order(2);
    complete(order);
    login(customer);
    Long request = store.requestReturn(order.items().getFirst().id(), 1, "Return", null);
    login(seller);
    store.resolveReturn(request, true, false, "refund-" + request, true);
    Long refund =
        jdbc.queryForObject("select id from refund where return_request_id=?", Long.class, request);
    Long correction =
        lifecycle.correctCash(
            "REFUND", refund, new BigDecimal("60"), "correction-" + request, "Wrong amount");
    assertThat(
            lifecycle.correctCash(
                "REFUND", refund, new BigDecimal("60"), "correction-" + request, "Wrong amount"))
        .isEqualTo(correction);
    assertThat(
            jdbc.queryForObject(
                "select refund_review from return_request where id=?", Boolean.class, request))
        .isTrue();
    lifecycle.settleReturnRefund(request, new BigDecimal("60"), "settle-" + request);
    Long replacementRefund =
        jdbc.queryForObject(
            "select replacement_refund_id from cash_adjustment where id=?", Long.class, correction);
    assertThatThrownBy(
            () ->
                lifecycle.correctCash(
                    "REFUND",
                    replacementRefund,
                    new BigDecimal("100"),
                    "over-return-" + request,
                    "Too much"))
        .hasMessageContaining("vượt quyền hoàn");
    assertThat(
            jdbc.queryForObject(
                "select count(*) from cash_adjustment where refund_id=?",
                Integer.class,
                replacementRefund))
        .isZero();
    assertThat(
            jdbc.queryForObject(
                "select refund_review from return_request where id=?", Boolean.class, request))
        .isFalse();
    assertThat(
            jdbc.queryForObject("select amount from refund where id=?", BigDecimal.class, refund))
        .isEqualByComparingTo("120");
    assertThatThrownBy(
            () ->
                lifecycle.correctCash(
                    "REFUND", refund, BigDecimal.ZERO, "again-" + request, "Duplicate"))
        .hasMessageContaining("đã được đảo");
  }

  @Test
  void receiptCorrectionUpdatesBalanceAndCashReport() {
    Instant from = Instant.now();
    var order = order(1);
    complete(order);
    login(seller);
    Long receipt =
        jdbc.queryForObject("select id from payment where order_id=?", Long.class, order.id());
    lifecycle.correctCash(
        "RECEIPT", receipt, new BigDecimal("80"), "receipt-correct-" + receipt, "Actually eighty");
    assertThat(orders.admin(order.id()).paymentReview()).isTrue();
    store.collect(order.id(), new BigDecimal("40"), "remaining-" + receipt);
    assertThat(orders.admin(order.id()).paymentReview()).isFalse();
    assertThat(
            store.ledger(order.id()).stream()
                .filter(l -> l.kind().equals("REVERSE_RECEIPT"))
                .toList())
        .hasSize(1);
    assertThat(
            dashboard.get(from, Instant.now().plusSeconds(1)).revenue().stream()
                .map(v -> v.amount())
                .reduce(BigDecimal.ZERO, BigDecimal::add))
        .isEqualByComparingTo("120");
  }

  @Test
  void correctionCannotMakeRefundUnfunded() {
    var order = order(1);
    complete(order);
    login(customer);
    Long request = store.requestReturn(order.items().getFirst().id(), 1, "Return", null);
    login(seller);
    store.resolveReturn(request, true, false, "refund-full-" + request, true);
    Long receipt =
        jdbc.queryForObject("select id from payment where order_id=?", Long.class, order.id());
    assertThatThrownBy(
            () ->
                lifecycle.correctCash(
                    "RECEIPT", receipt, new BigDecimal("80"), "bad-" + receipt, "Wrong"))
        .hasMessageContaining("vượt giới hạn");
    assertThat(
            jdbc.queryForObject(
                "select count(*) from cash_adjustment where payment_id=?", Integer.class, receipt))
        .isZero();
  }

  @Test
  void stocktakeDetectsAndAuditsDrift() {
    login(seller);
    jdbc.update("update product set stock_quantity=999 where id=?", product);
    var balance = lifecycle.reconcile(product);
    assertThat(balance.productStock()).isEqualTo(999);
    assertThat(balance.variantStock()).isEqualTo(5);
    lifecycle.reconcileProductTotal(product, "Aggregate repair");
    lifecycle.stocktake(variant, 3, "Counted three");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product where id=?", Integer.class, product))
        .isEqualTo(3);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from inventory_check where product_id=?", Integer.class, product))
        .isEqualTo(2);
  }

  @Test
  void vehicleCountAccountsForUnassignedReservations() {
    registeredBike();
    login(seller);
    assertThat(lifecycle.reconcile(product).variants().getFirst().difference()).isEqualTo(4);
    assertThatThrownBy(() -> lifecycle.stocktake(variant, 5, "Unregistered"))
        .hasMessageContaining("số khung");
    for (int n = 0; n < 4; n++) {
      String suffix = UUID.randomUUID().toString().substring(0, 8);
      store.receiveVehicle(variant, "CH" + suffix, "EN" + suffix, false);
    }
    assertThat(lifecycle.reconcile(product).variants().getFirst().difference()).isZero();
    order(1);
    login(seller);
    var held = lifecycle.reconcile(product).variants().getFirst();
    assertThat(held.expectedSellable()).isEqualTo(4);
    assertThat(held.recordedSellable()).isEqualTo(4);
  }

  @Test
  void schemaRejectsInvalidCoreValues() {
    assertThatThrownBy(
            () -> jdbc.update("update product_variant set price=null where id=?", variant))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(
            () -> jdbc.update("update product_variant set warranty_months=-1 where id=?", variant))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "insert into"
                        + " promotion(product_id,name,type,discount_value,start_at,end_at,active)"
                        + " values (?,'Bad','PERCENTAGE',101,now(),now()+interval '1 day',true)",
                    product))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
  }

  @Test
  void outboxBackoffDeadStateAndAuditedRetry() {
    login(seller);
    Long id =
        jdbc.queryForObject(
            "insert into outbox_event(type,payload,attempts,created_at,status,next_attempt_at)"
                + " values ('ORDER_PLACED','invalid json',0,now(),'PENDING',now()) returning id",
            Long.class);
    for (int attempt = 1; attempt <= 8; attempt++) {
      for (int spin = 0;
          spin < 20
              && jdbc.queryForObject(
                      "select attempts from outbox_event where id=?", Integer.class, id)
                  < attempt;
          spin++) outbox.process();
      assertThat(
              jdbc.queryForObject(
                  "select attempts from outbox_event where id=?", Integer.class, id))
          .isEqualTo(attempt);
      assertThat(
              jdbc.queryForObject(
                  "select next_attempt_at>now() from outbox_event where id=?", Boolean.class, id))
          .isTrue();
      jdbc.update(
          "update outbox_event set next_attempt_at=now()-interval '1 second' where id=?", id);
    }
    assertThat(jdbc.queryForObject("select status from outbox_event where id=?", String.class, id))
        .isEqualTo("DEAD");
    outbox.process();
    assertThat(
            jdbc.queryForObject("select attempts from outbox_event where id=?", Integer.class, id))
        .isEqualTo(8);
    lifecycle.retryOutbox(id, "Corrected payload");
    jdbc.update(
        "update outbox_event set payload=? where id=?",
        "{\"userId\":" + customer + ",\"revision\":null,\"items\":[]}",
        id);
    for (int spin = 0;
        spin < 20
            && !jdbc.queryForObject(
                "select status='DONE' from outbox_event where id=?", Boolean.class, id);
        spin++) outbox.process();
    assertThat(jdbc.queryForObject("select status from outbox_event where id=?", String.class, id))
        .isEqualTo("DONE");
    assertThat(
            jdbc.queryForObject(
                "select last_retried_by_id from outbox_event where id=?", Long.class, id))
        .isEqualTo(seller);
  }

  @Test
  void wishlistIsUniquePerUserAndCanBeRemoved() {
    login(customer);
    var input = new vn.motoshop.api.WishlistController.Input(product, variant);
    var saved = wishlist.save(input);
    assertThat(wishlist.save(input).id()).isEqualTo(saved.id());
    assertThat(wishlist.list(0)).hasSize(1);
    wishlist.remove(saved.id());
    assertThat(wishlist.list(0)).isEmpty();
  }

  @Test
  void compatibilityKeepsModelYearAndVariantAndCanBeQueried() {
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Long bike =
        jdbc.queryForObject(
            "insert into"
                + " product(sku,name,slug,product_type,brand_id,category_id,price,stock_quantity,status)"
                + " select ?,?,?,'MOTORBIKE',brand_id,category_id,100,0,'ACTIVE' from product where"
                + " id=? returning id",
            Long.class,
            "BIKE" + suffix,
            "Bike",
            "bike" + suffix,
            product);
    login(seller);
    api.fitments(
        product, List.of(new vn.motoshop.api.StoreController.FitmentInput(bike, 2026, null)));
    var result = api.fitments(product);
    assertThat(result).hasSize(1);
    assertThat(result.getFirst().modelYear()).isEqualTo(2026);
    assertThat(result.getFirst().vehicleId()).isEqualTo(bike);
  }

  @Test
  void stockTransferKeepsProductTotalAndTracksBothMovements() {
    login(seller);
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Long target =
        store
            .saveVariant(
                product,
                null,
                "V2" + suffix,
                "Black M",
                "black",
                "Black",
                "M",
                new BigDecimal("100"),
                0,
                6,
                true)
            .id();
    store.transferStock(variant, target, 2, null);
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product where id=?", Integer.class, product))
        .isEqualTo(5);
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, target))
        .isEqualTo(2);
    store.adjustStock(target, 3, "RECEIVE");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product where id=?", Integer.class, product))
        .isEqualTo(8);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from stock_movement where product_id=?", Integer.class, product))
        .isEqualTo(3);
  }

  @Test
  void twoCustomersCannotOversellSameVariant() throws Exception {
    Long second = user("second" + UUID.randomUUID().toString().substring(0, 7), "ROLE_CUSTOMER");
    login(customer);
    carts.add(new CartRequests.Item(product, 3, "black", variant));
    var firstCart = cartStore.snapshot(customer);
    login(second);
    carts.add(new CartRequests.Item(product, 3, "black", variant));
    var secondCart = cartStore.snapshot(second);
    var barrier = new java.util.concurrent.CyclicBarrier(2);
    try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var futures = new ArrayList<java.util.concurrent.Future<Boolean>>();
      for (var pair : List.of(Map.entry(customer, firstCart), Map.entry(second, secondCart))) {
        futures.add(
            executor.submit(
                () -> {
                  login(pair.getKey());
                  barrier.await();
                  try {
                    orders.place(pair.getValue(), request(UUID.randomUUID()));
                    return true;
                  } catch (vn.motoshop.exception.ApiException expected) {
                    return false;
                  } finally {
                    SecurityContextHolder.clearContext();
                  }
                }));
      }
      int successful = 0;
      for (var future : futures) if (future.get()) successful++;
      assertThat(successful).isEqualTo(1);
    }
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(2);
  }

  @Test
  void cancelledPaidOrderHasSeparateCashRefund() {
    var o = order(1);
    login(seller);
    store.collect(o.id(), o.totalAmount(), "paid" + o.id());
    orders.transition(o.id(), OrderStatus.CANCELLED);
    Long refund = store.refundCancelled(o.id(), o.totalAmount(), "refund" + o.id());
    assertThat(store.refundCancelled(o.id(), o.totalAmount(), "refund" + o.id())).isEqualTo(refund);
    assertThatThrownBy(() -> store.refundCancelled(o.id(), BigDecimal.ONE, "extra" + o.id()))
        .hasMessageContaining("hoàn");
  }

  @Test
  void savedAddressSnapshotAndPickupAreSupported() {
    login(customer);
    Long address = store.address(null, "Receiver", "0900000001", "Saved address", true);
    carts.add(new CartRequests.Item(product, 1, "black", variant));
    var o =
        checkout.place(
            new CheckoutRequest(
                UUID.randomUUID(),
                OrderType.RETAIL,
                PaymentMethod.COD,
                "Customer",
                "0900000000",
                null,
                null,
                address,
                "PICKUP",
                Instant.now().plusSeconds(3600)));
    store.address(address, "Changed", "0900000001", "Changed address", true);
    assertThat(orders.mine(o.id()).address()).isEqualTo("Saved address");
    login(seller);
    store.collect(o.id(), o.totalAmount(), "pickup" + o.id());
    orders.transition(o.id(), OrderStatus.CONFIRMED);
    assertThatThrownBy(() -> orders.transition(o.id(), OrderStatus.SHIPPING))
        .hasMessageContaining("trạng thái");
    orders.transition(o.id(), OrderStatus.READY_FOR_PICKUP);
    assertThat(orders.transition(o.id(), OrderStatus.DONE).status()).isEqualTo("DONE");
  }

  @Test
  void motorcycleNeedsChassisBeforeDeliveryAndReturnedUnitCanBeSoldAgain() {
    jdbc.update("update product set product_type='MOTORBIKE' where id=?", product);
    login(seller);
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Long unit = store.receiveVehicle(variant, "CHASSIS" + suffix, "ENGINE" + suffix, false);
    var o = order(1);
    login(seller);
    store.collect(o.id(), o.totalAmount(), "bike" + o.id());
    orders.transition(o.id(), OrderStatus.CONFIRMED);
    assertThatThrownBy(() -> orders.transition(o.id(), OrderStatus.READY_FOR_PICKUP))
        .hasMessageContaining("số khung");
    store.assignVehicle(unit, o.items().getFirst().id());
    orders.transition(o.id(), OrderStatus.READY_FOR_PICKUP);
    commerce.handover(
        o.id(),
        new CommerceOperationsService.Handover(
            "Buyer", "0900000000", true, true, true, true, true, "Documents", "Tools", null));
    orders.transition(o.id(), OrderStatus.DONE);
    login(customer);
    Long claim = store.warranty(o.items().getFirst().id(), unit, "Engine issue");
    assertThat(claim).isPositive();
    assertThatThrownBy(
            () -> store.requestReturn(o.items().getFirst().id(), 1, "Return bike", List.of(unit)))
        .hasMessageContaining("bảo hành");
    login(seller);
    lifecycle.warrantyTransition(claim, "REJECTED", "Customer chose return instead of warranty");
    login(customer);
    Long returned = store.requestReturn(o.items().getFirst().id(), 1, "Return bike", List.of(unit));
    login(seller);
    store.resolveReturn(returned, true, true, "bike-return" + o.id(), true);
    assertThat(
            jdbc.queryForObject("select status from vehicle_unit where id=?", String.class, unit))
        .isEqualTo("AVAILABLE");
    outbox.process();
    var next = order(1);
    login(seller);
    store.assignVehicle(unit, next.items().getFirst().id());
    assertThat(
            jdbc.queryForObject(
                "select count(*) from vehicle_assignment where vehicle_unit_id=?",
                Integer.class,
                unit))
        .isEqualTo(2);
  }

  @Test
  void variantCheckoutSnapshotsAndRetryCreatesOneOrder() {
    login(customer);
    carts.add(new CartRequests.Item(product, 2, "black", variant));
    UUID key = UUID.randomUUID();
    var first = checkout.place(request(key));
    var again = checkout.place(request(key));
    assertThat(again.id()).isEqualTo(first.id());
    assertThat(first.totalAmount()).isEqualByComparingTo("240");
    assertThat(first.items().getFirst().variantId()).isEqualTo(variant);
    assertThat(first.items().getFirst().size()).isEqualTo("L");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(3);
    outbox.process();
    assertThat(cartStore.snapshot(customer).items()).isEmpty();
  }

  @Test
  void cancelRestoresVariantAndCannotRestoreTwice() {
    var o = order(2);
    login(customer);
    orders.cancelMine(o.id());
    orders.cancelMine(o.id());
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
  }

  @Test
  void completionRequiresCashAndReceiptsAreIdempotent() {
    var o = order(1);
    login(seller);
    orders.transition(o.id(), OrderStatus.CONFIRMED);
    orders.transition(o.id(), OrderStatus.SHIPPING);
    assertThatThrownBy(() -> orders.transition(o.id(), OrderStatus.DONE))
        .hasMessageContaining("tiền mặt");
    Long receipt = store.collect(o.id(), o.totalAmount(), "r" + o.id());
    assertThat(store.collect(o.id(), o.totalAmount(), "r" + o.id())).isEqualTo(receipt);
    assertThatThrownBy(() -> store.collect(o.id(), BigDecimal.ONE, "extra" + o.id()))
        .hasMessageContaining("vượt");
    assertThat(orders.transition(o.id(), OrderStatus.DONE).status()).isEqualTo("DONE");
  }

  @Test
  void returnRefundAndRestockAreAtomicAndIdempotent() {
    var o = order(2);
    complete(o);
    login(customer);
    Long request = store.requestReturn(o.items().getFirst().id(), 1, "Wrong size", null);
    login(seller);
    store.resolveReturn(request, true, true, "return" + request, true);
    store.resolveReturn(request, true, true, "return" + request, true);
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(4);
    assertThat(
            jdbc.queryForObject(
                "select sum(amount) from refund where order_id=?", BigDecimal.class, o.id()))
        .isEqualByComparingTo("120");
  }

  @Test
  void otherCustomerCannotReturnOrReadLedger() {
    var o = order(1);
    complete(o);
    login(user("other" + UUID.randomUUID().toString().substring(0, 7), "ROLE_CUSTOMER"));
    assertThatThrownBy(() -> store.requestReturn(o.items().getFirst().id(), 1, "x", null))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    assertThatThrownBy(() -> store.ledger(o.id()))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
  }

  @Test
  void warrantyUsesTermCapturedAtSale() {
    var o = order(1);
    complete(o);
    jdbc.update("update product_variant set warranty_months=0 where id=?", variant);
    login(customer);
    assertThat(store.warranty(o.items().getFirst().id(), null, "Broken")).isPositive();
  }

  @Test
  void cashOnlyRejectsSimulatedBankingAndCustomerCannotCollect() {
    login(customer);
    carts.add(new CartRequests.Item(product, 1, "black", variant));
    assertThatThrownBy(
            () ->
                checkout.place(
                    new CheckoutRequest(
                        UUID.randomUUID(),
                        OrderType.RETAIL,
                        PaymentMethod.BANKING,
                        "Customer",
                        "0900000000",
                        "Address",
                        null)))
        .hasMessageContaining("tiền mặt");
    var o = checkout.place(request(UUID.randomUUID()));
    assertThatThrownBy(() -> store.collect(o.id(), BigDecimal.ONE, "unauthorized"))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
  }

  @Test
  void giftAndDiscountReserveStockAndCancelRestoresBoth() {
    login(seller);
    store.promotion(
        null,
        product,
        "Sale",
        "PERCENTAGE",
        new BigDecimal("10"),
        Instant.now().minusSeconds(10),
        Instant.now().plusSeconds(600),
        null,
        null,
        true);
    store.promotion(
        null,
        product,
        "Gift",
        "GIFT",
        BigDecimal.ZERO,
        Instant.now().minusSeconds(10),
        Instant.now().plusSeconds(600),
        variant,
        1,
        true);
    var o = order(1);
    assertThat(o.items()).hasSize(2);
    assertThat(o.totalAmount()).isEqualByComparingTo("108");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(3);
    orders.cancelMine(o.id());
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
  }

  @Test
  void chatDraftDoesNotReserveAndConfirmationIsIdempotent() {
    login(customer);
    int before =
        jdbc.queryForObject(
            "select stock_quantity from product_variant where id=?", Integer.class, variant);
    var draft = chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 2)));
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(before);
    var confirmation = new ChatOrderService.Confirm(request(draft.id()), true, true);
    var placed = chatOrders.confirm(draft.id(), confirmation);
    assertThat(placed.status()).isEqualTo("NEW");
    assertThat(placed.totalAmount()).isEqualByComparingTo(draft.quote().subtotal());
    assertThat(chatOrders.confirm(draft.id(), confirmation).id()).isEqualTo(placed.id());
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(before - 2);
  }

  @Test
  void chatPriceChangeRollsBackOrderStockAndOutbox() {
    login(customer);
    var draft = chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 1)));
    jdbc.update("update product_variant set price=price+1 where id=?", variant);
    long count = jdbc.queryForObject("select count(*) from orders", Long.class);
    assertThatThrownBy(
            () ->
                chatOrders.confirm(
                    draft.id(), new ChatOrderService.Confirm(request(draft.id()), true, true)))
        .hasMessageContaining("thay đổi");
    assertThat(jdbc.queryForObject("select count(*) from orders", Long.class)).isEqualTo(count);
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
  }

  @Test
  void chatDraftRequiresOwnerAcknowledgementAndUnexpiredQuote() {
    login(customer);
    var d = chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 1)));
    assertThatThrownBy(
            () ->
                chatOrders.confirm(
                    d.id(), new ChatOrderService.Confirm(request(d.id()), false, true)))
        .hasMessageContaining("xác nhận");
    Long other = user("other" + UUID.randomUUID().toString().substring(0, 8), "ROLE_CUSTOMER");
    login(other);
    assertThatThrownBy(
            () ->
                chatOrders.confirm(
                    d.id(), new ChatOrderService.Confirm(request(d.id()), true, true)))
        .isInstanceOf(vn.motoshop.exception.ApiException.class);
    login(customer);
    jdbc.update(
        "update chat_order_draft set created_at=now()-interval '1 hour',expires_at=now()-interval"
            + " '1 minute' where id=?",
        d.id());
    assertThatThrownBy(
            () ->
                chatOrders.confirm(
                    d.id(), new ChatOrderService.Confirm(request(d.id()), true, true)))
        .hasMessageContaining("hết hạn");
  }

  @Test
  void expensiveChatOrderMustBeCollectedAtStore() {
    jdbc.update("update product_variant set price=25000000 where id=?", variant);
    login(customer);
    var d = chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 1)));
    assertThat(d.quote().highValue()).isTrue();
    assertThatThrownBy(
            () ->
                chatOrders.confirm(
                    d.id(), new ChatOrderService.Confirm(request(d.id()), true, true)))
        .hasMessageContaining("cửa hàng");
    var request =
        new CheckoutRequest(
            d.id(),
            OrderType.RETAIL,
            PaymentMethod.COD,
            "Customer",
            "0900000000",
            "Store",
            null,
            null,
            "PICKUP",
            Instant.now().plusSeconds(3600));
    assertThat(
            chatOrders
                .confirm(d.id(), new ChatOrderService.Confirm(request, true, true))
                .fulfillmentMethod())
        .isEqualTo("PICKUP");
  }

  @Test
  void cancelledDraftAndInsufficientStockCannotCreateOrder() {
    login(customer);
    assertThatThrownBy(
            () -> chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 6))))
        .hasMessageContaining("đủ hàng");
    var d = chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 1)));
    chatOrders.cancel(d.id());
    assertThatThrownBy(
            () ->
                chatOrders.confirm(
                    d.id(), new ChatOrderService.Confirm(request(d.id()), true, true)))
        .hasMessageContaining("hủy");
  }

  @Test
  void passwordResetRequiresAdminAndIsSingleUseInvalidatingOldCredentials() {
    String hash = passwordEncoder.encode("Original123!");
    jdbc.update("update users set password_hash=? where id=?", hash, customer);
    login(customer);
    String oldToken = jwt.issue(customer);
    String email = users.findById(customer).orElseThrow().getEmail();
    accountSecurity.request(email);
    UUID id =
        jdbc.queryForObject("select id from password_reset where user_id=?", UUID.class, customer);
    assertThatThrownBy(() -> accountSecurity.issue(id, "verified"))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
    login(seller);
    String token = accountSecurity.issue(id, "Verified registered email and phone in person");
    SecurityContextHolder.clearContext();
    accountSecurity.reset(token, "Updated123!");
    var user = users.findById(customer).orElseThrow();
    assertThat(passwordEncoder.matches("Updated123!", user.getPasswordHash())).isTrue();
    assertThat(jwt.credentialsValid(oldToken, user.getCredentialsChangedAt())).isFalse();
    assertThatThrownBy(() -> accountSecurity.reset(token, "Another123!"))
        .hasMessageContaining("hết hạn");
  }

  @Test
  void changePasswordChecksOldPasswordAndRevokesRefreshTokens() {
    jdbc.update(
        "update users set password_hash=? where id=?",
        passwordEncoder.encode("Original123!"),
        customer);
    login(customer);
    assertThatThrownBy(() -> accountSecurity.changePassword("incorrect", "Changed123!"))
        .hasMessageContaining("không đúng");
    accountSecurity.changePassword("Original123!", "Changed123!");
    var u = users.findById(customer).orElseThrow();
    assertThat(u.getCredentialsChangedAt()).isNotNull();
    assertThat(passwordEncoder.matches("Changed123!", u.getPasswordHash())).isTrue();
  }

  @Test
  void customerCannotPrepareChatOrderAsAdmin() {
    login(seller);
    assertThatThrownBy(
            () -> chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 1))))
        .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
  }

  @Test
  void unpublishedPriceCannotBePurchasedOrQuotedAsFree() {
    jdbc.update("update product_variant set price=0 where id=?", variant);
    login(customer);
    assertThatThrownBy(() -> carts.add(new CartRequests.Item(product, 1, "black", variant)))
        .hasMessageContaining("báo giá");
    assertThatThrownBy(
            () -> chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 1))))
        .hasMessageContaining("báo giá");
    assertThat(
            jdbc.queryForObject("select price from product where id=?", BigDecimal.class, product))
        .isEqualByComparingTo(BigDecimal.ZERO);
  }

  @Test
  void orderKeepsEditionNameAfterCatalogRenameAndChatRequiresNewQuote() {
    var o = order(1);
    String before = o.items().getFirst().variantName();
    assertThat(before).isEqualTo("Black L");
    login(customer);
    var d = chatOrders.prepare(List.of(new ChatOrderService.Input(product, variant, 1)));
    jdbc.update("update product_variant set name='Changed edition' where id=?", variant);
    assertThat(orders.mine(o.id()).items().getFirst().variantName()).isEqualTo(before);
    assertThatThrownBy(
            () ->
                chatOrders.confirm(
                    d.id(), new ChatOrderService.Confirm(request(d.id()), true, true)))
        .hasMessageContaining("thay đổi");
  }

  @Autowired CommerceOperationsService commerce;
  @Autowired CounterSalesService counter;
  @Autowired NegotiatedQuoteService negotiated;
  @Autowired ReservationExpiryService expiration;
  @Autowired vn.motoshop.api.SaleDocumentsController documents;

  @Test
  void purchaseReceivingIsAtomicIdempotentAndCalculatesWeightedCost() {
    login(seller);
    commerce.openingCost(variant, new BigDecimal("60"), "Opening invoice");
    Long supplier = commerce.supplier(null, "Local Supplier", "0900000000", null, null, true);
    Long receipt =
        commerce.purchase(
            new CommerceOperationsService.Purchase(
                supplier,
                "P-" + UUID.randomUUID(),
                "Test",
                List.of(
                    new CommerceOperationsService.PurchaseLine(
                        variant, 2, new BigDecimal("100"), List.of()))));
    commerce.receivePurchase(receipt);
    commerce.receivePurchase(receipt);
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(7);
    assertThat(
            jdbc.queryForObject(
                "select average_cost from product_variant where id=?", BigDecimal.class, variant))
        .isEqualByComparingTo("71.43");
    assertThat(commerce.purchaseDetails(receipt)).hasSize(1);
    assertThatThrownBy(() -> commerce.cancelPurchase(receipt))
        .hasMessageContaining("chưa nhập kho");
  }

  @Test
  void purchaseRejectsDuplicateChassisWithoutChangingStock() {
    login(seller);
    jdbc.update("update product set product_type='MOTORBIKE' where id=?", product);
    String serial = UUID.randomUUID().toString();
    Long supplier = commerce.supplier(null, "Supplier", null, null, null, true);
    Long receipt =
        commerce.purchase(
            new CommerceOperationsService.Purchase(
                supplier,
                "P-" + serial,
                null,
                List.of(
                    new CommerceOperationsService.PurchaseLine(
                        variant,
                        2,
                        new BigDecimal("70"),
                        List.of(
                            new CommerceOperationsService.Serial(serial, "E-" + serial),
                            new CommerceOperationsService.Serial(serial, "E2-" + serial))))));
    assertThatThrownBy(() -> commerce.receivePurchase(receipt))
        .isInstanceOf(RuntimeException.class);
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from vehicle_unit where variant_id=?", Long.class, variant))
        .isZero();
    assertThat(
            jdbc.queryForObject(
                "select status from purchase_receipt where id=?", String.class, receipt))
        .isEqualTo("DRAFT");
  }

  @Test
  void negotiatedQuoteSellsUnpublishedPriceWithoutChangingCatalogAndChecksOwner() {
    login(seller);
    jdbc.update("update product_variant set price=0 where id=?", variant);
    Long quote =
        negotiated.offer(
            new NegotiatedQuoteService.Offer(
                customer,
                variant,
                1,
                new BigDecimal("140"),
                Instant.now().plusSeconds(3600),
                "Agreed price"));
    Long other = user("other" + UUID.randomUUID(), "ROLE_CUSTOMER");
    login(other);
    assertThatThrownBy(() -> negotiated.prepare(quote)).hasMessageContaining("tìm");
    login(customer);
    UUID draft = negotiated.prepare(quote);
    var o = chatOrders.confirm(draft, new ChatOrderService.Confirm(request(draft), true, true));
    assertThat(o.totalAmount()).isEqualByComparingTo("140");
    assertThat(
            chatOrders
                .confirm(draft, new ChatOrderService.Confirm(request(draft), true, true))
                .id())
        .isEqualTo(o.id());
    assertThat(
            jdbc.queryForObject(
                "select price from product_variant where id=?", BigDecimal.class, variant))
        .isEqualByComparingTo("0");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(4);
    assertThat(
            jdbc.queryForObject(
                "select admin_quote_id from order_item where order_id=?", Long.class, o.id()))
        .isEqualTo(quote);
  }

  @Test
  void withdrawnQuoteCannotCreateOrder() {
    login(seller);
    Long q =
        negotiated.offer(
            new NegotiatedQuoteService.Offer(
                customer,
                variant,
                1,
                new BigDecimal("110"),
                Instant.now().plusSeconds(3600),
                null));
    login(customer);
    UUID draft = negotiated.prepare(q);
    login(seller);
    negotiated.cancel(q);
    login(customer);
    assertThatThrownBy(
            () ->
                chatOrders.confirm(draft, new ChatOrderService.Confirm(request(draft), true, true)))
        .hasMessageContaining("hiệu lực");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
  }

  @Test
  void counterSaleDoesNotConsumeOnlineCartAndRetryIsIdempotent() {
    login(customer);
    carts.add(new CartRequests.Item(product, 1, "black", variant));
    login(seller);
    UUID key = UUID.randomUUID();
    var sale =
        new CounterSalesService.Sale(
            key,
            customer,
            "Buyer",
            "0900000000",
            List.of(new CounterSalesService.Line(product, variant, 1, List.of())),
            new BigDecimal("120"),
            "At counter");
    var o = counter.sell(sale);
    assertThat(counter.sell(sale).id()).isEqualTo(o.id());
    assertThat(o.status()).isEqualTo("READY_FOR_PICKUP");
    assertThat(
            jdbc.queryForObject(
                "select count(*) from payment where order_id=?", Long.class, o.id()))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from outbox_event where order_id=? and type='ORDER_PLACED'",
                Long.class,
                o.id()))
        .isZero();
    assertThat(cartStore.snapshot(customer).items()).hasSize(1);
    assertThat(jdbc.queryForObject("select channel from orders where id=?", String.class, o.id()))
        .isEqualTo("COUNTER");
  }

  @Test
  void expirationRestoresReservedStockOnceAndPreservesPaidOrder() {
    var o = order(1);
    jdbc.update("update orders set reserved_until=now()-interval '1 minute' where id=?", o.id());
    SecurityContextHolder.clearContext();
    expiration.expire();
    expiration.expire();
    assertThat(jdbc.queryForObject("select status from orders where id=?", String.class, o.id()))
        .isEqualTo("CANCELLED");
    assertThat(
            jdbc.queryForObject(
                "select stock_quantity from product_variant where id=?", Integer.class, variant))
        .isEqualTo(5);
    var paid = order(1);
    login(seller);
    store.collect(paid.id(), paid.totalAmount(), "paid-" + paid.id());
    jdbc.update("update orders set reserved_until=now()-interval '1 minute' where id=?", paid.id());
    SecurityContextHolder.clearContext();
    expiration.expire();
    assertThat(jdbc.queryForObject("select status from orders where id=?", String.class, paid.id()))
        .isEqualTo("NEW");
  }

  @Test
  void appointmentsPreventOverlapAllowRescheduleAndProtectOwner() {
    login(customer);
    Instant start = Instant.now().plusSeconds(7200);
    Long a =
        commerce.appointment(
            new CommerceOperationsService.AppointmentInput(
                product,
                "CONSULTATION",
                start,
                start.plusSeconds(1800),
                "Buyer",
                "0900000000",
                null));
    assertThatThrownBy(
            () ->
                commerce.appointment(
                    new CommerceOperationsService.AppointmentInput(
                        product,
                        "CONSULTATION",
                        start,
                        start.plusSeconds(900),
                        "Buyer",
                        "0900000000",
                        null)))
        .hasMessageContaining("Khung giờ");
    Long other = user("schedule" + UUID.randomUUID(), "ROLE_CUSTOMER");
    login(other);
    assertThatThrownBy(
            () -> commerce.reschedule(a, start.plusSeconds(3600), start.plusSeconds(5400)))
        .hasMessageContaining("tìm");
    login(seller);
    commerce.appointmentStatus(a, "CONFIRMED");
    login(customer);
    commerce.reschedule(a, start.plusSeconds(3600), start.plusSeconds(5400));
    assertThat(jdbc.queryForObject("select status from appointment where id=?", String.class, a))
        .isEqualTo("REQUESTED");
  }

  @Test
  void customerSupportMessagesArePrivateAndConversationCannotBeForged() {
    login(customer);
    Long ticket =
        commerce.ticket(
            new CommerceOperationsService.TicketInput(
                null, null, null, "Need help", "First message"));
    Long other = user("support" + UUID.randomUUID(), "ROLE_CUSTOMER");
    login(other);
    assertThatThrownBy(() -> commerce.messages(ticket)).hasMessageContaining("tìm");
    login(seller);
    commerce.message(ticket, "Answer");
    assertThat(commerce.messages(ticket)).hasSize(2);
    login(customer);
    assertThat(commerce.mine("notifications")).isNotEmpty();
    assertThatThrownBy(
            () ->
                commerce.ticket(
                    new CommerceOperationsService.TicketInput(
                        null, null, UUID.randomUUID().toString(), "Forged", "Body")))
        .hasMessageContaining("hội thoại");
  }

  @Test
  void passwordResetQueuesEncryptedSecretAndPublicListsNeverExposeIt() {
    login(customer);
    accountSecurity.request(users.findById(customer).orElseThrow().getEmail());
    var notification =
        jdbc.queryForMap(
            "select * from store_notification where recipient_id=? order by id desc limit 1",
            customer);
    assertThat(notification.get("email_status")).isEqualTo("UNCONFIGURED");
    assertThat((String) notification.get("encrypted_email_body")).doesNotContain("token=");
    assertThat(commerce.mine("notifications").getFirst())
        .doesNotContainKeys("encrypted_email_body", "token_hash");
    assertThat(
            jdbc.queryForObject(
                "select token_hash from password_reset where user_id=?", String.class, customer))
        .hasSize(64);
  }

  @Test
  void profitReportsUnknownCostsInsteadOfInventingProfit() {
    var o = order(1);
    complete(o);
    login(seller);
    var report = commerce.profit(Instant.now().minusSeconds(3600), Instant.now().plusSeconds(1));
    assertThat(((Number) report.get("unknown_cost_lines")).longValue()).isPositive();
    assertThat(report.get("profit")).isNull();
    assertThat(documents.document(o.id())).isNotNull();
  }

  @Test
  void deliveredMotorcycleRequiresHandoverAndServicesHaveIdempotentCashLedger() {
    login(seller);
    jdbc.update("update product set product_type='MOTORBIKE' where id=?", product);
    Long vehicle =
        store.receiveVehicle(variant, "C-" + UUID.randomUUID(), "E-" + UUID.randomUUID(), false);
    login(customer);
    var request =
        new CheckoutRequest(
            UUID.randomUUID(),
            OrderType.RETAIL,
            PaymentMethod.COD,
            "Buyer",
            "0900000000",
            "Store",
            null,
            null,
            "PICKUP",
            Instant.now().plusSeconds(3600));
    var o =
        orders.place(
            new CartStore.Snapshot(
                customer,
                null,
                List.of(new vn.motoshop.document.Cart.Line(product, null, 1, variant))),
            request);
    login(seller);
    orders.transition(o.id(), OrderStatus.CONFIRMED);
    store.assignVehicle(vehicle, o.items().getFirst().id());
    store.collect(o.id(), o.totalAmount(), "bike-" + o.id());
    orders.transition(o.id(), OrderStatus.READY_FOR_PICKUP);
    assertThatThrownBy(() -> orders.transition(o.id(), OrderStatus.DONE))
        .hasMessageContaining("bàn giao");
    commerce.handover(
        o.id(),
        new CommerceOperationsService.Handover(
            "Buyer", "0900000000", true, true, true, true, true, "Warranty card", "Tools", null));
    orders.transition(o.id(), OrderStatus.DONE);
    login(customer);
    Long service =
        commerce.service(
            new CommerceOperationsService.ServiceInput(
                vehicle, "MAINTENANCE", 1000, null, "First maintenance"));
    login(seller);
    commerce.serviceUpdate(
        service, new CommerceOperationsService.ServiceUpdate("RECEIVED", null, null, null, null));
    commerce.serviceUpdate(
        service,
        new CommerceOperationsService.ServiceUpdate(
            "READY", "Checked", new BigDecimal("50"), Instant.now().plusSeconds(86400), List.of()));
    UUID key = UUID.randomUUID();
    commerce.collectService(service, new BigDecimal("50"), key, "Cash maintenance");
    commerce.collectService(service, new BigDecimal("50"), key, "Cash maintenance");
    assertThat(
            jdbc.queryForObject(
                "select count(*) from service_cash_entry where job_id=?", Long.class, service))
        .isEqualTo(1);
    Long entry =
        jdbc.queryForObject(
            "select id from service_cash_entry where job_id=?", Long.class, service);
    UUID reverse = UUID.randomUUID();
    commerce.reverseServiceCash(service, entry, reverse, "Wrong receipt");
    commerce.reverseServiceCash(service, entry, reverse, "Wrong receipt");
    assertThatThrownBy(
            () ->
                commerce.serviceUpdate(
                    service,
                    new CommerceOperationsService.ServiceUpdate(
                        "RETURNED", null, null, null, null)))
        .hasMessageContaining("thu đủ");
    commerce.collectService(service, new BigDecimal("50"), UUID.randomUUID(), "Correct cash");
    commerce.serviceUpdate(
        service, new CommerceOperationsService.ServiceUpdate("RETURNED", null, null, null, null));
    login(customer);
    assertThat(commerce.serviceDetails(service)).containsKey("history");
    assertThat(commerce.vehicles()).extracting(row -> row.get("id")).contains(vehicle);
  }

  @Test
  void damagedReturnRemovesRevenueButKeepsTheLostCost() {
    login(seller);
    commerce.openingCost(variant, new BigDecimal("60"), "Opening invoice");
    var o = order(1);
    complete(o);
    login(customer);
    Long returned = store.requestReturn(o.items().getFirst().id(), 1, "Damaged product", List.of());
    login(seller);
    store.resolveReturn(returned, true, false, "return-cost-" + o.id(), true);
    jdbc.update("update orders set delivered_at='2021-04-11T12:00:00Z' where id=?", o.id());
    var report =
        commerce.profit(
            Instant.parse("2021-04-11T00:00:00Z"), Instant.parse("2021-04-12T00:00:00Z"));
    assertThat((BigDecimal) report.get("net_sales")).isEqualByComparingTo("0");
    assertThat((BigDecimal) report.get("known_cost")).isEqualByComparingTo("60");
    assertThat((BigDecimal) report.get("profit")).isEqualByComparingTo("-60");
  }

  @Autowired MediaMigrationService imageMigration;
  @Autowired MediaService media;

  @Test
  void imageMigrationUpdatesBothDatabasesIdempotentlyAndKeepsMissingLocalUrls() {
    String old = "/catalog/image-" + product + ".png",
        url = "https://res.cloudinary.com/test/image/upload/v1/" + product + ".png";
    jdbc.update("update product set thumbnail_url=? where id=?", old, product);
    mongo
        .getCollection("product_details")
        .insertOne(
            new org.bson.Document("_id", "media-" + product)
                .append("productId", product)
                .append("revision", 0L)
                .append("gallery", List.of(old, "/catalog/not-uploaded.png"))
                .append(
                    "colors", List.of(new org.bson.Document("code", "black").append("image", old)))
                .append("description", "Keep description"));
    mongo
        .getCollection("reviews")
        .insertOne(
            new org.bson.Document("_id", "media-review-" + product)
                .append("images", List.of(old))
                .append("content", "Keep review"));
    imageMigration.rewriteReferences(Map.of(old, url));
    Long version =
        jdbc.queryForObject("select version from product where id=?", Long.class, product);
    imageMigration.rewriteReferences(Map.of(old, url));
    assertThat(
            jdbc.queryForObject(
                "select thumbnail_url from product where id=?", String.class, product))
        .isEqualTo(url);
    assertThat(jdbc.queryForObject("select version from product where id=?", Long.class, product))
        .isEqualTo(version);
    var detail =
        mongo
            .getCollection("product_details")
            .find(new org.bson.Document("_id", "media-" + product))
            .first();
    assertThat(detail.getList("gallery", String.class))
        .containsExactly(url, "/catalog/not-uploaded.png");
    assertThat(detail.get("description")).isEqualTo("Keep description");
    assertThat(((Number) detail.get("revision")).longValue()).isEqualTo(1);
    assertThat(
            mongo
                .getCollection("reviews")
                .find(new org.bson.Document("_id", "media-review-" + product))
                .first()
                .getList("images", String.class))
        .containsExactly(url);
  }

  @Test
  void imageReviewOwnershipIsCheckedAgainstSqlMediaRegistry() {
    String url = "https://res.cloudinary.com/test/image/upload/owned-" + product + ".png";
    jdbc.update(
        "insert into"
            + " media_asset(cloud_name,public_id,secure_url,checksum,purpose,uploaded_by_id,bytes,width,height,format)"
            + " values('test',?,?,?,'REVIEW',?,100,100,100,'png')",
        "owned-" + product,
        url,
        "a".repeat(64),
        customer);
    media.validateReviewImages(customer, List.of(url), List.of());
    assertThatThrownBy(() -> media.validateReviewImages(seller, List.of(url), List.of()))
        .hasMessageContaining("tài khoản của bạn");
  }

  @Autowired vn.motoshop.config.CloudinaryProperties cloudProperties;

  @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
  CloudinaryGateway cloudGateway;

  @Test
  void uploadedMediaResumesAndChangedLocalFilesKeepTheirPreviousUrlAliases() {
    String oldName = cloudProperties.getCloudName(),
        oldKey = cloudProperties.getApiKey(),
        oldSecret = cloudProperties.getApiSecret();
    try {
      cloudProperties.setCloudName("media-test");
      cloudProperties.setApiKey("test-key");
      cloudProperties.setApiSecret("test-secret");
      org.mockito.Mockito.doAnswer(
              invocation -> {
                byte[] bytes = invocation.getArgument(0);
                String publicId = invocation.getArgument(1);
                return new CloudinaryGateway.Uploaded(
                    publicId,
                    "https://res.cloudinary.com/media-test/image/upload/v1/" + publicId + ".png",
                    bytes.length,
                    100,
                    100,
                    "png");
              })
          .when(cloudGateway)
          .upload(
              org.mockito.ArgumentMatchers.any(byte[].class),
              org.mockito.ArgumentMatchers.anyString());
      String local = "/catalog/test-media-" + product + ".png";
      var first = media.store(new byte[] {1, 2, 3}, "MIGRATION", seller, local);
      var retry = media.store(new byte[] {1, 2, 3}, "MIGRATION", seller, local);
      assertThat(retry.get("id")).isEqualTo(first.get("id"));
      var changed = media.store(new byte[] {4, 5, 6}, "MIGRATION", seller, local);
      assertThat(changed.get("id")).isEqualTo(first.get("id"));
      assertThat(changed.get("url")).isNotEqualTo(first.get("url"));
      assertThat(media.urls())
          .containsEntry(local, changed.get("url").toString())
          .containsEntry(first.get("url").toString(), changed.get("url").toString());
      assertThat(
              jdbc.queryForObject(
                  "select count(*) from media_asset where cloud_name='media-test' and"
                      + " legacy_path=?",
                  Long.class,
                  local))
          .isEqualTo(1);
      org.mockito.Mockito.verify(cloudGateway, org.mockito.Mockito.times(2))
          .upload(
              org.mockito.ArgumentMatchers.any(byte[].class),
              org.mockito.ArgumentMatchers.anyString());
    } finally {
      cloudProperties.setCloudName(oldName);
      cloudProperties.setApiKey(oldKey);
      cloudProperties.setApiSecret(oldSecret);
    }
  }
}
