package vn.motoshop.api;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.exception.ApiException;
import vn.motoshop.security.CurrentUser;

@RestController
public class SaleDocumentsController {
  private final JdbcTemplate db;
  private final CurrentUser current;

  public SaleDocumentsController(JdbcTemplate db, CurrentUser current) {
    this.db = db;
    this.current = current;
  }

  @GetMapping("/api/orders/{id}/documents")
  @PreAuthorize("isAuthenticated()")
  public Object document(@PathVariable Long id) {
    var rows =
        db.queryForList(
            "select"
                + " id,user_id,customer_name,phone,address,status,payment_method,fulfillment_method,total_amount,shipping_fee,created_at,delivered_at,channel"
                + " from orders where id=?",
            id);
    if (rows.isEmpty()) throw ApiException.notFound();
    boolean admin =
        org.springframework.security.core.context.SecurityContextHolder.getContext()
            .getAuthentication()
            .getAuthorities()
            .stream()
            .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
    if (!admin
        && !Objects.equals(((Number) rows.getFirst().get("user_id")).longValue(), current.id()))
      throw ApiException.notFound();
    var result = new LinkedHashMap<String, Object>();
    result.put("order", rows.getFirst());
    result.put(
        "lines",
        db.queryForList(
            "select"
                + " id,product_name_snapshot,variant_name_snapshot,sku_snapshot,color_name,size_snapshot,quantity,unit_price,discount_applied,gift"
                + " from order_item where order_id=? order by id",
            id));
    result.put(
        "payments",
        db.queryForList(
            "select id,amount,method,receipt_key,collected_at from payment where order_id=? order"
                + " by id",
            id));
    result.put(
        "refunds",
        db.queryForList(
            "select id,amount,receipt_key,reason,refunded_at from refund where order_id=? order by"
                + " id",
            id));
    result.put(
        "corrections",
        db.queryForList(
            "select"
                + " id,payment_id,refund_id,replacement_payment_id,replacement_refund_id,reason,created_at"
                + " from cash_adjustment where order_id=? order by id",
            id));
    result.put(
        "vehicles",
        db.queryForList(
            "select u.chassis_number,u.engine_number,i.variant_name_snapshot from vehicle_unit u"
                + " join order_item i on i.id=u.order_item_id where i.order_id=?",
            id));
    result.put(
        "handover",
        db.queryForList(
            "select"
                + " receiver_name,receiver_phone,checklist_json,documents,accessories,note,accepted,created_at"
                + " from handover_record where order_id=?",
            id));
    result.put("notice", "Chứng từ bán hàng nội bộ; không thay thế hóa đơn điện tử.");
    return result;
  }
}
