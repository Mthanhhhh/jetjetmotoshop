package vn.motoshop.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.service.AccountSecurityService;

@RestController
public class AccountSecurityController {
  private final AccountSecurityService service;

  public AccountSecurityController(AccountSecurityService service) {
    this.service = service;
  }

  public record Change(
      @NotBlank @Size(max = 72) String oldPassword,
      @NotBlank @Size(min = 8, max = 72) String newPassword) {}

  public record Request(@NotBlank @Email @Size(max = 254) String email) {}

  public record Reset(
      @NotBlank @Size(max = 100) String token,
      @NotBlank @Size(min = 8, max = 72) String password) {}

  public record Verification(@NotBlank @Size(max = 1000) String note) {}

  @PostMapping("/api/me/password")
  public void change(@RequestBody @Valid Change body) {
    service.changePassword(body.oldPassword(), body.newPassword());
  }

  @PostMapping("/api/auth/password/request")
  public Map<String, String> request(@RequestBody @Valid Request body) {
    service.request(body.email());
    return Map.of(
        "message",
        "Nếu tài khoản tồn tại, yêu cầu gửi liên kết khôi phục qua email đã được ghi nhận. Kiểm tra"
            + " hộp thư và thư rác; nếu chưa nhận được, liên hệ cửa hàng.");
  }

  @PostMapping("/api/auth/password/reset")
  public void reset(@RequestBody @Valid Reset body) {
    service.reset(body.token(), body.password());
  }

  @GetMapping("/api/admin/password-resets")
  public List<AccountSecurityService.Pending> pending() {
    return service.pending();
  }

  @PostMapping("/api/admin/password-resets/{id}/issue")
  public Map<String, String> issue(@PathVariable UUID id, @RequestBody @Valid Verification body) {
    return Map.of("path", "/khoi-phuc-mat-khau?token=" + service.issue(id, body.note()));
  }
}
