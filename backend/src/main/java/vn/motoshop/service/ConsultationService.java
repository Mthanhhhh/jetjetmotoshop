package vn.motoshop.service;

import java.time.Instant;
import org.springframework.data.domain.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.dto.ConsultationDto;
import vn.motoshop.dto.ConsultationRequestDto;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.entity.ConsultationRequest;
import vn.motoshop.entity.ProductStatus;
import vn.motoshop.entity.ProductType;
import vn.motoshop.exception.ApiException;
import vn.motoshop.repository.ConsultationRequestRepository;
import vn.motoshop.repository.ProductRepository;
import vn.motoshop.repository.UserRepository;
import vn.motoshop.security.CurrentUser;

@Service
public class ConsultationService {
  private final ConsultationRequestRepository requests;
  private final ProductRepository products;
  private final UserRepository users;
  private final CurrentUser current;
  private final org.springframework.context.ApplicationEventPublisher events;

  public ConsultationService(
      ConsultationRequestRepository requests,
      ProductRepository products,
      UserRepository users,
      CurrentUser current,
      org.springframework.context.ApplicationEventPublisher events) {
    this.requests = requests;
    this.products = products;
    this.users = users;
    this.current = current;
    this.events = events;
  }

  @PreAuthorize("permitAll()")
  @Transactional
  public ConsultationDto submit(ConsultationRequestDto r) {
    var product =
        products
            .findById(r.productId())
            .filter(p -> p.getStatus() == ProductStatus.ACTIVE)
            .orElseThrow(ApiException::notFound);
    if (r.requestType() == ConsultationRequestDto.Type.TEST_RIDE
        && product.getProductType() != ProductType.MOTORBIKE)
      throw new IllegalArgumentException("Chỉ đăng ký lái thử xe máy");
    var c = new ConsultationRequest();
    Long uid = current.optionalId();
    if (uid != null) c.setUser(users.getReferenceById(uid));
    c.setProduct(product);
    c.setRequestType(r.requestType().name());
    c.setCustomerName(r.customerName());
    c.setPhone(r.phone());
    c.setNote(r.note());
    c.setStatus("NEW");
    c.setCreatedAt(Instant.now());
    requests.saveAndFlush(c);
    events.publishEvent(new Submitted(uid, product.getId()));
    return ConsultationDto.from(c);
  }

  @PreAuthorize("hasRole('ADMIN')")
  @Transactional(readOnly = true)
  public PageResponse<ConsultationDto> list(int page, int size) {
    return PageResponse.of(
        requests
            .findAll(
                PageRequest.of(page, size, Sort.by("createdAt").descending().and(Sort.by("id"))))
            .map(ConsultationDto::from));
  }

  public record Submitted(Long userId, Long productId) {}

  public enum Status {
    NEW,
    CONTACTED,
    DONE,
    CANCELLED
  }

  @PreAuthorize("hasRole('ADMIN')")
  @Transactional
  public ConsultationDto transition(Long id, Status next) {
    var c = requests.lockById(id).orElseThrow(ApiException::notFound);
    String old = c.getStatus();
    if (old.equals(next.name())) return ConsultationDto.from(c);
    if (!(old.equals("NEW") && (next == Status.CONTACTED || next == Status.CANCELLED)
        || old.equals("CONTACTED") && (next == Status.DONE || next == Status.CANCELLED)))
      throw ApiException.conflict("Không cho phép chuyển trạng thái tư vấn như yêu cầu");
    c.setStatus(next.name());
    return ConsultationDto.from(c);
  }
}
