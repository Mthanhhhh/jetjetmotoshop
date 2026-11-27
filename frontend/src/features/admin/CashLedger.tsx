import { CashCorrections } from "./CashCorrections";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  const received =
    (q.data || [])
      .filter((r) => r.kind === "CASH_RECEIPT")
      .reduce((s, r) => s + r.amount, 0) -
    (q.data || [])
      .filter((r) => r.kind === "REVERSE_RECEIPT")
      .reduce((s, r) => s + r.amount, 0);
  const refunded =
    (q.data || [])
      .filter((r) => r.kind === "CASH_REFUND")
      .reduce((s, r) => s + r.amount, 0) -
    (q.data || [])
      .filter((r) => r.kind === "REVERSE_REFUND")
      .reduce((s, r) => s + r.amount, 0);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const amount = Number(new FormData(event.currentTarget).get("amount"));
    try {
      await api.post(
        `/admin/orders/${orderId}/${cancelled ? "cash-refunds" : "cash-receipts"}`,
        { amount, receiptKey },
      );
      setReceiptKey(crypto.randomUUID());
      await q.refetch();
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
        <p>Đang tải phiếu thu…</p>
      ) : q.isError ? (
        <p role="alert">
          Chưa tải được phiếu thu.{" "}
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
                {cancelled ? "Số tiền hoàn" : "Số tiền vừa nhận"}
                <input
                  name="amount"
                  type="number"
                  min="1"
                  step="1"
                  max={cancelled ? received - refunded : total - received}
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
                    CASH_RECEIPT: "Thu",
                    CASH_REFUND: "Hoàn",
                    REVERSE_RECEIPT: "Đảo phiếu thu",
                    REVERSE_REFUND: "Đảo phiếu hoàn",
                  } as Record<string, string>
                )[r.kind] || r.kind}{" "}
                {money(r.amount)} · {new Date(r.at).toLocaleString("vi-VN")}
              </li>
            ))}
          </ul>
        </>
      )}
      <CashCorrections orderId={orderId} />
    </section>
  );
}
