package vn.motoshop.api.admin;

import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.tracking.service.TrackingAnalyticsService;

@RestController
@RequestMapping("/api/admin/analytics")
public class TrackingAnalyticsController {
  private final TrackingAnalyticsService service;

  public TrackingAnalyticsController(TrackingAnalyticsService service) {
    this.service = service;
  }

  private record Window(Instant from, Instant to) {}

  private Window window(Instant from, Instant to) {
    Instant end = to == null ? Instant.now() : to;
    Instant start = from == null ? end.minus(Duration.ofDays(7)) : from;
    if (!start.isBefore(end) || Duration.between(start, end).compareTo(Duration.ofDays(180)) > 0)
      throw new IllegalArgumentException("Khoảng thời gian tối đa 180 ngày");
    return new Window(start, end);
  }

  @GetMapping("/top-products")
  public List<TrackingAnalyticsService.Count> products(
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(defaultValue = "10") @Min(1) @Max(100) int limit) {
    var w = window(from, to);
    return service.topProducts(w.from(), w.to(), limit);
  }

  @GetMapping("/top-keywords")
  public List<TrackingAnalyticsService.Keyword> keywords(
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(defaultValue = "10") @Min(1) @Max(100) int limit) {
    var w = window(from, to);
    return service.topKeywords(w.from(), w.to(), limit);
  }

  @GetMapping("/funnel")
  public TrackingAnalyticsService.Funnel funnel(
      @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to) {
    var w = window(from, to);
    return service.funnel(w.from(), w.to());
  }

  @GetMapping("/recommendation-ctr")
  public TrackingAnalyticsService.Ctr ctr(
      @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to) {
    var w = window(from, to);
    return service.ctr(w.from(), w.to());
  }

  @GetMapping("/sessions")
  public List<TrackingAnalyticsService.Sessions> sessions(
      @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to) {
    var w = window(from, to);
    return service.sessions(w.from(), w.to());
  }
}
