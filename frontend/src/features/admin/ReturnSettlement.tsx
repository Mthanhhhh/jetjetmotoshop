import { useState } from "react";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";
export function ReturnSettlement({
  id,
  onSaved,
}: {
  id: number;
  onSaved: () => Promise<unknown>;
}) {
  const [key, setKey] = useState(() => crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    show = useToast((s) => s.show);
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setBusy(true);
        try {
          await api.post(`/admin/returns/${id}/refund-settlement`, {
            amount: Number(data.get("amount")),
            receiptKey: key,
          });
          setKey(crypto.randomUUID());
          await onSaved();
          show("Đã ghi tiền hoàn bổ sung.");
        } catch (error) {
          show(errorMessage(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      <strong>
        Yêu cầu trả #{id} còn tiền hoàn cần đối chiếu sau điều chỉnh
      </strong>
      <label>
        Số tiền vừa hoàn bổ sung
        <input name="amount" type="number" min="0.01" step="0.01" required />
      </label>
      <Button disabled={busy}>Ghi nhận đã hoàn bổ sung</Button>
    </form>
  );
}
