import { HistoryPanel } from "../features/account/HistoryPanel";
import { AfterSales } from "../features/orders/AfterSales";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { sales } from "../api/sales";
import { errorMessage } from "../api/client";
import { Button, Pagination, State, Modal, useToast } from "../components/ui";
import { money, date } from "../utils/format";
import { ReviewForm } from "../features/reviews/ReviewForm";
const labels: Record<string, string> = {
  NEW: "Chờ xử lý",
  DELIVERY_FAILED: "Giao thất bại",
  NO_SHOW: "Khách không đến nhận",
  RETURN_INSPECTION: "Đang kiểm tra hàng hoàn",
  CONFIRMED: "Đã xác nhận",
  READY_FOR_PICKUP: "Sẵn sàng nhận tại cửa hàng",
  PAID: "Đã thanh toán",
  SHIPPING: "Đang giao",
  DONE: "Hoàn thành",
  CANCELLED: "Đã hủy",
};
export default function OrdersPage() {
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["orders", page],
    queryFn: () => sales.orders(page),
  });
  return (
    <div className="container section">
      <span className="eyebrow">HÀNH TRÌNH MUA SẮM</span>
      <h1>Đơn hàng của tôi</h1>
      {q.isPending ? (
        <p role="status">Đang tải đơn…</p>
      ) : q.isError ? (
        <State title="Chưa tải được đơn" retry={() => void q.refetch()} />
      ) : !q.data.content.length ? (
        <State title="Bạn chưa có đơn hàng">
          <Link to="/xe-may">Khám phá sản phẩm</Link>
        </State>
      ) : (
        <>
          <div className="orders-list">
            {q.data.content.map((o) => (
              <Link
                className="card order-row"
                to={`/don-hang/${o.id}`}
                key={o.id}
              >
                <strong>Đơn #{o.id}</strong>
                <span>{date(o.createdAt)}</span>
                <span>{labels[o.status] || o.status}</span>
                <span>
                  {money(o.totalAmount)}
                  {o.orderType === "DEPOSIT" && (
                    <small>Cọc {money(o.depositAmount)}</small>
                  )}
                </span>
                <span>Xem chi tiết</span>
              </Link>
            ))}
          </div>
          <Pagination
            page={page}
            pages={q.data.totalPages}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
export function OrderPage() {
  const { id = "" } = useParams();
  const q = useQuery({
      queryKey: ["order", id],
      queryFn: () => sales.order(id),
      retry: false,
    }),
    cache = useQueryClient(),
    show = useToast((s) => s.show);
  const [busy, setBusy] = useState(false),
    [cancel, setCancel] = useState(false);
  const o = q.data;
  async function act(kind: "cancel") {
    if (!o) return;
    setBusy(true);
    try {
      cache.setQueryData(["order", id], await sales[kind](o.id));
      await cache.invalidateQueries({ queryKey: ["orders"] });
      setCancel(false);
      show("Đã hủy đơn.");
    } catch (e) {
      show(errorMessage(e));
      void q.refetch();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container section">
      <Link className="text-link" to="/don-hang">
        Đơn hàng của tôi
      </Link>
      <h1>Chi tiết đơn {o ? `#${o.id}` : ""}</h1>
      {o && (
        <Link className="button secondary" to={`/chung-tu/${o.id}`}>
          Xem / in chứng từ
        </Link>
      )}
      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : q.isError || !o ? (
        <State title="Không đọc được đơn hàng" retry={() => void q.refetch()} />
      ) : (
        <div className="shopping-layout">
          <div>
            <HistoryPanel
              title="Lịch sử đơn hàng"
              path={`/orders/${o.id}/history`}
            />
            <HistoryPanel
              title="Ưu đãi đã áp dụng"
              path={`/orders/${o.id}/applied-promotions`}
            />
            <HistoryPanel
              title="Thu và hoàn tiền mặt"
              path={`/orders/${o.id}/cash-ledger`}
            />
            <div className="card order-details">
              <h2>{labels[o.status] || o.status}</h2>
              {o.status === "NEW" && o.reservedUntil && (
                <p>
                  Giữ hàng đến {date(o.reservedUntil)}. Đơn chưa được quản lý
                  xác nhận và chưa thu tiền sẽ tự hủy sau hạn này.
                </p>
              )}
              <p>
                {date(o.createdAt)} ·{" "}
                {o.orderType === "DEPOSIT" ? "Đơn cọc cũ" : "Đơn bán hàng"}
              </p>
              {o.items.map((i) => (
                <section
                  className="order-line"
                  key={
                    i.id ??
                    `${i.productId}:${i.variantId ?? ""}:${i.colorCode || ""}`
                  }
                >
                  <Link to={`/san-pham/${i.productId}`}>
                    <strong>
                      {i.productNameSnapshot}
                      {i.colorCode
                        ? ` · Màu: ${i.colorName || i.colorCode}`
                        : ""}
                    </strong>
                  </Link>
                  {i.variantName && <p>Phiên bản: {i.variantName}</p>}
                  {i.size && <p>Kích cỡ: {i.size}</p>}
                  <p>
                    {money(i.unitPrice)} × {i.quantity} = {money(i.subtotal)}
                  </p>
                  {o.status === "DONE" && (
                    <div className="form-stack">
                      <ReviewForm productId={i.productId} />
                      {i.id && !i.gift && (
                        <AfterSales
                          orderId={o.id}
                          itemId={i.id}
                          quantity={i.quantity}
                        />
                      )}
                    </div>
                  )}
                </section>
              ))}
            </div>
            <div className="card order-details">
              <h2>Thông tin nhận hàng</h2>
              <p>
                {o.customerName}
                <br />
                {o.phone}
                <br />
                {o.address}
              </p>
              {o.note && <p>{o.note}</p>}
            </div>
          </div>
          <aside className="order-summary">
            <h2>Giá trị đơn</h2>
            <strong>{money(o.totalAmount)}</strong>
            {o.orderType === "DEPOSIT" && (
              <>
                <p>
                  Tiền cọc: <strong>{money(o.depositAmount)}</strong>
                </p>
                <p>
                  Còn lại khi nhận xe: {money(o.totalAmount - o.depositAmount)}
                </p>
                <p>
                  Trạng thái đã thanh toán chỉ xác nhận tiền cọc, chưa phải trả
                  đủ giá xe.
                </p>
              </>
            )}
            <p>
              {o.paymentMethod === "COD"
                ? "Thanh toán khi nhận hàng"
                : "Chuyển khoản mô phỏng · không chuyển tiền thật"}
            </p>
            {o.status === "NEW" && (
              <div className="form-stack">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setCancel(true)}
                >
                  Hủy đơn
                </Button>
              </div>
            )}
          </aside>
        </div>
      )}
      <Modal
        title="Hủy đơn hàng?"
        open={cancel}
        onClose={() => setCancel(false)}
      >
        <p>
          Bạn chỉ có thể hủy đơn khi đang chờ xử lý. Cửa hàng sẽ hoàn lại tồn
          kho.
        </p>
        <Button disabled={busy} onClick={() => void act("cancel")}>
          Xác nhận hủy đơn
        </Button>
      </Modal>
    </div>
  );
}
