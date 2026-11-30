import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
import { loadMediaUrls } from "../../features/catalog/mediaUrls";
type Status = {
  configured: boolean;
  cloudName: string;
  folder: string;
  files: number;
  bytes: number;
  largestFileBytes: number;
  mapped: number;
  running: boolean;
  progress: {
    status: string;
    total: number;
    uploaded: number;
    reused: number;
    failed: number;
    errors: string[];
  };
};
export default function CloudinaryMedia() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["cloudinary-status"],
    queryFn: async () =>
      (await api.get<Status>("/admin/media/cloudinary")).data,
    refetchInterval: (query) => (query.state.data?.running ? 2000 : false),
  });
  const s = q.data;
  useEffect(() => {
    if (["DONE", "PARTIAL", "STOPPED"].includes(s?.progress.status || ""))
      void loadMediaUrls().catch(() => {});
  }, [s?.progress.status, s?.mapped]);
  return (
    <section className="form-stack">
      <h1>Ảnh / Cloudinary</h1>
      <p>
        Quản lý nơi lưu ảnh xe, phụ kiện, ảnh theo màu, ảnh đánh giá và banner.
        Tải bộ ảnh hiện tại lên Cloudinary rồi cập nhật đường dẫn trong hai
        database.
      </p>
      {q.isPending && <p>Đang kiểm tra bộ ảnh…</p>}
      {q.isError && <p role="alert">{errorMessage(q.error)}</p>}
      {s && (
        <>
          <section className="card form-stack">
            <h2>
              {s.configured
                ? `Đã có cấu hình: ${s.cloudName}`
                : "Chưa kết nối Cloudinary"}
            </h2>
            {!s.configured && (
              <p>
                Điền Cloud name, API key và API secret trong file .env của
                backend, sau đó khởi động lại ứng dụng. API secret chỉ nằm ở
                backend.
              </p>
            )}
            <dl className="commerce-totals">
              <div>
                <dt>Ảnh cần chuyển</dt>
                <dd>{s.files.toLocaleString("vi-VN")}</dd>
              </div>
              <div>
                <dt>Dung lượng bộ ảnh</dt>
                <dd>{(s.bytes / 1048576).toFixed(1)} MB</dd>
              </div>
              <div>
                <dt>Ảnh lớn nhất</dt>
                <dd>{(s.largestFileBytes / 1048576).toFixed(1)} MB</dd>
              </div>
              <div>
                <dt>Đã có đường dẫn Cloudinary</dt>
                <dd>{s.mapped.toLocaleString("vi-VN")}</dd>
              </div>
            </dl>
            <p>
              Ảnh đã chuyển được ghi nhận để lần sau tiếp tục. Bản gốc được giữ
              để khôi phục. Cloudinary kiểm tra giới hạn file và dung lượng theo
              tài khoản của bạn.
            </p>
            <Button
              disabled={!s.configured || s.running || busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await api.post("/admin/media/cloudinary/migrate");
                  await q.refetch();
                  await loadMediaUrls();
                } catch (err) {
                  setError(errorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {s.running
                ? "Đang chuyển ảnh…"
                : s.mapped
                  ? "Tiếp tục / đồng bộ lại đường dẫn"
                  : "Chuyển bộ ảnh hiện tại lên Cloudinary"}
            </Button>
            {s.running && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await api.post("/admin/media/cloudinary/stop");
                    await q.refetch();
                  } catch (err) {
                    setError(errorMessage(err));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Dừng sau các ảnh đang tải
              </Button>
            )}
            <Button
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                await q.refetch();
                await loadMediaUrls();
              }}
            >
              Cập nhật trạng thái và ảnh hiển thị
            </Button>
          </section>
          <section className="card form-stack" aria-live="polite">
            <h2>Tiến trình</h2>
            <p>
              {(
                {
                  IDLE: "Chưa bắt đầu",
                  RUNNING: "Đang xử lý",
                  DONE: "Đã hoàn tất",
                  PARTIAL: "Còn ảnh chưa chuyển được",
                  ERROR: "Cần chạy tiếp để đồng bộ",
                  STOPPED: "Đã dừng trước khi hoàn tất",
                } as Record<string, string>
              )[s.progress.status] || s.progress.status}
            </p>
            <p>
              Mới tải: {s.progress.uploaded} · Dùng lại: {s.progress.reused} ·
              Lỗi: {s.progress.failed}
            </p>
            {s.progress.errors.map((e, n) => (
              <p role="alert" key={n}>
                {e}
              </p>
            ))}
          </section>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
