package vn.motoshop.dto;

import jakarta.validation.constraints.*;

public record ConsultationRequestDto(
    @NotNull @Positive Long productId,
    @NotNull Type requestType,
    @NotBlank @Size(max = 150) String customerName,
    @NotBlank @Pattern(regexp = "[+0-9 .()-]{8,20}") String phone,
    @Size(max = 1000) String note) {
  public enum Type {
    TEST_RIDE,
    QUOTATION
  }
}
