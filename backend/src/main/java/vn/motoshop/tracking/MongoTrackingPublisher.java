package vn.motoshop.tracking;

import org.slf4j.*;
import org.springframework.stereotype.Component;
import vn.motoshop.tracking.service.TrackingService;

@Component
public class MongoTrackingPublisher implements TrackingPublisher {
  private static final Logger log = LoggerFactory.getLogger(MongoTrackingPublisher.class);
  private final TrackingService tracking;

  public MongoTrackingPublisher(TrackingService tracking) {
    this.tracking = tracking;
  }

  @Override
  public void publish(Event event) {
    try {
      tracking.recordServer(event);
    } catch (RuntimeException ex) {
      log.warn("Tracking DB tạm lỗi: {}", ex.getClass().getSimpleName());
    }
  }

  @org.springframework.transaction.event.TransactionalEventListener(
      phase = org.springframework.transaction.event.TransactionPhase.AFTER_COMMIT)
  public void consultation(vn.motoshop.service.ConsultationService.Submitted event) {
    publish(new Event("CONSULTATION_SUBMIT", event.userId(), event.productId(), null));
  }
}
