package vn.motoshop.service;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.entity.User;
import vn.motoshop.repository.UserRepository;

@Component
@org.springframework.core.annotation.Order(10)
@Profile("dev")
@ConditionalOnProperty(name = "app.security.seed-demo-users", havingValue = "true")
public class DemoUserSeeder implements ApplicationRunner {
  private final UserRepository users;
  private final PasswordEncoder encoder;
  private final String password;

  public DemoUserSeeder(
      UserRepository users,
      PasswordEncoder encoder,
      @Value("${app.security.demo-users-password:}") String password) {
    if (password.isBlank()
        || password.length() < 8
        || password.getBytes(StandardCharsets.UTF_8).length > 72)
      throw new IllegalArgumentException(
          "DEMO_USERS_PASSWORD phải có ít nhất 8 ký tự và tối đa 72 byte khi bật seed");
    this.users = users;
    this.encoder = encoder;
    this.password = password;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    for (String name : java.util.List.of("admin1", "seller1", "customer1", "customer2", "locked")) {
      if (users.existsByUsernameIgnoreCase(name)) continue;
      var u = new User();
      u.setUsername(name);
      u.setEmail(name + "@motoshop.example");
      u.setFullName("Tài khoản demo " + name);
      u.setPasswordHash(encoder.encode(password));
      u.setRole(
          java.util.Set.of("admin1", "seller1").contains(name) ? "ROLE_ADMIN" : "ROLE_CUSTOMER");
      u.setEnabled(!name.equals("locked"));
      u.setCreatedAt(Instant.now());
      users.save(u);
    }
  }
}
