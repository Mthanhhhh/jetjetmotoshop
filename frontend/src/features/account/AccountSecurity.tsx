import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { api, sessionApi, errorMessage } from "../../api/client";
import { useAuth } from "../../store/auth";
import { Button } from "../../components/ui";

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

export function PasswordRecovery() {
  const [params] = useSearchParams(),
    token = params.get("token");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  return (
    <div className="container section narrow">
      <h1>Khôi phục mật khẩu</h1>
      <p>
        {token
          ? "Liên kết chỉ dùng một lần và có hiệu lực 15 phút."
          : "Nhập email tài khoản, sau đó liên hệ cửa hàng để xác minh chủ tài khoản và nhận liên kết đặt lại mật khẩu."}
      </p>
      {!done && (
        <form
          className="card form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            if (token && data.get("password") !== data.get("confirm")) {
              setMessage("Mật khẩu xác nhận chưa khớp");
              return;
            }
            setBusy(true);
            setMessage("");
            try {
              if (token) {
                await sessionApi.post("/auth/password/reset", {
                  token,
                  password: data.get("password"),
                });
                setMessage("Đã đổi mật khẩu. Bạn có thể đăng nhập lại.");
              } else {
                const r = await sessionApi.post<{ message: string }>(
                  "/auth/password/request",
                  { email: data.get("email") },
                );
                setMessage(r.data.message);
              }
              setDone(true);
            } catch (err) {
              setMessage(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          {token ? (
            <>
              <label>
                Mật khẩu mới
                <input
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                />
              </label>
              <label>
                Nhập lại mật khẩu
                <input
                  name="confirm"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                />
              </label>
            </>
          ) : (
            <label>
              Email tài khoản
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
              />
            </label>
          )}
          <Button disabled={busy}>
            {token ? "Đặt lại mật khẩu" : "Gửi yêu cầu khôi phục"}
          </Button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      <Link to="/dang-nhap">Về đăng nhập</Link>
    </div>
  );
}
