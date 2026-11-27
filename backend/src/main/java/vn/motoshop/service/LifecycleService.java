package vn.motoshop.service;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.entity.*;
import vn.motoshop.exception.ApiException;

@Service
@Transactional
@PreAuthorize("hasRole('ADMIN')")
public class LifecycleService {
  private final EntityManager db;
  private final StoreBusinessService store;

  public LifecycleService(EntityManager db, StoreBusinessService store) {
    this.db = db;
    this.store = store;
  }

  private Product lockProduct(Long id) {
    db.flush();
    var p = db.find(Product.class, id, LockModeType.PESSIMISTIC_WRITE);
    if (p == null) throw ApiException.notFound();
    db.refresh(p, LockModeType.PESSIMISTIC_WRITE);
    return p;
  }

  private void note(String reason) {
    if (reason == null || reason.isBlank() || reason.length() > 1000)
      throw ApiException.conflict("Cần lý do tối đa 1000 ký tự");
  }

  private void status(Order order, String next, String reason) {
    String previous = order.getStatus();
    order.setStatus(next);
    var h = new OrderStatusHistory();
    h.setOrder(order);
    h.setChangedBy(store.actor());
    h.setPreviousStatus(previous);
    h.setStatus(next);
    h.setReason(reason);
    db.persist(h);
  }

  private void fulfillment(Order order, String type, String reason) {
    var event = new FulfillmentEvent();
    event.setOrder(order);
    event.setActor(store.actor());
    event.setType(type);
    event.setReason(reason);
    db.persist(event);
  }

  public void reportFailure(Long orderId, String reason) {
    note(reason);
    var order = store.lockedOrder(orderId);
    String next;
    if ("SHIPPING".equals(order.getStatus())) next = "DELIVERY_FAILED";
    else if ("READY_FOR_PICKUP".equals(order.getStatus())) next = "NO_SHOW";
    else throw ApiException.conflict("Chỉ ghi nhận thất bại khi đang giao hoặc chờ khách nhận");
    if ("NO_SHOW".equals(next)
        && order.getPickupAt() != null
        && order.getPickupAt().isAfter(Instant.now()))
      throw ApiException.conflict("Lịch nhận chưa đến hạn");
    status(order, next, reason);
    fulfillment(order, next, reason);
  }

  public void receiveFailedOrder(Long orderId, String reason) {
    note(reason);
    var order = store.lockedOrder(orderId);
    if (!Set.of("DELIVERY_FAILED", "NO_SHOW").contains(order.getStatus()))
      throw ApiException.conflict("Đơn chưa ở trạng thái giao thất bại hoặc không đến nhận");
    var units =
        db.createQuery("select u from VehicleUnit u where u.orderItem.order=:o", VehicleUnit.class)
            .setParameter("o", order)
            .getResultList();
    for (var unit : units) {
      lockProduct(unit.getVariant().getProduct().getId());
      db.refresh(unit, LockModeType.PESSIMISTIC_WRITE);
      unit.setStatus("RETURN_INSPECTION");
    }
    status(order, "RETURN_INSPECTION", reason);
    fulfillment(order, "GOODS_RECEIVED_BACK", reason);
  }

  public record LineDecision(Long itemId, String decision, String reason) {}

  public void inspectFailedOrder(Long orderId, List<LineDecision> decisions) {
    var order = store.lockedOrder(orderId);
    if (!"RETURN_INSPECTION".equals(order.getStatus()))
      throw ApiException.conflict("Cần xác nhận đã nhận lại hàng");
    var items =
        db.createQuery(
                "select i from OrderItem i where i.order=:o order by i.product.id,i.id",
                OrderItem.class)
            .setParameter("o", order)
            .getResultList();
    var byId = new HashMap<Long, LineDecision>();
    for (var decision : decisions) {
      note(decision.reason());
      if (!Set.of("RESTOCK", "REPAIR", "SCRAP").contains(decision.decision())
          || byId.put(decision.itemId(), decision) != null)
        throw ApiException.conflict("Kết luận kiểm tra không hợp lệ hoặc trùng dòng");
    }
    if (byId.size() != items.size() || items.stream().anyMatch(i -> !byId.containsKey(i.getId())))
      throw ApiException.conflict("Cần kết luận cho đầy đủ hàng mua và quà");
    for (var item : items) {
      lockProduct(item.getProduct().getId());
      var decision = byId.get(item.getId());
      var record = new OrderReturnInspection();
      record.setOrderItem(item);
      record.setInspectedBy(store.actor());
      record.setDecision(decision.decision());
      record.setReason(decision.reason());
      db.persist(record);
      if (item.getProduct().getProductType() == ProductType.MOTORBIKE) {
        var units =
            db.createQuery("select u from VehicleUnit u where u.orderItem=:i", VehicleUnit.class)
                .setParameter("i", item)
                .getResultList();
        if (units.size() != item.getQuantity())
          throw ApiException.conflict("Danh sách số khung chưa đủ");
        for (var unit : units) inspectVehicleInternal(unit, decision.decision(), decision.reason());
      } else if ("RESTOCK".equals(decision.decision()))
        store.restoreLine(item, item.getQuantity(), "FAILED_DELIVERY_RESTOCK");
    }
    db.createQuery(
            "update VehicleAssignment a set a.cancelledAt=:now where a.orderItem.order=:o and"
                + " a.cancelledAt is null")
        .setParameter("now", Instant.now())
        .setParameter("o", order)
        .executeUpdate();
    status(order, "CANCELLED", "Đã kiểm tra hàng nhận lại");
    fulfillment(order, "RETURN_INSPECTED", "Đã kết luận từng dòng hàng");
  }

  public void inspectVehicle(Long unitId, String decision, String reason) {
    note(reason);
    var unit = store.required(VehicleUnit.class, unitId);
    lockProduct(unit.getVariant().getProduct().getId());
    if (unit.getOrderItem() != null) {
      var order = unit.getOrderItem().getOrder();
      if ("RETURN_INSPECTION".equals(order.getStatus()))
        throw ApiException.conflict("Hãy kết luận toàn bộ đơn giao thất bại trước");
    }
    inspectVehicleInternal(unit, decision, reason);
  }

  private void inspectVehicleInternal(VehicleUnit unit, String decision, String reason) {
    db.flush();
    db.refresh(unit, LockModeType.PESSIMISTIC_WRITE);
    db.refresh(unit.getVariant());
    if (!Set.of("RETURN_INSPECTION", "WAITING_REPAIR").contains(unit.getStatus()))
      throw ApiException.conflict("Xe chưa nằm trong hàng chờ kiểm tra hoặc sửa");
    String next =
        switch (decision) {
          case "RESTOCK" -> "AVAILABLE";
          case "REPAIR" -> "WAITING_REPAIR";
          case "SCRAP" -> "SCRAPPED";
          default -> throw ApiException.conflict("Kết luận xe không hợp lệ");
        };
    if (unit.getStatus().equals(next)) throw ApiException.conflict("Xe đã ở trạng thái này");
    var audit = new VehicleInspection();
    audit.setVehicleUnit(unit);
    audit.setInspectedBy(store.actor());
    audit.setPreviousStatus(unit.getStatus());
    audit.setStatus(next);
    audit.setReason(reason);
    db.persist(audit);
    unit.setStatus(next);
    if ("AVAILABLE".equals(next)) {
      var variant = unit.getVariant();
      var product = variant.getProduct();
      variant.setStockQuantity(Math.addExact(variant.getStockQuantity(), 1));
      product.setStockQuantity(Math.addExact(product.getStockQuantity(), 1));
      store.movement(
          product,
          variant,
          1,
          "VEHICLE_INSPECTION_RESTOCK",
          unit.getOrderItem() == null ? null : unit.getOrderItem().getOrder().getId());
    }
  }

  public void warrantyTransition(Long claimId, String next, String reason) {
    note(reason);
    var claim = store.required(WarrantyClaim.class, claimId);
    db.refresh(claim, LockModeType.PESSIMISTIC_WRITE);
    String previous = claim.getStatus();
    boolean allowed =
        switch (previous) {
          case "PENDING" -> Set.of("RECEIVED", "REJECTED").contains(next);
          case "RECEIVED" -> Set.of("IN_REPAIR", "REJECTED").contains(next);
          case "IN_REPAIR" -> Set.of("WAITING_PARTS", "REPAIRED").contains(next);
          case "WAITING_PARTS" -> "IN_REPAIR".equals(next);
          case "REPAIRED" -> "RETURNED".equals(next);
          default -> false;
        };
    if (!allowed) throw ApiException.conflict("Bước xử lý bảo hành không hợp lệ");
    Instant now = Instant.now();
    claim.setStatus(next);
    claim.setResolution(reason);
    switch (next) {
      case "RECEIVED" -> claim.setReceivedAt(now);
      case "IN_REPAIR" -> {
        if (claim.getRepairStartedAt() == null) claim.setRepairStartedAt(now);
      }
      case "WAITING_PARTS" -> claim.setWaitingPartsAt(now);
      case "REPAIRED" -> claim.setRepairedAt(now);
      case "RETURNED" -> {
        claim.setHandedBackAt(now);
        claim.setResolvedAt(now);
      }
      case "REJECTED" -> claim.setResolvedAt(now);
      default -> {}
    }
    var h = new WarrantyHistory();
    h.setClaim(claim);
    h.setActor(store.actor());
    h.setPreviousStatus(previous);
    h.setStatus(next);
    h.setNote(reason);
    db.persist(h);
  }

  public record Reconciliation(
      Long productId, int productStock, long variantStock, List<VariantBalance> variants) {}

  public record VariantBalance(
      Long variantId,
      String sku,
      int recordedSellable,
      long reservedQuantity,
      Long registeredOnHand,
      Long expectedSellable,
      long difference) {}

  private long reserved(ProductVariant variant) {
    return db.createQuery(
            """
            select coalesce(sum(i.quantity),0) from OrderItem i where i.variant=:v
            and i.order.status in ('NEW','CONFIRMED','PAID','READY_FOR_PICKUP','SHIPPING','DELIVERY_FAILED','NO_SHOW','RETURN_INSPECTION')
            """,
            Long.class)
        .setParameter("v", variant)
        .getSingleResult();
  }

  private long expectedVehicleStock(ProductVariant variant) {
    long available =
        db.createQuery(
                "select count(u) from VehicleUnit u where u.variant=:v and u.status='AVAILABLE'",
                Long.class)
            .setParameter("v", variant)
            .getSingleResult();
    long assigned =
        db.createQuery(
                """
                select count(u) from VehicleUnit u where u.variant=:v and u.status in ('RESERVED','RETURN_INSPECTION')
                and u.orderItem.order.status in ('NEW','CONFIRMED','PAID','READY_FOR_PICKUP','SHIPPING','DELIVERY_FAILED','NO_SHOW','RETURN_INSPECTION')
                """,
                Long.class)
            .setParameter("v", variant)
            .getSingleResult();
    return available - (reserved(variant) - assigned);
  }

  public Reconciliation reconcile(Long productId) {
    var product = lockProduct(productId);
    var variants =
        db.createQuery(
                "select v from ProductVariant v where v.product=:p order by v.id",
                ProductVariant.class)
            .setParameter("p", product)
            .getResultList();
    var balances = new ArrayList<VariantBalance>();
    long sum = 0;
    for (var v : variants) {
      sum += v.getStockQuantity();
      Long registered = null, expected = null;
      if (product.getProductType() == ProductType.MOTORBIKE) {
        registered =
            db.createQuery(
                    "select count(u) from VehicleUnit u where u.variant=:v and u.status in"
                        + " ('AVAILABLE','RESERVED')",
                    Long.class)
                .setParameter("v", v)
                .getSingleResult();
        expected = expectedVehicleStock(v);
      }
      balances.add(
          new VariantBalance(
              v.getId(),
              v.getSku(),
              v.getStockQuantity(),
              reserved(v),
              registered,
              expected,
              expected == null ? 0 : v.getStockQuantity() - expected));
    }
    return new Reconciliation(productId, product.getStockQuantity(), sum, balances);
  }

  public Long stocktake(Long variantId, int countedAvailable, String reason) {
    note(reason);
    var variant = store.required(ProductVariant.class, variantId);
    var product = lockProduct(variant.getProduct().getId());
    db.refresh(variant);
    if (countedAvailable < 0) throw ApiException.conflict("Tồn bán kiểm kê phải không âm");
    if (product.getProductType() == ProductType.MOTORBIKE
        && countedAvailable != expectedVehicleStock(variant))
      throw ApiException.conflict(
          "Tồn kiểm kê xe phải khớp số khung và các đơn đang giữ; hãy đăng ký/kiểm tra xe thiếu"
              + " trước");
    var audit = new InventoryCheck();
    audit.setProduct(product);
    audit.setVariant(variant);
    audit.setActor(store.actor());
    audit.setBeforeQuantity(variant.getStockQuantity());
    audit.setCountedQuantity(countedAvailable);
    audit.setProductBefore(product.getStockQuantity());
    audit.setReason(reason);
    int delta = countedAvailable - variant.getStockQuantity();
    variant.setStockQuantity(countedAvailable);
    db.flush();
    long total =
        db.createQuery(
                "select coalesce(sum(v.stockQuantity),0) from ProductVariant v where v.product=:p",
                Long.class)
            .setParameter("p", product)
            .getSingleResult();
    product.setStockQuantity(Math.toIntExact(total));
    audit.setProductAfter(product.getStockQuantity());
    if (delta != 0) store.movement(product, variant, delta, "STOCKTAKE", null);
    db.persist(audit);
    return audit.getId();
  }

  public Long reconcileProductTotal(Long productId, String reason) {
    note(reason);
    var product = lockProduct(productId);
    long configured =
        db.createQuery("select count(v) from ProductVariant v where v.product=:p", Long.class)
            .setParameter("p", product)
            .getSingleResult();
    if (configured == 0) throw ApiException.conflict("Cần tạo biến thể trước khi đối soát tổng");
    long total =
        db.createQuery(
                "select coalesce(sum(v.stockQuantity),0) from ProductVariant v where v.product=:p",
                Long.class)
            .setParameter("p", product)
            .getSingleResult();
    var audit = new InventoryCheck();
    audit.setProduct(product);
    audit.setActor(store.actor());
    audit.setBeforeQuantity(product.getStockQuantity());
    audit.setCountedQuantity(Math.toIntExact(total));
    audit.setProductBefore(product.getStockQuantity());
    audit.setProductAfter(Math.toIntExact(total));
    audit.setReason(reason);
    product.setStockQuantity(Math.toIntExact(total));
    db.persist(audit);
    return audit.getId();
  }

  private BigDecimal received(Order order) {
    BigDecimal sum =
        db.createQuery(
                "select coalesce(sum(p.amount),0) from Payment p where p.order=:o",
                BigDecimal.class)
            .setParameter("o", order)
            .getSingleResult();
    BigDecimal reversed =
        db.createQuery(
                "select coalesce(sum(a.payment.amount),0) from CashAdjustment a where a.order=:o"
                    + " and a.payment is not null",
                BigDecimal.class)
            .setParameter("o", order)
            .getSingleResult();
    return sum.subtract(reversed);
  }

  private BigDecimal refunded(Order order) {
    BigDecimal sum =
        db.createQuery(
                "select coalesce(sum(r.amount),0) from Refund r where r.order=:o", BigDecimal.class)
            .setParameter("o", order)
            .getSingleResult();
    BigDecimal reversed =
        db.createQuery(
                "select coalesce(sum(a.refund.amount),0) from CashAdjustment a where a.order=:o and"
                    + " a.refund is not null",
                BigDecimal.class)
            .setParameter("o", order)
            .getSingleResult();
    return sum.subtract(reversed);
  }

  public Long correctCash(
      String kind, Long sourceId, BigDecimal replacementAmount, String key, String reason) {
    note(reason);
    if (replacementAmount == null
        || replacementAmount.signum() < 0
        || replacementAmount.scale() > 2)
      throw ApiException.conflict("Số tiền thay thế phải không âm và tối đa hai chữ số thập phân");
    Payment payment = null;
    Refund refund = null;
    Order order;
    if ("RECEIPT".equals(kind)) {
      payment = store.required(Payment.class, sourceId);
      order = store.lockedOrder(payment.getOrder().getId());
    } else if ("REFUND".equals(kind)) {
      refund = store.required(Refund.class, sourceId);
      order = store.lockedOrder(refund.getOrder().getId());
    } else throw ApiException.conflict("Loại phiếu không hợp lệ");
    var existing =
        db.createQuery(
                "select a from CashAdjustment a where a.requestKey=:key", CashAdjustment.class)
            .setParameter("key", key)
            .getResultStream()
            .findFirst();
    if (existing.isPresent()) {
      var previous = existing.get();
      boolean same =
          payment != null
              ? previous.getPayment() != null && previous.getPayment().getId().equals(sourceId)
              : previous.getRefund() != null && previous.getRefund().getId().equals(sourceId);
      if (!same
          || previous.getReplacementAmount().compareTo(replacementAmount) != 0
          || !reason.equals(previous.getReason()))
        throw ApiException.conflict("Mã yêu cầu điều chỉnh đã dùng cho nội dung khác");
      return previous.getId();
    }
    String field = payment != null ? "payment" : "refund";
    long corrections =
        db.createQuery(
                "select count(a) from CashAdjustment a where a." + field + ".id=:id", Long.class)
            .setParameter("id", sourceId)
            .getSingleResult();
    if (corrections > 0)
      throw ApiException.conflict("Phiếu đã được đảo; hãy điều chỉnh phiếu thay thế nếu cần");
    var adjustment = new CashAdjustment();
    adjustment.setOrder(order);
    adjustment.setActor(store.actor());
    adjustment.setPayment(payment);
    adjustment.setRefund(refund);
    adjustment.setReason(reason);
    adjustment.setRequestKey(key);
    adjustment.setReplacementAmount(replacementAmount);
    db.persist(adjustment);
    if (replacementAmount.signum() > 0) {
      if (payment != null) {
        var replacement = new Payment();
        replacement.setOrder(order);
        replacement.setCollectedBy(store.actor());
        replacement.setAmount(replacementAmount);
        replacement.setReceiptKey(key + ":replacement");
        db.persist(replacement);
        adjustment.setReplacementPayment(replacement);
      } else {
        if (refund.getReturnRequest() != null
            && replacementAmount.compareTo(refund.getReturnRequest().getRefundAmount()) > 0)
          throw ApiException.conflict("Vượt quyền hoàn của yêu cầu trả hàng");
        var replacement = new Refund();
        replacement.setOrder(order);
        replacement.setRefundedBy(store.actor());
        replacement.setAmount(replacementAmount);
        replacement.setReceiptKey(key + ":replacement");
        replacement.setReason(refund.getReason());
        replacement.setReturnRequest(refund.getReturnRequest());
        db.persist(replacement);
        adjustment.setReplacementRefund(replacement);
      }
    }
    BigDecimal netReceived = received(order), netRefunded = refunded(order);
    if (netReceived.compareTo(order.getTotalAmount()) > 0 || netRefunded.compareTo(netReceived) > 0)
      throw ApiException.conflict("Điều chỉnh làm số thu/hoàn vượt giới hạn của đơn");
    order.setPaymentReview(
        "DONE".equals(order.getStatus()) && store.outstanding(order).signum() > 0);
    if (refund != null && refund.getReturnRequest() != null)
      refreshReturnBalance(refund.getReturnRequest());
    return adjustment.getId();
  }

  private BigDecimal returnPaid(ReturnRequest request) {
    BigDecimal sum =
        db.createQuery(
                "select coalesce(sum(r.amount),0) from Refund r where r.returnRequest=:r",
                BigDecimal.class)
            .setParameter("r", request)
            .getSingleResult();
    BigDecimal reversed =
        db.createQuery(
                "select coalesce(sum(a.refund.amount),0) from CashAdjustment a where"
                    + " a.refund.returnRequest=:r",
                BigDecimal.class)
            .setParameter("r", request)
            .getSingleResult();
    return sum.subtract(reversed);
  }

  private void refreshReturnBalance(ReturnRequest request) {
    BigDecimal paid = returnPaid(request);
    if (paid.compareTo(request.getRefundAmount()) > 0)
      throw ApiException.conflict("Tổng tiền hoàn vượt quyền hoàn của yêu cầu trả hàng");
    request.setRefundReview(paid.compareTo(request.getRefundAmount()) < 0);
  }

  public Long settleReturnRefund(Long requestId, BigDecimal amount, String key) {
    var request = store.required(ReturnRequest.class, requestId);
    var order = store.lockedOrder(request.getOrderItem().getOrder().getId());
    if (!"REFUNDED".equals(request.getStatus()))
      throw ApiException.conflict("Yêu cầu chưa được duyệt trả");
    var previous =
        db.createQuery("select r from Refund r where r.receiptKey=:key", Refund.class)
            .setParameter("key", key)
            .getResultStream()
            .findFirst();
    if (previous.isPresent()) {
      var old = previous.get();
      if (old.getReturnRequest() == null
          || !old.getReturnRequest().getId().equals(requestId)
          || old.getAmount().compareTo(amount) != 0)
        throw ApiException.conflict("Mã phiếu hoàn đã dùng");
      return old.getId();
    }
    BigDecimal remaining = request.getRefundAmount().subtract(returnPaid(request));
    if (amount.signum() <= 0
        || amount.compareTo(remaining) > 0
        || amount.compareTo(received(order).subtract(refunded(order))) > 0)
      throw ApiException.conflict("Vượt số tiền còn phải hoàn");
    var refund = new Refund();
    refund.setOrder(order);
    refund.setReturnRequest(request);
    refund.setRefundedBy(store.actor());
    refund.setAmount(amount);
    refund.setReason("RETURN_" + requestId);
    refund.setReceiptKey(key);
    db.persist(refund);
    refreshReturnBalance(request);
    return refund.getId();
  }

  public void retryOutbox(Long id, String reason) {
    note(reason);
    var event = store.required(OutboxEvent.class, id);
    db.refresh(event, LockModeType.PESSIMISTIC_WRITE);
    if ("DONE".equals(event.getStatus())) throw ApiException.conflict("Sự kiện đã hoàn tất");
    event.setStatus("RETRY");
    event.setAttempts(0);
    event.setNextAttemptAt(Instant.now());
    event.setLastRetriedAt(Instant.now());
    event.setLastRetriedBy(store.actor());
    event.setRetryReason(reason);
  }
}
