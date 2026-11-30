import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";
import { money } from "../../utils/format";
export type Row = Record<string, string | number | boolean | null>;
export const states: Record<string, string> = {
  REQUESTED: "Chờ tiếp nhận",
  CONFIRMED: "Đã xác nhận",
  DONE: "Hoàn tất",
  NO_SHOW: "Khách chưa đến",
  CANCELLED: "Đã hủy",
  OPEN: "Mới",
  IN_PROGRESS: "Đang hỗ trợ",
  RESOLVED: "Đã giải quyết",
  CLOSED: "Đã đóng",
  SCHEDULED: "Đã hẹn",
  RECEIVED: "Đã nhận",
  IN_REPAIR: "Đang sửa",
  WAITING_PARTS: "Chờ linh kiện",
  READY: "Sẵn sàng trả",
  RETURNED: "Đã trả khách",
  DRAFT: "Nháp",
  OFFERED: "Đang hiệu lực",
  ACCEPTED: "Đã chấp nhận",
  WITHDRAWN: "Đã thu hồi",
  DECLINED: "Đã từ chối",
  SENT: "Đã gửi",
  UNCONFIGURED: "Chưa kết nối email",
  NONE: "Không gửi email",
  PENDING: "Chờ gửi",
  RETRY: "Đang thử lại",
  FAILED: "Gửi thất bại",
};
export function display(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  const str = String(value);
  return (
    states[str] ||
    (/^\d{4}-\d\d-\d\d[T ]/.test(str)
      ? new Date(str).toLocaleString("vi-VN")
      : str)
  );
}

export function CommercePanel() {
  const cache = useQueryClient(),
    show = useToast((s) => s.show);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["my-commerce", "quotes"],
    queryFn: async () => (await api.get<Row[]>("/me/commerce/quotes")).data,
  });
  async function act(id: number, decline = false) {
    setBusy(true);
    try {
      if (decline) {
        await api.delete(`/me/commerce/quotes/${id}`);
        show("Đã từ chối báo giá.");
      } else {
        const result = await api.post<{ draftId: string }>(
          `/me/commerce/quotes/${id}/prepare`,
        );
        await cache.invalidateQueries({ queryKey: ["chat-order-drafts"] });
        show("Đã chuẩn bị báo giá. Hãy kiểm tra và xác nhận đơn bên dưới.");
        requestAnimationFrame(() =>
          document
            .querySelector(`[data-draft-id="${result.data.draftId}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        );
      }
      await q.refetch();
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card form-stack">
      <h2>Báo giá của bạn</h2>
      {q.isPending && <p>Đang tải báo giá…</p>}
      {q.isError && (
        <Button onClick={() => void q.refetch()}>Tải lại báo giá</Button>
      )}
      {q.data?.length === 0 && <p>Bạn chưa có báo giá riêng.</p>}
      {q.data?.map((row) => (
        <div className="order-line" key={String(row.id)}>
          <strong>Báo giá #{String(row.id)}</strong>
          <p>
            {money(Number(row.unit_price))} × {String(row.quantity)} ·{" "}
            {display(row.status)}
          </p>
          <p>Hiệu lực tới {display(row.expires_at)}</p>
          <p>{String(row.note || "")}</p>
          {row.status === "OFFERED" && (
            <div className="commerce-tabs">
              <Button
                disabled={
                  busy
                }
                onClick={() => void act(Number(row.id))}
              >
                Kiểm tra và đặt theo báo giá
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => void act(Number(row.id), true)}
              >
                Từ chối báo giá
              </Button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
