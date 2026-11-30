package vn.motoshop.service;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.entity.*;
import vn.motoshop.exception.ApiException;
import vn.motoshop.security.CurrentUser;

@Service
@Transactional
public class StoreBusinessService {
  private final EntityManager db;
  private final CurrentUser current;
  private final NotificationService notifications;

  @org.springframework.beans.factory.annotation.Value("${app.orders.return-days:7}")
  private int returnDays;

  public StoreBusinessService(
      EntityManager db, CurrentUser current, NotificationService notifications) {
    this.db = db;
    this.current = current;
    this.notifications = notifications;
  }

  public User actor() {
    Long id = current.optionalId();
    return id == null ? null : db.getReference(User.class, id);
  }

  public <T> T required(Class<T> type, Long id) {
    T value = id == null ? null : db.find(type, id);
    if (value == null) throw ApiException.notFound();
    return value;
  }

  public Order lockedOrder(Long id) {
    var order = db.find(Order.class, id, LockModeType.PESSIMISTIC_WRITE);
    if (order == null) throw ApiException.notFound();
    return order;
  }

  private Product lockProduct(Long id) {
    db.flush();
    var p = db.find(Product.class, id, LockModeType.PESSIMISTIC_WRITE);
    if (p == null) throw ApiException.notFound();
    db.refresh(p, LockModeType.PESSIMISTIC_WRITE);
    return p;
  }

  public record AddressView(
      Long id,
      String receiverName,
      String receiverPhone,
      String fullAddress,
      boolean defaultAddress) {}

  @PreAuthorize("hasRole('CUSTOMER')")
  public Long address(Long id, String name, String phone, String address, boolean makeDefault) {
    db.find(User.class, current.id(), LockModeType.PESSIMISTIC_WRITE);
    var existing =
        db.createQuery("select a from Address a where a.user.id=:uid order by a.id", Address.class)
            .setParameter("uid", current.id())
            .getResultList();
    var value =
        id == null
            ? new Address()
            : existing.stream()
                .filter(x -> x.getId().equals(id))
                .findFirst()
                .orElseThrow(ApiException::notFound);
    Address chosen =
        makeDefault
            ? value
            : existing.stream()
                .filter(x -> x != value && x.isDefaultAddress())
                .findFirst()
                .orElseGet(
                    () -> existing.stream().filter(x -> x != value).findFirst().orElse(value));
    existing.forEach(x -> x.setDefaultAddress(false));
    db.flush();
    value.setUser(actor());
    value.setReceiverName(name);
    value.setReceiverPhone(phone);
    value.setFullAddress(address);
    if (id == null) db.persist(value);
    chosen.setDefaultAddress(true);
    return value.getId();
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public List<AddressView> addresses() {
    return db
        .createQuery("select a from Address a where a.user.id=:user order by a.id", Address.class)
        .setParameter("user", current.id())
        .getResultList()
        .stream()
        .map(
            a ->
                new AddressView(
                    a.getId(),
                    a.getReceiverName(),
                    a.getReceiverPhone(),
                    a.getFullAddress(),
                    a.isDefaultAddress()))
        .toList();
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public void deleteAddress(Long id) {
    db.find(User.class, current.id(), LockModeType.PESSIMISTIC_WRITE);
    var value = required(Address.class, id);
    if (!value.getUser().getId().equals(current.id())) throw ApiException.notFound();
    boolean wasDefault = value.isDefaultAddress();
    db.remove(value);
    db.flush();
    if (wasDefault)
      db.createQuery("select a from Address a where a.user.id=:uid order by a.id", Address.class)
          .setParameter("uid", current.id())
          .setMaxResults(1)
          .getResultStream()
          .findFirst()
          .ifPresent(x -> x.setDefaultAddress(true));
  }

  public record VariantView(
      Long id,
      Long productId,
      String sku,
      String name,
      String colorCode,
      String colorName,
      String size,
      BigDecimal price,
      int stockQuantity,
      int warrantyMonths,
      boolean active) {}

  private VariantView view(ProductVariant v) {
    return new VariantView(
        v.getId(),
        v.getProduct().getId(),
        v.getSku(),
        v.getName(),
        v.getColorCode(),
        v.getColorName(),
        v.getSize(),
        v.getPrice(),
        v.getStockQuantity(),
        v.getWarrantyMonths(),
        v.isActive());
  }

  @PreAuthorize("permitAll()")
  public List<VariantView> variants(Long id) {
    var p = required(Product.class, id);
    if (p.getStatus() != ProductStatus.ACTIVE) throw ApiException.notFound();
    return db
        .createQuery(
            "select v from ProductVariant v where v.product=:p and v.active=true order by v.id",
            ProductVariant.class)
        .setParameter("p", p)
        .getResultList()
        .stream()
        .map(this::view)
        .toList();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public List<VariantView> adminVariants(Long id) {
    return db
        .createQuery(
            "select v from ProductVariant v where v.product.id=:id order by v.id",
            ProductVariant.class)
        .setParameter("id", id)
        .getResultList()
        .stream()
        .map(this::view)
        .toList();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public VariantView saveVariant(
      Long productId,
      Long id,
      String sku,
      String name,
      String colorCode,
      String colorName,
      String size,
      BigDecimal price,
      int openingStock,
      int warrantyMonths,
      boolean active) {
    var p = lockProduct(productId);
    var v = id == null ? new ProductVariant() : required(ProductVariant.class, id);
    if (id != null && !v.getProduct().getId().equals(productId)) throw ApiException.notFound();
    long count =
        db.createQuery("select count(v) from ProductVariant v where v.product=:p", Long.class)
            .setParameter("p", p)
            .getSingleResult();
    if (id == null && count == 0 && openingStock != p.getStockQuantity())
      throw ApiException.conflict(
          "Biến thể đầu tiên phải nhận toàn bộ tồn cũ; sau đó nhập/xuất qua nghiệp vụ kho");
    if (id == null && count > 0 && openingStock != 0)
      throw ApiException.conflict("Biến thể mới bắt đầu tồn 0, hãy nhập kho sau khi tạo");
    if (id != null && openingStock != v.getStockQuantity())
      throw ApiException.conflict("Thay đổi tồn qua nghiệp vụ kho");
    if (id != null && v.getPrice().compareTo(price) != 0) priceHistory(p, v, v.getPrice(), price);
    v.setProduct(p);
    v.setSku(sku);
    v.setName(name);
    v.setColorCode(colorCode);
    v.setColorName(colorName);
    v.setSize(size);
    v.setPrice(price);
    v.setWarrantyMonths(warrantyMonths);
    v.setActive(active);
    if (id == null) {
      v.setStockQuantity(openingStock);
      db.persist(v);
    }
    if (!active && v.getStockQuantity() != 0)
      throw ApiException.conflict("Chỉ ngừng biến thể khi tồn đã về 0");
    db.flush();
    var changed = new OutboxEvent();
    changed.setType("PRODUCT_CHANGED");
    changed.setPayload(productId.toString());
    db.persist(changed);
    return view(v);
  }

  public void priceHistory(Product p, ProductVariant v, BigDecimal oldPrice, BigDecimal newPrice) {
    var h = new PriceHistory();
    h.setProduct(p);
    h.setVariant(v);
    h.setOldPrice(oldPrice);
    h.setNewPrice(newPrice);
    h.setChangedBy(actor());
    db.persist(h);
  }

  public void movement(
      Product p, ProductVariant variant, int quantity, String reason, Long orderId) {
    var m = new StockMovement();
    m.setProduct(p);
    m.setVariant(variant);
    m.setQuantity(quantity);
    m.setReason(reason);
    m.setOrderId(orderId);
    m.setActor(actor());
    db.persist(m);
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void adjustStock(Long variantId, int delta, String reason) {
    var v = required(ProductVariant.class, variantId);
    var p = lockProduct(v.getProduct().getId());
    db.refresh(v);
    if (p.getProductType() == ProductType.MOTORBIKE)
      throw ApiException.conflict("Nhập xe qua số khung và số máy");
    if ((long) v.getStockQuantity() + delta < 0
        || (long) v.getStockQuantity() + delta > Integer.MAX_VALUE)
      throw ApiException.conflict("Số lượng tồn không hợp lệ");
    v.setStockQuantity(v.getStockQuantity() + delta);
    p.setStockQuantity(Math.addExact(p.getStockQuantity(), delta));
    movement(p, v, delta, reason, null);
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void transferStock(Long sourceId, Long targetId, int quantity, List<Long> unitIds) {
    var source = required(ProductVariant.class, sourceId);
    var target = required(ProductVariant.class, targetId);
    var product = lockProduct(source.getProduct().getId());
    db.refresh(source);
    db.refresh(target);
    if (sourceId.equals(targetId)
        || !target.getProduct().getId().equals(product.getId())
        || !target.isActive()
        || quantity <= 0
        || source.getStockQuantity() < quantity)
      throw ApiException.conflict("Chuyển tồn không hợp lệ");
    if (product.getProductType() == ProductType.MOTORBIKE) {
      if (unitIds == null || new HashSet<>(unitIds).size() != quantity)
        throw ApiException.conflict("Chọn đủ số khung cần chuyển");
      for (Long id : unitIds) {
        var unit = required(VehicleUnit.class, id);
        db.refresh(unit, LockModeType.PESSIMISTIC_WRITE);
        if (!"AVAILABLE".equals(unit.getStatus()) || !unit.getVariant().getId().equals(sourceId))
          throw ApiException.conflict("Xe không nằm trong tồn nguồn");
        unit.setVariant(target);
      }
    }
    source.setStockQuantity(source.getStockQuantity() - quantity);
    target.setStockQuantity(Math.addExact(target.getStockQuantity(), quantity));
    movement(product, source, -quantity, "TRANSFER_VARIANT", null);
    movement(product, target, quantity, "TRANSFER_VARIANT", null);
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long receiveVehicle(Long variantId, String chassis, String engine, boolean addStock) {
    var v = required(ProductVariant.class, variantId);
    var p = lockProduct(v.getProduct().getId());
    db.refresh(v);
    if (p.getProductType() != ProductType.MOTORBIKE)
      throw ApiException.conflict("Chỉ xe máy có số khung");
    if (!addStock) {
      long registered =
          db.createQuery(
                  "select count(u) from VehicleUnit u where u.variant=:v and u.status='AVAILABLE'",
                  Long.class)
              .setParameter("v", v)
              .getSingleResult();
      if (registered >= v.getStockQuantity())
        throw ApiException.conflict("Đã đăng ký đủ số xe tồn cũ");
    }
    var unit = new VehicleUnit();
    unit.setVariant(v);
    unit.setChassisNumber(chassis);
    unit.setEngineNumber(engine);
    db.persist(unit);
    if (addStock) {
      v.setStockQuantity(Math.addExact(v.getStockQuantity(), 1));
      p.setStockQuantity(Math.addExact(p.getStockQuantity(), 1));
      movement(p, v, 1, "RECEIVE_VEHICLE", null);
    }
    return unit.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void assignVehicle(Long unitId, Long itemId) {
    var item = required(OrderItem.class, itemId);
    var order = lockedOrder(item.getOrder().getId());
    lockProduct(item.getProduct().getId());
    var unit = db.find(VehicleUnit.class, unitId, LockModeType.PESSIMISTIC_WRITE);
    if (unit == null
        || item.getVariant() == null
        || !unit.getVariant().getId().equals(item.getVariant().getId())
        || Set.of("CANCELLED", "DONE").contains(order.getStatus()))
      throw ApiException.conflict("Xe không phù hợp dòng đơn");
    if (unit.getOrderItem() != null && !"AVAILABLE".equals(unit.getStatus())) {
      if (unit.getOrderItem().getId().equals(itemId)) return;
      throw ApiException.conflict("Xe đã được gán đơn khác");
    }
    if (!"AVAILABLE".equals(unit.getStatus()))
      throw ApiException.conflict("Xe chưa sẵn sàng bàn giao");
    long count =
        db.createQuery("select count(u) from VehicleUnit u where u.orderItem=:item", Long.class)
            .setParameter("item", item)
            .getSingleResult();
    if (count >= item.getQuantity()) throw ApiException.conflict("Đã gán đủ xe");
    unit.setOrderItem(item);
    unit.setStatus("RESERVED");
    var costs =
        db.createQuery(
                "select u.acquisitionCost from VehicleUnit u where u.orderItem=:i",
                BigDecimal.class)
            .setParameter("i", item)
            .getResultList();
    if (costs.size() == item.getQuantity() && costs.stream().allMatch(Objects::nonNull))
      item.setUnitCostSnapshot(
          costs.stream()
              .reduce(BigDecimal.ZERO, BigDecimal::add)
              .divide(BigDecimal.valueOf(item.getQuantity()), 2, java.math.RoundingMode.HALF_UP));
    var assignment = new VehicleAssignment();
    assignment.setVehicleUnit(unit);
    assignment.setOrderItem(item);
    db.persist(assignment);
  }

  public void history(Order order, String previous, String next) {
    var h = new OrderStatusHistory();
    h.setOrder(order);
    h.setChangedBy(actor());
    h.setPreviousStatus(previous);
    h.setStatus(next);
    db.persist(h);
    if (order.getUser().isEnabled())
      notifications.send(
          order.getUser(),
          "Đơn #" + order.getId(),
          "Trạng thái đơn: " + next,
          "/don-hang/" + order.getId());
  }

  private BigDecimal received(Order order) {
    return db.createQuery(
            "select coalesce(sum(p.amount),0) from Payment p where p.order=:o", BigDecimal.class)
        .setParameter("o", order)
        .getSingleResult()
        .subtract(
            db.createQuery(
                    "select coalesce(sum(a.payment.amount),0) from CashAdjustment a where"
                        + " a.order=:o and a.payment is not null",
                    BigDecimal.class)
                .setParameter("o", order)
                .getSingleResult());
  }

  private BigDecimal refunded(Order order) {
    return db.createQuery(
            "select coalesce(sum(r.amount),0) from Refund r where r.order=:o", BigDecimal.class)
        .setParameter("o", order)
        .getSingleResult()
        .subtract(
            db.createQuery(
                    "select coalesce(sum(a.refund.amount),0) from CashAdjustment a where a.order=:o"
                        + " and a.refund is not null",
                    BigDecimal.class)
                .setParameter("o", order)
                .getSingleResult());
  }

  public BigDecimal outstanding(Order order) {
    return order.getTotalAmount().subtract(received(order));
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long collect(Long orderId, BigDecimal amount, String key) {
    var order = lockedOrder(orderId);
    var existing =
        db.createQuery("select p from Payment p where p.receiptKey=:key", Payment.class)
            .setParameter("key", key)
            .getResultStream()
            .findFirst();
    if (existing.isPresent()) {
      var p = existing.get();
      if (!p.getOrder().getId().equals(orderId) || p.getAmount().compareTo(amount) != 0)
        throw ApiException.conflict("Mã phiếu thu đã dùng cho giao dịch khác");
      return p.getId();
    }
    if ("CANCELLED".equals(order.getStatus())
        || amount.signum() <= 0
        || amount.compareTo(outstanding(order)) > 0)
      throw ApiException.conflict("Số tiền thu vượt số phải trả hoặc đơn đã hủy");
    var p = new Payment();
    p.setOrder(order);
    p.setAmount(amount);
    p.setCollectedBy(actor());
    p.setReceiptKey(key);
    db.persist(p);
    order.setPaymentReview(outstanding(order).signum() > 0 && "DONE".equals(order.getStatus()));
    var event = new OutboxEvent();
    event.setOrderId(orderId);
    event.setType("CASH_COLLECTED");
    db.persist(event);
    return p.getId();
  }

  private Long cashRefund(
      Order order, BigDecimal amount, String key, String reason, ReturnRequest returnRequest) {
    var existing =
        db.createQuery("select r from Refund r where r.receiptKey=:key", Refund.class)
            .setParameter("key", key)
            .getResultStream()
            .findFirst();
    if (existing.isPresent()) {
      var r = existing.get();
      if (!r.getOrder().getId().equals(order.getId())
          || r.getAmount().compareTo(amount) != 0
          || !reason.equals(r.getReason())) throw ApiException.conflict("Mã phiếu hoàn đã dùng");
      return r.getId();
    }
    if (amount.signum() <= 0 || amount.compareTo(received(order).subtract(refunded(order))) > 0)
      throw ApiException.conflict("Số tiền hoàn không hợp lệ");
    var r = new Refund();
    r.setOrder(order);
    r.setRefundedBy(actor());
    r.setAmount(amount);
    r.setReceiptKey(key);
    r.setReason(reason);
    r.setReturnRequest(returnRequest);
    db.persist(r);
    return r.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long refundCancelled(Long orderId, BigDecimal amount, String key) {
    var order = lockedOrder(orderId);
    if (!"CANCELLED".equals(order.getStatus()))
      throw ApiException.conflict("Chỉ hoàn đơn hủy qua API này");
    return cashRefund(order, amount, key, "CANCELLED_ORDER", null);
  }

  private OrderItem ownedDeliveredLine(Long itemId) {
    var item = required(OrderItem.class, itemId);
    var order = lockedOrder(item.getOrder().getId());
    if (!order.getUser().getId().equals(current.id())) throw ApiException.notFound();
    if (!"DONE".equals(order.getStatus()) || order.getDeliveredAt() == null)
      throw ApiException.conflict("Đơn chưa được bàn giao");
    return item;
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public Long requestReturn(Long itemId, int quantity, String reason, List<Long> vehicleUnitIds) {
    var item = ownedDeliveredLine(itemId);
    if (db.createQuery(
                "select count(w) from WarrantyClaim w where w.orderItem=:i and w.status not in"
                    + " ('RETURNED','REJECTED')",
                Long.class)
            .setParameter("i", item)
            .getSingleResult()
        > 0)
      throw ApiException.conflict("Đang xử lý bảo hành; hãy hoàn tất trước khi yêu cầu trả hàng");
    if (item.isGift()) throw ApiException.conflict("Quà được xử lý cùng mặt hàng mua");
    if (Instant.now().isAfter(item.getOrder().getDeliveredAt().plus(Duration.ofDays(returnDays))))
      throw ApiException.conflict("Đã quá thời hạn đổi trả");
    long existing =
        db.createQuery(
                "select coalesce(sum(r.quantity),0) from ReturnRequest r where r.orderItem=:i and"
                    + " r.status<>'REJECTED'",
                Long.class)
            .setParameter("i", item)
            .getSingleResult();
    if (quantity < 1 || existing + quantity > item.getQuantity())
      throw ApiException.conflict("Vượt số lượng được trả");
    var r = new ReturnRequest();
    r.setOrderItem(item);
    r.setQuantity(quantity);
    r.setReason(reason);
    if (item.getProduct().getProductType() == ProductType.MOTORBIKE) {
      if (vehicleUnitIds == null || new HashSet<>(vehicleUnitIds).size() != quantity)
        throw ApiException.conflict("Chọn đủ xe cần trả theo số khung");
      for (Long unitId : vehicleUnitIds) {
        var unit = required(VehicleUnit.class, unitId);
        if (unit.getOrderItem() == null
            || !unit.getOrderItem().getId().equals(itemId)
            || !"DELIVERED".equals(unit.getStatus()))
          throw ApiException.conflict("Xe không thuộc dòng đơn");
        long pending =
            db.createQuery(
                    "select count(r) from ReturnRequest r join r.vehicleUnits u where u=:unit and"
                        + " r.status='PENDING'",
                    Long.class)
                .setParameter("unit", unit)
                .getSingleResult();
        if (pending > 0) throw ApiException.conflict("Xe đang có yêu cầu trả");
        r.getVehicleUnits().add(unit);
      }
    }
    db.persist(r);
    return r.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void resolveReturn(
      Long id, boolean approved, boolean restock, String receiptKey, boolean giftsReturned) {
    var request = required(ReturnRequest.class, id);
    var order = lockedOrder(request.getOrderItem().getOrder().getId());
    db.refresh(request);
    if (!"PENDING".equals(request.getStatus())) {
      if (approved && "REFUNDED".equals(request.getStatus())
          || !approved && "REJECTED".equals(request.getStatus())) return;
      throw ApiException.conflict("Yêu cầu đã xử lý");
    }
    if (approved) {
      var gifts =
          db.createQuery("select i from OrderItem i where i.giftSource=:source", OrderItem.class)
              .setParameter("source", request.getOrderItem())
              .getResultList();
      if (!gifts.isEmpty() && !giftsReturned)
        throw ApiException.conflict("Cần nhận lại quà kèm đơn trước khi hoàn tiền");
      BigDecimal amount =
          request.getOrderItem().getUnitPrice().multiply(BigDecimal.valueOf(request.getQuantity()));
      if (amount.signum() > 0) cashRefund(order, amount, receiptKey, "RETURN_" + id, request);
      request.setRefundAmount(amount);
      if (restock) {
        var item = request.getOrderItem();
        restoreLine(item, request.getQuantity(), "RETURN");
        for (var gift : gifts) {
          int returnedQuantity =
              Math.multiplyExact(gift.getQuantity(), request.getQuantity()) / item.getQuantity();
          restoreLine(gift, returnedQuantity, "RETURN_GIFT");
        }
        request.setRestocked(true);
      }
      for (var unit : request.getVehicleUnits()) {
        unit.setStatus(restock ? "AVAILABLE" : "RETURN_INSPECTION");
        db.createQuery(
                "update VehicleAssignment a set a.returnedAt=:now where a.vehicleUnit=:u and"
                    + " a.orderItem=:i")
            .setParameter("now", Instant.now())
            .setParameter("u", unit)
            .setParameter("i", request.getOrderItem())
            .executeUpdate();
      }
      request.setStatus("REFUNDED");
    } else request.setStatus("REJECTED");
    request.setResolvedAt(Instant.now());
  }

  public void restoreLine(OrderItem item, int quantity, String reason) {
    var p = lockProduct(item.getProduct().getId());
    if (item.getVariant() != null) {
      var v = required(ProductVariant.class, item.getVariant().getId());
      v.setStockQuantity(Math.addExact(v.getStockQuantity(), quantity));
    }
    p.setStockQuantity(Math.addExact(p.getStockQuantity(), quantity));
    movement(p, item.getVariant(), quantity, reason, item.getOrder().getId());
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public Long warranty(Long itemId, Long unitId, String issue) {
    var item = ownedDeliveredLine(itemId);
    var expiry =
        item.getOrder()
            .getDeliveredAt()
            .atZone(ZoneOffset.UTC)
            .plusMonths(item.getWarrantyMonths())
            .toInstant();
    if (item.getWarrantyMonths() <= 0 || Instant.now().isAfter(expiry))
      throw ApiException.conflict("Đã hết thời hạn bảo hành");
    long returned =
        db.createQuery(
                "select coalesce(sum(r.quantity),0) from ReturnRequest r where r.orderItem=:i and"
                    + " r.status='REFUNDED'",
                Long.class)
            .setParameter("i", item)
            .getSingleResult();
    if (returned >= item.getQuantity()) throw ApiException.conflict("Hàng đã hoàn trả");
    VehicleUnit unit = unitId == null ? null : required(VehicleUnit.class, unitId);
    if (item.getProduct().getProductType() == ProductType.MOTORBIKE && unit == null)
      throw ApiException.conflict("Chọn xe theo số khung");
    if (unit != null) {
      long owned =
          db.createQuery(
                  "select count(a) from VehicleAssignment a where a.vehicleUnit=:u and"
                      + " a.orderItem=:i and a.returnedAt is null and a.cancelledAt is null",
                  Long.class)
              .setParameter("u", unit)
              .setParameter("i", item)
              .getSingleResult();
      if (owned == 0) throw ApiException.conflict("Xe không còn thuộc lần mua này");
    }
    if (db.createQuery(
                "select count(w) from WarrantyClaim w where w.orderItem=:i and w.status not in"
                    + " ('RETURNED','REJECTED') and (:unit is null or w.vehicleUnit.id=:unit)",
                Long.class)
            .setParameter("i", item)
            .setParameter("unit", unitId)
            .getSingleResult()
        > 0)
      throw ApiException.conflict("Sản phẩm hoặc xe này đang có yêu cầu bảo hành chưa kết thúc");
    if (db.createQuery(
                "select count(r) from ReturnRequest r where r.orderItem=:i and r.status='PENDING'",
                Long.class)
            .setParameter("i", item)
            .getSingleResult()
        > 0) throw ApiException.conflict("Đang xử lý yêu cầu trả hàng");
    var claim = new WarrantyClaim();
    claim.setOrderItem(item);
    claim.setVehicleUnit(unit);
    claim.setIssue(issue);
    db.persist(claim);
    var history = new WarrantyHistory();
    history.setClaim(claim);
    history.setActor(actor());
    history.setStatus("PENDING");
    history.setNote(issue);
    db.persist(history);
    return claim.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void resolveWarranty(Long id, boolean approved, String resolution) {
    throw ApiException.conflict("Hãy dùng các bước tiếp nhận, sửa chữa và trả khách của bảo hành");
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long promotion(
      Long id,
      Long productId,
      String name,
      String type,
      BigDecimal discount,
      Instant start,
      Instant end,
      Long giftVariantId,
      Integer giftQuantity,
      boolean active) {
    var p = lockProduct(productId);
    if (!Set.of("PERCENTAGE", "FIXED_AMOUNT", "GIFT").contains(type) || !start.isBefore(end))
      throw ApiException.conflict("Loại hoặc thời gian khuyến mãi không hợp lệ");
    if (discount == null
        || discount.signum() < 0
        || ("PERCENTAGE".equals(type) && discount.compareTo(new BigDecimal("100")) > 0))
      throw ApiException.conflict("Mức giảm không hợp lệ");
    ProductVariant gift = null;
    if ("GIFT".equals(type)) {
      gift = required(ProductVariant.class, giftVariantId);
      if (giftQuantity == null
          || giftQuantity <= 0
          || !gift.isActive()
          || gift.getProduct().getProductType() != ProductType.ACCESSORY)
        throw ApiException.conflict("Quà phải là biến thể phụ kiện đang bán");
    }
    var promotion = id == null ? new Promotion() : required(Promotion.class, id);
    promotion.setProduct(p);
    promotion.setName(name);
    promotion.setType(type);
    promotion.setDiscountValue(discount);
    promotion.setStartAt(start);
    promotion.setEndAt(end);
    promotion.setGiftVariant(gift);
    promotion.setGiftQuantity(giftQuantity);
    promotion.setActive(active);
    if (id == null) db.persist(promotion);
    return promotion.getId();
  }

  public record Ledger(Long id, String kind, BigDecimal amount, Instant at) {}

  @PreAuthorize("hasAnyRole('CUSTOMER','ADMIN')")
  public List<Ledger> ledger(Long orderId) {
    var order = required(Order.class, orderId);
    boolean seller =
        org.springframework.security.core.context.SecurityContextHolder.getContext()
            .getAuthentication()
            .getAuthorities()
            .stream()
            .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
    if (!seller && !order.getUser().getId().equals(current.id())) throw ApiException.notFound();
    var list = new ArrayList<Ledger>();
    db.createQuery("select p from Payment p where p.order=:o", Payment.class)
        .setParameter("o", order)
        .getResultList()
        .forEach(
            p ->
                list.add(new Ledger(p.getId(), "CASH_RECEIPT", p.getAmount(), p.getCollectedAt())));
    db.createQuery("select r from Refund r where r.order=:o", Refund.class)
        .setParameter("o", order)
        .getResultList()
        .forEach(
            r -> list.add(new Ledger(r.getId(), "CASH_REFUND", r.getAmount(), r.getRefundedAt())));
    db.createQuery("select a from CashAdjustment a where a.order=:o", CashAdjustment.class)
        .setParameter("o", order)
        .getResultList()
        .forEach(
            a ->
                list.add(
                    new Ledger(
                        a.getId(),
                        a.getPayment() != null ? "REVERSE_RECEIPT" : "REVERSE_REFUND",
                        a.getPayment() != null
                            ? a.getPayment().getAmount()
                            : a.getRefund().getAmount(),
                        a.getCreatedAt())));
    list.sort(Comparator.comparing(Ledger::at));
    return list;
  }
}
