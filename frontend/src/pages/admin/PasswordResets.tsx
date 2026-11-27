import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
export default function PasswordResets() {
  const [link, setLink] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["password-resets"],
    queryFn: async () =>
      (
        await api.get<
          { id: string; username: string; email: string; at: string }[]
        >("/admin/password-resets")
      ).data,
  });
  return (
    <>
      <h1>Khôi phục tài khoản</h1>
      <p>
        Xác minh chủ tài khoản qua thông tin đã đăng ký trước khi cấp liên kết.
        Chỉ chuyển liên kết cho đúng chủ tài khoản qua kênh đã xác minh.
      </p>
      {error && <p role="alert">{error}</p>}
      {link && (
        <div className="card">
          <p>Liên kết dùng một lần, hết hạn sau 15 phút:</p>
          <input
            aria-label="Liên kết khôi phục"
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
          />
          <Button onClick={() => setLink("")}>Đã chuyển, ẩn liên kết</Button>
        </div>
      )}
      {q.isPending ? (
        <p>Đang tải…</p>
      ) : q.isError ? (
        <p role="alert">Chưa tải được yêu cầu.</p>
      ) : (
        <>
          {!q.data.length && <p>Không có yêu cầu đang chờ.</p>}
          {q.data.map((r) => (
            <form
              className="card form-stack"
              key={r.id}
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setBusy(true);
                setError("");
                setLink("");
                try {
                  const v = await api.post<{ path: string }>(
                    `/admin/password-resets/${r.id}/issue`,
                    { note: f.get("note") },
                  );
                  setLink(location.origin + v.data.path);
                } catch (err) {
                  setError(errorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <h2>{r.username}</h2>
              <p>
                {r.email} · {new Date(r.at).toLocaleString("vi-VN")}
              </p>
              <label>
                Cách đã xác minh chủ tài khoản
                <textarea name="note" required maxLength={1000} />
              </label>
              <Button disabled={busy}>Cấp liên kết khôi phục</Button>
            </form>
          ))}
        </>
      )}
    </>
  );
}
