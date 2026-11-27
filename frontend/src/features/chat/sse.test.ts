import { describe, it, expect } from "vitest";
import { createSseParser, type SseEvent } from "./sse";
describe("SSE stream boundaries", () => {
  it("preserves UTF-8 split at every byte and CRLF frames", () => {
    const events: SseEvent[] = [];
    const parser = createSseParser((e) => events.push(e)),
      decoder = new TextDecoder();
    const bytes = new TextEncoder().encode(
      'event: delta\r\ndata: {"text":"Xe máy tiếng Việt 🛵"}\r\n\r\nevent: done\ndata: {}\n\n',
    );
    for (const byte of bytes)
      parser.push(decoder.decode(new Uint8Array([byte]), { stream: true }));
    parser.push(decoder.decode(), true);
    expect(events).toEqual([
      { event: "delta", data: { text: "Xe máy tiếng Việt 🛵" } },
      { event: "done", data: {} },
    ]);
  });
  it("ignores comments and accepts multiline data", () => {
    const events: SseEvent[] = [];
    const p = createSseParser((e) => events.push(e));
    p.push(
      ': heartbeat\nevent: products\ndata: {"productIds":\ndata: [1,2]}\n\n',
    );
    expect(events[0]).toEqual({
      event: "products",
      data: { productIds: [1, 2] },
    });
  });
  it("does not invent a completed frame at EOF", () => {
    const events: SseEvent[] = [];
    createSseParser((e) => events.push(e)).push("event: done\ndata: {}", true);
    expect(events).toEqual([]);
  });
  it("rejects oversized incomplete frames", () => {
    expect(() => createSseParser(() => {}).push("x".repeat(128001))).toThrow();
  });
});
