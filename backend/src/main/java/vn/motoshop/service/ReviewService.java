package vn.motoshop.service;

import java.time.Instant;
import java.util.*;
import org.bson.Document;
import org.slf4j.*;
import org.springframework.dao.*;
import org.springframework.data.domain.*;
import org.springframework.data.mongodb.core.*;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import vn.motoshop.document.ProductDetails;
import vn.motoshop.document.Review;
import vn.motoshop.dto.ManagedReviewDto;
import vn.motoshop.dto.PageResponse;
import vn.motoshop.dto.ReviewDto;
import vn.motoshop.dto.ReviewRequest;
import vn.motoshop.entity.ProductStatus;
import vn.motoshop.exception.ApiException;
import vn.motoshop.mongo.ReviewRepository;
import vn.motoshop.repository.OrderItemRepository;
import vn.motoshop.repository.ProductRepository;
import vn.motoshop.security.CurrentUser;

@Service
public class ReviewService {
  private static final Logger log = LoggerFactory.getLogger(ReviewService.class);
  private final ReviewRepository reviews;
  private final OrderItemRepository purchases;
  private final ProductRepository products;
  private final CurrentUser current;
  private final MongoTemplate mongo;
  @org.springframework.beans.factory.annotation.Autowired private MediaService media;

  public ReviewService(
      ReviewRepository reviews,
      OrderItemRepository purchases,
      ProductRepository products,
      CurrentUser current,
      MongoTemplate mongo) {
    this.reviews = reviews;
    this.purchases = purchases;
    this.products = products;
    this.current = current;
    this.mongo = mongo;
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public ReviewDto create(Long productId, ReviewRequest request) {
    Long uid = current.id();
    if (!purchases.hasCompletedPurchase(uid, productId))
      throw new ApiException(
          HttpStatus.FORBIDDEN, "Chỉ đánh giá sản phẩm trong đơn đã DONE của bạn");
    var review = new Review();
    review.setId(uid + "-" + productId);
    review.setUserId(uid);
    review.setProductId(productId);
    review.setRating(request.rating());
    review.setContent(request.content());
    if (request.images() != null && !request.images().isEmpty())
      media.validateReviewImages(uid, request.images(), List.of());
    review.setImages(request.images() == null ? List.of() : request.images());
    review.setCreatedAt(Instant.now());
    try {
      reviews.insert(review);
    } catch (DuplicateKeyException ex) {
      throw ApiException.conflict("Bạn đã đánh giá sản phẩm này");
    }
    refreshStats(productId);
    return ReviewDto.from(review);
  }

  @PreAuthorize("permitAll()")
  public PageResponse<ReviewDto> list(Long productId, int page, int size) {
    var p = products.findById(productId).orElseThrow(ApiException::notFound);
    if (p.getStatus() != ProductStatus.ACTIVE) throw ApiException.notFound();
    // Đọc lại giúp sửa projection nếu lần cập nhật thống kê sau insert từng bị lỗi.
    refreshStats(productId);
    return PageResponse.of(
        reviews
            .findByProductIdAndHiddenNot(
                productId,
                true,
                PageRequest.of(page, size, Sort.by("createdAt").descending().and(Sort.by("id"))))
            .map(ReviewDto::from));
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public java.util.List<ManagedReviewDto> mine() {
    return reviews.findByUserId(current.id()).stream().map(ManagedReviewDto::from).toList();
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public ReviewDto edit(String id, ReviewRequest request) {
    var r =
        reviews
            .findById(id)
            .filter(v -> v.getUserId().equals(current.id()))
            .orElseThrow(ApiException::notFound);
    if (r.isHidden())
      throw ApiException.conflict("Đánh giá đã bị ẩn, liên hệ quản lý để được xử lý");
    if (request.images() != null && !request.images().isEmpty())
      media.validateReviewImages(current.id(), request.images(), r.getImages());
    var edited =
        mongo.findAndModify(
            Query.query(
                Criteria.where("_id").is(id).and("userId").is(current.id()).and("hidden").ne(true)),
            new Update()
                .set("rating", request.rating())
                .set("content", request.content())
                .set("images", request.images() == null ? List.of() : request.images())
                .set("updatedAt", Instant.now()),
            FindAndModifyOptions.options().returnNew(true),
            Review.class);
    if (edited == null)
      throw ApiException.conflict("Đánh giá đã được quản lý xử lý, vui lòng tải lại");
    refreshStats(edited.getProductId());
    return ReviewDto.from(edited);
  }

  @PreAuthorize("hasRole('CUSTOMER')")
  public void delete(String id) {
    var r =
        reviews
            .findById(id)
            .filter(v -> v.getUserId().equals(current.id()))
            .orElseThrow(ApiException::notFound);
    reviews.delete(r);
    refreshStats(r.getProductId());
  }

  @PreAuthorize("hasRole('ADMIN')")
  public PageResponse<ManagedReviewDto> all(int page) {
    return PageResponse.of(
        reviews
            .findAll(PageRequest.of(page, 20, Sort.by("createdAt").descending()))
            .map(ManagedReviewDto::from));
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void moderate(String id, boolean hidden, String reason) {
    if (reason == null || reason.isBlank() || reason.length() > 1000)
      throw ApiException.conflict("Cần lý do kiểm duyệt");
    var r = reviews.findById(id).orElseThrow(ApiException::notFound);
    mongo.updateFirst(
        Query.query(Criteria.where("_id").is(id)),
        new Update()
            .set("hidden", hidden)
            .set("moderationReason", reason.trim())
            .set("moderatedBy", current.id())
            .set("moderatedAt", Instant.now()),
        Review.class);
    refreshStats(r.getProductId());
  }

  @PreAuthorize("hasRole('ADMIN')")
  public void reply(String id, String content) {
    if (content == null || content.isBlank() || content.length() > 2000)
      throw ApiException.conflict("Phản hồi cần 1–2000 ký tự");
    if (!reviews.existsById(id)) throw ApiException.notFound();
    mongo.updateFirst(
        Query.query(Criteria.where("_id").is(id)),
        new Update()
            .set("adminReply", content.trim())
            .set("repliedAt", Instant.now())
            .set("repliedBy", current.id())
            .push("replyHistory", new Review.Reply(content.trim(), current.id(), Instant.now())),
        Review.class);
  }

  private void refreshStats(Long productId) {
    try {
      var result =
          mongo
              .aggregate(
                  Aggregation.newAggregation(
                      Aggregation.match(
                          Criteria.where("productId").is(productId).and("hidden").ne(true)),
                      Aggregation.group().avg("rating").as("avg").count().as("count")),
                  Review.class,
                  Document.class)
              .getUniqueMappedResult();
      long count = result == null ? 0 : ((Number) result.get("count")).longValue();
      double avg = result == null ? 0 : ((Number) result.get("avg")).doubleValue();
      var criteria = Criteria.where("productId").is(productId);
      mongo.updateFirst(
          Query.query(criteria),
          new Update().set("reviewCount", count).set("avgRating", avg).inc("revision", 1),
          ProductDetails.class);
    } catch (DataAccessException ex) {
      log.warn("Đã lưu review nhưng thống kê tạm lỗi cho productId={}", productId);
    }
  }
}
