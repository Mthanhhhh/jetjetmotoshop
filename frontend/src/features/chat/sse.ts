export interface SseEvent {
  event: string;
  data: unknown;
}
// Preserve partial lines and UTF-8 boundaries; one network chunk may contain many events.
export function createSseParser(emit: (event: SseEvent) => void) {
  let buffer = "",
    kind = "message",
    data: string[] = [];
  const line = (value: string) => {
    if (!value) {
      if (data.length) emit({ event: kind, data: JSON.parse(data.join("\n")) });
      kind = "message";
      data = [];
      return;
    }
    if (value.startsWith(":")) return;
    const colon = value.indexOf(":"),
      field = colon < 0 ? value : value.slice(0, colon);
    let text = colon < 0 ? "" : value.slice(colon + 1);
    if (text.startsWith(" ")) text = text.slice(1);
    if (field === "event") kind = text;
    if (field === "data") data.push(text);
  };
  return {
    push(text: string, final = false) {
      buffer += text;
      if (buffer.length > 128000) throw new Error("Phản hồi quá dài");
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const value = buffer.slice(0, end).replace(/\r$/, "");
        buffer = buffer.slice(end + 1);
        line(value);
      }
      if (final && buffer) {
        line(buffer.replace(/\r$/, ""));
        buffer = "";
      }
    },
  };
}
