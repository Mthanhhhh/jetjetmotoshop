import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
export type ManagedReview = {
  id: string;
  productId: number;
  rating: number;
  content: string;
  hidden: boolean;
  moderationReason?: string;
  images?: string[];
};
export function MyReviews() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    cache = useQueryClient();
  const q = useQuery({
    queryKey: ["my-reviews"],
    queryFn: async () => (await api.get<ManagedReview[]>("/me/reviews")).data,
  });
  return (
    <section className="card form-stack">
      <h2>Đánh giá của tôi</h2>
      {error && <p role="alert">{error}</p>}
      {q.isError && <p role="alert">Chưa tải được đánh giá.</p>}
      {q.data?.length === 0 && <p>Bạn chưa đánh giá sản phẩm.</p>}
      {q.data?.map((r) => (
        <form
          className="form-stack order-line"
          key={r.id}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              await api.put(`/me/reviews/${r.id}`, {
                rating: Number(f.get("rating")),
                content: f.get("content"),
                images: r.images || [],
              });
              await q.refetch();
              await cache.invalidateQueries({ queryKey: ["reviews"] });
              setError("Đã lưu đánh giá.");
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>
            Sản phẩm #{r.productId}
            {r.hidden ? ` · Đã ẩn: ${r.moderationReason}` : ""}
          </p>
          <label>
            Điểm
            <select name="rating" defaultValue={r.rating} disabled={r.hidden}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} sao
                </option>
              ))}
            </select>
          </label>
          <label>
            Nội dung
            <textarea
              name="content"
              required
              maxLength={2000}
              defaultValue={r.content}
              disabled={r.hidden}
            />
          </label>
          <Button disabled={busy || r.hidden}>Lưu thay đổi</Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Xóa đánh giá này?")) return;
              setBusy(true);
              try {
                await api.delete(`/me/reviews/${r.id}`);
                await q.refetch();
                await cache.invalidateQueries({ queryKey: ["reviews"] });
              } catch (err) {
                setError(errorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            Xóa đánh giá
          </Button>
        </form>
      ))}
    </section>
  );
}
