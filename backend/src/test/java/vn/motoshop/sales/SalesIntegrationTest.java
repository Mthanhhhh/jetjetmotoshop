package vn.motoshop.sales;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Supplier;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.*;
import org.springframework.test.web.servlet.MockMvc;
import vn.motoshop.document.ProductDetails;
import vn.motoshop.dto.CartRequests;
import vn.motoshop.dto.CheckoutRequest;
import vn.motoshop.dto.ConsultationRequestDto;
import vn.motoshop.dto.OrderDto;
import vn.motoshop.dto.ReviewRequest;
import vn.motoshop.entity.OrderStatus;
import vn.motoshop.entity.OrderType;
import vn.motoshop.entity.PaymentMethod;
import vn.motoshop.entity.User;
import vn.motoshop.exception.ApiException;
import vn.motoshop.mongo.CartRepository;
import vn.motoshop.mongo.ProductDetailsRepository;
import vn.motoshop.mongo.ReviewRepository;
import vn.motoshop.repository.OrderRepository;
import vn.motoshop.repository.UserRepository;
import vn.motoshop.security.JwtService;
import vn.motoshop.security.ShopPrincipal;
import vn.motoshop.service.CartService;
import vn.motoshop.service.CartStore;
import vn.motoshop.service.ChatOrderService;
import vn.motoshop.service.CheckoutService;
import vn.motoshop.service.ConsultationService;
import vn.motoshop.service.OrderService;
import vn.motoshop.service.ReviewService;
import vn.motoshop.tracking.TrackingPublisher;

@org.springframework.test.annotation.DirtiesContext(
    classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
@AutoConfigureMockMvc
@vn.motoshop.config.CloudDatabaseTest
class SalesIntegrationTest {
  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry r) {
    vn.motoshop.config.ExternalTestDatabases.configure(r, SalesIntegrationTest.class);
    r.add("spring.ai.model.embedding", () -> "none");
    r.add("app.vector.enabled", () -> false);
    r.add(
        "app.security.jwt-secret",
        () ->
            Base64.getEncoder()
                .encodeToString(
                    UUID.randomUUID()
                        .toString()
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    r.add("app.security.seed-demo-users", () -> false);
  }

  @Autowired CartService carts;
  @MockitoSpyBean CartStore cartStore;
  @Autowired CartRepository cartRepository;
  @Autowired CheckoutService checkout;
  @Autowired ChatOrderService chatOrders;
  @Autowired OrderService orders;
  @Autowired vn.motoshop.service.StoreBusinessService cash;
  @Autowired OrderRepository orderRepository;
  @Autowired ReviewService reviews;
  @Autowired ReviewRepository reviewRepository;
  @Autowired ProductDetailsRepository details;
  @Autowired ConsultationService consultations;
  @Autowired JwtService jwt;
  @Autowired MockMvc mvc;
  @Autowired MongoTemplate mongoTemplate;
  @Autowired UserRepository users;
  @Autowired JdbcTemplate jdbc;
  @Autowired PasswordEncoder encoder;

  @Test
  void reviewManagementResponsesExposeDtosWithoutInternalModerationActors() throws Exception {
    var document = new vn.motoshop.document.Review();
    document.setId("dto-" + UUID.randomUUID());
    document.setUserId(a.getId());
    document.setProductId(1L);
    document.setRating(4);
    document.setContent("DTO contract example");
    document.setHidden(true);
    document.setModerationReason("Review under moderation");
    document.setModeratedBy(seller.getId());
    document.setRepliedBy(seller.getId());
    document.setReplyHistory(
        List.of(
            new vn.motoshop.document.Review.Reply(
                "Internal history", seller.getId(), java.time.Instant.now())));
    reviewRepository.insert(document);
    try {
      mvc.perform(get("/api/me/reviews").header("Authorization", bearer(a)))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$[0].id").value(document.getId()))
          .andExpect(jsonPath("$[0].hidden").value(true))
          .andExpect(jsonPath("$[0].images").isArray())
          .andExpect(jsonPath("$[0].userId").doesNotExist())
          .andExpect(jsonPath("$[0].moderatedBy").doesNotExist())
          .andExpect(jsonPath("$[0].replyHistory").doesNotExist());
      mvc.perform(get("/api/me/reviews").header("Authorization", bearer(b)))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$").isEmpty());
      mvc.perform(get("/api/admin/reviews").header("Authorization", bearer(a)))
          .andExpect(status().isForbidden());
    } finally {
      reviewRepository.deleteById(document.getId());
    }
  }

  @MockitoBean TrackingPublisher tracking;
  User a, b, seller;

  @BeforeEach
  void fixtures() {
    reset(tracking, cartStore);
    a = user("ROLE_CUSTOMER");
    b = user("ROLE_CUSTOMER");
    seller = user("ROLE_ADMIN");
  }

  private User user(String role) {
    var u = new User();
    String name = "sales_" + UUID.randomUUID().toString().replace("-", "");
    u.setUsername(name);
    u.setEmail(name + "@example.test");
    u.setPasswordHash(encoder.encode(UUID.randomUUID().toString()));
    u.setFullName("Khách demo");
    u.setRole(role);
    u.setEnabled(true);
    u.setCreatedAt(java.time.Instant.now());
    return users.save(u);
  }

  private <T> T as(User user, Supplier<T> action) {
    var old = SecurityContextHolder.getContext();
    var context = SecurityContextHolder.createEmptyContext();
    var p = new ShopPrincipal(user);
    context.setAuthentication(new UsernamePasswordAuthenticationToken(p, null, p.getAuthorities()));
    SecurityContextHolder.setContext(context);
    try {
      return action.get();
    } finally {
      SecurityContextHolder.setContext(old);
    }
  }

  private Long product(String type, int stock, BigDecimal price) {
    Long id =
        jdbc.queryForObject(
            "insert into"
                + " product(sku,name,slug,product_type,brand_id,category_id,price,stock_quantity,status)"
                + " values (?,?,?, ?,1,?, ?,?,'ACTIVE') returning id",
            Long.class,
            "SALES-" + UUID.randomUUID(),
            "Sản phẩm thử",
            "sales-" + UUID.randomUUID(),
            type,
            type.equals("MOTORBIKE") ? 2 : 5,
            price,
            stock);
    var d = new ProductDetails();
    d.setId("product-" + id);
    d.setProductId(id);
    d.setSpecs(Map.of("demo", "true"));
    details.save(d);
    return id;
  }

  private int stock(Long id) {
    return jdbc.queryForObject("select stock_quantity from product where id=?", Integer.class, id);
  }

  private CheckoutRequest request(OrderType type, PaymentMethod payment) {
    return new CheckoutRequest(
        UUID.randomUUID(), type, payment, "Khách demo", "0900000000", "Địa chỉ demo", null);
  }

  private void add(User user, Long product, int qty) {
    as(user, () -> carts.add(new CartRequests.Item(product, qty)));
  }

  private OrderDto place(User user, Long product, int qty, PaymentMethod payment) {
    add(user, product, qty);
    return as(user, () -> checkout.place(request(OrderType.RETAIL, payment)));
  }

  private OrderDto done(User user, Long product) {
    var o = place(user, product, 1, PaymentMethod.COD);
    as(seller, () -> orders.transition(o.id(), OrderStatus.CONFIRMED));
    as(seller, () -> cash.collect(o.id(), o.totalAmount(), "test-cash-" + o.id()));
    as(seller, () -> orders.transition(o.id(), OrderStatus.SHIPPING));
    return as(seller, () -> orders.transition(o.id(), OrderStatus.DONE));
  }

  private String bearer(User user) {
    return "Bearer " + jwt.issue(user.getId());
  }

  @Test
  void cartOnlyStoresReferencesAndReadsCurrentSqlPriceAndStock() {
    Long id = product("ACCESSORY", 10, new BigDecimal("100000"));
    add(a, id, 2);
    jdbc.update("update product set price=150000,stock_quantity=1 where id=?", id);
    var cart = as(a, () -> carts.get());
    assertThat(cart.items()).hasSize(1);
    assertThat(cart.items().getFirst().price()).isEqualByComparingTo("150000");
    assertThat(cart.items().getFirst().stockQuantity()).isEqualTo(1);
    assertThat(cart.items().getFirst().available()).isFalse();
    assertThat(cart.totalAmount()).isEqualByComparingTo("300000");
    var stored =
        mongoTemplate
            .getCollection("carts")
            .find(new org.bson.Document("userId", a.getId()))
            .first();
    assertThat(stored).isNotNull();
    var line = stored.getList("items", org.bson.Document.class).getFirst();
    assertThat(line.keySet()).containsExactlyInAnyOrder("productId", "quantity");
    assertThat(mongoTemplate.getCollection("carts").listIndexes().into(new ArrayList<>()))
        .anySatisfy(
            index -> {
              assertThat(index.get("key", org.bson.Document.class)).containsKey("updatedAt");
              assertThat(((Number) index.get("expireAfterSeconds")).longValue())
                  .isEqualTo(2592000L);
            });
    assertThat(as(b, () -> carts.get()).items()).isEmpty();
  }

  @Test
  void mergeUpdateRemoveAndTrackingUseCurrentCustomer() {
    Long id = product("ACCESSORY", 10, new BigDecimal("100000"));
    add(a, id, 1);
    var merged =
        as(a, () -> carts.merge(new CartRequests.Merge(List.of(new CartRequests.Item(id, 2)))));
    assertThat(merged.items().getFirst().quantity()).isEqualTo(3);
    assertThat(as(a, () -> carts.update(id, 4)).items().getFirst().quantity()).isEqualTo(4);
    assertThat(as(a, () -> carts.remove(id)).items()).isEmpty();
    verify(tracking, atLeastOnce())
        .publish(argThat(e -> e.eventType().equals("ADD_TO_CART") && e.userId().equals(a.getId())));
    verify(tracking)
        .publish(
            argThat(e -> e.eventType().equals("REMOVE_FROM_CART") && e.productId().equals(id)));
  }

  @Test
  void priceTamperingCannotChangeTotalAndSnapshotsOrRetryDuplicateOrder() throws Exception {
    Long id = product("ACCESSORY", 5, new BigDecimal("120000"));
    add(a, id, 2);
    UUID key = as(a, () -> chatOrders.prepareCheckout(cartStore.snapshot(a.getId()))).id();
    String body =
        "{\"requestId\":\""
            + key
            + "\",\"orderType\":\"RETAIL\",\"paymentMethod\":\"COD\",\"customerName\":\"Khách\",\"phone\":\"0900000000\",\"address\":\"Demo\",\"price\":1,\"totalAmount\":1,\"items\":[{\"productId\":"
            + id
            + ",\"quantity\":99,\"unitPrice\":1}]}";
    var result =
        mvc.perform(
                post("/api/orders")
                    .header("Authorization", bearer(a))
                    .contentType("application/json")
                    .content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.totalAmount").value(240000))
            .andExpect(jsonPath("$.items[0].unitPrice").value(120000))
            .andReturn();
    Long oid =
        tools.jackson.databind.json.JsonMapper.builder()
            .build()
            .readTree(result.getResponse().getContentAsString())
            .get("id")
            .asLong();
    assertThat(stock(id)).isEqualTo(3);
    assertThat(cartStore.snapshot(a.getId()).items()).isEmpty();
    jdbc.update("update product set price=200000,name='Tên mới' where id=?", id);
    var snapshot = as(a, () -> orders.mine(oid));
    assertThat(snapshot.items().getFirst().unitPrice()).isEqualByComparingTo("120000");
    assertThat(snapshot.items().getFirst().productNameSnapshot()).isEqualTo("Sản phẩm thử");
    mvc.perform(
            post("/api/orders")
                .header("Authorization", bearer(a))
                .contentType("application/json")
                .content(body))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.id").value(oid));
    assertThat(stock(id)).isEqualTo(3);
  }

  @Test
  void twoThreadsBuyingLastItemCreateExactlyOneOrder() throws Exception {
    Long id = product("ACCESSORY", 1, new BigDecimal("100000"));
    add(a, id, 1);
    add(b, id, 1);
    var barrier = new CyclicBarrier(2);
    try (var pool = Executors.newFixedThreadPool(2)) {
      var first =
          pool.submit(
              () -> {
                barrier.await();
                return purchaseOutcome(a);
              });
      var second =
          pool.submit(
              () -> {
                barrier.await();
                return purchaseOutcome(b);
              });
      assertThat(List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(true, false);
    }
    assertThat(stock(id)).isZero();
    assertThat(
            jdbc.queryForObject(
                "select count(*) from order_item where product_id=?", Integer.class, id))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForObject(
                "select count(*) from outbox_event where type='ORDER_PLACED' and order_id in"
                    + " (select order_id from order_item where product_id=?)",
                Integer.class,
                id))
        .isEqualTo(1);
  }

  private boolean purchaseOutcome(User user) {
    try {
      as(user, () -> checkout.place(request(OrderType.RETAIL, PaymentMethod.COD)));
      return true;
    } catch (ApiException ex) {
      assertThat(ex.status().value()).isEqualTo(409);
      return false;
    }
  }

  @Test
  void missingSecondItemRollsBackAllStockAndOrderAndKeepsCart() {
    Long first = product("ACCESSORY", 2, new BigDecimal("100000")),
        second = product("ACCESSORY", 1, new BigDecimal("100000"));
    add(a, first, 1);
    add(a, second, 1);
    jdbc.update("update product set stock_quantity=0 where id=?", second);
    var r = request(OrderType.RETAIL, PaymentMethod.COD);
    assertThatThrownBy(() -> as(a, () -> checkout.place(r))).isInstanceOf(ApiException.class);
    assertThat(stock(first)).isEqualTo(2);
    assertThat(stock(second)).isZero();
    assertThat(orderRepository.findByUser_IdAndCheckoutKey(a.getId(), r.requestId())).isEmpty();
    assertThat(cartStore.snapshot(a.getId()).items()).hasSize(2);
    verify(tracking, never()).publish(argThat(e -> e.eventType().equals("PURCHASE")));
  }

  @Test
  void inactiveProductIsRejectedWithoutCreatingOrder() {
    Long id = product("ACCESSORY", 2, new BigDecimal("100000"));
    add(a, id, 1);
    jdbc.update("update product set status='ARCHIVED' where id=?", id);
    assertThatThrownBy(
            () -> as(a, () -> checkout.place(request(OrderType.RETAIL, PaymentMethod.COD))))
        .isInstanceOf(ApiException.class);
    assertThat(stock(id)).isEqualTo(2);
  }

  @Test
  void customerCannotViewCancelOrPayAnotherCustomersOrder() throws Exception {
    Long id = product("ACCESSORY", 3, new BigDecimal("100000"));
    var order = place(a, id, 1, PaymentMethod.COD);
    mvc.perform(get("/api/orders/" + order.id()).header("Authorization", bearer(b)))
        .andExpect(status().isNotFound());
    mvc.perform(post("/api/orders/" + order.id() + "/cancel").header("Authorization", bearer(b)))
        .andExpect(status().isNotFound());
    mvc.perform(post("/api/orders/" + order.id() + "/pay").header("Authorization", bearer(b)))
        .andExpect(status().isNotFound());
    mvc.perform(get("/api/orders").header("Authorization", bearer(seller)))
        .andExpect(status().isForbidden());
    assertThat(as(b, () -> orders.mine(0, 20)).content()).isEmpty();
  }

  @Test
  void cancellationRestoresExactlyOnceEvenWhenCustomerAndSellerRace() throws Exception {
    Long id = product("ACCESSORY", 5, new BigDecimal("100000"));
    var order = place(a, id, 2, PaymentMethod.COD);
    assertThat(stock(id)).isEqualTo(3);
    var barrier = new CyclicBarrier(2);
    try (var pool = Executors.newFixedThreadPool(2)) {
      var first =
          pool.submit(
              () -> {
                barrier.await();
                return as(a, () -> orders.cancelMine(order.id()));
              });
      var second =
          pool.submit(
              () -> {
                barrier.await();
                return as(seller, () -> orders.transition(order.id(), OrderStatus.CANCELLED));
              });
      assertThat(first.get(30, TimeUnit.SECONDS).status()).isEqualTo("CANCELLED");
      assertThat(second.get(30, TimeUnit.SECONDS).status()).isEqualTo("CANCELLED");
    }
    assertThat(stock(id)).isEqualTo(5);
    as(a, () -> orders.cancelMine(order.id()));
    assertThat(stock(id)).isEqualTo(5);
  }

  @Test
  void transitionRulesAndCashOnlyPaymentAreEnforced() {
    Long id = product("ACCESSORY", 6, new BigDecimal("100000"));
    var order = place(a, id, 1, PaymentMethod.COD);
    assertThatThrownBy(() -> as(a, () -> orders.payMine(order.id())))
        .isInstanceOf(ApiException.class);
    assertThatThrownBy(() -> as(seller, () -> orders.transition(order.id(), OrderStatus.SHIPPING)))
        .isInstanceOf(ApiException.class);
    as(seller, () -> orders.transition(order.id(), OrderStatus.CONFIRMED));
    as(seller, () -> orders.transition(order.id(), OrderStatus.SHIPPING));
    assertThatThrownBy(() -> as(seller, () -> orders.transition(order.id(), OrderStatus.DONE)))
        .isInstanceOf(ApiException.class);
    as(seller, () -> cash.collect(order.id(), order.totalAmount(), "cash-test-" + order.id()));
    as(seller, () -> orders.transition(order.id(), OrderStatus.DONE));
    assertThatThrownBy(() -> as(seller, () -> orders.transition(order.id(), OrderStatus.CANCELLED)))
        .isInstanceOf(ApiException.class);
    assertThat(stock(id)).isEqualTo(5);
  }

  @Test
  void depositAndBankingAreRejectedWithoutStockOrOrderChanges() {
    Long bike = product("MOTORBIKE", 2, new BigDecimal("45000000"));
    add(a, bike, 1);
    assertThatThrownBy(
            () -> as(a, () -> checkout.place(request(OrderType.DEPOSIT, PaymentMethod.BANKING))))
        .hasMessageContaining("tiền mặt");
    assertThat(stock(bike)).isEqualTo(2);
    assertThatThrownBy(
            () -> as(a, () -> checkout.place(request(OrderType.RETAIL, PaymentMethod.BANKING))))
        .hasMessageContaining("tiền mặt");
    assertThat(stock(bike)).isEqualTo(2);
  }

  @Test
  void cleanupFailureNeverFailsCommittedOrderAndNewCartEditsArePreserved() {
    Long id = product("ACCESSORY", 5, new BigDecimal("100000"));
    add(a, id, 1);
    doThrow(new org.springframework.dao.DataAccessResourceFailureException("test only"))
        .when(cartStore)
        .removePurchased(any());
    OrderDto order;
    try {
      order = as(a, () -> checkout.place(request(OrderType.RETAIL, PaymentMethod.COD)));
    } finally {
      reset(cartStore);
    }
    assertThat(orderRepository.findById(order.id())).isPresent();
    assertThat(stock(id)).isEqualTo(4);
    var old = cartStore.snapshot(a.getId());
    add(a, id, 1);
    assertThat(cartStore.removePurchased(old)).isFalse();
    assertThat(cartStore.snapshot(a.getId()).items().getFirst().quantity()).isEqualTo(2);
  }

  @Test
  void onlyCompletedBuyersCanReviewAndAggregateIsUpdated() throws Exception {
    Long id = product("ACCESSORY", 8, new BigDecimal("100000"));
    var review = new ReviewRequest(5, "Đánh giá minh họa", List.of());
    assertThatThrownBy(() -> as(a, () -> reviews.create(id, review)))
        .isInstanceOf(ApiException.class);
    var pending = place(a, id, 1, PaymentMethod.COD);
    assertThatThrownBy(() -> as(a, () -> reviews.create(id, review)))
        .isInstanceOf(ApiException.class);
    as(seller, () -> orders.transition(pending.id(), OrderStatus.CONFIRMED));
    as(
        seller,
        () -> cash.collect(pending.id(), pending.totalAmount(), "review-cash-" + pending.id()));
    as(seller, () -> orders.transition(pending.id(), OrderStatus.SHIPPING));
    as(seller, () -> orders.transition(pending.id(), OrderStatus.DONE));
    as(a, () -> reviews.create(id, review));
    assertThatThrownBy(() -> as(a, () -> reviews.create(id, review)))
        .isInstanceOf(ApiException.class);
    done(b, id);
    as(b, () -> reviews.create(id, new ReviewRequest(3, "Đánh giá minh họa khác", List.of())));
    var d = details.findByProductId(id).orElseThrow();
    assertThat(d.getReviewCount()).isEqualTo(2);
    assertThat(d.getAvgRating()).isEqualTo(4.0);
    mvc.perform(get("/api/products/" + id + "/reviews"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(2));
    mvc.perform(get("/api/products/" + id))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.reviewCount").value(2));
  }

  @Test
  void guestConsultationAndStaffWorkflowRespectRolesAndTransitions() throws Exception {
    Long id = product("MOTORBIKE", 2, new BigDecimal("30000000"));
    String body =
        "{\"productId\":"
            + id
            + ",\"requestType\":\"TEST_RIDE\",\"customerName\":\"Khách"
            + " demo\",\"phone\":\"0900000000\"}";
    var result =
        mvc.perform(post("/api/consultations").contentType("application/json").content(body))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.userId").isEmpty())
            .andReturn();
    Long cid =
        tools.jackson.databind.json.JsonMapper.builder()
            .build()
            .readTree(result.getResponse().getContentAsString())
            .get("id")
            .asLong();
    mvc.perform(get("/api/admin/consultations").header("Authorization", bearer(a)))
        .andExpect(status().isForbidden());
    assertThatThrownBy(
            () -> as(seller, () -> consultations.transition(cid, ConsultationService.Status.DONE)))
        .isInstanceOf(ApiException.class);
    as(seller, () -> consultations.transition(cid, ConsultationService.Status.CONTACTED));
    assertThat(
            as(seller, () -> consultations.transition(cid, ConsultationService.Status.DONE))
                .status())
        .isEqualTo("DONE");
    assertThatThrownBy(
            () ->
                as(
                    seller,
                    () -> consultations.transition(cid, ConsultationService.Status.CONTACTED)))
        .isInstanceOf(ApiException.class);
    var own =
        as(
            a,
            () ->
                consultations.submit(
                    new ConsultationRequestDto(
                        id,
                        ConsultationRequestDto.Type.QUOTATION,
                        "Khách demo",
                        "0900000000",
                        null)));
    assertThat(own.userId()).isEqualTo(a.getId());
  }

  @Test
  void cartHttpCrudAndReviewRequireCorrectRoleAndPurchase() throws Exception {
    Long id = product("ACCESSORY", 10, new BigDecimal("100000"));
    String line = "{\"productId\":" + id + ",\"quantity\":1}";
    mvc.perform(get("/api/cart")).andExpect(status().isUnauthorized());
    mvc.perform(
            post("/api/cart/items")
                .header("Authorization", bearer(seller))
                .contentType("application/json")
                .content(line))
        .andExpect(status().isForbidden());
    mvc.perform(
            post("/api/cart/items")
                .header("Authorization", bearer(a))
                .contentType("application/json")
                .content(line))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].quantity").value(1));
    mvc.perform(
            post("/api/cart/merge")
                .header("Authorization", bearer(a))
                .contentType("application/json")
                .content("{\"items\":[" + line + "]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].quantity").value(2));
    mvc.perform(
            put("/api/cart/items/" + id)
                .header("Authorization", bearer(a))
                .contentType("application/json")
                .content("{\"quantity\":3}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalAmount").value(300000));
    mvc.perform(
            put("/api/cart/items/" + id)
                .header("Authorization", bearer(a))
                .contentType("application/json")
                .content("{\"quantity\":0}"))
        .andExpect(status().isBadRequest());
    mvc.perform(delete("/api/cart/items/" + id).header("Authorization", bearer(a)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty());
    String review = "{\"rating\":5,\"content\":\"Đánh giá minh họa\"}";
    mvc.perform(
            post("/api/products/" + id + "/reviews")
                .header("Authorization", bearer(a))
                .contentType("application/json")
                .content(review))
        .andExpect(status().isForbidden());
    done(a, id);
    mvc.perform(
            post("/api/products/" + id + "/reviews")
                .header("Authorization", bearer(a))
                .contentType("application/json")
                .content(review))
        .andExpect(status().isCreated());
    mvc.perform(get("/api/products/" + id + "/reviews"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1));
  }

  @Test
  void cashAndAdminStateRoutesWorkOverHttp() throws Exception {
    Long id = product("ACCESSORY", 5, new BigDecimal("100000"));
    var order = place(a, id, 1, PaymentMethod.COD);
    mvc.perform(post("/api/orders/" + order.id() + "/pay").header("Authorization", bearer(a)))
        .andExpect(status().isConflict());
    mvc.perform(
            post("/api/admin/orders/" + order.id() + "/cash-receipts")
                .header("Authorization", bearer(seller))
                .contentType("application/json")
                .content("{\"amount\":100000,\"receiptKey\":\"http-cash-" + order.id() + "\"}"))
        .andExpect(status().isOk());
    for (String next : List.of("CONFIRMED", "SHIPPING", "DONE"))
      mvc.perform(
              patch("/api/admin/orders/" + order.id() + "/status")
                  .header("Authorization", bearer(seller))
                  .contentType("application/json")
                  .content("{\"status\":\"" + next + "\"}"))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.status").value(next));
    mvc.perform(get("/api/orders").header("Authorization", bearer(a)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].id").value(order.id()));
  }

  @Test
  void simultaneousReviewsKeepCorrectCountAndAverage() throws Exception {
    Long id = product("ACCESSORY", 8, new BigDecimal("100000"));
    done(a, id);
    done(b, id);
    var barrier = new CyclicBarrier(2);
    try (var pool = Executors.newFixedThreadPool(2)) {
      var first =
          pool.submit(
              () -> {
                barrier.await();
                return as(
                    a, () -> reviews.create(id, new ReviewRequest(5, "Đánh giá A", List.of())));
              });
      var second =
          pool.submit(
              () -> {
                barrier.await();
                return as(
                    b, () -> reviews.create(id, new ReviewRequest(3, "Đánh giá B", List.of())));
              });
      first.get(30, TimeUnit.SECONDS);
      second.get(30, TimeUnit.SECONDS);
    }
    var stats = details.findByProductId(id).orElseThrow();
    assertThat(stats.getReviewCount()).isEqualTo(2);
    assertThat(stats.getAvgRating()).isEqualTo(4.0);
  }

  @Test
  void colorLinesPersistSnapshotsAndCancelRestoresProductInventory() {
    Long id = product("ACCESSORY", 5, new BigDecimal("100"));
    var d = details.findByProductId(id).orElseThrow();
    d.setColors(
        List.of(
            new vn.motoshop.dto.ProductColor("Đen lúc mua", "black", null, null, List.of()),
            new vn.motoshop.dto.ProductColor("Đỏ lúc mua", "red", null, null, List.of())));
    details.save(d);
    as(a, () -> carts.add(new CartRequests.Item(id, 2, "black")));
    as(a, () -> carts.add(new CartRequests.Item(id, 1, "red")));
    var order = as(a, () -> checkout.place(request(OrderType.RETAIL, PaymentMethod.COD)));
    assertThat(order.items()).hasSize(2);
    assertThat(stock(id)).isEqualTo(2);
    d.setColors(
        List.of(new vn.motoshop.dto.ProductColor("Tên thay đổi", "black", null, null, List.of())));
    details.save(d);
    assertThat(as(a, () -> orders.mine(order.id())).items())
        .extracting(OrderDto.Item::colorName)
        .containsExactly("Đen lúc mua", "Đỏ lúc mua");
    as(a, () -> orders.cancelMine(order.id()));
    assertThat(stock(id)).isEqualTo(5);
    // PostgreSQL NULLS NOT DISTINCT must reject two uncolored rows for the same product/order.
    jdbc.update(
        "insert into order_item(order_id,product_id,product_name_snapshot,unit_price,quantity)"
            + " values (?,?,?,100,1)",
        order.id(),
        id,
        "uncolored");
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "insert into"
                        + " order_item(order_id,product_id,product_name_snapshot,unit_price,quantity)"
                        + " values (?,?,?,100,1)",
                    order.id(),
                    id,
                    "duplicate"))
        .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
  }
}
