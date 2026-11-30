package vn.motoshop.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.motoshop.document.WishlistItem;
import vn.motoshop.entity.*;
import vn.motoshop.exception.ApiException;
import vn.motoshop.repository.ProductRepository;
import vn.motoshop.security.CurrentUser;
import vn.motoshop.service.SelectionService;

@RestController
@RequestMapping("/api/me/wishlist")
@PreAuthorize("hasRole('CUSTOMER')")
public class WishlistController {
  private final MongoTemplate mongo;
  private final ProductRepository products;
  private final SelectionService selections;
  private final CurrentUser current;

  public WishlistController(
      MongoTemplate mongo,
      ProductRepository products,
      SelectionService selections,
      CurrentUser current) {
    this.mongo = mongo;
    this.products = products;
    this.selections = selections;
    this.current = current;
  }

  @org.springframework.beans.factory.annotation.Autowired
  private vn.motoshop.tracking.TrackingPublisher tracking;

  public record Input(@NotNull @Positive Long productId, @Positive Long variantId) {}

  public record Item(String id, Long productId, Long variantId, java.time.Instant addedAt) {}

  @GetMapping
  public List<Item> list(@RequestParam(defaultValue = "0") @Min(0) int page) {
    return mongo
        .find(
            Query.query(Criteria.where("userId").is(current.id()))
                .with(Sort.by("addedAt").descending())
                .skip((long) page * 100)
                .limit(100),
            WishlistItem.class)
        .stream()
        .map(i -> new Item(i.getId(), i.getProductId(), i.getVariantId(), i.getAddedAt()))
        .toList();
  }

  @PutMapping
  public Item save(@RequestBody @Valid Input input) {
    var product = products.findById(input.productId()).orElseThrow(ApiException::notFound);
    if (product.getStatus() != ProductStatus.ACTIVE) throw ApiException.notFound();
    if (input.variantId() != null) selections.resolve(product, input.variantId(), null);
    String id = current.id() + ":" + input.productId() + ":" + input.variantId();
    var result =
        mongo.upsert(
            Query.query(Criteria.where("_id").is(id)),
            new Update()
                .setOnInsert("userId", current.id())
                .setOnInsert("productId", input.productId())
                .setOnInsert("variantId", input.variantId())
                .setOnInsert("addedAt", java.time.Instant.now()),
            WishlistItem.class);
    if (result.getUpsertedId() != null)
      tracking.publish(
          new vn.motoshop.tracking.TrackingPublisher.Event(
              "WISHLIST", current.id(), input.productId(), 1));
    var item = mongo.findById(id, WishlistItem.class);
    return new Item(id, item.getProductId(), item.getVariantId(), item.getAddedAt());
  }

  @DeleteMapping("/{id}")
  public void remove(@PathVariable String id) {
    mongo.remove(
        Query.query(Criteria.where("_id").is(id).and("userId").is(current.id())),
        WishlistItem.class);
  }
}
