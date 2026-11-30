import { AiAuditPanel } from "../../features/admin/AiAuditPanel";
import { useState } from "react";
import { create } from "zustand";
import { adminApi } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
import { Heading, Confirm } from "../../features/admin/common";
const job = create<{ busy: boolean; result: string; error: string }>(() => ({
  busy: false,
  result: "",
  error: "",
}));
export default function Reindex() {
  const { busy, result, error } = job(),
    [confirm, setConfirm] = useState(false);
  async function run(onlyMissing = false) {
    setConfirm(false);
    job.setState({ busy: true, result: "", error: "" });
    try {
      const r = await adminApi.reindex(onlyMissing);
      job.setState({
        result: `Hoàn tất: ${r.products} sản phẩm công khai và ${r.articles} bài viết đã được xử lý.`,
      });
    } catch (e) {
      job.setState({
        error: `${errorMessage(e)} Nếu mất kết nối, tác vụ có thể vẫn đang chạy ở máy chủ; kiểm tra trước khi gửi lại.`,
      });
    } finally {
      job.setState({ busy: false });
    }
  }
  return (
    <>
      <Heading title="AI và tìm kiếm" />
      <AiAuditPanel />
      <div className="card form-stack">
        <h2>Cập nhật không gian tìm kiếm</h2>
        <p>
          Đọc sản phẩm SQL, thông số và bài viết Mongo để cập nhật vector bằng
          model embedding đang cấu hình. Không đổi số chiều và không xóa/reset
          toàn bảng. Thao tác có thể dùng quota nhà cung cấp và mất vài phút.
        </p>
        <Button disabled={busy} onClick={() => setConfirm(true)}>
          {busy ? "Đang reindex…" : "Reindex dữ liệu hiện tại"}
        </Button>
        <Button disabled={busy} onClick={() => void run(true)}>
          Bổ sung mục còn thiếu
        </Button>
        <p>
          Nếu lần cập nhật trước bị gián đoạn, bổ sung các sản phẩm chưa có chỉ
          mục để tiếp tục. Khi sửa nội dung sản phẩm cũ, dùng cập nhật toàn bộ.
        </p>
        <div role="status">
          {result ||
            (busy
              ? "Bạn có thể mở mục khác, tác vụ đang chờ máy chủ hoàn tất."
              : "")}
        </div>
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
      </div>
      <Confirm
        title="Chạy Reindex VectorStore?"
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => void run()}
        busy={busy}
      >
        Toàn bộ catalog/bài viết được xử lý theo quyền ADMIN. Giữ nguyên
        model/số chiều hiện tại; không có thao tác reset database.
      </Confirm>
    </>
  );
}
