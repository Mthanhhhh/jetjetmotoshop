package vn.motoshop.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.dto.ReviewDto;
import vn.motoshop.dto.ReviewRequest;
import vn.motoshop.service.ReviewService;

@RestController
@RequestMapping("/api/products/{productId}/reviews")
public class ReviewController {
  private final ReviewService reviews;

  public ReviewController(ReviewService reviews) {
    this.reviews = reviews;
  }

  @GetMapping
  public PageResponse<ReviewDto> list(
      @PathVariable @Positive Long productId,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return reviews.list(productId, page, size);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public ReviewDto create(
      @PathVariable @Positive Long productId, @RequestBody @Valid ReviewRequest request) {
    return reviews.create(productId, request);
  }
}
