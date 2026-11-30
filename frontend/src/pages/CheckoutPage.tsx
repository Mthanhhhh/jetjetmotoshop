import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCart } from "../hooks/useCart";
import { useAuth } from "../store/auth";
import { sales, type Checkout } from "../api/sales";
import { api, errorMessage } from "../api/client";
import { Button, State } from "../components/ui";
import type { Draft } from "../features/chat/ChatOrderDrafts";
import { money } from "../utils/format";
export default function CheckoutPage() {
  const cart = useCart(),
    user = useAuth((s) => s.user),
    navigate = useNavigate(),
    cache = useQueryClient();
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void api.post("/orders/checkout-start").catch(() => {});
    }
  }, []);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [addressId, setAddressId] = useState("DEFAULT");
  const addresses = useQuery({
    queryKey: ["addresses", user?.id],
    enabled: user?.role === "ROLE_CUSTOMER",
    queryFn: async () =>
      (
        await api.get<
          {
            id: number;
            receiverName: string;
            receiverPhone: string;
            fullAddress: string;
            defaultAddress: boolean;
          }[]
        >("/me/addresses")
      ).data,
  });
  const selectedAddress = addresses.data?.find((a) =>
    addressId === "DEFAULT" ? a.defaultAddress : String(a.id) === addressId,
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [fulfillment, setFulfillment] = useState<"DELIVERY" | "PICKUP">(
    "DELIVERY",
  );
  const [attempt, setAttempt] = useState<Checkout | null>(() => {
    try {
      return JSON.parse(
        sessionStorage.getItem(`motoshop.checkout.${user?.id}`) || "null",
      );
    } catch {
      return null;
    }
  });
  const [preview, setPreview] = useState<Draft | null>(null);
  const items = cart.data?.items || [];
  async function prepare() {
    setBusy(true);
    setError("");
    try {
      const d = (await api.post<Draft>("/orders/quote")).data;
      setPreview(d);
      if (d.quote.highValue) setFulfillment("PICKUP");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function place(body: Checkout) {
    setBusy(true);
    setError("");
    try {
      const order = await sales.checkout(body);
      sessionStorage.removeItem(`motoshop.checkout.${user?.id}`);
      setAttempt(null);
      await cache.invalidateQueries({ queryKey: ["cart"] });
      navigate(`/don-hang/${order.id}`, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        sessionStorage.removeItem(`motoshop.checkout.${user?.id}`);
        setAttempt(null);
        setPreview(null);
        await cache.invalidateQueries({ queryKey: ["cart"] });
      }
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!preview) return;
    const f = new FormData(e.currentTarget);
    const body: Checkout = {
      requestId: preview!.id,
      orderType: "RETAIL",
      paymentMethod: "CASH",
      addressId: selectedAddress?.id,
      fulfillmentMethod: fulfillment,
      pickupAt:
        fulfillment === "PICKUP"
          ? new Date(String(f.get("pickupAt"))).toISOString()
          : undefined,
      customerName: String(f.get("customerName")).trim(),
      phone: String(f.get("phone")).trim(),
      address:
        fulfillment === "PICKUP"
          ? "Nhận tại cửa hàng"
          : String(f.get("address")).trim(),
      note: String(f.get("note") || ""),
    };
    sessionStorage.setItem(
      `motoshop.checkout.${user?.id}`,
      JSON.stringify(body),
    );
    setAttempt(body);
    await place(body);
  }
  return (
    <div className="container section">
      <span className="eyebrow">XÁC NHẬN LỰA CHỌN</span>
      <h1>Đặt hàng</h1>
      {attempt ? (
        <div className="notice">
          <h2>Yêu cầu đặt hàng đang chờ xác minh</h2>
          <p>
            Nếu lần gửi trước mất kết nối, gửi lại cùng yêu cầu để tránh tạo đơn
            trùng. Thông tin đơn đang chờ được giữ trong tab này.
          </p>
          <Button disabled={busy} onClick={() => void place(attempt)}>
            Gửi lại yêu cầu hiện tại
          </Button>
          <Link className="button secondary" to="/don-hang">
            Kiểm tra đơn của tôi
          </Link>
          <p>
            Chỉ bắt đầu yêu cầu khác sau khi đã xác định đơn cũ không được tạo.
          </p>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              sessionStorage.removeItem(`motoshop.checkout.${user?.id}`);
              setAttempt(null);
            }}
          >
            Đã đối chiếu, nhập yêu cầu mới
          </Button>
        </div>
      ) : cart.isPending ? (
        <p role="status">Đang kiểm tra giỏ…</p>
      ) : cart.isError ? (
        <State title="Chưa tải được giỏ" retry={() => void cart.refetch()} />
      ) : !items.length ? (
        <State title="Chưa có sản phẩm">
          <Link to="/gio-hang">Về giỏ</Link>
        </State>
      ) : items.some((i) => !i.available || i.quantity > i.stockQuantity) ? (
        <State title="Giỏ có sản phẩm không đủ hàng">
          <Link to="/gio-hang">Cập nhật giỏ hàng</Link>
        </State>
      ) : (
        <div className="shopping-layout">
          <form
            className="card form-stack"
            key={selectedAddress?.id ?? "new"}
            onSubmit={(e) => void submit(e)}
          >
            <h2>Thông tin nhận hàng</h2>
            {!!addresses.data?.length && (
              <label>
                Địa chỉ đã lưu
                <select
                  value={selectedAddress?.id ?? ""}
                  onChange={(e) => setAddressId(e.target.value)}
                >
                  <option value="">Nhập thông tin mới</option>
                  {addresses.data.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.receiverName} · {a.fullAddress}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Hình thức nhận hàng
              <select
                value={fulfillment}
                disabled={preview?.quote.highValue}
                onChange={(e) =>
                  setFulfillment(e.target.value as "DELIVERY" | "PICKUP")
                }
              >
                <option value="DELIVERY">Giao tới địa chỉ</option>
                <option value="PICKUP">Nhận tại cửa hàng</option>
              </select>
            </label>
            {fulfillment === "PICKUP" && (
              <label>
                Lịch nhận
                <input
                  name="pickupAt"
                  type="datetime-local"
                  required
                  min={new Date(now + 60000)
                    .toLocaleString("sv-SE")
                    .slice(0, 16)
                    .replace(" ", "T")}
                />
              </label>
            )}
            <label>
              Họ tên
              <input
                name="customerName"
                required
                maxLength={150}
                defaultValue={selectedAddress?.receiverName || user?.fullName}
                readOnly={!!selectedAddress}
                autoComplete="name"
              />
            </label>
            <label>
              Số điện thoại
              <input
                name="phone"
                readOnly={!!selectedAddress}
                type="tel"
                required
                pattern="[+0-9 .()\-]{8,20}"
                defaultValue={
                  selectedAddress?.receiverPhone || user?.phone || ""
                }
                autoComplete="tel"
              />
            </label>
            {fulfillment === "DELIVERY" && (
              <label>
                Địa chỉ
                <textarea
                  name="address"
                  readOnly={!!selectedAddress}
                  required
                  maxLength={500}
                  defaultValue={
                    selectedAddress?.fullAddress || user?.address || ""
                  }
                  autoComplete="street-address"
                />
              </label>
            )}
            <label>
              Ghi chú
              <textarea name="note" maxLength={1000} />
            </label>
            <p>Thanh toán tiền mặt khi nhận hàng hoặc tại cửa hàng.</p>
            <label className="checkbox-label">
              <input type="checkbox" required />
              Tôi đã kiểm tra sản phẩm và thông tin nhận hàng.
            </label>
            {preview ? (
              <>
                <p>{preview.policy}</p>
                <p>
                  Báo giá hết hạn:{" "}
                  {new Date(preview.expiresAt).toLocaleTimeString("vi-VN")}
                </p>
                <Button disabled={busy || Date.parse(preview.expiresAt) <= now}>
                  {busy ? "Đang gửi…" : "Xác nhận đặt hàng"}
                </Button>
              </>
            ) : (
              <p>Hãy xem tổng tiền cuối cùng bên cạnh trước khi xác nhận.</p>
            )}
          </form>
          <aside className="order-summary">
            <h2>Sản phẩm đã chọn</h2>
            {!preview &&
              items.map((i) => (
                <p key={`${i.productId}:${i.colorCode || ""}`}>
                  {i.name}
                  {i.colorCode ? ` · ${i.colorName || i.colorCode}` : ""} ×{" "}
                  {i.quantity}
                  <br />
                  <strong>{money(i.subtotal)}</strong>
                </p>
              ))}
            {preview &&
              preview.quote.items.map((i, n) => (
                <p key={n}>
                  {i.name} · {i.variantName || i.color || ""} × {i.quantity}
                  <br />
                  <strong>
                    {i.gift ? "Quà tặng" : money(i.unitPrice * i.quantity)}
                  </strong>
                </p>
              ))}
            <hr />
            {preview && (
              <>
                <p>Tiền hàng sau ưu đãi: {money(preview.quote.subtotal)}</p>
                <p>
                  Phí giao hàng:{" "}
                  {money(
                    fulfillment === "DELIVERY" ? preview.quote.deliveryFee : 0,
                  )}
                </p>
                <p>
                  <strong>
                    Tổng thanh toán:{" "}
                    {money(
                      preview.quote.subtotal +
                        (fulfillment === "DELIVERY"
                          ? preview.quote.deliveryFee
                          : 0),
                    )}
                  </strong>
                </p>
              </>
            )}
            <Button
              type="button"
              disabled={busy}
              onClick={() => void prepare()}
            >
              {preview ? "Cập nhật báo giá" : "Xem tổng tiền cuối cùng"}
            </Button>
          </aside>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
