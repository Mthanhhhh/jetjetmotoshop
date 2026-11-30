import { CommercePanel } from "../features/account/CommercePanel";
import { ChangePassword } from "../features/account/AccountSecurity";
import { CustomerServices } from "../features/account/CustomerServices";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { sales } from "../api/sales";
import { useAuth } from "../store/auth";
import { Button, State, useToast } from "../components/ui";
import { errorMessage } from "../api/client";
export default function ProfilePage() {
  const q = useQuery({ queryKey: ["me"], queryFn: sales.me }),
    show = useToast((s) => s.show),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const user = await sales.profile({
        fullName: String(f.get("fullName")).trim(),
        phone: String(f.get("phone")).trim(),
        address: String(f.get("address")).trim(),
      });
      useAuth.setState({ user });
      await q.refetch();
      show("Đã lưu hồ sơ.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container section narrow">
      <span className="eyebrow">THÔNG TIN CỦA BẠN</span>
      <h1>Hồ sơ</h1>
      {q.isPending ? (
        <p role="status">Đang tải hồ sơ…</p>
      ) : q.isError ? (
        <State title="Chưa tải được hồ sơ" retry={() => void q.refetch()} />
      ) : (
        <form
          className="card form-stack"
          key={q.data.id}
          onSubmit={(e) => void save(e)}
        >
          <p>
            {q.data.username} · {q.data.email}
          </p>
          <label>
            Họ tên
            <input
              name="fullName"
              defaultValue={q.data.fullName}
              required
              maxLength={150}
              autoComplete="name"
            />
          </label>
          <label>
            Số điện thoại
            <input
              name="phone"
              defaultValue={q.data.phone || ""}
              maxLength={20}
              pattern="[+0-9 .()\-]{8,20}"
              autoComplete="tel"
            />
          </label>
          <label>
            Địa chỉ
            <textarea
              name="address"
              defaultValue={q.data.address || ""}
              maxLength={500}
              autoComplete="street-address"
            />
          </label>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
          <Button disabled={busy}>{busy ? "Đang lưu…" : "Lưu hồ sơ"}</Button>
        </form>
      )}
      <ChangePassword />
      <CommercePanel />
      <CustomerServices />
    </div>
  );
}
