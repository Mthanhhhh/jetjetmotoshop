package vn.motoshop.dto;

import java.math.BigDecimal;
import java.time.Instant;
import vn.motoshop.entity.Order;

public record OrderSummaryDto(
    Long id,
    Long userId,
    String orderType,
    String status,
    String paymentMethod,
    BigDecimal totalAmount,
    BigDecimal depositAmount,
    Instant createdAt) {
  public static OrderSummaryDto from(Order o) {
    return new OrderSummaryDto(
        o.getId(),
        o.getUser().getId(),
        o.getOrderType(),
        o.getStatus(),
        o.getPaymentMethod(),
        o.getTotalAmount(),
        o.getDepositAmount(),
        o.getCreatedAt());
  }
}
