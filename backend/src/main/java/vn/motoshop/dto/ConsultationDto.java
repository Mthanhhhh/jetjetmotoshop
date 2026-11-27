package vn.motoshop.dto;

import java.time.Instant;
import vn.motoshop.entity.ConsultationRequest;

public record ConsultationDto(
    Long id,
    Long userId,
    Long productId,
    String productName,
    String requestType,
    String customerName,
    String phone,
    String note,
    String status,
    Instant createdAt) {
  public static ConsultationDto from(ConsultationRequest c) {
    return new ConsultationDto(
        c.getId(),
        c.getUser() == null ? null : c.getUser().getId(),
        c.getProduct().getId(),
        c.getProduct().getName(),
        c.getRequestType(),
        c.getCustomerName(),
        c.getPhone(),
        c.getNote(),
        c.getStatus(),
        c.getCreatedAt());
  }
}
