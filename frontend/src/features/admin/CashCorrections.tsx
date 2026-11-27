import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";
import { money } from "../../utils/format";
type Receipt = {
  id: number;
  kind: "RECEIPT" | "REFUND";
  amount: number;
  reason: string | null;
  reversed: boolean;
  at: string;
};
export function CashCorrections({ orderId }: { orderId: number }) {
  const q = useQuery({
    queryKey: ["cash-documents", orderId],
    queryFn: async () =>
      (await api.get<Receipt[]>(`/admin/orders/${orderId}/cash-documents`))
        .data,
  });
  return (
    <details>
      <summary>Đối chiếu / Sửa phiếu tiền mặt</summary>
      <p>
        Phiếu gốc được giữ trong lịch sử. Nhập 0 để đảo toàn bộ, hoặc số tiền
        đúng để tạo phiếu thay thế.
      </p>
      {q.isError && <p role="alert">Chưa tải được phiếu.</p>}
      {q.data?.map((r) => (
        <CorrectionForm key={r.kind + r.id} receipt={r} orderId={orderId} />
      ))}
    </details>
  );
}
function CorrectionForm({
  receipt: r,
  orderId,
}: {
  receipt: Receipt;
  orderId: number;
}) {
  const cache = useQueryClient(),
    show = useToast((s) => s.show),
    [busy, setBusy] = useState(false),
    [key] = useState(() => crypto.randomUUID());
  return (
    <div className="order-line">
      <strong>
        {r.kind === "RECEIPT" ? "Phiếu thu" : "Phiếu hoàn"} #{r.id} ·{" "}
        {money(r.amount)}
      </strong>
      {r.reversed ? (
        <p>Đã đảo. Phiếu thay thế được liệt kê riêng.</p>
      ) : (
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setBusy(true);
            try {
              await api.post(`/admin/cash/${r.kind}/${r.id}/corrections`, {
                replacementAmount: Number(data.get("amount")),
                requestKey: key,
                reason: data.get("reason"),
              });
              await Promise.all([
                cache.invalidateQueries({
                  queryKey: ["cash-documents", orderId],
                }),
                cache.invalidateQueries({ queryKey: ["cash-ledger", orderId] }),
                cache.invalidateQueries({
                  queryKey: ["admin-order", String(orderId)],
                }),
                cache.invalidateQueries({ queryKey: ["admin-sales"] }),
              ]);
              show("Đã ghi điều chỉnh và giữ lịch sử phiếu gốc.");
            } catch (error) {
              show(errorMessage(error));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Số tiền đúng
            <input
              name="amount"
              type="number"
              min="0"
              step="0.01"
              required
              defaultValue={r.amount}
            />
          </label>
          <label>
            Lý do sửa
            <textarea name="reason" required maxLength={1000} />
          </label>
          <Button disabled={busy}>Ghi điều chỉnh phiếu</Button>
        </form>
      )}
    </div>
  );
}
