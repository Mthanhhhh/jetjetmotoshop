package vn.motoshop.api.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.*;
import vn.motoshop.service.AdminArticleService;

@RestController
@RequestMapping("/api/admin/articles")
public class AdminArticleController {
  private final AdminArticleService service;

  public AdminArticleController(AdminArticleService service) {
    this.service = service;
  }

  @GetMapping
  public PageResponse<AdminArticleDto> list(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.list(page, size);
  }

  @GetMapping("/{id}")
  public AdminArticleDto get(@PathVariable String id) {
    return service.get(id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public AdminArticleDto create(@RequestBody @Valid ArticleRequest r) {
    return service.save(null, r);
  }

  @PutMapping("/{id}")
  public AdminArticleDto update(@PathVariable String id, @RequestBody @Valid ArticleRequest r) {
    return service.save(id, r);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void archive(@PathVariable String id) {
    service.archive(id);
  }
}
