import { flushTracking } from "../features/tracking/tracker";
import { mergeGuestCart } from "../features/cart/guest";
import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, ShieldCheck, Bike } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { sessionApi, errorMessage } from "../api/client";
import type { TokenResponse } from "../api/types";
import { useAuth } from "../store/auth";
import { anonymousId } from "../features/tracking/identity";
import { Button, useToast } from "../components/ui";
import { useTitle } from "../hooks/useTitle";
const loginSchema = z.object({
  username: z.string().min(1, "Nhập tên đăng nhập").max(50, "Tối đa 50 ký tự"),
  password: z.string().min(1, "Nhập mật khẩu").max(72, "Tối đa 72 ký tự"),
});
const registerSchema = z
  .object({
    username: z
      .string()
      .regex(/^[A-Za-z0-9_]{3,50}$/, "Tên gồm 3–50 chữ cái, số hoặc gạch dưới"),
    fullName: z
      .string()
      .trim()
      .min(1, "Nhập họ tên")
      .max(150, "Họ tên tối đa 150 ký tự"),
    email: z
      .email("Email chưa đúng định dạng")
      .max(254, "Email tối đa 254 ký tự"),
    password: z
      .string()
      .min(8, "Mật khẩu từ 8 đến 72 ký tự")
      .max(72, "Mật khẩu tối đa 72 ký tự"),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu xác nhận chưa khớp",
  });
export default function AuthPage({ register = false }: { register?: boolean }) {
  useTitle(register ? "Đăng ký" : "Đăng nhập");
  return (
    <section className="auth-layout container">
      <div className="auth-story">
        <span className="eyebrow light">MOTOSHOP / ĐỒNG HÀNH CÙNG BẠN</span>
        <h1>
          HÀNH TRÌNH
          <br />
          CỦA BẠN.
          <br />
          <em>LỰA CHỌN CỦA BẠN.</em>
        </h1>
        <p>
          Khám phá những chiếc xe và phụ kiện phù hợp. Lưu hành trình mua sắm
          trong tài khoản của bạn.
        </p>
        <Bike size={130} strokeWidth={1} />
        <span>
          <ShieldCheck size={18} /> Thông tin tài khoản được bảo vệ
        </span>
      </div>
      <div className="auth-panel">
        <Link className="eyebrow" to="/">
          MOTO / SHOP
        </Link>
        <h2>{register ? "Bắt đầu hành trình" : "Chào mừng bạn trở lại"}</h2>
        <p>
          {register
            ? "Tạo tài khoản khách hàng để đồng hành cùng MotoShop."
            : "Đăng nhập để trải nghiệm gợi ý dành cho bạn."}
        </p>
        {register ? <RegisterForm /> : <LoginForm />}
        <div className="auth-switch">
          {register ? "Đã có tài khoản?" : "Bạn chưa có tài khoản?"}{" "}
          <Link to={register ? "/dang-nhap" : "/dang-ky"}>
            {register ? "Đăng nhập" : "Đăng ký ngay"}
          </Link>
        </div>
      </div>
    </section>
  );
}
function Password({
  id,
  label,
  registration,
  error,
}: {
  id: string;
  label: string;
  registration: ReturnType<ReturnType<typeof useForm>["register"]>;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={
            id === "login-password" ? "current-password" : "new-password"
          }
          {...registration}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button
          type="button"
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
function LoginForm() {
  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const cache = useQueryClient();
  async function submit(values: z.infer<typeof loginSchema>) {
    setError("");
    try {
      await flushTracking();
      const { data } = await sessionApi.post<TokenResponse>("/auth/login", {
        ...values,
        anonymousId: anonymousId(),
      });
      useAuth.getState().setSession(data);
      cache.clear();
      if (data.user.role === "ROLE_CUSTOMER") {
        try {
          await mergeGuestCart();
        } catch {
          useToast
            .getState()
            .show(
              "Đã đăng nhập. Giỏ trên thiết bị được giữ lại; hãy đối chiếu giỏ trước khi gộp lại.",
            );
        }
      }
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from?.startsWith("/") && !from.startsWith("//") ? from : "/", {
        replace: true,
      });
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate>
      <div className="form-field">
        <label htmlFor="username">Tên đăng nhập</label>
        <input
          id="username"
          autoComplete="username"
          {...form.register("username")}
          aria-invalid={!!form.formState.errors.username}
          aria-describedby={
            form.formState.errors.username ? "username-error" : undefined
          }
        />
        {form.formState.errors.username && (
          <p id="username-error" className="field-error">
            {form.formState.errors.username.message}
          </p>
        )}
      </div>
      <Password
        id="login-password"
        label="Mật khẩu"
        registration={form.register("password")}
        error={form.formState.errors.password?.message}
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Link to="/khoi-phuc-mat-khau">Quên mật khẩu?</Link>
      <Button className="full-width" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Đang đăng nhập…" : "Đăng nhập"}
      </Button>
      <p className="fine-print">
        Phiên được khôi phục an toàn bằng cookie HttpOnly. Mật khẩu không được
        lưu trong trình duyệt.
      </p>
    </form>
  );
}
function RegisterForm() {
  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
  });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const show = useToast((s) => s.show);
  async function submit(values: z.infer<typeof registerSchema>) {
    setError("");
    try {
      const { confirmPassword: _, ...body } = values;
      void _;
      await sessionApi.post("/auth/register", body);
      show("Tạo tài khoản thành công. Bạn có thể đăng nhập.");
      navigate("/dang-nhap");
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate>
      {(
        [
          ["fullName", "Họ và tên", "name"],
          ["username", "Tên đăng nhập", "username"],
          ["email", "Email", "email"],
        ] as const
      ).map(([key, label, auto]) => (
        <div className="form-field" key={key}>
          <label htmlFor={key}>{label}</label>
          <input
            id={key}
            type={key === "email" ? "email" : "text"}
            autoComplete={auto}
            {...form.register(key)}
            aria-invalid={!!form.formState.errors[key]}
            aria-describedby={
              form.formState.errors[key] ? `${key}-error` : undefined
            }
          />
          {form.formState.errors[key] && (
            <p className="field-error" id={`${key}-error`}>
              {form.formState.errors[key]?.message}
            </p>
          )}
        </div>
      ))}
      <Password
        id="register-password"
        label="Mật khẩu"
        registration={form.register("password")}
        error={form.formState.errors.password?.message}
      />
      <Password
        id="confirm-password"
        label="Xác nhận mật khẩu"
        registration={form.register("confirmPassword")}
        error={form.formState.errors.confirmPassword?.message}
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Button className="full-width" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Đang tạo tài khoản…" : "Tạo tài khoản"}
      </Button>
    </form>
  );
}
