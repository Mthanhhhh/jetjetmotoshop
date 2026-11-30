package vn.motoshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.bson.Document;
import org.springframework.beans.factory.annotation.*;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.motoshop.config.CloudinaryProperties;
import vn.motoshop.exception.ApiException;

/** Upload progress is persisted per file; restarting a run reuses completed assets. */
@Service
public class MediaMigrationService {
  private static final int UPLOAD_CONCURRENCY = 6;
  private final MediaService media;
  private final CloudinaryProperties config;
  private final JdbcTemplate sql;
  private final MongoTemplate mongo;
  private final ObjectMapper json;
  private final Path root;
  private final Set<String> verifiedOverrides = ConcurrentHashMap.newKeySet();
  private final ExecutorService executor =
      Executors.newSingleThreadExecutor(
          Thread.ofPlatform().daemon(true).name("cloudinary-migration").factory());
  private final AtomicBoolean running = new AtomicBoolean();
  private final AtomicBoolean stopRequested = new AtomicBoolean();
  private volatile Progress progress = new Progress("IDLE", 0, 0, 0, 0, List.of());

  public record Progress(
      String status, int total, int uploaded, int reused, int failed, List<String> errors) {}

  public record LocalImage(String legacyPath, Path file) {}

  public MediaMigrationService(
      MediaService media,
      CloudinaryProperties config,
      JdbcTemplate sql,
      MongoTemplate mongo,
      @Qualifier("importObjectMapper") ObjectMapper json,
      @Value("${app.project-root:..}") String root) {
    this.media = media;
    this.config = config;
    this.sql = sql;
    this.mongo = mongo;
    this.json = json;
    this.root = Path.of(root).toAbsolutePath().normalize();
  }

  @PreDestroy
  public void close() {
    executor.shutdownNow();
  }

  private Path checked(Path base, String relative) throws java.io.IOException {
    Path b = base.toAbsolutePath().normalize();
    Path p = b.resolve(relative).normalize();
    if (!p.startsWith(b) || !Files.isRegularFile(p) || !p.toRealPath().startsWith(b.toRealPath()))
      throw ApiException.conflict("Không tìm thấy ảnh trong thư mục cho phép: " + relative);
    return p;
  }

  public List<LocalImage> files() throws java.io.IOException {
    var result = new TreeMap<String, Path>();
    Path manifest = root.resolve("data/catalog/images.json");
    if (Files.exists(manifest))
      for (var node : json.readTree(manifest.toFile())) {
        String local = node.path("localPath").asText();
        if (!local.startsWith("/catalog/"))
          throw ApiException.conflict("Đường dẫn manifest không hợp lệ");
        result.put(local, checked(root.resolve("data/catalog/images"), local.substring(9)));
      }
    Path presentation = root.resolve("frontend/public/catalog-presentation"),
        uploads = root.resolve(".runtime/uploads");
    for (var location :
        Map.of("/catalog-presentation/", presentation, "/uploads/", uploads).entrySet())
      if (Files.isDirectory(location.getValue()))
        try (var stream = Files.list(location.getValue())) {
          for (var p : stream.filter(Files::isRegularFile).toList())
            if (image(p))
              result.put(
                  location.getKey() + p.getFileName(),
                  checked(location.getValue(), p.getFileName().toString()));
        }
    var references = new HashSet<String>();
    references.addAll(
        sql.queryForList(
            "select thumbnail_url from product where thumbnail_url is not null", String.class));
    for (String collection : List.of("product_details", "reviews"))
      for (var doc : mongo.getCollection(collection).find())
        for (String field : List.of("gallery", "colors", "images"))
          collect(doc.get(field), references);
    for (String url : references) {
      if (url == null || result.containsKey(url)) continue;
      Path base;
      String relative;
      if (url.startsWith("/catalog/")) {
        base = root.resolve("backend/src/main/resources/static/catalog");
        relative = url.substring(9);
      } else if (url.startsWith("/catalog-presentation/")) {
        base = presentation;
        relative = url.substring(22);
      } else if (url.startsWith("/uploads/")) {
        base = uploads;
        relative = url.substring(9);
      } else continue;
      result.put(url, checked(base, relative));
    }
    Path overrides = root.resolve(".runtime/cloudinary-overrides.json");
    if (Files.isRegularFile(overrides)) {
      var entries = json.readTree(overrides.toFile());
      for (var entry : result.entrySet()) {
        var override = entries.path(entry.getKey());
        if (override.isMissingNode()) continue;
        Path original = entry.getValue();
        Path optimized =
            checked(root.resolve(".runtime/cloudinary-optimized"), override.path("file").asText());
        String fingerprint =
            original
                + ":"
                + Files.size(original)
                + ":"
                + Files.getLastModifiedTime(original)
                + ":"
                + optimized
                + ":"
                + Files.size(optimized)
                + ":"
                + Files.getLastModifiedTime(optimized)
                + ":"
                + override.path("originalSha256").asText()
                + ":"
                + override.path("sha256").asText();
        if (!verifiedOverrides.contains(fingerprint)) {
          if (!MediaService.hash(Files.readAllBytes(original))
                  .equals(override.path("originalSha256").asText())
              || !MediaService.hash(Files.readAllBytes(optimized))
                  .equals(override.path("sha256").asText()))
            throw ApiException.conflict("Bản ảnh tối ưu không khớp ảnh gốc: " + entry.getKey());
          verifiedOverrides.add(fingerprint);
        }
        entry.setValue(optimized);
      }
    }
    return result.entrySet().stream().map(e -> new LocalImage(e.getKey(), e.getValue())).toList();
  }

  private boolean image(Path p) {
    return p.getFileName().toString().toLowerCase(Locale.ROOT).matches(".*\\.(png|jpe?g|webp)$");
  }

  private void collect(Object value, Set<String> refs) {
    if (value instanceof String s) {
      if (s.startsWith("/catalog/")
          || s.startsWith("/catalog-presentation/")
          || s.startsWith("/uploads/")) refs.add(s);
    } else if (value instanceof Map<?, ?> m) m.values().forEach(v -> collect(v, refs));
    else if (value instanceof List<?> l) l.forEach(v -> collect(v, refs));
  }

  public Map<String, Object> status() throws java.io.IOException {
    var images = files();
    long bytes = 0, max = 0;
    for (var i : images) {
      long size = Files.size(i.file());
      bytes += size;
      max = Math.max(max, size);
    }
    return Map.of(
        "configured",
        config.configured(),
        "cloudName",
        config.getCloudName(),
        "folder",
        config.folder(),
        "files",
        images.size(),
        "bytes",
        bytes,
        "largestFileBytes",
        max,
        "mapped",
        sql.queryForObject(
            "select count(*) from media_asset where cloud_name=? and legacy_path is not null",
            Long.class,
            config.getCloudName()),
        "running",
        running.get(),
        "progress",
        progress);
  }

  public synchronized void start(Long owner) throws java.io.IOException {
    media.requireConfigured();
    if (running.get())
      throw ApiException.conflict("Đang chuyển ảnh, hãy theo dõi tiến trình hiện tại");
    var images = files();
    running.set(true);
    stopRequested.set(false);
    progress = new Progress("RUNNING", images.size(), 0, 0, 0, List.of());
    executor.submit(() -> migrate(images, owner));
  }

  public void stop() {
    stopRequested.set(true);
  }

  private record Outcome(String path, boolean reused, String error) {}

  private Outcome uploadOne(LocalImage file, Long owner) {
    try {
      byte[] bytes = Files.readAllBytes(file.file());
      var saved =
          sql.queryForList(
              "select checksum from media_asset where cloud_name=? and legacy_path=?",
              config.getCloudName(),
              file.legacyPath());
      if (!saved.isEmpty() && MediaService.hash(bytes).equals(saved.getFirst().get("checksum")))
        return new Outcome(file.legacyPath(), true, null);
      media.store(bytes, "MIGRATION", owner, file.legacyPath());
      return new Outcome(file.legacyPath(), false, null);
    } catch (Exception ex) {
      return new Outcome(
          file.legacyPath(),
          false,
          ex instanceof ApiException
              ? ex.getMessage()
              : "Chưa tải được ảnh; kiểm tra file hoặc kết nối rồi chạy tiếp");
    }
  }

  private void migrate(List<LocalImage> files, Long owner) {
    int uploaded = 0, reused = 0, failed = 0, consecutiveErrors = 0, next = 0, active = 0;
    var errors = new ArrayList<String>();
    var workers =
        Executors.newFixedThreadPool(
            UPLOAD_CONCURRENCY,
            Thread.ofPlatform().daemon(true).name("cloudinary-upload-", 0).factory());
    var completed = new ExecutorCompletionService<Outcome>(workers);
    boolean halted = false;
    try {
      while (next < files.size() && active < UPLOAD_CONCURRENCY) {
        var file = files.get(next++);
        completed.submit(() -> uploadOne(file, owner));
        active++;
      }
      while (active > 0) {
        var result = completed.take().get();
        active--;
        if (result.error() != null) {
          failed++;
          consecutiveErrors++;
          if (errors.size() < 20) errors.add(result.path() + " — " + result.error());
        } else {
          if (result.reused()) reused++;
          else uploaded++;
          consecutiveErrors = 0;
        }
        if (consecutiveErrors >= 5 && !halted) {
          halted = true;
          errors.add("Tạm dừng sau 5 ảnh lỗi liên tiếp; kiểm tra Cloudinary rồi chạy tiếp.");
        }
        progress =
            new Progress("RUNNING", files.size(), uploaded, reused, failed, List.copyOf(errors));
        if (!stopRequested.get() && !halted && next < files.size()) {
          var file = files.get(next++);
          completed.submit(() -> uploadOne(file, owner));
          active++;
        }
      }
      rewriteReferences(media.urls());
      progress =
          new Progress(
              stopRequested.get() ? "STOPPED" : failed > 0 || halted ? "PARTIAL" : "DONE",
              files.size(),
              uploaded,
              reused,
              failed,
              List.copyOf(errors));
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      progress =
          new Progress("STOPPED", files.size(), uploaded, reused, failed, List.copyOf(errors));
    } catch (Exception ex) {
      errors.add(
          "Chưa cập nhật xong đường dẫn trong database; chạy tiếp để đồng bộ. Ảnh đã upload được"
              + " giữ nguyên.");
      progress = new Progress("ERROR", files.size(), uploaded, reused, failed, List.copyOf(errors));
    } finally {
      workers.shutdownNow();
      running.set(false);
    }
  }

  // Conditional updates protect simultaneous product/review editing. Running again completes
  // conflicts.
  public void rewriteReferences(Map<String, String> urls) {
    for (var pair : urls.entrySet())
      sql.update(
          "update product set thumbnail_url=?,version=version+1,updated_at=now() where"
              + " thumbnail_url=?",
          pair.getValue(),
          pair.getKey());
    for (String name : List.of("product_details", "reviews")) {
      var collection = mongo.getCollection(name);
      for (Document doc : collection.find()) {
        var sets = new Document();
        var original = new Document("_id", doc.get("_id"));
        for (String key : List.of("gallery", "colors", "images"))
          if (doc.containsKey(key)) {
            Object old = doc.get(key), next = replace(old, urls);
            if (!Objects.equals(old, next)) {
              sets.put(key, next);
              original.put(key, old);
            }
          }
        if (!sets.isEmpty()) {
          var update = new Document("$set", sets);
          if (name.equals("product_details")) {
            if (doc.get("revision") instanceof Number)
              update.put("$inc", new Document("revision", 1));
            else {
              original.put("revision", null);
              sets.put("revision", 1L);
            }
          }
          if (collection.updateOne(original, update).getMatchedCount() != 1)
            throw ApiException.conflict("Dữ liệu ảnh vừa được sửa; chạy lại để đồng bộ");
        }
      }
    }
  }

  public static Object replace(Object value, Map<String, String> urls) {
    if (value instanceof String s) return urls.getOrDefault(s, s);
    if (value instanceof List<?> l) return l.stream().map(v -> replace(v, urls)).toList();
    if (value instanceof Map<?, ?> m) {
      var result = new Document();
      m.forEach((k, v) -> result.put(k.toString(), replace(v, urls)));
      return result;
    }
    return value;
  }
}
