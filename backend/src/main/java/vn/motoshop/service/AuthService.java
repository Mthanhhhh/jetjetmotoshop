package vn.motoshop.service;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.*;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.dto.LoginRequest;
import vn.motoshop.dto.ProfileRequest;
import vn.motoshop.dto.RegisterRequest;
import vn.motoshop.dto.UserDto;
import vn.motoshop.entity.User;
import vn.motoshop.exception.ApiException;
import vn.motoshop.repository.UserRepository;
import vn.motoshop.security.AuthRateLimiter;
import vn.motoshop.security.ShopPrincipal;

@Service
public class AuthService {
  private final UserRepository users;
  private final PasswordEncoder encoder;
  private final AuthenticationManager manager;
  private final RefreshTokenService refresh;
  private final AuthRateLimiter limits;

  public AuthService(
      UserRepository users,
      PasswordEncoder encoder,
      AuthenticationManager manager,
      RefreshTokenService refresh,
      AuthRateLimiter limits) {
    this.users = users;
    this.encoder = encoder;
    this.manager = manager;
    this.refresh = refresh;
    this.limits = limits;
  }

  @Transactional
  public UserDto register(RegisterRequest request) {
    String username = request.username().toLowerCase(Locale.ROOT),
        email = request.email().toLowerCase(Locale.ROOT);
    if (request.password().getBytes(StandardCharsets.UTF_8).length > 72)
      throw new IllegalArgumentException("Mật khẩu quá dài");
    if (users.existsByUsernameIgnoreCase(username) || users.existsByEmailIgnoreCase(email))
      throw ApiException.conflict("Tên đăng nhập hoặc email đã được sử dụng");
    var user = new User();
    user.setUsername(username);
    user.setEmail(email);
    user.setPasswordHash(encoder.encode(request.password()));
    user.setFullName(request.fullName());
    user.setPhone(request.phone());
    user.setAddress(request.address());
    // Client không được chọn role/enabled khi đăng ký.
    user.setRole("ROLE_CUSTOMER");
    user.setEnabled(true);
    user.setCreatedAt(Instant.now());
    return UserDto.from(users.saveAndFlush(user));
  }

  @Transactional
  public RefreshTokenService.Session login(LoginRequest request, String ip) {
    String username = request.username().toLowerCase(Locale.ROOT);
    limits.checkLogin(username, ip);
    try {
      if (request.password().getBytes(StandardCharsets.UTF_8).length > 72)
        throw new BadCredentialsException("Invalid credentials");
      var auth =
          manager.authenticate(
              UsernamePasswordAuthenticationToken.unauthenticated(username, request.password()));
      var principal = (ShopPrincipal) auth.getPrincipal();
      var fresh =
          users
              .lockById(principal.getId())
              .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));
      if (!fresh.isEnabled() || !encoder.matches(request.password(), fresh.getPasswordHash()))
        throw new BadCredentialsException("Invalid credentials");
      limits.succeeded(username);
      return refresh.issue(principal.getId());
    } catch (AuthenticationException ex) {
      limits.failed(username, ip);
      throw new ApiException(
          HttpStatus.UNAUTHORIZED, "Sai tài khoản, mật khẩu hoặc tài khoản bị khóa");
    }
  }

  @Transactional
  @PreAuthorize("isAuthenticated()")
  public UserDto updateProfile(ShopPrincipal principal, ProfileRequest request) {
    var user = users.findById(principal.getId()).orElseThrow(ApiException::notFound);
    user.setFullName(request.fullName().trim());
    user.setPhone(request.phone());
    user.setAddress(request.address());
    return UserDto.from(users.saveAndFlush(user));
  }

  @PreAuthorize("isAuthenticated()")
  public UserDto me(ShopPrincipal principal) {
    return UserDto.from(users.findById(principal.getId()).orElseThrow(ApiException::notFound));
  }
}
