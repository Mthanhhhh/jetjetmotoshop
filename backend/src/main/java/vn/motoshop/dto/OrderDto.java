package vn.motoshop.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import vn.motoshop.entity.Order;
import vn.motoshop.entity.OrderItem;

public record OrderDto(
    Long id,
    Long userId,
    String orderType,
    String status,
    String paymentMethod,
    String customerName,
    String phone,
    String address,
    String note,
    BigDecimal totalAmount,
    BigDecimal depositAmount,
    Instant createdAt,
    List<Item> items,
    String fulfillmentMethod,
    BigDecimal shippingFee,
    String trackingNumber,
    Instant pickupAt,
    Instant deliveredAt,
    boolean paymentReview,
    Instant reservedUntil,
    String channel) {
  public record Item(
      Long productId,
      String productNameSnapshot,
      String colorCode,
      String colorName,
      BigDecimal unitPrice,
      int quantity,
      BigDecimal subtotal,
      Long id,
      Long variantId,
      String sku,
      String size,
      BigDecimal discountApplied,
      boolean gift,
      int warrantyMonths,
      vn.motoshop.entity.ProductType productType,
      String variantName) {}

  public static OrderDto from(Order o, List<OrderItem> items) {
    return new OrderDto(
        o.getId(),
        o.getUser().getId(),
        o.getOrderType(),
        o.getStatus(),
        o.getPaymentMethod(),
        o.getCustomerName(),
        o.getPhone(),
        o.getAddress(),
        o.getNote(),
        o.getTotalAmount(),
        o.getDepositAmount(),
        o.getCreatedAt(),
        items.stream()
            .map(
                i ->
                    new Item(
                        i.getProduct().getId(),
                        i.getProductNameSnapshot(),
                        i.getColorCode(),
                        i.getColorName(),
                        i.getUnitPrice(),
                        i.getQuantity(),
                        i.getUnitPrice().multiply(BigDecimal.valueOf(i.getQuantity())),
                        i.getId(),
                        i.getVariant() == null ? null : i.getVariant().getId(),
                        i.getSkuSnapshot(),
                        i.getSizeSnapshot(),
                        i.getDiscountApplied(),
                        i.isGift(),
                        i.getWarrantyMonths(),
                        i.getProduct().getProductType(),
                        i.getVariantNameSnapshot()))
            .toList(),
        o.getFulfillmentMethod(),
        o.getShippingFee(),
        o.getTrackingNumber(),
        o.getPickupAt(),
        o.getDeliveredAt(),
        o.isPaymentReview(),
        o.getReservedUntil(),
        o.getChannel());
  }
}
