import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";
import { money } from "../../utils/format";

export function CashLedger({
  orderId,
  total,
  cancelled,
}: {
  orderId: number;
  total: number;
  cancelled: boolean;
}) {
  const cache = useQueryClient();
  const show = useToast((s) => s.show);
  const [busy, setBusy] = useState(false);
  const [receiptKey, setReceiptKey] = useState(() => crypto.randomUUID());
  const q = useQuery({
    queryKey: ["cash-ledger", orderId],
    queryFn: async () =>
      (
        await api.get<
          { id: number; kind: string; amount: number; at: string }[]
        >(`/orders/${orderId}/cash-ledger`)
      ).data,
  });
  const received = (q.data || [])
    .filter((r) => r.kind === "CASH_TOTAL")
    .reduce((sum, r) => sum + r.amount, 0);
  const refunded = (q.data || [])
    .filter((r) => r.kind === "CASH_REFUND")
    .reduce((sum, r) => sum + r.amount, 0);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const amount = Number(new FormData(event.currentTarget).get("amount"));
    try {
      await api.post(
        `/admin/orders/${orderId}/${cancelled ? "cash-refunds" : "cash-received"}`,
        cancelled
          ? { amount, receiptKey }
          : { receivedTotal: amount, expectedReceived: received },
      );
      setReceiptKey(crypto.randomUUID());
      await q.refetch();
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["admin-order", String(orderId)] }),
        cache.invalidateQueries({ queryKey: ["admin-orders"] }),
        cache.invalidateQueries({ queryKey: ["admin-sales"] }),
        cache.invalidateQueries({
          queryKey: ["sale-document", String(orderId)],
        }),
        cache.invalidateQueries({
          queryKey: [
            "history-panel",
            `/admin/orders/${orderId}/cash-documents`,
          ],
        }),
      ]);
      show(cancelled ? "Đã hoàn tiền mặt." : "Đã ghi nhận tiền mặt.");
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="form-stack">
      <h3>Tiền mặt</h3>
      {q.isPending ? (
        <p>Đang tải số tiền…</p>
      ) : q.isError ? (
        <p role="alert">
          Chưa tải được số tiền.{" "}
          <button onClick={() => void q.refetch()}>Thử lại</button>
        </p>
      ) : (
        <>
          <p>
            Đã thu {money(received)} · Đã hoàn {money(refunded)}
          </p>
          <p>Còn phải thu {money(Math.max(0, total - received))}</p>
          {((!cancelled && received < total) ||
            (cancelled && received > refunded)) && (
            <form className="form-stack" onSubmit={(e) => void submit(e)}>
              <label>
                {cancelled
                  ? "Số tiền hoàn"
                  : "Tổng tiền mặt đã nhận sau lần này"}
                <input
                  name="amount"
                  type="number"
                  min={cancelled ? 1 : received + 1}
                  step="1"
                  max={cancelled ? received - refunded : total}
                  required
                />
              </label>
              <Button disabled={busy}>
                {busy
                  ? "Đang lưu…"
                  : cancelled
                    ? "Xác nhận đã hoàn tiền"
                    : "Xác nhận đã nhận tiền"}
              </Button>
            </form>
          )}
          <ul>
            {q.data?.map((r) => (
              <li key={r.kind + r.id}>
                {(
                  {
                    CASH_TOTAL: "Tổng tiền đã nhận",
                    CASH_REFUND: "Hoàn",
                  } as Record<string, string>
                )[r.kind] || r.kind}{" "}
                {money(r.amount)} · {new Date(r.at).toLocaleString("vi-VN")}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
