package vn.motoshop.dto;

import jakarta.validation.constraints.*;

public record ProfileRequest(
    @NotBlank @Size(max = 150) String fullName,
    @Size(max = 20) @Pattern(regexp = "^$|[+0-9 .()-]{8,20}") String phone,
    @Size(max = 500) String address) {}
