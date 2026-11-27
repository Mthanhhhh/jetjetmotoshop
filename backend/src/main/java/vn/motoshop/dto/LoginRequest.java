package vn.motoshop.dto;

import jakarta.validation.constraints.*;

public record LoginRequest(
    @NotBlank @Size(max = 50) String username,
    @NotBlank @Size(max = 72) String password,
    java.util.UUID anonymousId) {}
