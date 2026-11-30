import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
import { useAuth } from "../../store/auth";

export function ChangePassword() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  return (
    <section className="card form-stack">
      <h2>Đổi mật khẩu</h2>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (data.get("new") !== data.get("confirm")) {
            setMessage("Mật khẩu xác nhận chưa khớp");
            return;
          }
          setBusy(true);
          setMessage("");
          try {
            await api.post("/me/password", {
              oldPassword: data.get("old"),
              newPassword: data.get("new"),
            });
            useAuth.getState().clear();
            window.dispatchEvent(new Event("motoshop:logout"));
            navigate("/dang-nhap", { replace: true });
          } catch (err) {
            setMessage(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Mật khẩu hiện tại
          <input
            name="old"
            type="password"
            required
            maxLength={72}
            autoComplete="current-password"
          />
        </label>
        <label>
          Mật khẩu mới
          <input
            name="new"
            type="password"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
          />
        </label>
        <label>
          Nhập lại mật khẩu mới
          <input
            name="confirm"
            type="password"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
          />
        </label>
        <p>Đổi mật khẩu sẽ đăng xuất các phiên đang sử dụng.</p>
        {message && <p role="alert">{message}</p>}
        <Button disabled={busy}>Lưu mật khẩu và đăng xuất</Button>
      </form>
    </section>
  );
}
