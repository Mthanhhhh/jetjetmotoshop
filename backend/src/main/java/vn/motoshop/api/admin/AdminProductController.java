package vn.motoshop.api.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.dto.ProductDto;
import vn.motoshop.dto.ProductRequest;
import vn.motoshop.service.ProductFacade;

@RestController
@RequestMapping("/api/admin/products")
public class AdminProductController {
  private final ProductFacade facade;

  public AdminProductController(ProductFacade facade) {
    this.facade = facade;
  }

  @GetMapping
  public PageResponse<ProductDto> list(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return facade.list(null, null, null, null, null, null, page, size, "newest", true);
  }

  @GetMapping("/{id}")
  public ProductDto get(@PathVariable @Positive Long id) {
    return facade.get(id.toString(), true);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public ProductDto create(@RequestBody @Valid ProductRequest request) {
    return facade.save(null, request);
  }

  @PutMapping({"/{id}", "/{id}/sync"})
  public ProductDto update(
      @PathVariable @Positive Long id, @RequestBody @Valid ProductRequest request) {
    return facade.save(id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@PathVariable @Positive Long id) {
    facade.archive(id);
  }
}
