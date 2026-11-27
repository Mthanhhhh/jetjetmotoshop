import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";

export function AfterSales({
  orderId,
  itemId,
  quantity,
}: {
  orderId: number;
  itemId: number;
  quantity: number;
}) {
  const show = useToast((s) => s.show),
    [busy, setBusy] = useState(false);
  const vehicles = useQuery({
    queryKey: ["order-vehicles", orderId],
    queryFn: async () =>
      (
        await api.get<
          {
            id: number;
            orderItemId: number;
            chassisNumber: string;
            status: string;
          }[]
        >(`/orders/${orderId}/vehicles`)
      ).data,
  });
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const action = data.get("action"),
      ids = data.getAll("vehicle").map(Number);
    setBusy(true);
    try {
      if (action === "return")
        await api.post(`/order-items/${itemId}/returns`, {
          quantity: Number(data.get("quantity")),
          reason: String(data.get("reason")),
          vehicleUnitIds: ids,
        });
      else
        await api.post(`/order-items/${itemId}/warranty`, {
          issue: String(data.get("reason")),
          vehicleUnitId: ids[0] ?? null,
        });
      show("Đã gửi yêu cầu. Bạn có thể theo dõi trong hồ sơ.");
      form.reset();
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Đổi trả / Bảo hành</summary>
      <form className="form-stack" onSubmit={(e) => void submit(e)}>
        <label>
          Yêu cầu
          <select name="action">
            <option value="return">Trả hàng và hoàn tiền</option>
            <option value="warranty">Bảo hành</option>
          </select>
        </label>
        <label>
          Số lượng trả
          <input
            name="quantity"
            type="number"
            min="1"
            max={quantity}
            defaultValue="1"
            required
          />
        </label>
        {(vehicles.data || [])
          .filter((v) => v.orderItemId === itemId && v.status === "DELIVERED")
          .map((v) => (
            <label key={v.id}>
              <input type="checkbox" name="vehicle" value={v.id} /> Số khung{" "}
              {v.chassisNumber}
            </label>
          ))}
        <label>
          Lý do / Hiện tượng
          <textarea name="reason" maxLength={255} required />
        </label>
        <Button disabled={busy || vehicles.isPending}>
          {busy ? "Đang gửi…" : "Gửi yêu cầu"}
        </Button>
      </form>
    </details>
  );
}
