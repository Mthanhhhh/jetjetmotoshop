package vn.motoshop.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.service.*;

@RestController
@RequestMapping("/api")
public class CommerceController {
  private final CommerceOperationsService commerce;
  private final NotificationService notifications;

  public CommerceController(CommerceOperationsService commerce, NotificationService notifications) {
    this.commerce = commerce;
    this.notifications = notifications;
  }

  public record SupplierInput(
      @NotBlank @Size(max = 150) String name,
      @Size(max = 30) String phone,
      @Email String email,
      @Size(max = 500) String address,
      boolean active) {}

  public record Cost(
      @NotNull @DecimalMin("0") BigDecimal cost, @NotBlank @Size(max = 1000) String reason) {}

  public record Expense(
      Long orderId,
      @NotNull @DecimalMin("0.01") BigDecimal amount,
      @NotBlank String category,
      @NotBlank @Size(max = 1000) String note) {}

  public record State(@NotBlank String status) {}

  public record Message(@NotBlank @Size(max = 5000) String content) {}

  public record Cash(
      @NotNull @DecimalMin("0.01") BigDecimal amount,
      @NotNull UUID requestKey,
      @NotBlank String reason) {}

  public record Reversal(@NotNull UUID requestKey, @NotBlank String reason) {}

  @GetMapping("/admin/commerce/{resource}")
  @PreAuthorize("hasRole('ADMIN')")
  public Object list(
      @PathVariable String resource,
      @RequestParam(defaultValue = "0") @Min(0) @Max(100000) int page) {
    return commerce.list(resource, page);
  }

  @GetMapping("/me/commerce/{resource}")
  @PreAuthorize("isAuthenticated()")
  public Object mine(@PathVariable String resource) {
    return commerce.mine(resource);
  }

  @PostMapping("/admin/commerce/suppliers")
  @PreAuthorize("hasRole('ADMIN')")
  public Long supplier(@RequestBody @Valid SupplierInput r) {
    return commerce.supplier(null, r.name(), r.phone(), r.email(), r.address(), r.active());
  }

  @PutMapping("/admin/commerce/suppliers/{id}")
  @PreAuthorize("hasRole('ADMIN')")
  public Long supplier(@PathVariable Long id, @RequestBody @Valid SupplierInput r) {
    return commerce.supplier(id, r.name(), r.phone(), r.email(), r.address(), r.active());
  }

  @PostMapping("/admin/commerce/purchases")
  @PreAuthorize("hasRole('ADMIN')")
  public Long purchase(@RequestBody CommerceOperationsService.Purchase r) {
    return commerce.purchase(r);
  }

  @PostMapping("/admin/commerce/purchases/{id}/receive")
  @PreAuthorize("hasRole('ADMIN')")
  public void receive(@PathVariable Long id) {
    commerce.receivePurchase(id);
  }

  @PutMapping("/admin/commerce/variants/{id}/opening-cost")
  @PreAuthorize("hasRole('ADMIN')")
  public void cost(@PathVariable Long id, @RequestBody @Valid Cost r) {
    commerce.openingCost(id, r.cost(), r.reason());
  }

  @PostMapping("/admin/commerce/expenses")
  @PreAuthorize("hasRole('ADMIN')")
  public Long expense(@RequestBody @Valid Expense r) {
    return commerce.expense(r.orderId(), r.amount(), r.category(), r.note());
  }

  @GetMapping("/admin/commerce-profit")
  @PreAuthorize("hasRole('ADMIN')")
  public Object profit(@RequestParam Instant from, @RequestParam Instant to) {
    return commerce.profit(from, to);
  }

  @PostMapping("/me/commerce/appointments")
  @PreAuthorize("hasRole('CUSTOMER')")
  public Long appointment(@RequestBody CommerceOperationsService.AppointmentInput r) {
    return commerce.appointment(r);
  }

  @PatchMapping({"/me/commerce/appointments/{id}", "/admin/commerce/appointments/{id}"})
  @PreAuthorize("isAuthenticated()")
  public void appointment(@PathVariable Long id, @RequestBody @Valid State r) {
    commerce.appointmentStatus(id, r.status());
  }

  @PostMapping("/me/commerce/tickets")
  @PreAuthorize("hasRole('CUSTOMER')")
  public Long ticket(@RequestBody CommerceOperationsService.TicketInput r) {
    return commerce.ticket(r);
  }

  @GetMapping({"/me/commerce/tickets/{id}/messages", "/admin/commerce/tickets/{id}/messages"})
  @PreAuthorize("isAuthenticated()")
  public Object messages(@PathVariable Long id) {
    return commerce.messages(id);
  }

  @PostMapping({"/me/commerce/tickets/{id}/messages", "/admin/commerce/tickets/{id}/messages"})
  @PreAuthorize("isAuthenticated()")
  public Long message(@PathVariable Long id, @RequestBody @Valid Message r) {
    return commerce.message(id, r.content());
  }

  @PatchMapping({"/me/commerce/tickets/{id}", "/admin/commerce/tickets/{id}"})
  @PreAuthorize("isAuthenticated()")
  public void ticketState(@PathVariable Long id, @RequestBody @Valid State r) {
    commerce.ticketStatus(id, r.status());
  }

  @PostMapping("/me/commerce/services")
  @PreAuthorize("hasRole('CUSTOMER')")
  public Long service(@RequestBody CommerceOperationsService.ServiceInput r) {
    return commerce.service(r);
  }

  @PatchMapping("/admin/commerce/services/{id}")
  @PreAuthorize("hasRole('ADMIN')")
  public void service(
      @PathVariable Long id, @RequestBody CommerceOperationsService.ServiceUpdate r) {
    commerce.serviceUpdate(id, r);
  }

  @PostMapping("/admin/commerce/services/{id}/cash")
  @PreAuthorize("hasRole('ADMIN')")
  public void serviceCash(@PathVariable Long id, @RequestBody @Valid Cash r) {
    commerce.collectService(id, r.amount(), r.requestKey(), r.reason());
  }

  @PostMapping("/admin/commerce/orders/{id}/handover")
  @PreAuthorize("hasRole('ADMIN')")
  public Long handover(@PathVariable Long id, @RequestBody CommerceOperationsService.Handover r) {
    return commerce.handover(id, r);
  }

  @PostMapping("/me/commerce/notifications/{id}/read")
  @PreAuthorize("isAuthenticated()")
  public void read(@PathVariable Long id) {
    commerce.readNotification(id);
  }

  @PostMapping("/admin/commerce/notifications/{id}/retry")
  @PreAuthorize("hasRole('ADMIN')")
  public void retry(@PathVariable Long id) {
    notifications.retry(id);
  }

  @GetMapping("/admin/commerce-choices")
  @PreAuthorize("hasRole('ADMIN')")
  public Object choices() {
    return commerce.choices();
  }

  @GetMapping("/me/commerce-vehicles")
  @PreAuthorize("hasRole('CUSTOMER')")
  public Object vehicles() {
    return commerce.vehicles();
  }

  @GetMapping({"/me/commerce/services/{id}/details", "/admin/commerce/services/{id}/details"})
  @PreAuthorize("isAuthenticated()")
  public Object details(@PathVariable Long id) {
    return commerce.serviceDetails(id);
  }

  @GetMapping("/admin/commerce/purchases/{id}/lines")
  @PreAuthorize("hasRole('ADMIN')")
  public Object purchaseLines(@PathVariable Long id) {
    return commerce.purchaseDetails(id);
  }

  @DeleteMapping("/admin/commerce/purchases/{id}")
  @PreAuthorize("hasRole('ADMIN')")
  public void cancel(@PathVariable Long id) {
    commerce.cancelPurchase(id);
  }

  @PostMapping("/admin/commerce/services/{id}/cash/{entryId}/reverse")
  @PreAuthorize("hasRole('ADMIN')")
  public void reverse(
      @PathVariable Long id, @PathVariable Long entryId, @RequestBody @Valid Reversal r) {
    commerce.reverseServiceCash(id, entryId, r.requestKey(), r.reason());
  }

  public record Schedule(@NotNull Instant startsAt, @NotNull Instant endsAt) {}

  @PutMapping({
    "/me/commerce/appointments/{id}/schedule",
    "/admin/commerce/appointments/{id}/schedule"
  })
  @PreAuthorize("isAuthenticated()")
  public void schedule(@PathVariable Long id, @RequestBody @Valid Schedule r) {
    commerce.reschedule(id, r.startsAt(), r.endsAt());
  }

  @PostMapping("/admin/commerce/services")
  @PreAuthorize("hasRole('ADMIN')")
  public Long workshop(@RequestBody CommerceOperationsService.ServiceInput r) {
    return commerce.service(r);
  }

  @DeleteMapping("/me/commerce/services/{id}")
  @PreAuthorize("hasRole('CUSTOMER')")
  public void cancelService(@PathVariable Long id) {
    commerce.cancelService(id);
  }
}
