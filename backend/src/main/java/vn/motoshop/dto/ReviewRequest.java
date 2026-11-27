package vn.motoshop.dto;

import jakarta.validation.constraints.*;
import java.util.List;

public record ReviewRequest(
    @Min(1) @Max(5) int rating,
    @NotBlank @Size(max = 2000) String content,
    @Size(max = 5)
        List<@NotBlank @Size(max = 1000) @Pattern(regexp = "^(https?://|/).*") String> images) {}
