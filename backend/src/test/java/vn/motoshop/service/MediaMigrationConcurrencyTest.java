package vn.motoshop.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.motoshop.config.CloudinaryProperties;

class MediaMigrationConcurrencyTest {
  @TempDir Path root;

  @Test
  void optimizedCopiesKeepLegacyUrlsAndRejectChangedOriginals() throws Exception {
    var original = root.resolve("data/catalog/images/bike.png");
    Files.createDirectories(original.getParent());
    Files.write(original, new byte[] {1, 2, 3});
    Files.writeString(
        root.resolve("data/catalog/images.json"), "[{\"localPath\":\"/catalog/bike.png\"}]");
    var optimized = root.resolve(".runtime/cloudinary-optimized/bike.webp");
    Files.createDirectories(optimized.getParent());
    Files.write(optimized, new byte[] {4, 5});
    var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
    mapper.writeValue(
        root.resolve(".runtime/cloudinary-overrides.json").toFile(),
        Map.of(
            "/catalog/bike.png",
            Map.of(
                "file",
                "bike.webp",
                "originalSha256",
                MediaService.hash(Files.readAllBytes(original)),
                "sha256",
                MediaService.hash(Files.readAllBytes(optimized)))));
    var mongo = mock(MongoTemplate.class);
    var collection = mock(com.mongodb.client.MongoCollection.class);
    var found = mock(com.mongodb.client.FindIterable.class);
    when(mongo.getCollection(anyString())).thenReturn(collection);
    when(collection.find()).thenReturn(found);
    when(found.iterator())
        .thenAnswer(
            invocation -> {
              var cursor = mock(com.mongodb.client.MongoCursor.class);
              when(cursor.hasNext()).thenReturn(false);
              return cursor;
            });
    var service =
        new MediaMigrationService(
            mock(MediaService.class),
            new CloudinaryProperties(),
            mock(JdbcTemplate.class),
            mongo,
            mapper,
            root.toString());
    try {
      assertThat(service.files())
          .containsExactly(new MediaMigrationService.LocalImage("/catalog/bike.png", optimized));
      assertThat(Files.readAllBytes(original)).containsExactly(1, 2, 3);
      Files.write(original, new byte[] {9, 8, 7, 6});
      assertThatThrownBy(service::files).hasMessageContaining("không khớp ảnh gốc");
    } finally {
      service.close();
    }
  }

  @Test
  void boundedParallelUploadsStopAfterTheActiveFilesFinish() throws Exception {
    var media = mock(MediaService.class);
    var db = mock(JdbcTemplate.class);
    var service =
        spy(
            new MediaMigrationService(
                media,
                new CloudinaryProperties(),
                db,
                mock(MongoTemplate.class),
                new com.fasterxml.jackson.databind.ObjectMapper(),
                root.toString()));
    var files = new ArrayList<MediaMigrationService.LocalImage>();
    for (int n = 0; n < 8; n++) {
      Path file = root.resolve(n + ".png");
      Files.write(file, new byte[] {1});
      files.add(new MediaMigrationService.LocalImage("/catalog/" + n + ".png", file));
    }
    doReturn(files).when(service).files();
    doNothing().when(service).rewriteReferences(anyMap());
    when(media.urls()).thenReturn(Map.of());
    when(db.queryForObject(anyString(), eq(Long.class), anyString())).thenReturn(0L);
    var active = new AtomicInteger();
    var maximum = new AtomicInteger();
    var started = new CountDownLatch(6);
    var release = new CountDownLatch(1);
    when(media.store(any(byte[].class), eq("MIGRATION"), eq(1L), anyString()))
        .thenAnswer(
            invocation -> {
              int count = active.incrementAndGet();
              maximum.accumulateAndGet(count, Math::max);
              started.countDown();
              try {
                release.await(5, TimeUnit.SECONDS);
                return Map.of("url", "https://res.cloudinary.com/demo/image/upload/test.png");
              } finally {
                active.decrementAndGet();
              }
            });
    try {
      service.start(1L);
      assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
      assertThat(maximum.get()).isEqualTo(6);
      service.stop();
      release.countDown();
      long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
      while ((boolean) service.status().get("running") && System.nanoTime() < deadline)
        Thread.sleep(10);
      var progress = (MediaMigrationService.Progress) service.status().get("progress");
      assertThat(progress.status()).isEqualTo("STOPPED");
      assertThat(progress.uploaded()).isEqualTo(6);
      assertThat(progress.failed()).isZero();
      verify(media, times(6)).store(any(byte[].class), eq("MIGRATION"), eq(1L), anyString());
    } finally {
      release.countDown();
      service.close();
    }
  }
}
