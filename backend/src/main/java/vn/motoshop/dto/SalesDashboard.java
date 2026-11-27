package vn.motoshop.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record SalesDashboard(Instant from, Instant to, List<Daily> revenue, List<Status> statuses) {
  public record Daily(String day, BigDecimal amount) {}

  public record Status(String status, long count) {}
}
