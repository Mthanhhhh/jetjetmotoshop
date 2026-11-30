package vn.motoshop.ai;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import io.micrometer.observation.ObservationRegistry;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.data.mongodb.core.MongoTemplate;
import vn.motoshop.ai.chat.*;
import vn.motoshop.ai.tools.*;

class ChatFallbackTest {
  @Test
  void missingProviderReturnsUsefulSafeFallbackAndReleasesConversation() throws Exception {
    @SuppressWarnings("unchecked")
    ObjectProvider<ChatModel> models = mock(ObjectProvider.class);
    @SuppressWarnings("unchecked")
    ObjectProvider<VectorStore> vectors = mock(ObjectProvider.class);
    var memory = mock(ChatMemoryMongoRepository.class);
    when(memory.findByConversationId(anyString())).thenReturn(List.of());
    var ownership = mock(ChatOwnership.class);
    var products = mock(ProductTools.class);
    var chat =
        new ChatService(
            models,
            vectors,
            memory,
            products,
            mock(OrderTools.class),
            ownership,
            new ChatGuard(),
            mock(MongoTemplate.class),
            new SimpleMeterRegistry(),
            ObservationRegistry.NOOP,
            new ByteArrayResource("Tư vấn MotoShop".getBytes(StandardCharsets.UTF_8)),
            5);
    var chunks =
        chat.stream("test-conversation", "Tôi muốn mua xe Honda", null)
            .collectList()
            .block(Duration.ofSeconds(5));
    assertThat(chunks)
        .extracting(ChatService.Chunk::event)
        .containsExactly("meta", "delta", "done");
    assertThat(chunks.toString())
        .contains("tạm gián đoạn", "chưa xác minh")
        .doesNotContain("token=", "api-key", "chuyển quản lý");
    verify(ownership).release("test-conversation");
    verify(memory).saveAll(eq("test-conversation"), argThat(messages -> messages.size() == 2));
  }
}
