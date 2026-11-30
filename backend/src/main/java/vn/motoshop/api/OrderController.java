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
  private final vn.motoshop.service.ChatOrderService quotes;
  private final vn.motoshop.service.CartStore carts;
  private final vn.motoshop.security.CurrentUser current;

  public OrderController(
      CheckoutService checkout,
      OrderService orders,
      vn.motoshop.service.ChatOrderService quotes,
      vn.motoshop.service.CartStore carts,
      vn.motoshop.security.CurrentUser current) {
    this.checkout = checkout;
    this.orders = orders;
    this.quotes = quotes;
    this.carts = carts;
    this.current = current;
  }

  @org.springframework.beans.factory.annotation.Autowired
  private vn.motoshop.tracking.TrackingPublisher tracking;

  @PostMapping("/checkout-start")
  public void start() {
    tracking.publish(
        new vn.motoshop.tracking.TrackingPublisher.Event(
            "CHECKOUT_START", current.id(), null, null));
  }

  @PostMapping("/quote")
  public vn.motoshop.service.ChatOrderService.View quote() {
    return quotes.prepareCheckout(carts.snapshot(current.id()));
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public OrderDto place(@RequestBody @Valid CheckoutRequest request) {
    return quotes.confirm(
        request.requestId(), new vn.motoshop.service.ChatOrderService.Confirm(request, true, true));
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
