package vn.motoshop.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.CheckoutRequest;
import vn.motoshop.dto.OrderDto;
import vn.motoshop.dto.OrderSummaryDto;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.service.CheckoutService;
import vn.motoshop.service.OrderService;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
  private final CheckoutService checkout;
  private final OrderService orders;

  public OrderController(CheckoutService checkout, OrderService orders) {
    this.checkout = checkout;
    this.orders = orders;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public OrderDto place(@RequestBody @Valid CheckoutRequest request) {
    return checkout.place(request);
  }

  @GetMapping
  public PageResponse<OrderSummaryDto> list(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return orders.mine(page, size);
  }

  @GetMapping("/{id}")
  public OrderDto get(@PathVariable @Positive Long id) {
    return orders.mine(id);
  }

  @PostMapping("/{id}/cancel")
  public OrderDto cancel(@PathVariable @Positive Long id) {
    return orders.cancelMine(id);
  }

  @PostMapping("/{id}/pay")
  public OrderDto pay(@PathVariable @Positive Long id) {
    return orders.payMine(id);
  }
}
