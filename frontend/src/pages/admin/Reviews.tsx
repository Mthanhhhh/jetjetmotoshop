import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button, Pagination } from "../../components/ui";
import type { ManagedReview } from "../../features/account/MyReviews";
export default function Reviews() {
  const [page, setPage] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["moderation", page],
    queryFn: async () =>
      (
        await api.get<{ content: ManagedReview[]; totalPages: number }>(
          `/admin/reviews?page=${page}`,
        )
      ).data,
  });
  return (
    <>
      <h1>Quản lý đánh giá</h1>
      <p>Giữ nguyên nội dung khách viết. Chỉ ẩn hoặc khôi phục kèm lý do.</p>
      {error && <p role="alert">{error}</p>}
      {q.isError && <p role="alert">Chưa tải được đánh giá.</p>}
      {q.isPending && <p>Đang tải…</p>}
      {q.data?.content.length === 0 && <p>Chưa có đánh giá.</p>}
      {q.data?.content.map((r) => (
        <form
          className="card form-stack"
          key={r.id}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              await api.patch(`/admin/reviews/${r.id}`, {
                hidden: !r.hidden,
                reason: f.get("reason"),
              });
              await q.refetch();
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>
            Sản phẩm #{r.productId} · {r.rating} sao
          </h2>
          <p>{r.content}</p>
          <p>{r.hidden ? `Đã ẩn · ${r.moderationReason}` : "Đang hiển thị"}</p>
          <label>
            Lý do
            <textarea name="reason" required maxLength={1000} />
          </label>
          <Button disabled={busy}>
            {r.hidden ? "Khôi phục hiển thị" : "Ẩn đánh giá"}
          </Button>
        </form>
      ))}
      {q.data && (
        <Pagination page={page} pages={q.data.totalPages} onChange={setPage} />
      )}
    </>
  );
}
