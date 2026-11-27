package vn.motoshop.api.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.OrderDto;
import vn.motoshop.dto.OrderSummaryDto;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.entity.OrderStatus;
import vn.motoshop.service.OrderService;

@RestController
@RequestMapping("/api/admin/orders")
public class AdminOrderController {
  private final OrderService orders;
  private final vn.motoshop.service.SalesDashboardService dashboard;

  public AdminOrderController(
      OrderService orders, vn.motoshop.service.SalesDashboardService dashboard) {
    this.dashboard = dashboard;
    this.orders = orders;
  }

  public record StatusRequest(@NotNull OrderStatus status) {}

  @GetMapping
  public PageResponse<OrderSummaryDto> list(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return orders.all(page, size);
  }

  @GetMapping("/stats")
  public Object stats(
      @RequestParam(defaultValue = "status") String view,
      @RequestParam(required = false) java.time.Instant from,
      @RequestParam(required = false) java.time.Instant to) {
    if (view.equals("status")) return orders.stats();
    if (!view.equals("dashboard")) throw new IllegalArgumentException("Nhóm thống kê không hợp lệ");
    var end = to == null ? java.time.Instant.now() : to;
    return dashboard.get(from == null ? end.minus(java.time.Duration.ofDays(7)) : from, end);
  }

  @GetMapping("/{id}")
  public OrderDto get(@PathVariable @Positive Long id) {
    return orders.admin(id);
  }

  @PatchMapping("/{id}/status")
  public OrderDto update(
      @PathVariable @Positive Long id, @RequestBody @Valid StatusRequest request) {
    return orders.transition(id, request.status());
  }
}
