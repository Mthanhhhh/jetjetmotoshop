package vn.motoshop.api;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.service.ChatHandoffService;

@RestController
@RequestMapping("/api/chat/handoff")
public class ChatHandoffController {
  private final ChatHandoffService service;

  public ChatHandoffController(ChatHandoffService service) {
    this.service = service;
  }

  public record Input(
      @NotNull UUID conversationId,
      UUID anonymousId,
      @NotBlank @Size(max = 150) String name,
      @NotBlank @Pattern(regexp = "[+0-9 .()-]{8,20}") String phone,
      @AssertTrue boolean consent) {}

  @PostMapping
  public Object handoff(
      @RequestBody @Valid Input body, HttpServletRequest request, HttpServletResponse response) {
    return Map.of(
        "ticketId",
        service.handoff(
            body.conversationId(),
            body.anonymousId(),
            body.name(),
            body.phone(),
            request,
            response));
  }
}
