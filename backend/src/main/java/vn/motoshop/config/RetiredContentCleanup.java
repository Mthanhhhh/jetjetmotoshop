package vn.motoshop.config;

import com.mongodb.MongoNamespace;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.stereotype.Component;

@Component
@Order(-100)
public class RetiredContentCleanup implements ApplicationRunner {
  private final MongoTemplate mongo;

  public RetiredContentCleanup(MongoTemplate mongo) {
    this.mongo = mongo;
  }

  @Override
  public void run(ApplicationArguments args) {
    if (mongo.collectionExists("articles")) {
      String archive = "retired_articles";
      if (mongo.collectionExists(archive)) archive += "_" + java.util.UUID.randomUUID().toString().replace("-", "");
      mongo.getCollection("articles")
          .renameCollection(new MongoNamespace(mongo.getDb().getName(), archive));
    }
    var states = mongo.getCollection("setup_state");
    var key = new org.bson.Document("_id", "compact-domain-v18");
    if (states.find(key).first() != null) return;
    retireFields("product_details", java.util.List.of("source", "imageSource", "fitments"));
    retireFields("reviews", java.util.List.of("replyHistory"));
    states.updateOne(key, new org.bson.Document("$set", new org.bson.Document("completedAt", new java.util.Date())),
        new com.mongodb.client.model.UpdateOptions().upsert(true));
  }

  private void retireFields(String collection, java.util.List<String> fields) {
    if (!mongo.collectionExists(collection)) return;
    var source = mongo.getCollection(collection);
    var filter = new org.bson.Document("$or", fields.stream()
        .map(f -> new org.bson.Document(f, new org.bson.Document("$exists", true))).toList());
    try (var cursor = source.find(filter).iterator()) {
      while (cursor.hasNext()) {
        var old = cursor.next();
        var payload = new org.bson.Document();
        for (var field : fields) if (old.containsKey(field)) payload.put(field, old.get(field));
        var archiveKey = new org.bson.Document("_id", collection + ":" + old.get("_id"));
        mongo.getCollection("retired_feature_data").updateOne(archiveKey,
            new org.bson.Document("$setOnInsert", new org.bson.Document("source", collection)
                .append("sourceId", old.get("_id")).append("payload", payload).append("archivedAt", new java.util.Date())),
            new com.mongodb.client.model.UpdateOptions().upsert(true));
        var unset = new org.bson.Document();
        fields.forEach(f -> unset.put(f, ""));
        var update = new org.bson.Document("$unset", unset);
        if (collection.equals("product_details")) {
          var compatible = new java.util.LinkedHashSet<Long>();
          if (old.get("compatibleModels") instanceof java.util.List<?> ids)
            for (var id : ids) if (id instanceof Number n) compatible.add(n.longValue());
          if (old.get("fitments") instanceof java.util.List<?> fitments)
            for (var item : fitments) if (item instanceof org.bson.Document fit && fit.get("vehicleId") instanceof Number n)
              compatible.add(n.longValue());
          update.append("$set", new org.bson.Document("compatibleModels", new java.util.ArrayList<>(compatible)));
        }
        source.updateOne(new org.bson.Document("_id", old.get("_id")), update);
      }
    }
  }
}
