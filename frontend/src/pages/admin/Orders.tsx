import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { Pagination, State, useToast } from "../../components/ui";
import {
  Badge,
  Confirm,
  Heading,
  statusLabel,
} from "../../features/admin/common";
import { CashLedger } from "../../features/admin/CashLedger";
import { FulfillmentWorkflow } from "../../features/admin/LifecyclePanels";
import { VehicleAssignment } from "../../features/admin/VehicleAssignment";
import { orderTransitions } from "../../features/admin/orderTransitions";
import { date, money } from "../../utils/format";
export default function Orders() {
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["admin-orders", page],
    queryFn: () => adminApi.orders(page),
  });
  return (
    <>
      <Heading title="Đơn hàng" />
      {q.isPending ? (
        <p role="status">Đang tải đơn…</p>
      ) : q.isError ? (
        <State title="Chưa tải được đơn" retry={() => void q.refetch()} />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mã / Ngày</th>
                  <th>Loại / Thanh toán</th>
                  <th>Giá trị</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {q.data.content.map((o) => (
                  <tr key={o.id}>
                    <td>
                      #{o.id}
                      <small>{date(o.createdAt)}</small>
                    </td>
                    <td>
                      {o.orderType === "DEPOSIT"
                        ? "Đơn cọc cũ"
                        : "Đơn bán hàng"}
                      <small>Tiền mặt</small>
                    </td>
                    <td>
                      {money(o.totalAmount)}
                      {o.orderType === "DEPOSIT" && (
                        <small>Cọc: {money(o.depositAmount)}</small>
                      )}
                    </td>
                    <td>
                      <Badge status={o.status} />
                    </td>
                    <td>
                      <Link to={`/admin/orders/${o.id}`}>Xử lý đơn</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!q.data.content.length && <State title="Chưa có đơn hàng" />}
          <Pagination
            page={page}
            pages={q.data.totalPages}
            onChange={setPage}
          />
        </>
      )}
    </>
  );
}
export function AdminOrderDetail() {
  const { id = "" } = useParams(),
    cache = useQueryClient(),
    show = useToast((s) => s.show);
  const q = useQuery({
    queryKey: ["admin-order", id],
    queryFn: () => adminApi.order(id),
  });
  const [target, setTarget] = useState(""),
    [busy, setBusy] = useState(false);
  async function change() {
    if (!q.data) return;
    setBusy(true);
    try {
      cache.setQueryData(
        ["admin-order", id],
        await adminApi.orderStatus(q.data.id, target),
      );
      await cache.invalidateQueries({ queryKey: ["admin-orders"] });
      await cache.invalidateQueries({ queryKey: ["admin-sales"] });
      setTarget("");
      show("Đã cập nhật trạng thái đơn.");
    } catch (e) {
      show(errorMessage(e));
      void q.refetch();
    } finally {
      setBusy(false);
    }
  }
  const o = q.data;
  return (
    <>
      <Heading title={`Đơn hàng ${o ? `#${o.id}` : ""}`}>
        <Link to="/admin/orders">Danh sách đơn</Link>
      </Heading>

      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : q.isError || !o ? (
        <State title="Chưa đọc được đơn" retry={() => void q.refetch()} />
      ) : (
        <div className="shopping-layout">
          <div className="card form-stack">
            <Badge status={o.status} />
            <h2>{o.customerName}</h2>
            <p>
              {o.phone}
              <br />
              {o.address}
            </p>
            <p>{o.note}</p>
            {o.items.map((i) => (
              <div
                className="order-line"
                key={
                  i.id ??
                  `${i.productId}:${i.variantId ?? ""}:${i.colorCode || ""}`
                }
              >
                <strong>
                  {i.productNameSnapshot}
                  {i.variantName ? ` · ${i.variantName}` : ""}
                  {i.colorCode ? ` · Màu: ${i.colorName || i.colorCode}` : ""}
                </strong>
                <p>
                  {money(i.unitPrice)} × {i.quantity} = {money(i.subtotal)}
                </p>
                {i.productType === "MOTORBIKE" &&
                  i.id &&
                  i.variantId &&
                  !["DONE", "CANCELLED"].includes(o.status) && (
                    <VehicleAssignment itemId={i.id} variantId={i.variantId} />
                  )}
              </div>
            ))}
          </div>
          <aside className="order-summary">
            <h2>{money(o.totalAmount)}</h2>
            <CashLedger
              orderId={o.id}
              total={o.totalAmount}
              cancelled={o.status === "CANCELLED"}
            />
            {o.orderType === "DEPOSIT" && (
              <p>Cọc: {money(o.depositAmount)}. PAID chỉ xác nhận cọc.</p>
            )}
            <p>Thanh toán tiền mặt</p>
            {o.paymentReview && (
              <p role="alert">
                Đơn đã giao còn thiếu tiền sau điều chỉnh. Cần đối chiếu số tiền
                đã nhận.
              </p>
            )}
            <FulfillmentWorkflow order={o} />
            <Link className="button secondary" to={`/chung-tu/${o.id}`}>
              Xem / in chứng từ bán hàng
            </Link>
            {orderTransitions(o).length > 0 ? (
              <label>
                Chuyển trạng thái
                <select
                  aria-label="Chuyển trạng thái đơn"
                  value=""
                  onChange={(e) => setTarget(e.target.value)}
                  disabled={busy}
                >
                  <option value="">Chọn trạng thái tiếp theo</option>
                  {orderTransitions(o).map((s) => (
                    <option key={s} value={s}>
                      {statusLabel[s]}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>
                {["DONE", "CANCELLED"].includes(o.status)
                  ? "Đơn đã kết thúc."
                  : "Tiếp tục xử lý giao nhận bên trên."}
              </p>
            )}
          </aside>
        </div>
      )}
      <Confirm
        title="Xác nhận chuyển trạng thái đơn"
        open={!!target}
        onClose={() => setTarget("")}
        onConfirm={() => void change()}
        busy={busy}
      >
        Chuyển đơn #{id} sang {statusLabel[target]}. Máy chủ kiểm tra lại trạng
        thái và số tiền đã thu trước khi hoàn tất.
      </Confirm>
    </>
  );
}
