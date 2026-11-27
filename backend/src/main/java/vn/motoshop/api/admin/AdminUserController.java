package vn.motoshop.api.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.dto.UserDto;
import vn.motoshop.entity.UserRole;
import vn.motoshop.service.UserAdminService;

@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {
  private final UserAdminService users;

  public AdminUserController(UserAdminService users) {
    this.users = users;
  }

  public record EnabledRequest(@NotNull Boolean enabled) {}

  public record RoleRequest(@NotNull UserRole role) {}

  @GetMapping
  public PageResponse<UserDto> list(
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return users.list(page, size);
  }

  @PatchMapping("/{id}/enabled")
  public UserDto enabled(
      @PathVariable @Positive Long id, @RequestBody @Valid EnabledRequest request) {
    return users.enabled(id, request.enabled());
  }

  @PatchMapping("/{id}/role")
  public UserDto role(@PathVariable @Positive Long id, @RequestBody @Valid RoleRequest request) {
    return users.role(id, request.role());
  }
}
