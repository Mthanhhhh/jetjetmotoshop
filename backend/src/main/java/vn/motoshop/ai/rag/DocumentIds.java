package vn.motoshop.ai.rag;

import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;

public final class DocumentIds {
  private DocumentIds() {}

  public static String of(String name) {
    try {
      var namespace = UUID.fromString("9d94baf4-b098-4cc9-a615-28ac7f6f514a");
      var digest = MessageDigest.getInstance("SHA-1");
      digest.update(
          ByteBuffer.allocate(16)
              .putLong(namespace.getMostSignificantBits())
              .putLong(namespace.getLeastSignificantBits())
              .array());
      byte[] bytes = digest.digest(name.getBytes(StandardCharsets.UTF_8));
      bytes[6] = (byte) ((bytes[6] & 15) | 0x50);
      bytes[8] = (byte) ((bytes[8] & 63) | 0x80);
      var buffer = ByteBuffer.wrap(bytes);
      return new UUID(buffer.getLong(), buffer.getLong()).toString();
    } catch (NoSuchAlgorithmException ex) {
      throw new IllegalStateException(ex);
    }
  }
}
