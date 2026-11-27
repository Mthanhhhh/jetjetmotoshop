import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";
import type { Order } from "../../api/types";

export function FulfillmentWorkflow({ order }: { order: Order }) {
  const show = useToast((s) => s.show),
    cache = useQueryClient(),
    [busy, setBusy] = useState(false);
  const failure = ["SHIPPING", "READY_FOR_PICKUP"].includes(order.status);
  const receive = ["DELIVERY_FAILED", "NO_SHOW"].includes(order.status);
  const inspect = order.status === "RETURN_INSPECTION";
  if (!failure && !receive && !inspect) return null;
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const action = failure
        ? "delivery-failure"
        : receive
          ? "receive-back"
          : "return-inspection";
      const body = inspect
        ? order.items.map((i) => ({
            itemId: i.id,
            decision: data.get("decision-" + i.id),
            reason: data.get("reason-" + i.id),
          }))
        : { reason: data.get("reason") };
      await api.post(`/admin/orders/${order.id}/${action}`, body);
      await cache.invalidateQueries({
        queryKey: ["admin-order", String(order.id)],
      });
      await cache.invalidateQueries({ queryKey: ["admin-orders"] });
      show("Đã ghi nhận xử lý giao nhận.");
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>
        {failure
          ? "Giao thất bại / Khách không đến nhận"
          : receive
            ? "Xác nhận đã nhận lại hàng"
            : "Kiểm tra hàng nhận lại"}
      </summary>
      <form className="form-stack" onSubmit={(e) => void submit(e)}>
        {inspect ? (
          order.items.map((i) => (
            <div key={i.id} className="form-stack">
              <strong>
                {i.productNameSnapshot} · {i.quantity} sản phẩm
                {i.gift ? " · Quà" : ""}
              </strong>
              <label>
                Kết luận
                <select name={"decision-" + i.id}>
                  <option value="RESTOCK">Đủ điều kiện nhập lại kho</option>
                  <option value="REPAIR">Cần sửa / Chờ xử lý</option>
                  <option value="SCRAP">Loại khỏi hàng bán</option>
                </select>
              </label>
              <label>
                Lý do
                <textarea name={"reason-" + i.id} required maxLength={1000} />
              </label>
            </div>
          ))
        ) : (
          <label>
            Lý do / Ghi nhận
            <textarea name="reason" required maxLength={1000} />
          </label>
        )}
        <Button disabled={busy}>{busy ? "Đang lưu…" : "Xác nhận xử lý"}</Button>
      </form>
    </details>
  );
}

type Warranty = { id: number; orderId: number; issue: string; status: string };
const nextWarranty: Record<string, string[]> = {
  PENDING: ["RECEIVED", "REJECTED"],
  RECEIVED: ["IN_REPAIR", "REJECTED"],
  IN_REPAIR: ["WAITING_PARTS", "REPAIRED"],
  WAITING_PARTS: ["IN_REPAIR"],
  REPAIRED: ["RETURNED"],
};
const labels: Record<string, string> = {
  PENDING: "Chờ tiếp nhận",
  RECEIVED: "Đã nhận hàng",
  IN_REPAIR: "Đang sửa",
  WAITING_PARTS: "Chờ linh kiện",
  REPAIRED: "Sửa xong",
  RETURNED: "Đã trả khách",
  REJECTED: "Từ chối",
};
export function WarrantyWorkflow({
  claim,
  onSaved,
}: {
  claim: Warranty;
  onSaved: () => Promise<unknown>;
}) {
  const show = useToast((s) => s.show),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState(false);
  const history = useQuery({
    queryKey: ["warranty-history", claim.id],
    enabled: open,
    queryFn: async () =>
      (
        await api.get<{ status: string; note: string; at: string }[]>(
          `/admin/warranty/${claim.id}/history`,
        )
      ).data,
  });
  return (
    <div className="order-line form-stack">
      <strong>
        Yêu cầu #{claim.id} · Đơn #{claim.orderId} ·{" "}
        {labels[claim.status] || claim.status}
      </strong>
      <p>{claim.issue}</p>
      {!!nextWarranty[claim.status]?.length && (
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setBusy(true);
            try {
              await api.post(`/admin/warranty/${claim.id}/transitions`, {
                status: data.get("status"),
                reason: data.get("reason"),
              });
              await onSaved();
              await history.refetch();
              show("Đã ghi nhận bước bảo hành.");
            } catch (error) {
              show(errorMessage(error));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Bước tiếp theo
            <select name="status">
              {nextWarranty[claim.status].map((s) => (
                <option value={s} key={s}>
                  {labels[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Kết quả / Ghi chú
            <textarea name="reason" required maxLength={1000} />
          </label>
          <Button disabled={busy}>Lưu bước xử lý</Button>
        </form>
      )}
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Lịch sử bảo hành</summary>
        {history.isError && <p role="alert">Chưa tải được lịch sử.</p>}
        {history.data?.map((h, i) => (
          <p key={i}>
            {new Date(h.at).toLocaleString("vi-VN")} ·{" "}
            {labels[h.status] || h.status} · {h.note}
          </p>
        ))}
      </details>
    </div>
  );
}

type Balance = {
  variantId: number;
  sku: string;
  recordedSellable: number;
  reservedQuantity: number;
  registeredOnHand: number | null;
  expectedSellable: number | null;
  difference: number;
};
type Reconciliation = {
  productId: number;
  productStock: number;
  variantStock: number;
  variants: Balance[];
};
export function ReconciliationPanel({ productId }: { productId: string }) {
  const show = useToast((s) => s.show),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["reconciliation", productId],
    enabled: Number(productId) > 0,
    queryFn: async () =>
      (
        await api.get<Reconciliation>(
          `/admin/products/${productId}/reconciliation`,
        )
      ).data,
  });
  if (!Number(productId)) return null;
  return (
    <details>
      <summary>Đối soát và kiểm kê tồn bán</summary>
      {q.isError ? (
        <p role="alert">Chưa tải được đối soát.</p>
      ) : (
        q.data && (
          <>
            <p>
              Tồn tổng {q.data.productStock} · Tổng biến thể{" "}
              {q.data.variantStock} · Chênh{" "}
              {q.data.productStock - q.data.variantStock}
            </p>
            {q.data.variants.map((v) => (
              <div className="order-line" key={v.variantId}>
                <strong>
                  #{v.variantId} · {v.sku}
                </strong>
                <p>
                  Tồn bán {v.recordedSellable} · Đang giữ cho đơn{" "}
                  {v.reservedQuantity}
                  {v.expectedSellable !== null
                    ? ` · Tồn theo hồ sơ xe ${v.expectedSellable} · Chênh ${v.difference}`
                    : ""}
                </p>
                <form
                  className="form-stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    setBusy(true);
                    try {
                      await api.post(
                        `/admin/variants/${v.variantId}/stocktake`,
                        {
                          countedAvailable: Number(data.get("count")),
                          reason: data.get("reason"),
                        },
                      );
                      await q.refetch();
                      show("Đã ghi kiểm kê.");
                    } catch (error) {
                      show(errorMessage(error));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label>
                    Số hàng kiểm kê còn bán được, đã trừ hàng giữ cho đơn
                    <input
                      name="count"
                      type="number"
                      min="0"
                      required
                      defaultValue={v.recordedSellable}
                    />
                  </label>
                  <label>
                    Lý do điều chỉnh
                    <textarea name="reason" required maxLength={1000} />
                  </label>
                  <Button disabled={busy}>Ghi nhận kiểm kê</Button>
                </form>
              </div>
            ))}
            <form
              className="form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                setBusy(true);
                try {
                  await api.post(
                    `/admin/products/${productId}/reconcile-total`,
                    { reason: data.get("reason") },
                  );
                  await q.refetch();
                  show("Đã đồng bộ tồn tổng theo biến thể.");
                } catch (error) {
                  show(errorMessage(error));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Lý do đối soát tổng
                <textarea name="reason" required maxLength={1000} />
              </label>
              <Button disabled={busy}>Đồng bộ tồn tổng</Button>
            </form>
          </>
        )
      )}
    </details>
  );
}

type Unit = {
  id: number;
  chassisNumber: string;
  engineNumber: string;
  status: string;
};
type Outbox = {
  id: number;
  orderId: number | null;
  type: string;
  status: string;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: string;
};
export function RecoveryPanel() {
  const show = useToast((s) => s.show),
    [busy, setBusy] = useState(false);
  const units = useQuery({
    queryKey: ["inspection-vehicles"],
    queryFn: async () => {
      const result: Unit[] = [];
      for (let page = 0; ; page++) {
        const batch = (
          await api.get<Unit[]>("/admin/vehicle-units", {
            params: { page, statuses: "RETURN_INSPECTION,WAITING_REPAIR" },
          })
        ).data;
        result.push(...batch);
        if (batch.length < 100) return result;
      }
    },
  });
  const outbox = useQuery({
    queryKey: ["outbox"],
    queryFn: async () => (await api.get<Outbox[]>("/admin/outbox")).data,
  });
  const pending = (units.data || []).filter((u) =>
    ["RETURN_INSPECTION", "WAITING_REPAIR"].includes(u.status),
  );
  return (
    <>
      <section className="card form-stack">
        <h2>Xe chờ kiểm tra và sửa</h2>
        {units.isError && <p role="alert">Chưa tải được danh sách xe.</p>}
        {units.isSuccess && !pending.length && <p>Không có xe chờ xử lý.</p>}
        {pending.map((u) => (
          <form
            className="order-line form-stack"
            key={u.id}
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setBusy(true);
              try {
                await api.post(`/admin/vehicle-units/${u.id}/inspection`, {
                  decision: data.get("decision"),
                  reason: data.get("reason"),
                });
                await units.refetch();
                show("Đã lưu kết luận xe.");
              } catch (error) {
                show(errorMessage(error));
              } finally {
                setBusy(false);
              }
            }}
          >
            <strong>
              #{u.id} · Số khung {u.chassisNumber}
            </strong>
            <p>
              {u.status === "WAITING_REPAIR" ? "Đang chờ sửa" : "Chờ kiểm tra"}
            </p>
            <label>
              Kết luận
              <select name="decision">
                <option value="RESTOCK">
                  Đã kiểm tra/sửa xong, nhập lại kho bán
                </option>
                {u.status !== "WAITING_REPAIR" && (
                  <option value="REPAIR">Chuyển chờ sửa</option>
                )}
                <option value="SCRAP">Loại khỏi hàng bán</option>
              </select>
            </label>
            <label>
              Lý do / Kết quả
              <textarea name="reason" required maxLength={1000} />
            </label>
            <Button disabled={busy}>Lưu kết luận</Button>
          </form>
        ))}
      </section>
      <section className="card form-stack">
        <h2>Đồng bộ cần theo dõi</h2>
        {outbox.isError && <p role="alert">Chưa tải được hàng đợi.</p>}
        {outbox.data?.length === 0 && <p>Không có công việc đang chờ.</p>}
        {outbox.data?.map((event) => (
          <div className="order-line" key={event.id}>
            <strong>
              #{event.id} · {event.type} · {event.status}
            </strong>
            <p>
              Đã thử {event.attempts} lần · Lỗi {event.lastError || "—"} · Lịch
              thử {new Date(event.nextAttemptAt).toLocaleString("vi-VN")}
            </p>
            {["RETRY", "DEAD"].includes(event.status) && (
              <form
                className="form-stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  setBusy(true);
                  try {
                    await api.post(`/admin/outbox/${event.id}/retry`, {
                      reason: data.get("reason"),
                    });
                    await outbox.refetch();
                    show("Đã lên lịch thử lại.");
                  } catch (error) {
                    show(errorMessage(error));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  Lý do thử lại
                  <input name="reason" required maxLength={1000} />
                </label>
                <Button disabled={busy}>Cho thử lại</Button>
              </form>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
