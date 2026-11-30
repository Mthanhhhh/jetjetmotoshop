package vn.motoshop.ai;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import vn.motoshop.config.CloudinaryProperties;
import vn.motoshop.service.*;

class MediaUploadTest {
  byte[] image(int width, int height) throws Exception {
    var out = new ByteArrayOutputStream();
    ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB), "png", out);
    return out.toByteArray();
  }

  CloudinaryProperties configured() {
    var c = new CloudinaryProperties();
    c.setCloudName("test-cloud");
    c.setApiKey("test-key");
    c.setApiSecret("test-secret");
    return c;
  }

  @Test
  void missingConfigurationNeverPretendsToUploadOrWritesDatabase() throws Exception {
    var cloud = mock(CloudinaryGateway.class);
    var db = mock(JdbcTemplate.class);
    var service = new MediaService(cloud, new CloudinaryProperties(), db);
    assertThatThrownBy(
            () -> service.upload(new MockMultipartFile("file", image(150, 120)), "CATALOG", 1L))
        .hasMessageContaining("CLOUDINARY_CLOUD_NAME");
    verifyNoInteractions(cloud, db);
  }

  @Test
  void validatesPixelsAndActualFileContentBeforeCloudinary() throws Exception {
    assertThatThrownBy(() -> MediaService.validate(image(10, 10))).hasMessageContaining("100 px");
    assertThatThrownBy(() -> MediaService.validate("<script>not an image</script>".getBytes()))
        .hasMessageContaining("PNG");
    assertThatThrownBy(() -> MediaService.validate(new byte[8 * 1024 * 1024 + 1]))
        .hasMessageContaining("8 MB");
  }

  @Test
  void uploadStoresCloudinaryMetadataAndReusesIdenticalBytes() throws Exception {
    var db = mock(JdbcTemplate.class);
    var cloud = mock(CloudinaryGateway.class);
    var service = new MediaService(cloud, configured(), db);
    byte[] bytes = image(150, 120);
    String id = "jetjetmotoshop/catalog/7/" + MediaService.hash(bytes),
        url = "https://res.cloudinary.com/test-cloud/image/upload/v1/" + id + ".png";
    var row =
        Map.<String, Object>of(
            "id",
            1L,
            "secure_url",
            url,
            "public_id",
            id,
            "width",
            150,
            "height",
            120,
            "bytes",
            bytes.length,
            "format",
            "png");
    when(db.queryForList(anyString(), eq("test-cloud"), eq(id)))
        .thenReturn(List.of(), List.of(row));
    when(db.queryForMap(anyString(), eq("test-cloud"), eq(id))).thenReturn(row);
    when(cloud.upload(any(byte[].class), eq(id)))
        .thenReturn(new CloudinaryGateway.Uploaded(id, url, bytes.length, 150, 120, "png"));
    var file = new MockMultipartFile("file", "../../outside.png", "image/png", bytes);
    assertThat(service.upload(file, "CATALOG", 7L).get("url")).isEqualTo(url);
    assertThat(service.upload(file, "CATALOG", 7L).get("url")).isEqualTo(url);
    verify(cloud, times(1)).upload(eq(bytes), eq(id));
  }

  @Test
  void reviewCannotUseAnotherPersonsAssetButCanKeepExistingLegacyPhotos() {
    var db = mock(JdbcTemplate.class);
    var service = new MediaService(mock(CloudinaryGateway.class), configured(), db);
    when(db.queryForObject(
            anyString(), eq(Integer.class), eq(7L), eq("https://foreign.example/photo.png")))
        .thenReturn(0);
    assertThatThrownBy(
            () ->
                service.validateReviewImages(
                    7L, List.of("https://foreign.example/photo.png"), List.of()))
        .hasMessageContaining("tài khoản của bạn");
    service.validateReviewImages(
        7L, List.of("/uploads/legacy.png"), List.of("/uploads/legacy.png"));
  }

  @Test
  void migrationReplacesOnlyKnownUrlsAndPreservesOtherValues() {
    var doc =
        new org.bson.Document("gallery", List.of("/catalog/a.png", "/catalog/not-yet.png"))
            .append(
                "colors",
                List.of(new org.bson.Document("code", "red").append("image", "/catalog/a.png")))
            .append("price", 123);
    var next =
        (org.bson.Document)
            MediaMigrationService.replace(
                doc,
                Map.of("/catalog/a.png", "https://res.cloudinary.com/demo/image/upload/a.png"));
    assertThat(next.getList("gallery", String.class))
        .containsExactly(
            "https://res.cloudinary.com/demo/image/upload/a.png", "/catalog/not-yet.png");
    assertThat(next.get("price")).isEqualTo(123);
    assertThat(doc.getList("gallery", String.class).getFirst()).isEqualTo("/catalog/a.png");
  }
}
