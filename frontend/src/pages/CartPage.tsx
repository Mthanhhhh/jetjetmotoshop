import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../hooks/useCart";
import { useAuth } from "../store/auth";
import { Button, State, useToast } from "../components/ui";
import { money } from "../utils/format";
import { errorMessage } from "../api/client";
import {
  acknowledgeMerge,
  mergeGuestCart,
  useGuestCart,
} from "../features/cart/guest";
export default function CartPage() {
  const cart = useCart(),
    user = useAuth((s) => s.user),
    guest = useGuestCart((s) => s.items),
    show = useToast((s) => s.show);
  const [busy, setBusy] = useState(false);
  async function change(
    id: number,
    n: number,
    colorCode: string | null = null,
    variantId: number | null = null,
  ) {
    setBusy(true);
    try {
      await cart.quantity(id, n, colorCode, variantId);
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  if (user && user.role !== "ROLE_CUSTOMER")
    return <State title="Giỏ hàng dành cho khách hàng" />;
  return (
    <div className="container section">
      <span className="eyebrow">CHUẨN BỊ CHO HÀNH TRÌNH</span>
      <h1>Giỏ hàng của bạn</h1>
      {user && guest.length > 0 && (
        <aside className="notice">
          <p>
            Giỏ trên thiết bị còn {guest.length} sản phẩm. Nếu lần gộp trước mất
            kết nối, hãy kiểm tra số lượng bên dưới trước khi gộp lại.
          </p>
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              acknowledgeMerge();
              void mergeGuestCart()
                .then(() => cart.refresh())
                .catch((e) =>
                  show(e instanceof Error ? e.message : errorMessage(e)),
                )
                .finally(() => setBusy(false));
            }}
          >
            Đã đối chiếu, gộp giỏ thiết bị
          </Button>
        </aside>
      )}
      {cart.isPending ? (
        <p role="status">Đang tải giỏ…</p>
      ) : cart.isError ? (
        <State title="Chưa tải được giỏ" retry={() => void cart.refetch()} />
      ) : !cart.data?.items.length ? (
        <State title="Giỏ hàng đang trống">
          <Link to="/xe-may">Khám phá xe máy và phụ kiện</Link>
        </State>
      ) : (
        <div className="shopping-layout">
          <div>
            {cart.data.items.map((i) => (
              <article
                className="cart-row"
                key={`${i.productId}:${i.variantId || ""}:${i.colorCode || ""}`}
              >
                <div>
                  <Link to={`/san-pham/${i.productId}`}>
                    <strong>{i.name}</strong>
                  </Link>
                  {(i.colorCode || i.colorName) && (
                    <p>Màu: {i.colorName || i.colorCode}</p>
                  )}
                  {i.size && <p>Kích cỡ: {i.size}</p>}
                  <p>
                    {money(i.price)} ·{" "}
                    {i.type === "MOTORBIKE" ? "Xe máy" : "Phụ kiện"}
                  </p>
                  {(!i.available || i.quantity > i.stockQuantity) && (
                    <p className="field-error">
                      Không đủ hàng. Vui lòng sửa số lượng hoặc xóa sản phẩm.
                    </p>
                  )}
                </div>
                <label>
                  Số lượng
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={i.quantity}
                    disabled={busy}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isInteger(n) && n > 0 && n <= 99)
                        void change(i.productId, n, i.colorCode, i.variantId);
                    }}
                  />
                </label>
                <strong>{money(i.subtotal)}</strong>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void change(i.productId, 0, i.colorCode, i.variantId)
                  }
                >
                  Xóa
                </Button>
              </article>
            ))}
          </div>
          <aside className="order-summary">
            <h2>Tạm tính</h2>
            <strong>{money(cart.data.totalAmount)}</strong>
            <p>Giá, ưu đãi và tồn kho được kiểm tra lại khi đặt hàng.</p>
            {user ? (
              <Link className="button primary" to="/thanh-toan">
                Tiến hành đặt hàng
              </Link>
            ) : (
              <Link
                className="button primary"
                to="/dang-nhap"
                state={{ from: "/gio-hang" }}
              >
                Đăng nhập để đặt hàng
              </Link>
            )}
            <Link className="text-link" to="/phu-kien">
              Tiếp tục khám phá
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
