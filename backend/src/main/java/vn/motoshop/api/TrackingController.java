package vn.motoshop.api;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.tracking.dto.TrackingRequest;
import vn.motoshop.tracking.service.TrackingService;

@RestController
public class TrackingController {
  public static final String COOKIE = "MOTOSHOP_TRACKING";
  private final TrackingService tracking;
  private final boolean secure;

  public TrackingController(
      TrackingService tracking, @Value("${app.security.cookie-secure:false}") boolean secure) {
    this.tracking = tracking;
    this.secure = secure;
  }

  public record ConsentResponse(String anonymousId, boolean consent) {}

  @PostMapping("/api/track/consent")
  public ConsentResponse consent(
      @RequestBody @Valid TrackingRequest.Consent request,
      @CookieValue(name = COOKIE, required = false) String proof,
      HttpServletResponse response) {
    var result = tracking.consent(request, proof);
    response.addHeader(
        HttpHeaders.SET_COOKIE,
        ResponseCookie.from(COOKIE, result.proof())
            .httpOnly(true)
            .secure(secure)
            .sameSite("Strict")
            .path("/api")
            .maxAge(java.time.Duration.ofDays(180))
            .build()
            .toString());
    return new ConsentResponse(result.anonymousId(), result.consent());
  }

  @PostMapping("/api/track/events")
  public TrackingRequest.Result events(
      @RequestBody @Valid TrackingRequest.Batch batch,
      @CookieValue(name = COOKIE, required = false) String proof,
      @RequestHeader(name = "User-Agent", required = false) String agent) {
    return tracking.accept(batch, proof, agent);
  }

  @DeleteMapping("/api/me/tracking")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete() {
    tracking.deleteMine();
  }
}
