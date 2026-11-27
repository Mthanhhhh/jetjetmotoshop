package vn.motoshop.api;

import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.dto.ProductDto.ReferenceDto;
import vn.motoshop.service.ReferenceService;

@RestController
@RequestMapping("/api")
public class ReferenceController {
  private final ReferenceService service;

  public ReferenceController(ReferenceService service) {
    this.service = service;
  }

  @GetMapping("/brands")
  public PageResponse<ReferenceDto> brands(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.brands(page, size);
  }

  @GetMapping("/categories")
  public PageResponse<ReferenceDto> categories(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.categories(page, size);
  }
}
