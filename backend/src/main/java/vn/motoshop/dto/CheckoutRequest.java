package vn.motoshop.dto;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.UUID;
import vn.motoshop.entity.OrderType;
import vn.motoshop.entity.PaymentMethod;

public record CheckoutRequest(
    @NotNull UUID requestId,
    @NotNull OrderType orderType,
    @NotNull PaymentMethod paymentMethod,
    @NotBlank @Size(max = 150) String customerName,
    @NotBlank @Pattern(regexp = "[+0-9 .()-]{8,20}") String phone,
    @Size(max = 500) String address,
    @Size(max = 1000) String note,
    @Positive Long addressId,
    @Pattern(regexp = "DELIVERY|PICKUP") String fulfillmentMethod,
    Instant pickupAt) {
  public CheckoutRequest(
      UUID requestId,
      OrderType orderType,
      PaymentMethod paymentMethod,
      String customerName,
      String phone,
      String address,
      String note) {
    this(
        requestId,
        orderType,
        paymentMethod,
        customerName,
        phone,
        address,
        note,
        null,
        "DELIVERY",
        null);
  }
}
