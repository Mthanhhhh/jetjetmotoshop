package vn.motoshop.service;

import java.io.*;
import java.security.*;
import java.util.*;
import javax.imageio.ImageIO;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import vn.motoshop.config.CloudinaryProperties;
import vn.motoshop.exception.ApiException;

@Service
public class MediaService {
  private final CloudinaryGateway cloud;
  private final CloudinaryProperties config;
  private final JdbcTemplate db;

  @org.springframework.beans.factory.annotation.Value("${app.media.public-map:}")
  private String publicMapFile;

  private Map<String, String> publicUrls = Map.of();

  @jakarta.annotation.PostConstruct
  void loadPublicUrls() throws IOException {
    if (publicMapFile != null && !publicMapFile.isBlank()) {
      var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
      var loaded =
          mapper.readValue(
              new File(publicMapFile),
              new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
      for (var entry : loaded.entrySet()) {
        var uri = java.net.URI.create(entry.getValue());
        if (!entry.getKey().startsWith("/catalog")
            || !"https".equals(uri.getScheme())
            || !"res.cloudinary.com".equals(uri.getHost()))
          throw new IOException("Public media manifest contains an invalid URL");
      }
      publicUrls = Map.copyOf(loaded);
    }
  }

  public MediaService(CloudinaryGateway cloud, CloudinaryProperties config, JdbcTemplate db) {
    this.cloud = cloud;
    this.config = config;
    this.db = db;
  }

  public static String hash(byte[] data) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  public void requireConfigured() {
    if (!config.configured())
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          "Chưa cấu hình Cloudinary. Điền CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và"
              + " CLOUDINARY_API_SECRET vào .env của backend rồi khởi động lại.");
  }

  public Map<String, Object> upload(MultipartFile file, String purpose, Long owner)
      throws IOException {
    requireConfigured();
    byte[] bytes = file.getBytes();
    validate(bytes);
    if ("REVIEW".equals(purpose)
        && db.queryForObject(
                "select count(*) from media_asset where uploaded_by_id=? and purpose='REVIEW' and"
                    + " created_at>now()-interval '24 hours'",
                Integer.class,
                owner)
            >= 20)
      throw ApiException.conflict(
          "Bạn đã tải đủ 20 ảnh đánh giá hôm nay; vui lòng thử lại ngày sau");
    return store(bytes, purpose, owner, null);
  }

  public static void validate(byte[] bytes) throws IOException {
    if (bytes.length == 0 || bytes.length > 8 * 1024 * 1024)
      throw ApiException.conflict("Ảnh tối đa 8 MB");
    boolean png =
        bytes.length > 8
            && (bytes[0] & 255) == 137
            && bytes[1] == 80
            && bytes[2] == 78
            && bytes[3] == 71;
    boolean jpeg = bytes.length > 3 && (bytes[0] & 255) == 255 && (bytes[1] & 255) == 216;
    if (!png && !jpeg) throw ApiException.conflict("Chọn ảnh PNG hoặc JPEG");
    try (var input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
      var readers = ImageIO.getImageReaders(input);
      if (!readers.hasNext()) throw ApiException.conflict("Ảnh không đọc được");
      var reader = readers.next();
      try {
        reader.setInput(input);
        int w = reader.getWidth(0), h = reader.getHeight(0);
        if (w < 100 || h < 100 || (long) w * h > 25000000)
          throw ApiException.conflict("Ảnh cần ít nhất 100 px mỗi chiều, tối đa 25 triệu pixel");
        if (reader.read(0) == null) throw ApiException.conflict("Ảnh bị hỏng");
      } finally {
        reader.dispose();
      }
    } catch (javax.imageio.IIOException ex) {
      throw ApiException.conflict("Ảnh bị hỏng hoặc không đúng định dạng");
    }
  }

  // No overwrite: retrying the same bytes has the same public ID and never replaces another image.
  public Map<String, Object> store(byte[] bytes, String purpose, Long owner, String legacyPath) {
    requireConfigured();
    if (owner == null || !Set.of("CATALOG", "REVIEW", "MIGRATION").contains(purpose))
      throw new IllegalArgumentException("Loại ảnh không hợp lệ");
    String digest = hash(bytes);
    String publicId =
        config.folder()
            + "/"
            + (legacyPath == null
                ? purpose.toLowerCase(Locale.ROOT) + "/" + owner + "/" + digest
                : "catalog/"
                    + hash(
                        (legacyPath + ":" + digest)
                            .getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    var existing =
        db.queryForList(
            "select * from media_asset where cloud_name=? and public_id=?",
            config.getCloudName(),
            publicId);
    if (!existing.isEmpty()) return view(existing.getFirst());
    var uploaded = cloud.upload(bytes, publicId);
    // Network upload occurs before this short database write, outside a SQL transaction.
    String conflict =
        legacyPath == null
            ? "on conflict(cloud_name,public_id) do nothing"
            : "on conflict(cloud_name,legacy_path) do update set previous_urls=case when"
                  + " media_asset.secure_url<>excluded.secure_url then"
                  + " array_append(media_asset.previous_urls,media_asset.secure_url) else"
                  + " media_asset.previous_urls"
                  + " end,public_id=excluded.public_id,secure_url=excluded.secure_url,checksum=excluded.checksum,bytes=excluded.bytes,width=excluded.width,height=excluded.height,format=excluded.format";
    db.update(
        "insert into"
            + " media_asset(cloud_name,public_id,secure_url,legacy_path,checksum,purpose,uploaded_by_id,bytes,width,height,format)"
            + " values(?,?,?,?,?,?,?,?,?,?,?) "
            + conflict,
        config.getCloudName(),
        publicId,
        uploaded.url(),
        legacyPath,
        digest,
        purpose,
        owner,
        uploaded.bytes(),
        uploaded.width(),
        uploaded.height(),
        uploaded.format());
    return view(
        db.queryForMap(
            "select * from media_asset where cloud_name=? and public_id=?",
            config.getCloudName(),
            publicId));
  }

  private Map<String, Object> view(Map<String, Object> row) {
    return Map.of(
        "id",
        row.get("id"),
        "url",
        row.get("secure_url"),
        "publicId",
        row.get("public_id"),
        "width",
        row.get("width"),
        "height",
        row.get("height"),
        "bytes",
        row.get("bytes"),
        "format",
        row.get("format"));
  }

  public Map<String, String> urls() {
    var result = new LinkedHashMap<String, String>(publicUrls);
    db.query(
        "select legacy_path,secure_url,previous_urls from media_asset where cloud_name=? and"
            + " legacy_path is not null",
        rs -> {
          result.put(rs.getString(1), rs.getString(2));
          var prior = rs.getArray(3);
          if (prior != null)
            for (String url : (String[]) prior.getArray()) result.put(url, rs.getString(2));
        },
        config.getCloudName());
    return result;
  }

  public void validateReviewImages(Long owner, List<String> urls, List<String> previous) {
    if (urls == null) return;
    for (String url : urls) {
      if (previous != null && previous.contains(url)) continue;
      Integer count =
          db.queryForObject(
              "select count(*) from media_asset where uploaded_by_id=? and purpose='REVIEW' and"
                  + " secure_url=?",
              Integer.class,
              owner,
              url);
      if (count == null || count == 0)
        throw ApiException.conflict("Ảnh đánh giá phải được tải lên từ tài khoản của bạn");
    }
  }
}
