package vn.motoshop.api;

import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.ArticleDto;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.service.ArticleService;

@RestController
@RequestMapping("/api/articles")
public class ArticleController {
  private final ArticleService service;

  public ArticleController(ArticleService service) {
    this.service = service;
  }

  @GetMapping
  public PageResponse<ArticleDto> list(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
      @RequestParam(required = false) @Pattern(regexp = "news|policies") String kind) {
    return service.list(page, size, kind);
  }

  @GetMapping("/{slug}")
  public ArticleDto get(@PathVariable @Size(max = 220) String slug) {
    return service.get(slug);
  }
}
