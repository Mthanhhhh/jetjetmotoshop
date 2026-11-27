package vn.motoshop.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.CartDto;
import vn.motoshop.dto.CartRequests;
import vn.motoshop.service.CartService;

@RestController
@RequestMapping("/api/cart")
public class CartController {
  private final CartService service;

  public CartController(CartService service) {
    this.service = service;
  }

  @GetMapping
  public CartDto get() {
    return service.get();
  }

  @PostMapping("/items")
  public CartDto add(@RequestBody @Valid CartRequests.Item request) {
    return service.add(request);
  }

  @PutMapping("/items/{id}")
  public CartDto update(
      @PathVariable @Positive Long id,
      @RequestBody @Valid CartRequests.Quantity request,
      @RequestParam(required = false)
          @jakarta.validation.constraints.Pattern(regexp = "[a-z0-9][a-z0-9_-]{0,39}")
          String colorCode,
      @RequestParam(required = false) @Positive Long variantId) {
    return service.update(id, request.quantity(), colorCode, variantId);
  }

  @DeleteMapping("/items/{id}")
  public CartDto remove(
      @PathVariable @Positive Long id,
      @RequestParam(required = false)
          @jakarta.validation.constraints.Pattern(regexp = "[a-z0-9][a-z0-9_-]{0,39}")
          String colorCode,
      @RequestParam(required = false) @Positive Long variantId) {
    return service.remove(id, colorCode, variantId);
  }

  @PostMapping("/merge")
  public CartDto merge(@RequestBody @Valid CartRequests.Merge request) {
    return service.merge(request);
  }
}
