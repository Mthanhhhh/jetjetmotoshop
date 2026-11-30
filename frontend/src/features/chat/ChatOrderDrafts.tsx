import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useAuth } from "../../store/auth";
import { Button } from "../../components/ui";
import { money } from "../../utils/format";
export type Draft = {
  id: string;
  expiresAt: string;
  policy: string;
  orderId: number | null;
  quote: {
    items: {
      productId: number;
      variantId: number | null;
      name: string;
      color: string | null;
      size: string | null;
      quantity: number;
      unitPrice: number;
      gift: boolean;
      variantName?: string | null;
    }[];
    subtotal: number;
    deliveryFee: number;
    highValue: boolean;
  };
};
export function ChatOrderDrafts() {
  const user = useAuth((s) => s.user);
  const q = useQuery({
    queryKey: ["chat-order-drafts", user?.id],
    enabled: user?.role === "ROLE_CUSTOMER",
    queryFn: async () => (await api.get<Draft[]>("/me/chat-orders")).data,
  });
  if (user?.role !== "ROLE_CUSTOMER") return null;
  return (
    <>
      {q.isError && (
        <p role="alert">
          Chưa tải được báo giá.{" "}
          <button onClick={() => void q.refetch()}>Thử lại</button>
        </p>
      )}
      {q.data?.map((d) => (
        <DraftCard key={d.id} draft={d} />
      ))}
    </>
  );
}
export function DraftCard({ draft: d }: { draft: Draft }) {
  const user = useAuth((s) => s.user),
    cache = useQueryClient();
  const [method, setMethod] = useState(
      d.quote.highValue ? "PICKUP" : "DELIVERY",
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [order, setOrder] = useState<number | null>(null);
  if (order)
    return (
      <p role="status">
        Đã tạo đơn #{order}. <Link to={`/don-hang/${order}`}>Xem đơn hàng</Link>
      </p>
    );
  return (
    <details className="card form-stack" data-draft-id={d.id} open>
      <summary>
        Báo giá đặt hàng · hết hạn{" "}
        {new Date(d.expiresAt).toLocaleTimeString("vi-VN")}
      </summary>
      {d.quote.items.map((i, n) => (
        <p key={n}>
          {i.name}
          {i.variantName ? ` · ${i.variantName}` : ""}
          {i.color ? ` · ${i.color}` : ""}
          {i.size ? ` · ${i.size}` : ""} × {i.quantity} ·{" "}
          {i.gift ? "Quà tặng" : money(i.unitPrice)}
        </p>
      ))}
      <p>{d.policy}</p>
      <p>
        <strong>
          Tổng xác nhận:{" "}
          {money(
            d.quote.subtotal +
              (method === "DELIVERY" ? d.quote.deliveryFee : 0),
          )}
        </strong>
      </p>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            const result = await api.post<{ id: number }>(
              `/me/chat-orders/${d.id}/confirm`,
              {
                accepted: f.get("accepted") === "on",
                highValueAcknowledged: f.get("policy") === "on",
                checkout: {
                  requestId: d.id,
                  orderType: "RETAIL",
                  paymentMethod: "CASH",
                  customerName: f.get("name"),
                  phone: f.get("phone"),
                  address:
                    method === "PICKUP"
                      ? "Nhận tại cửa hàng"
                      : f.get("address"),
                  fulfillmentMethod: method,
                  pickupAt:
                    method === "PICKUP"
                      ? new Date(String(f.get("pickup"))).toISOString()
                      : null,
                  note: f.get("note"),
                },
              },
            );
            setOrder(result.data.id);
            await cache.invalidateQueries({ queryKey: ["orders"] });
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Họ tên người nhận
          <input
            name="name"
            required
            maxLength={150}
            defaultValue={user?.fullName}
          />
        </label>
        <label>
          Số điện thoại
          <input
            name="phone"
            required
            pattern="[+0-9 .()\-]{8,20}"
            defaultValue={user?.phone || ""}
          />
        </label>
        <label>
          Cách nhận
          <select
            value={method}
            disabled={d.quote.highValue || busy}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="DELIVERY">Giao tận nơi</option>
            <option value="PICKUP">Nhận tại cửa hàng</option>
          </select>
        </label>
        {method === "PICKUP" ? (
          <label>
            Lịch đến nhận
            <input name="pickup" type="datetime-local" required />
          </label>
        ) : (
          <label>
            Địa chỉ giao
            <textarea
              name="address"
              required
              maxLength={500}
              defaultValue={user?.address || ""}
            />
          </label>
        )}
        <label>
          Ghi chú
          <textarea name="note" maxLength={1000} />
        </label>
        <label>
          <input name="accepted" type="checkbox" required /> Tôi đã kiểm tra
          đúng sản phẩm, phiên bản, số lượng và tổng tiền.
        </label>
        <label>
          <input name="policy" type="checkbox" required /> Tôi đồng ý thanh toán
          tiền mặt;{" "}
          {d.quote.highValue
            ? "đến cửa hàng kiểm tra xe/hàng và hoàn tất bàn giao với quản lý."
            : "giá và tồn được kiểm tra lại trước khi tạo đơn."}
        </label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>Xác nhận tạo đơn</Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api.delete(`/me/chat-orders/${d.id}`);
              await cache.invalidateQueries({
                queryKey: ["chat-order-drafts"],
              });
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          Hủy báo giá
        </Button>
      </form>
    </details>
  );
}
