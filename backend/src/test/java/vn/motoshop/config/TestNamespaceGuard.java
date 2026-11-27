package vn.motoshop.config;

import com.mongodb.ConnectionString;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Pure checks, called before opening connections and immediately before every DROP. */
public final class TestNamespaceGuard {
  public static final String PREFIX = "motoshop_test_";

  private TestNamespaceGuard() {}

  public static String namespace(String name, Set<String> applicationNames) {
    if (name == null
        || !name.matches("motoshop_test_[a-z0-9_]{1,24}")
        || applicationNames.contains(name))
      throw new IllegalArgumentException(
          "Unsafe test namespace (prefix, length or application collision)");
    return name;
  }

  public static void owned(
      String name,
      Set<String> applicationNames,
      Set<String> created,
      String runId,
      String ownershipMarker) {
    namespace(name, applicationNames);
    if (!created.contains(name) || !Objects.equals("motoshop-test:" + runId, ownershipMarker))
      throw new IllegalStateException("Refusing cleanup: namespace not owned by this manifest/run");
  }

  public static URI sqlUri(String url) {
    if (url == null || !url.startsWith("jdbc:postgresql://"))
      throw new IllegalArgumentException("TEST_DB_URL must be a PostgreSQL JDBC URL");
    URI uri;
    try {
      uri = URI.create(url.substring(5));
    } catch (RuntimeException e) {
      throw new IllegalArgumentException("Invalid test SQL URL");
    }
    if (uri.getHost() == null
        || uri.getUserInfo() != null
        || uri.getFragment() != null
        || uri.getPath() == null
        || uri.getPath().length() < 2)
      throw new IllegalArgumentException(
          "Test SQL URL needs a single host/database and no credentials");
    if (uri.getRawQuery() != null) {
      for (String parameter : uri.getRawQuery().split("&")) {
        String key =
            URLDecoder.decode(parameter.split("=", 2)[0], StandardCharsets.UTF_8)
                .toLowerCase(Locale.ROOT);
        // Whitelist: reject encoded schema/options overrides, credentials and unknown driver hooks.
        if (!Set.of("sslmode", "connecttimeout", "sockettimeout", "tcpkeepalive").contains(key))
          throw new IllegalArgumentException("Unsupported test JDBC parameter: " + key);
      }
    }
    return uri;
  }

  public static String sqlIdentity(String url, String username) {
    URI uri = sqlUri(url);
    String host = uri.getHost().toLowerCase(Locale.ROOT);
    String project = null;
    if (host.startsWith("db.") && host.endsWith(".supabase.co"))
      project = host.substring(3, host.length() - ".supabase.co".length());
    if (host.endsWith(".pooler.supabase.com") && username != null && username.contains("."))
      project = username.substring(username.indexOf('.') + 1);
    return (project == null
            ? host + ":" + (uri.getPort() < 0 ? 5432 : uri.getPort())
            : "supabase:" + project)
        + uri.getPath();
  }

  public static ConnectionString mongo(String uri) {
    ConnectionString parsed;
    try {
      parsed = new ConnectionString(uri);
    } catch (RuntimeException e) {
      throw new IllegalArgumentException("Invalid TEST_MONGODB_URI");
    }
    namespace(parsed.getDatabase(), Set.of("motoshop", "admin", "local", "config"));
    return parsed;
  }

  public static String mongoIdentity(ConnectionString uri) {
    return new TreeSet<>(uri.getHosts()) + "/" + uri.getDatabase();
  }

  public static String mongoDatabaseUri(String uri, String name) {
    namespace(name, Set.of());
    int start = uri.indexOf("://") + 3;
    int slash = uri.indexOf('/', start);
    int question = uri.indexOf('?', start);
    int end = slash >= 0 ? slash : question >= 0 ? question : uri.length();
    return uri.substring(0, end) + "/" + name + (question >= 0 ? uri.substring(question) : "");
  }
}
