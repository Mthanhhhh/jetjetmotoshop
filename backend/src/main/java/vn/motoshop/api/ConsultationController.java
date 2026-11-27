package vn.motoshop.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.ConsultationDto;
import vn.motoshop.dto.ConsultationRequestDto;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.service.ConsultationService;

@RestController
public class ConsultationController {
  private final ConsultationService service;

  public ConsultationController(ConsultationService service) {
    this.service = service;
  }

  public record StatusRequest(@NotNull ConsultationService.Status status) {}

  @PostMapping("/api/consultations")
  @ResponseStatus(HttpStatus.CREATED)
  public ConsultationDto submit(@RequestBody @Valid ConsultationRequestDto r) {
    return service.submit(r);
  }

  @GetMapping("/api/admin/consultations")
  public PageResponse<ConsultationDto> list(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.list(page, size);
  }

  @PatchMapping("/api/admin/consultations/{id}/status")
  public ConsultationDto update(
      @PathVariable @Positive Long id, @RequestBody @Valid StatusRequest request) {
    return service.transition(id, request.status());
  }
}
