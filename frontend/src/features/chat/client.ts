import { refreshSession } from "../../api/client";
import { useAuth } from "../../store/auth";
import { createSseParser, type SseEvent } from "./sse";
export async function streamChat(
  body: { message: string; conversationId?: string; anonymousId?: string },
  signal: AbortSignal,
  onEvent: (event: SseEvent) => void,
) {
  const send = () =>
    fetch("/api/chat", {
      method: "POST",
      credentials: "include",
      signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(useAuth.getState().accessToken
          ? { Authorization: `Bearer ${useAuth.getState().accessToken}` }
          : {}),
      },
      body: JSON.stringify(body),
    });
  const sent = useAuth.getState().accessToken;
  let response = await send();
  if (response.status === 401 && sent) {
    if (useAuth.getState().accessToken === sent) await refreshSession();
    signal.throwIfAborted();
    response = await send();
  }
  if (!response.ok) {
    let message = "Chưa thể tư vấn lúc này.";
    try {
      message = (await response.json()).message || message;
    } catch {
      /* no JSON body */
    }
    if (response.status === 429) {
      const after = response.headers.get("Retry-After");
      message = `Bạn gửi tin quá nhanh. ${after ? `Thử lại sau ${after} giây.` : "Vui lòng đợi một phút rồi thử lại."}`;
    }
    throw new Error(message);
  }
  if (
    !response.headers.get("Content-Type")?.includes("text/event-stream") ||
    !response.body
  )
    throw new Error("Máy chủ chưa trả luồng tư vấn hợp lệ.");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let done = false,
    failed = false;
  const parser = createSseParser((event) => {
    if (event.event === "done") done = true;
    if (event.event === "error") failed = true;
    onEvent(event);
  });
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      parser.push(decoder.decode(part.value, { stream: true }));
    }
    parser.push(decoder.decode(), true);
    if (!done && !failed)
      throw new Error(
        "Kết nối đã ngắt trước khi trả lời hoàn tất. Bạn có thể gửi tin mới.",
      );
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
