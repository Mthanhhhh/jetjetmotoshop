import { ReviewImageEditor } from "./ReviewImages";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { sales } from "../../api/sales";
import { errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
export function ReviewForm({ productId }: { productId: number }) {
  const [open, setOpen] = useState(false),
    [done, setDone] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    cache = useQueryClient();
  const [uploading, setUploading] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (uploading) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await sales.review(
        productId,
        Number(f.get("rating")),
        String(f.get("content")).trim(),
        JSON.parse(String(f.get("images") || "[]")) as string[],
      );
      setDone(true);
      await cache.invalidateQueries({ queryKey: ["reviews"] });
      await cache.invalidateQueries({ queryKey: ["product"] });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return done ? (
    <p role="status">Cảm ơn bạn đã đánh giá.</p>
  ) : !open ? (
    <Button variant="secondary" onClick={() => setOpen(true)}>
      Viết đánh giá
    </Button>
  ) : (
    <form className="form-stack" onSubmit={(e) => void submit(e)}>
      <label>
        Điểm đánh giá
        <select name="rating" defaultValue="5">
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} sao
            </option>
          ))}
        </select>
      </label>
      <label>
        Trải nghiệm của bạn
        <textarea name="content" required minLength={1} maxLength={2000} />
      </label>
      <ReviewImageEditor productId={productId} onBusyChange={setUploading} />
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <Button disabled={busy || uploading}>
        {busy ? "Đang gửi…" : "Gửi đánh giá"}
      </Button>
      <p className="fine-print">
        Mỗi khách chỉ đánh giá một lần cho sản phẩm đã mua và đơn đã hoàn thành.
      </p>
    </form>
  );
}
