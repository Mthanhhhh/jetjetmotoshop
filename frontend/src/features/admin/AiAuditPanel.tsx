import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { Button } from "../../components/ui";
import { display, type Row } from "../account/CommercePanel";
type Audit = {
  id: string;
  conversationId: string;
  outcome: string;
  tools: string[];
  sources?: string[];
  latencyMs: number;
  ts: string;
  drafts: Row[];
  tickets: Row[];
};
export function AiAuditPanel() {
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["ai-audit", page],
    queryFn: async () =>
      (await api.get<Audit[]>(`/admin/ai/audit?page=${page}`)).data,
  });
  return (
    <section className="form-stack">
      <h2>Theo dõi tư vấn AI</h2>
      <p>
        Đối chiếu công cụ đã dùng, nguồn tham khảo, báo giá, đơn được xác nhận
        và yêu cầu chuyển quản lý. Nội dung hội thoại chỉ chuyển vào phiếu hỗ
        trợ khi khách đồng ý.
      </p>
      {q.isPending && <p>Đang tải…</p>}
      {q.isError && (
        <Button onClick={() => void q.refetch()}>Tải lại nhật ký AI</Button>
      )}
      {q.data?.length === 0 && <p>Chưa có lượt tư vấn trong trang này.</p>}
      {q.data?.map((a) => (
        <article key={a.id} className="card form-stack">
          <h3>
            {a.outcome === "success"
              ? "Đã tư vấn"
              : a.outcome === "fallback"
                ? "Đã dùng tư vấn dự phòng"
                : a.outcome === "error"
                  ? "Lượt tư vấn gặp lỗi"
                  : "Đã dừng"}
          </h3>
          <p>
            {display(a.ts)} · {(a.latencyMs / 1000).toFixed(1)} giây
          </p>
          <p>Công cụ: {a.tools.join(", ") || "Không gọi công cụ"}</p>
          {a.sources?.length ? <p>Nguồn: {a.sources.join(" · ")}</p> : null}
          <small>Hội thoại: {a.conversationId}</small>
          {a.drafts.map((d) => (
            <p key={String(d.id)}>
              Báo giá {String(d.id).slice(0, 8)} ·{" "}
              {d.confirmed_order_id ? (
                <Link to={`/admin/orders/${d.confirmed_order_id}`}>
                  Đơn #{String(d.confirmed_order_id)}
                </Link>
              ) : d.cancelled_at ? (
                "Đã hủy"
              ) : (
                `Hết hạn ${display(d.expires_at)}`
              )}
            </p>
          ))}
          {a.tickets.map((t) => (
            <p key={String(t.id)}>
              <Link to="/admin/commerce?tab=tickets">
                Yêu cầu hỗ trợ #{String(t.id)}
              </Link>{" "}
              · {display(t.status)}
            </p>
          ))}
        </article>
      ))}
      <div className="commerce-tabs">
        <Button
          disabled={page === 0}
          variant="ghost"
          onClick={() => setPage((v) => v - 1)}
        >
          Trang trước
        </Button>
        <Button
          disabled={(q.data?.length || 0) < 30}
          variant="ghost"
          onClick={() => setPage((v) => v + 1)}
        >
          Trang sau
        </Button>
      </div>
    </section>
  );
}
