package vn.motoshop.dto;

import jakarta.validation.constraints.*;

public record ArticleRequest(
    @NotBlank @Size(max = 220) @Pattern(regexp = "[a-z0-9]+(?:-[a-z0-9]+)*") String slug,
    @NotBlank @Size(max = 200) String title,
    @NotNull @Pattern(regexp = "ARTICLE|POLICY|FAQ") String type,
    @NotBlank @Size(max = 50000) String content,
    @NotNull @Pattern(regexp = "DRAFT|ACTIVE|ARCHIVED") String status) {}
