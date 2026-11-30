package vn.motoshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.entity.*;
import vn.motoshop.exception.ApiException;
import vn.motoshop.security.CurrentUser;

@Service
@Transactional
public class CommerceOperationsService {
  private final EntityManager db;
  private final JdbcTemplate jdbc;
  private final CurrentUser current;
  private final StoreBusinessService store;
  private final NotificationService notifications;
  private final ObjectMapper json;

  public CommerceOperationsService(
      EntityManager db,
      JdbcTemplate jdbc,
      CurrentUser current,
      StoreBusinessService store,
      NotificationService notifications,
      @Qualifier("importObjectMapper") ObjectMapper json) {
    this.db = db;
    this.jdbc = jdbc;
    this.current = current;
    this.store = store;
    this.notifications = notifications;
    this.json = json;
  }

  public record Serial(String chassisNumber, String engineNumber) {}

  public record PurchaseLine(
      Long variantId, int quantity, BigDecimal unitCost, List<Serial> serials) {}

  public record Purchase(
      Long supplierId, String reference, String note, List<PurchaseLine> lines) {}

  public record AppointmentInput(
      Long productId,
      String kind,
      Instant startsAt,
      Instant endsAt,
      String customerName,
      String phone,
      String note) {}

  public record TicketInput(
      Long orderId, Long vehicleId, String conversationId, String subject, String message) {}

  public record ServiceInput(
      Long vehicleId, String kind, int odometer, Instant scheduledAt, String issue) {}

  public record Part(Long variantId, String description, int quantity, BigDecimal unitPrice) {}

  public record ServiceUpdate(
      String status,
      String resolution,
      BigDecimal laborFee,
      Instant nextDueAt,
      List<Part> parts,
      Instant scheduledAt) {
    public ServiceUpdate(
        String status,
        String resolution,
        BigDecimal laborFee,
        Instant nextDueAt,
        List<Part> parts) {
      this(status, resolution, laborFee, nextDueAt, parts, null);
    }
  }

  public record Handover(
      String receiverName,
      String receiverPhone,
      boolean identityChecked,
      boolean vehicleChecked,
      boolean documentsChecked,
      boolean accessoriesChecked,
      boolean accepted,
      String documents,
      String accessories,
      String note) {}

  private <T> T required(Class<T> type, Long id) {
    T value = id == null ? null : db.find(type, id, LockModeType.PESSIMISTIC_WRITE);
    if (value == null) throw ApiException.notFound();
    return value;
  }

  private User actor() {
    return db.getReference(User.class, current.id());
  }

  private boolean admin() {
    return org.springframework.security.core.context.SecurityContextHolder.getContext()
        .getAuthentication()
        .getAuthorities()
        .stream()
        .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
  }

  private void owner(User u) {
    if (!admin() && (u == null || !u.getId().equals(current.id()))) throw ApiException.notFound();
  }

  private String encode(Object o) {
    try {
      return json.writeValueAsString(o);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  private void text(String value, int max) {
    if (value == null || value.isBlank() || value.length() > max)
      throw ApiException.conflict("Nội dung bắt buộc, tối đa " + max + " ký tự");
  }

  private void money(BigDecimal value, boolean positive) {
    if (value == null
        || value.scale() > 2
        || value.precision() - value.scale() > 13
        || value.compareTo(BigDecimal.ZERO) < (positive ? 1 : 0))
      throw ApiException.conflict("Số tiền không hợp lệ");
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long supplier(
      Long id, String name, String phone, String email, String address, boolean active) {
    text(name, 150);
    var s = id == null ? new Supplier() : required(Supplier.class, id);
    s.setName(name);
    s.setPhone(phone);
    s.setEmail(email);
    s.setAddress(address);
    s.setActive(active);
    if (id == null) db.persist(s);
    return s.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long purchase(Purchase r) {
    text(r.reference(), 100);
    var supplier = required(Supplier.class, r.supplierId());
    if (!supplier.isActive()) throw ApiException.conflict("Nhà cung cấp đã ngừng dùng");
    var existing =
        db.createQuery(
                "select r from PurchaseReceipt r where r.reference=:key", PurchaseReceipt.class)
            .setParameter("key", r.reference())
            .getResultList();
    if (!existing.isEmpty()) throw ApiException.conflict("Mã phiếu nhập đã tồn tại");
    if (r.lines() == null || r.lines().isEmpty() || r.lines().size() > 100)
      throw ApiException.conflict("Phiếu cần 1–100 dòng");
    var receipt = new PurchaseReceipt();
    receipt.setSupplier(supplier);
    receipt.setReference(r.reference());
    receipt.setNote(r.note());
    receipt.setActor(actor());
    db.persist(receipt);
    for (var line : r.lines()) {
      if (line.quantity() < 1 || line.quantity() > 9999)
        throw ApiException.conflict("Số lượng nhập không hợp lệ");
      money(line.unitCost(), false);
      var v = required(ProductVariant.class, line.variantId());
      if (!v.isActive()) throw ApiException.conflict("Biến thể ngừng bán");
      var l = new PurchaseReceiptLine();
      l.setReceipt(receipt);
      l.setVariant(v);
      l.setQuantity(line.quantity());
      l.setUnitCost(line.unitCost());
      l.setVehicleSerialsJson(encode(line.serials() == null ? List.of() : line.serials()));
      db.persist(l);
    }
    return receipt.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void receivePurchase(Long id) {
    var r = required(PurchaseReceipt.class, id);
    if ("RECEIVED".equals(r.getStatus())) return;
    if (!"DRAFT".equals(r.getStatus())) throw ApiException.conflict("Phiếu không còn được nhận");
    var lines =
        db.createQuery(
                "select l from PurchaseReceiptLine l where l.receipt=:r order by"
                    + " l.variant.product.id,l.variant.id,l.id",
                PurchaseReceiptLine.class)
            .setParameter("r", r)
            .getResultList();
    for (var l : lines) {
      var p = required(Product.class, l.getVariant().getProduct().getId());
      var v = required(ProductVariant.class, l.getVariant().getId());
      int before = v.getStockQuantity();
      var average = v.getAverageCost();
      // Unknown legacy cost must remain unknown until admin establishes an opening cost.
      BigDecimal nextAverage = null;
      if (before == 0 || average != null)
        nextAverage =
            ((before == 0 ? BigDecimal.ZERO : average.multiply(BigDecimal.valueOf(before)))
                .add(l.getUnitCost().multiply(BigDecimal.valueOf(l.getQuantity())))
                .divide(BigDecimal.valueOf(before + l.getQuantity()), 2, RoundingMode.HALF_UP));
      if (p.getProductType() == ProductType.MOTORBIKE) {
        List<Serial> serials;
        try {
          serials = Arrays.asList(json.readValue(l.getVehicleSerialsJson(), Serial[].class));
        } catch (Exception ex) {
          throw ApiException.conflict("Thiếu số khung/số máy");
        }
        if (serials.size() != l.getQuantity())
          throw ApiException.conflict("Mỗi xe nhập phải có số khung và số máy");
        for (var s : serials) {
          text(s.chassisNumber(), 100);
          text(s.engineNumber(), 100);
          Long unit = store.receiveVehicle(v.getId(), s.chassisNumber(), s.engineNumber(), true);
          db.find(VehicleUnit.class, unit).setAcquisitionCost(l.getUnitCost());
        }
      } else store.adjustStock(v.getId(), l.getQuantity(), "PURCHASE_RECEIPT_" + id);
      v.setAverageCost(nextAverage);
      db.flush();
    }
    r.setStatus("RECEIVED");
    r.setReceivedAt(Instant.now());
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void openingCost(Long variantId, BigDecimal cost, String reason) {
    money(cost, false);
    text(reason, 1000);
    var v = required(ProductVariant.class, variantId);
    v.setAverageCost(cost);
    var a = new AdminAudit();
    a.setActor(actor());
    a.setAction("OPENING_COST");
    a.setResource("product_variant");
    a.setResourceId(variantId.toString());
    a.setSummary("Giá vốn " + cost + "; " + reason);
    db.persist(a);
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long expense(Long orderId, BigDecimal amount, String category, String note) {
    money(amount, true);
    text(category, 100);
    text(note, 1000);
    var e = new BusinessExpense();
    e.setOrder(orderId == null ? null : required(Order.class, orderId));
    e.setAmount(amount);
    e.setCategory(category);
    e.setNote(note);
    e.setActor(actor());
    db.persist(e);
    return e.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  @Transactional(readOnly = true)
  public Map<String, Object> profit(Instant from, Instant to) {
    SalesDashboardService.validate(from, to);
    var totals =
        jdbc.queryForMap(
            """
with returned as (
 select r.order_item_id,sum(r.quantity) as quantity,
 sum(case when r.restocked then r.quantity else 0 end) as gift_recovered,
 sum(case when r.restocked then r.quantity else (
   select count(distinct rv.vehicle_unit_id) from return_vehicle_unit rv
   where rv.return_request_id=r.id and exists(
     select 1 from vehicle_inspection vi where vi.vehicle_unit_id=rv.vehicle_unit_id
     and vi.status='AVAILABLE' and vi.inspected_at>=r.resolved_at)) end) as recovered
 from return_request r where r.status='REFUNDED' group by r.order_item_id
), lines as (
 select i.*,greatest(0,i.quantity-coalesce(r.quantity,0)) as net_qty,
 greatest(0,i.quantity-case when i.gift then coalesce(g.gift_recovered,0)*i.quantity/nullif(parent.quantity,0) else coalesce(r.recovered,0) end) as cost_qty
 from order_item i join orders o on o.id=i.order_id
 left join returned r on r.order_item_id=i.id
 left join order_item parent on parent.id=i.gift_source_id
 left join returned g on g.order_item_id=parent.id
 where o.status='DONE' and o.delivered_at>=? and o.delivered_at<?
)
select coalesce(sum(unit_price*net_qty),0) as net_sales,
 coalesce(sum(unit_cost_snapshot*cost_qty),0) as known_cost,
 count(*)filter(where unit_cost_snapshot is null and cost_qty>0) as unknown_cost_lines from lines
""",
            java.sql.Timestamp.from(from),
            java.sql.Timestamp.from(to));
    var expense =
        jdbc.queryForObject(
            "select coalesce(sum(amount),0)from business_expense where created_at>=? and"
                + " created_at<?",
            BigDecimal.class,
            java.sql.Timestamp.from(from),
            java.sql.Timestamp.from(to));
    var service =
        jdbc.queryForMap(
            "select coalesce(sum(labor_fee),0) as labor from service_job where status='RETURNED'"
                + " and completed_at>=? and completed_at<?",
            java.sql.Timestamp.from(from),
            java.sql.Timestamp.from(to));
    var parts =
        jdbc.queryForMap(
            "select coalesce(sum(l.unit_price*l.quantity),0) as"
                + " sales,coalesce(sum(l.unit_cost*l.quantity),0) as costs,count(*) filter(where"
                + " l.unit_cost is null) as unknown from service_job_line l join service_job j on"
                + " j.id=l.job_id where j.status='RETURNED' and j.completed_at>=? and"
                + " j.completed_at<?",
            java.sql.Timestamp.from(from),
            java.sql.Timestamp.from(to));
    BigDecimal serviceSales =
        ((BigDecimal) service.get("labor")).add((BigDecimal) parts.get("sales"));
    var result = new LinkedHashMap<String, Object>(totals);
    result.put("expenses", expense);
    result.put("service_sales", serviceSales);
    result.put("service_cost", parts.get("costs"));
    long unknown =
        ((Number) totals.get("unknown_cost_lines")).longValue()
            + ((Number) parts.get("unknown")).longValue();
    result.put("unknown_cost_lines", unknown);
    boolean complete = unknown == 0;
    result.put("complete", complete);
    result.put(
        "profit",
        complete
            ? ((BigDecimal) totals.get("net_sales"))
                .add(serviceSales)
                .subtract((BigDecimal) totals.get("known_cost"))
                .subtract((BigDecimal) parts.get("costs"))
                .subtract(expense)
            : null);
    return result;
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public Long appointment(AppointmentInput r) {
    if (r.kind() == null
        || !Set.of("TEST_RIDE", "CONSULTATION").contains(r.kind())
        || r.startsAt() == null
        || r.endsAt() == null
        || !r.startsAt().isAfter(Instant.now())
        || !r.endsAt().isAfter(r.startsAt())
        || Duration.between(r.startsAt(), r.endsAt()).compareTo(Duration.ofHours(4)) > 0)
      throw ApiException.conflict("Lịch hẹn không hợp lệ (tối đa 4 giờ)");
    text(r.customerName(), 150);
    text(r.phone(), 30);
    var p = required(Product.class, r.productId());
    if ("TEST_RIDE".equals(r.kind()) && p.getProductType() != ProductType.MOTORBIKE)
      throw ApiException.conflict("Chỉ lái thử xe máy");
    if (db.createQuery(
                "select count(a)from Appointment a where a.product=:p and a.status not"
                    + " in('CANCELLED','DONE','NO_SHOW')and a.startsAt<:end and a.endsAt>:start",
                Long.class)
            .setParameter("p", p)
            .setParameter("end", r.endsAt())
            .setParameter("start", r.startsAt())
            .getSingleResult()
        > 0) throw ApiException.conflict("Khung giờ đã có lịch; vui lòng chọn giờ khác");
    var a = new Appointment();
    a.setCustomer(actor());
    a.setProduct(p);
    a.setKind(r.kind());
    a.setStartsAt(r.startsAt());
    a.setEndsAt(r.endsAt());
    a.setCustomerName(r.customerName());
    a.setPhone(r.phone());
    a.setNote(r.note());
    db.persist(a);
    notifyAdmins("Lịch hẹn mới", a.getCustomerName() + " · " + a.getStartsAt(), "appointments");
    return a.getId();
  }

  @PreAuthorize("isAuthenticated()")
  public void reschedule(Long id, Instant start, Instant end) {
    var a = required(Appointment.class, id);
    owner(a.getCustomer());
    if (!Set.of("REQUESTED", "CONFIRMED").contains(a.getStatus())
        || start == null
        || end == null
        || !start.isAfter(Instant.now())
        || !end.isAfter(start)
        || Duration.between(start, end).compareTo(Duration.ofHours(4)) > 0)
      throw ApiException.conflict("Lịch mới không hợp lệ");
    required(Product.class, a.getProduct().getId());
    if (db.createQuery(
                "select count(x) from Appointment x where x.id<>:id and x.product=:p and x.status"
                    + " in('REQUESTED','CONFIRMED') and x.startsAt<:end and x.endsAt>:start",
                Long.class)
            .setParameter("id", id)
            .setParameter("p", a.getProduct())
            .setParameter("end", end)
            .setParameter("start", start)
            .getSingleResult()
        > 0) throw ApiException.conflict("Khung giờ đã có lịch");
    a.setStartsAt(start);
    a.setEndsAt(end);
    a.setStatus("REQUESTED");
    notifications.send(
        a.getCustomer(),
        "Lịch hẹn đã đổi",
        start.toString() + "; chờ cửa hàng xác nhận",
        "/tai-khoan");
  }

  @PreAuthorize("isAuthenticated()")
  public void appointmentStatus(Long id, String status) {
    var a = required(Appointment.class, id);
    owner(a.getCustomer());
    var allowed =
        switch (a.getStatus()) {
          case "REQUESTED" -> Set.of("CONFIRMED", "CANCELLED");
          case "CONFIRMED" -> Set.of("DONE", "NO_SHOW", "CANCELLED");
          default -> Set.<String>of();
        };
    if (!allowed.contains(status) || !admin() && !"CANCELLED".equals(status))
      throw ApiException.conflict("Không thể đổi trạng thái lịch hẹn");
    a.setStatus(status);
    if (admin()) a.setHandledBy(actor());
    notifications.send(
        a.getCustomer(), "Cập nhật lịch hẹn", status + " · " + a.getStartsAt(), "/tai-khoan");
  }

  @PreAuthorize("isAuthenticated()")
  public Long ticket(TicketInput r) {
    text(r.subject(), 200);
    text(r.message(), 5000);
    var t = new CustomerTicket();
    t.setCustomer(actor());
    if (r.orderId() != null) {
      var o = required(Order.class, r.orderId());
      owner(o.getUser());
      t.setOrder(o);
    }
    if (r.vehicleId() != null) {
      var v = required(VehicleUnit.class, r.vehicleId());
      if (v.getOrderItem() == null) throw ApiException.notFound();
      owner(v.getOrderItem().getOrder().getUser());
      t.setVehicle(v);
    }
    if (r.conversationId() != null)
      throw ApiException.conflict("Chuyển hội thoại bằng nút yêu cầu quản lý trong chat");
    t.setSubject(r.subject());
    db.persist(t);
    message(t.getId(), r.message());
    notifyAdmins("Yêu cầu hỗ trợ mới", r.subject(), "tickets");
    return t.getId();
  }

  @PreAuthorize("isAuthenticated()")
  public Long message(Long id, String content) {
    text(content, 5000);
    var t = required(CustomerTicket.class, id);
    owner(t.getCustomer());
    if (Set.of("CLOSED", "RESOLVED").contains(t.getStatus()))
      throw ApiException.conflict("Yêu cầu đã đóng; mở lại trước khi trao đổi");
    var m = new TicketMessage();
    m.setTicket(t);
    m.setAuthor(actor());
    m.setContent(content);
    db.persist(m);
    t.setUpdatedAt(Instant.now());
    if (admin()) {
      t.setHandledBy(actor());
      if (t.getCustomer() != null)
        notifications.send(t.getCustomer(), "Phản hồi hỗ trợ #" + id, content, "/tai-khoan");
    }
    return m.getId();
  }

  @PreAuthorize("isAuthenticated()")
  public void ticketStatus(Long id, String status) {
    var t = required(CustomerTicket.class, id);
    owner(t.getCustomer());
    if (!Set.of("OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED").contains(status)
        || !admin() && !Set.of("OPEN", "CLOSED").contains(status))
      throw ApiException.conflict("Trạng thái hỗ trợ không hợp lệ");
    t.setStatus(status);
    t.setUpdatedAt(Instant.now());
    if (admin()) t.setHandledBy(actor());
  }

  @PreAuthorize("hasAnyRole('CUSTOMER','ADMIN')")
  public Long service(ServiceInput r) {
    if (r.kind() == null || !Set.of("MAINTENANCE", "REPAIR").contains(r.kind()) || r.odometer() < 0)
      throw ApiException.conflict("Dữ liệu dịch vụ không hợp lệ");
    text(r.issue(), 2000);
    var v = required(VehicleUnit.class, r.vehicleId());
    if (v.getOrderItem() == null || !"DELIVERED".equals(v.getStatus()))
      throw ApiException.conflict("Xe chưa được bàn giao");
    owner(v.getOrderItem().getOrder().getUser());
    if (db.createQuery(
                "select count(j)from ServiceJob j where j.vehicle=:v and j.status not"
                    + " in('RETURNED','CANCELLED')",
                Long.class)
            .setParameter("v", v)
            .getSingleResult()
        > 0) throw ApiException.conflict("Xe đang có phiếu dịch vụ");
    var j = new ServiceJob();
    j.setCustomer(v.getOrderItem().getOrder().getUser());
    j.setVehicle(v);
    j.setKind(r.kind());
    j.setOdometer(r.odometer());
    j.setIssue(r.issue());
    if (r.scheduledAt() != null && !r.scheduledAt().isAfter(Instant.now()))
      throw ApiException.conflict("Lịch dịch vụ phải ở tương lai");
    Integer previous =
        jdbc.queryForObject(
            "select coalesce(max(odometer),0) from service_job where vehicle_id=?",
            Integer.class,
            v.getId());
    if (r.odometer() < previous) throw ApiException.conflict("Số km thấp hơn lần ghi nhận trước");
    j.setScheduledAt(r.scheduledAt());
    db.persist(j);
    db.flush();
    serviceHistory(j.getId(), "REQUESTED", r.issue());
    notifyAdmins("Đăng ký dịch vụ xe", r.issue(), "services");
    return j.getId();
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void serviceUpdate(Long id, ServiceUpdate r) {
    var j = required(ServiceJob.class, id);
    var allowed =
        switch (j.getStatus()) {
          case "REQUESTED" -> Set.of("SCHEDULED", "RECEIVED", "CANCELLED");
          case "SCHEDULED" -> Set.of("RECEIVED", "CANCELLED");
          case "RECEIVED" -> Set.of("IN_REPAIR", "WAITING_PARTS", "READY");
          case "IN_REPAIR", "WAITING_PARTS" -> Set.of("IN_REPAIR", "WAITING_PARTS", "READY");
          case "READY" -> Set.of("RETURNED");
          default -> Set.<String>of();
        };
    if (!allowed.contains(r.status())) throw ApiException.conflict("Bước dịch vụ không hợp lệ");
    if ("SCHEDULED".equals(r.status())) {
      var scheduled = r.scheduledAt() == null ? j.getScheduledAt() : r.scheduledAt();
      if (scheduled == null || !scheduled.isAfter(Instant.now()))
        throw ApiException.conflict("Cần xác nhận thời gian hẹn nhận xe ở tương lai");
      j.setScheduledAt(scheduled);
    }
    if ("READY".equals(r.status())) {
      money(r.laborFee(), false);
      text(r.resolution(), 2000);
      j.setLaborFee(r.laborFee());
      j.setResolution(r.resolution());
      if (r.nextDueAt() != null && !r.nextDueAt().isAfter(Instant.now()))
        throw ApiException.conflict("Ngày bảo dưỡng tiếp phải ở tương lai");
      j.setNextDueAt(r.nextDueAt());
      if (r.parts() != null)
        for (var part : r.parts()) {
          if (part.quantity() < 1 || part.quantity() > 9999)
            throw ApiException.conflict("Số lượng linh kiện không hợp lệ");
          money(part.unitPrice(), false);
          var l = new ServiceJobLine();
          l.setJob(j);
          l.setQuantity(part.quantity());
          l.setUnitPrice(part.unitPrice());
          text(part.description(), 500);
          l.setDescription(part.description());
          if (part.variantId() != null) {
            var v = required(ProductVariant.class, part.variantId());
            if (!v.isActive() || v.getProduct().getProductType() != ProductType.ACCESSORY)
              throw ApiException.conflict("Linh kiện phải là phụ kiện");
            l.setVariant(v);
            l.setUnitCost(v.getAverageCost());
            store.adjustStock(v.getId(), -part.quantity(), "SERVICE_" + id);
          }
          db.persist(l);
        }
    }
    if ("RETURNED".equals(r.status())) {
      if (j.getAmountReceived().compareTo(serviceTotal(j)) != 0)
        throw ApiException.conflict("Cần thu đủ tiền dịch vụ");
      j.setCompletedAt(Instant.now());
    }
    serviceHistory(id, r.status(), r.resolution());
    j.setStatus(r.status());
    j.setHandledBy(actor());
    notifications.send(
        j.getCustomer(),
        "Dịch vụ xe #" + id,
        r.status() + " · " + Objects.toString(r.resolution(), ""),
        "/tai-khoan");
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public void cancelService(Long id) {
    var j = required(ServiceJob.class, id);
    owner(j.getCustomer());
    if ("CANCELLED".equals(j.getStatus())) return;
    if (!Set.of("REQUESTED", "SCHEDULED").contains(j.getStatus()))
      throw ApiException.conflict("Xe đã được tiếp nhận; hãy liên hệ cửa hàng");
    j.setStatus("CANCELLED");
    serviceHistory(id, "CANCELLED", "Khách hủy yêu cầu trước tiếp nhận");
  }

  private BigDecimal serviceTotal(ServiceJob j) {
    return j.getLaborFee()
        .add(
            db.createQuery(
                    "select coalesce(sum(l.unitPrice*l.quantity),0)from ServiceJobLine l where"
                        + " l.job=:j",
                    BigDecimal.class)
                .setParameter("j", j)
                .getSingleResult());
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void collectService(Long id, BigDecimal amount, UUID key, String reason) {
    money(amount, true);
    if (key == null) throw ApiException.conflict("Thiếu mã yêu cầu thu tiền");
    text(reason, 1000);
    var j = required(ServiceJob.class, id);
    var existing =
        jdbc.queryForList("select job_id,amount from service_cash_entry where request_key=?", key);
    if (!existing.isEmpty()) {
      var old = existing.getFirst();
      if (!Objects.equals(((Number) old.get("job_id")).longValue(), id)
          || ((BigDecimal) old.get("amount")).compareTo(amount) != 0)
        throw ApiException.conflict("Mã thu tiền đã dùng với nội dung khác");
      return;
    }
    if (!"READY".equals(j.getStatus())
        || j.getAmountReceived().add(amount).compareTo(serviceTotal(j)) > 0)
      throw ApiException.conflict("Tiền thu vượt hoặc phiếu chưa sẵn sàng");
    jdbc.update(
        "insert into service_cash_entry(job_id,request_key,amount,reason,actor_id)"
            + " values(?,?,?,?,?)",
        id,
        key,
        amount,
        reason,
        current.id());
    j.setAmountReceived(j.getAmountReceived().add(amount));
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void reverseServiceCash(Long id, Long entryId, UUID key, String reason) {
    text(reason, 1000);
    if (key == null) throw ApiException.conflict("Thiếu mã yêu cầu");
    var j = required(ServiceJob.class, id);
    if ("RETURNED".equals(j.getStatus()))
      throw ApiException.conflict("Phiếu đã bàn giao; cần xử lý điều chỉnh riêng");
    var rows =
        jdbc.queryForList("select * from service_cash_entry where id=? and job_id=?", entryId, id);
    if (rows.isEmpty()) throw ApiException.notFound();
    var old = rows.getFirst();
    var existing =
        jdbc.queryForList(
            "select request_key from service_cash_entry where reverses_id=?", entryId);
    if (!existing.isEmpty()) {
      if (key.equals(existing.getFirst().get("request_key"))) return;
      throw ApiException.conflict("Phiếu đã đảo");
    }
    var amount = (BigDecimal) old.get("amount");
    if (amount.signum() <= 0) throw ApiException.conflict("Không đảo phiếu đảo");
    jdbc.update(
        "insert into service_cash_entry(job_id,request_key,amount,reverses_id,reason,actor_id)"
            + " values(?,?,?,?,?,?)",
        id,
        key,
        amount.negate(),
        entryId,
        reason,
        current.id());
    j.setAmountReceived(j.getAmountReceived().subtract(amount));
  }

  private void serviceHistory(Long id, String status, String note) {
    jdbc.update(
        "insert into service_job_history(job_id,status,note,actor_id) values(?,?,?,?)",
        id,
        status,
        note,
        current.id());
  }

  @PreAuthorize("hasRole('ADMIN')")
  public Long handover(Long orderId, Handover r) {
    var o = store.lockedOrder(orderId);
    if (!Set.of("READY_FOR_PICKUP", "SHIPPING").contains(o.getStatus()))
      throw ApiException.conflict("Đơn chưa sẵn sàng bàn giao");
    if (!r.identityChecked()
        || !r.vehicleChecked()
        || !r.documentsChecked()
        || !r.accessoriesChecked()
        || !r.accepted())
      throw ApiException.conflict("Cần kiểm tra và xác nhận đủ các mục bàn giao");
    text(r.receiverName(), 150);
    text(r.receiverPhone(), 30);
    if (db.createQuery("select count(h)from HandoverRecord h where h.order=:o", Long.class)
            .setParameter("o", o)
            .getSingleResult()
        > 0) throw ApiException.conflict("Đã có biên bản bàn giao");
    var h = new HandoverRecord();
    h.setOrder(o);
    h.setActor(actor());
    h.setReceiverName(r.receiverName());
    h.setReceiverPhone(r.receiverPhone());
    h.setChecklistJson(encode(r));
    h.setDocuments(r.documents());
    h.setAccessories(r.accessories());
    h.setNote(r.note());
    h.setAccepted(r.accepted());
    db.persist(h);
    return h.getId();
  }

  private static final Map<String, String> TABLES =
      Map.ofEntries(
          Map.entry("suppliers", "supplier"),
          Map.entry("purchases", "purchase_receipt"),
          Map.entry("quotes", "admin_quote"),
          Map.entry("appointments", "appointment"),
          Map.entry("services", "service_job"),
          Map.entry("tickets", "customer_ticket"),
          Map.entry("notifications", "store_notification"),
          Map.entry("audit", "admin_audit"),
          Map.entry("expenses", "business_expense"),
          Map.entry("handovers", "handover_record"));

  @PreAuthorize("hasRole('ADMIN')")
  @Transactional(readOnly = true)
  public List<Map<String, Object>> list(String resource, int page) {
    String table = TABLES.get(resource);
    if (table == null) throw ApiException.notFound();
    String fields =
        table.equals("store_notification")
            ? "id,recipient_id,title,content,link,created_at,read_at,email_status,attempts,last_error"
            : "*";
    return jdbc.queryForList(
        "select " + fields + " from " + table + " order by id desc limit 50 offset ?", page * 50);
  }

  @PreAuthorize("isAuthenticated()")
  @Transactional(readOnly = true)
  public List<Map<String, Object>> mine(String resource) {
    String table = TABLES.get(resource);
    if (!Set.of("quotes", "appointments", "services", "tickets", "notifications").contains(resource)
        || table == null) throw ApiException.notFound();
    String column = resource.equals("notifications") ? "recipient_id" : "customer_id";
    String fields =
        resource.equals("notifications") ? "id,title,content,link,created_at,read_at" : "*";
    return jdbc.queryForList(
        "select "
            + fields
            + " from "
            + table
            + " where "
            + column
            + "=? order by id desc limit 100",
        current.id());
  }

  @PreAuthorize("isAuthenticated()")
  @Transactional(readOnly = true)
  public List<Map<String, Object>> messages(Long id) {
    var t = db.find(CustomerTicket.class, id);
    if (t == null) throw ApiException.notFound();
    owner(t.getCustomer());
    return jdbc.queryForList(
        "select m.id,m.content,m.created_at,u.full_name as author,u.role from ticket_message m left"
            + " join users u on u.id=m.author_id where ticket_id=? order by m.id",
        id);
  }

  @PreAuthorize("isAuthenticated()")
  public void readNotification(Long id) {
    var n = required(StoreNotification.class, id);
    if (!n.getRecipient().getId().equals(current.id())) throw ApiException.notFound();
    n.setReadAt(Instant.now());
  }

  @PreAuthorize("hasRole('ADMIN')")
  @Transactional(readOnly = true)
  public Map<String, Object> choices() {
    return Map.of(
        "deliveredVehicles",
            jdbc.queryForList(
                "select v.id,v.chassis_number,p.name,o.customer_name from vehicle_unit v join"
                    + " order_item i on i.id=v.order_item_id join orders o on o.id=i.order_id join"
                    + " product p on p.id=i.product_id where v.status='DELIVERED' order by v.id"),
        "variants",
            jdbc.queryForList(
                "select v.id,v.product_id,p.name as"
                    + " product_name,v.name,v.color_name,v.size,v.price,v.stock_quantity,p.product_type"
                    + " from product_variant v join product p on p.id=v.product_id where"
                    + " v.active=true and p.status='ACTIVE' order by p.name,v.name"),
        "customers",
            jdbc.queryForList(
                "select id,full_name,phone from users where role='ROLE_CUSTOMER' and enabled=true"
                    + " order by full_name"),
        "vehicles",
            jdbc.queryForList(
                "select id,variant_id,chassis_number,engine_number,status from vehicle_unit where"
                    + " status='AVAILABLE' order by id"));
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  @Transactional(readOnly = true)
  public List<Map<String, Object>> vehicles() {
    return jdbc.queryForList(
        "select v.id,v.chassis_number,v.engine_number,p.name from vehicle_unit v join order_item i"
            + " on i.id=v.order_item_id join orders o on o.id=i.order_id join product p on"
            + " p.id=i.product_id where o.user_id=? and v.status='DELIVERED' order by v.id",
        current.id());
  }

  @PreAuthorize("isAuthenticated()")
  @Transactional(readOnly = true)
  public Map<String, Object> serviceDetails(Long id) {
    var j = db.find(ServiceJob.class, id);
    if (j == null) throw ApiException.notFound();
    owner(j.getCustomer());
    return Map.of(
        "parts",
        jdbc.queryForList(
            "select id,description,quantity,unit_price from service_job_line where job_id=? order"
                + " by id",
            id),
        "history",
        jdbc.queryForList(
            "select h.status,h.note,h.created_at,u.full_name as actor from service_job_history h"
                + " join users u on u.id=h.actor_id where job_id=? order by h.id",
            id),
        "cash",
        jdbc.queryForList(
            "select id,amount,reason,created_at,reverses_id from service_cash_entry where job_id=?"
                + " order by id",
            id),
        "total",
        serviceTotal(j));
  }

  @PreAuthorize("hasRole('ADMIN')")
  @Transactional(readOnly = true)
  public List<Map<String, Object>> purchaseDetails(Long id) {
    if (db.find(PurchaseReceipt.class, id) == null) throw ApiException.notFound();
    return jdbc.queryForList(
        "select l.*,v.name as variant_name,p.name as product_name from purchase_receipt_line l join"
            + " product_variant v on v.id=l.variant_id join product p on p.id=v.product_id where"
            + " receipt_id=? order by l.id",
        id);
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void cancelPurchase(Long id) {
    var p = required(PurchaseReceipt.class, id);
    if (!"DRAFT".equals(p.getStatus())) throw ApiException.conflict("Chỉ hủy phiếu chưa nhập kho");
    p.setStatus("CANCELLED");
  }

  @org.springframework.scheduling.annotation.Scheduled(
      fixedDelayString = "${app.services.reminder-ms:60000}")
  public void reminders() {
    var rows =
        jdbc.queryForList(
            "select id,customer_id,next_due_at from service_job where status='RETURNED' and"
                + " next_due_at<=now()+interval '7 days' and reminder_sent_at is null order by id"
                + " limit 50 for update skip locked");
    for (var row : rows) {
      var user = db.find(User.class, ((Number) row.get("customer_id")).longValue());
      notifications.send(
          user,
          "Nhắc lịch bảo dưỡng",
          "Xe của bạn sắp tới lịch bảo dưỡng: " + row.get("next_due_at"),
          "/tai-khoan");
      jdbc.update("update service_job set reminder_sent_at=now() where id=?", row.get("id"));
    }
  }

  private void notifyAdmins(String title, String content, String tab) {
    for (var u :
        db.createQuery(
                "select u from User u where u.role='ROLE_ADMIN' and u.enabled=true", User.class)
            .getResultList()) notifications.send(u, title, content, "/admin/commerce?tab=" + tab);
  }
}
