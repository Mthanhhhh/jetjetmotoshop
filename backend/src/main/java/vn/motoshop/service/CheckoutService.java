package vn.motoshop.service;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.motoshop.dto.CheckoutRequest;
import vn.motoshop.dto.OrderDto;
import vn.motoshop.security.CurrentUser;
import vn.motoshop.tracking.TrackingPublisher;

@Service
public class CheckoutService {
  private final CartStore carts;
  private final OrderService orders;
  private final CurrentUser current;
  private final TrackingPublisher tracking;

  public CheckoutService(
      CartStore carts, OrderService orders, CurrentUser current, TrackingPublisher tracking) {
    this.carts = carts;
    this.orders = orders;
    this.current = current;
    this.tracking = tracking;
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  public OrderDto place(CheckoutRequest request) {
    var existing = orders.existing(request.requestId());
    if (existing.isPresent()) return existing.get();
    Long uid = current.id();
    var cart = carts.snapshot(uid);
    tracking.publish(new TrackingPublisher.Event("CHECKOUT_START", uid, null, null));
    var order = orders.place(cart, request);
    try {
      carts.removePurchased(cart);
    } catch (RuntimeException ex) {
      org.slf4j.LoggerFactory.getLogger(getClass())
          .warn("Giỏ đơn {} sẽ được outbox xử lý lại", order.id());
    }
    return order;
  }
}
