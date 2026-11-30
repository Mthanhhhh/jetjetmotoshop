import { useEffect, useRef, useState } from "react";
import { ChatOrderDrafts } from "./ChatOrderDrafts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, X, Send, Square } from "lucide-react";
import { useAuth } from "../../store/auth";
import { anonymousId } from "../tracking/identity";
import { track } from "../tracking/tracker";
import { api, errorMessage } from "../../api/client";
import { catalog } from "../../api/catalog";
import type { Product } from "../../api/types";
import { ProductCard } from "../../components/ProductCard";
import { Button } from "../../components/ui";
import { streamChat } from "./client";
interface Message {
  role: string;
  text: string;
  products?: Product[];
  sources?: string[];
  partial?: boolean;
}
interface History {
  conversationId: string;
  updatedAt: string;
  messages: Message[];
}
export function ChatWidget() {
  const user = useAuth((s) => s.user),
    [generation, setGeneration] = useState(0);
  useEffect(() => {
    const reset = () => setGeneration((n) => n + 1);
    window.addEventListener("motoshop:logout", reset);
    return () => window.removeEventListener("motoshop:logout", reset);
  }, []);
  return (
    <ChatPanel key={`${user?.id || "guest"}:${generation}`} userId={user?.id} />
  );
}
function ChatPanel({ userId }: { userId?: number }) {
  const cache = useQueryClient();
  const [handoff, setHandoff] = useState(false),
    [handoffNotice, setHandoffNotice] = useState("");
  const [open, setOpen] = useState(false),
    [messages, setMessages] = useState<Message[]>([]),
    [conversation, setConversation] = useState<string>(),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null),
    end = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    launcher = useRef<HTMLButtonElement>(null);
  const history = useQuery({
    queryKey: ["chat-history", userId || anonymousId()],
    enabled: open,
    queryFn: async () =>
      (
        await api.get<History[]>("/chat/history", {
          params: {
            anonymousId: userId ? undefined : anonymousId(),
            page: 0,
            size: 20,
          },
        })
      ).data,
    staleTime: 0,
    retry: false,
  });
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
  function close() {
    abort.current?.abort();
    setOpen(false);
    launcher.current?.focus();
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setText("");
    setError("");
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    const timer = setTimeout(() => controller.abort(), 150000);
    setMessages((old) => [
      ...old,
      { role: "USER", text: message },
      { role: "ASSISTANT", text: "", partial: true },
    ]);
    const update = (fn: (m: Message) => Message) =>
      setMessages((old) =>
        old.map((m, i) => (i === old.length - 1 ? fn(m) : m)),
      );
    const productLoads: Promise<void>[] = [];
    try {
      await streamChat(
        {
          message,
          conversationId: conversation,
          anonymousId: userId ? undefined : anonymousId(),
        },
        controller.signal,
        (event) => {
          const data = event.data as {
            conversationId?: string;
            text?: string;
            message?: string;
            productIds?: number[];
            sources?: string[];
          };
          if (event.event === "meta" && data.conversationId)
            setConversation(data.conversationId);
          if (event.event === "delta" && typeof data.text === "string")
            update((m) => ({
              ...m,
              text: (m.text + data.text).slice(0, 24000),
            }));
          if (event.event === "products" && Array.isArray(data.productIds)) {
            const ids = [...new Set(data.productIds)]
              .filter((n) => Number.isSafeInteger(n) && n > 0)
              .slice(0, 4);
            productLoads.push(
              Promise.all(
                ids.map((id) => catalog.product(String(id)).catch(() => null)),
              ).then((rows) => {
                if (!controller.signal.aborted)
                  update((m) => ({
                    ...m,
                    products: rows.filter((p): p is Product => !!p),
                  }));
              }),
            );
          }
          if (event.event === "sources" && Array.isArray(data.sources))
            update((m) => ({
              ...m,
              sources: data
                .sources!.filter((s) => typeof s === "string")
                .slice(0, 10),
            }));
          if (event.event === "order-draft")
            void cache.invalidateQueries({ queryKey: ["chat-order-drafts"] });
          if (event.event === "done") update((m) => ({ ...m, partial: false }));
          if (event.event === "error")
            setError(
              data.message ||
                "Lượt tư vấn chưa hoàn tất. Vui lòng gửi tin mới sau.",
            );
        },
      );
      await Promise.all(productLoads);
      void history.refetch();
    } catch (e) {
      setError(
        controller.signal.aborted
          ? "Đã dừng phản hồi. Nội dung đang hiển thị có thể chưa hoàn tất."
          : e instanceof Error
            ? e.message
            : errorMessage(e),
      );
    } finally {
      clearTimeout(timer);
      if (abort.current === controller) {
        abort.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <>
      <button
        ref={launcher}
        className="chat-launcher"
        aria-label="Mở tư vấn MotoShop"
        aria-expanded={open}
        aria-controls="motoshop-chat"
        onClick={() => {
          if (open) {
            close();
          } else {
            setOpen(true);
            track("PAGE_VIEW", { source: "chat" });
          }
        }}
      >
        <MessageCircle />
        Tư vấn
      </button>
      {open && (
        <section
          id="motoshop-chat"
          className="chat-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="chat-title"
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
        >
          <header className="chat-head">
            <div>
              <strong id="chat-title">Đồng hành cùng MotoShop</strong>
              <small>Tư vấn xe, phụ kiện & chính sách</small>
            </div>
            <button
              className="icon-button"
              onClick={close}
              aria-label="Đóng tư vấn"
            >
              <X />
            </button>
          </header>
          <div className="chat-tools">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setConversation(undefined);
                setMessages([]);
                setError("");
                input.current?.focus();
              }}
            >
              Cuộc trò chuyện mới
            </Button>
            <label>
              <span className="sr-only">Lịch sử tư vấn</span>
              <select
                disabled={busy}
                value={conversation || ""}
                onChange={(e) => {
                  const h = history.data?.find(
                    (h) => h.conversationId === e.target.value,
                  );
                  if (h) {
                    setConversation(h.conversationId);
                    setMessages(h.messages);
                    setError("");
                  }
                }}
              >
                <option value="">Lịch sử gần đây</option>
                {history.data?.map((h) => (
                  <option key={h.conversationId} value={h.conversationId}>
                    {h.messages
                      .find((m) => m.role === "USER")
                      ?.text.slice(0, 45) || "Hội thoại"}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="chat-messages" aria-label="Nội dung tư vấn">
            {!messages.length && (
              <div className="chat-welcome">
                <MessageCircle size={34} />
                <h2>Bạn cần một người đồng hành?</h2>
                <p>
                  Hỏi về mẫu xe, ngân sách hay phụ kiện phù hợp. Thông tin tư
                  vấn AI cần được đối chiếu với cửa hàng.
                </p>
                <p className="fine-print">
                  Hội thoại lưu tối đa 30 ngày; lịch sử hiển thị cửa sổ gần
                  nhất. Tránh nhập thông tin nhạy cảm.
                </p>
              </div>
            )}
            {messages.map((m, i) => (
              <article
                className={`chat-message ${m.role === "USER" ? "from-user" : "from-assistant"}`}
                key={i}
              >
                <strong>{m.role === "USER" ? "Bạn" : "MotoShop"}</strong>
                <p>
                  {m.text ||
                    (busy && i === messages.length - 1
                      ? "Đang suy nghĩ…"
                      : "Chưa có nội dung trả lời.")}
                </p>
                {m.partial && <small>Phản hồi chưa hoàn tất</small>}
                {m.sources?.length && (
                  <p className="fine-print">Nguồn: {m.sources.join(" · ")}</p>
                )}
                {m.products?.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </article>
            ))}
            <ChatOrderDrafts />
            <div ref={end} />
          </div>
          {conversation && (
            <div className="chat-handoff">
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setHandoff((v) => !v)}
              >
                Chuyển quản lý hỗ trợ
              </Button>
              {handoff && (
                <form
                  className="form-stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    setBusy(true);
                    try {
                      const res = (
                        await api.post<{ ticketId: number }>("/chat/handoff", {
                          conversationId: conversation,
                          anonymousId: userId ? null : anonymousId(),
                          name: f.get("name"),
                          phone: f.get("phone"),
                          consent: f.get("consent") === "on",
                        })
                      ).data;
                      setHandoffNotice(
                        `Đã chuyển yêu cầu #${res.ticketId}. Quản lý sẽ liên hệ với bạn.`,
                      );
                      setHandoff(false);
                    } catch (err) {
                      setError(errorMessage(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label>
                    Họ tên
                    <input name="name" required maxLength={150} />
                  </label>
                  <label>
                    Điện thoại
                    <input
                      name="phone"
                      required
                      pattern="[+0-9 .()\\-]{8,20}"
                    />
                  </label>
                  <label>
                    <input name="consent" type="checkbox" required />
                    Tôi đồng ý chuyển nội dung hội thoại và thông tin liên hệ
                    cho quản lý.
                  </label>
                  <Button disabled={busy}>Gửi yêu cầu hỗ trợ</Button>
                </form>
              )}
              {handoffNotice && <p role="status">{handoffNotice}</p>}
            </div>
          )}
          {history.isError && (
            <button
              className="chat-error"
              onClick={() => void history.refetch()}
            >
              Chưa tải được lịch sử. Thử lại
            </button>
          )}
          {error && (
            <p role="alert" className="chat-error">
              {error}
            </p>
          )}
          <div role="status" className="sr-only">
            {busy ? "MotoShop đang trả lời" : "Sẵn sàng nhận câu hỏi"}
          </div>
          <form className="chat-input" onSubmit={(e) => void send(e)}>
            <label className="sr-only" htmlFor="chat-message">
              Câu hỏi tư vấn
            </label>
            <textarea
              ref={input}
              id="chat-message"
              value={text}
              maxLength={1000}
              rows={2}
              placeholder="Bạn đang tìm chiếc xe như thế nào?"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {busy ? (
              <button
                type="button"
                className="icon-button"
                aria-label="Dừng trả lời"
                onClick={() => abort.current?.abort()}
              >
                <Square />
              </button>
            ) : (
              <button
                className="icon-button"
                disabled={!text.trim()}
                aria-label="Gửi câu hỏi"
              >
                <Send />
              </button>
            )}
          </form>
        </section>
      )}
    </>
  );
}
