import { useState } from "react";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
type Address = {
  id: number;
  receiverName: string;
  receiverPhone: string;
  fullAddress: string;
  defaultAddress: boolean;
};
export function AddressEditor({
  address: a,
  onSaved,
}: {
  address: Address;
  onSaved: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(!open)}>
        {open ? "Hủy sửa" : "Sửa địa chỉ"}
      </Button>
      {open && (
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              await api.put(`/me/addresses/${a.id}`, {
                receiverName: f.get("name"),
                receiverPhone: f.get("phone"),
                fullAddress: f.get("address"),
                defaultAddress: f.get("default") === "on",
              });
              await onSaved();
              setOpen(false);
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Người nhận
            <input
              name="name"
              required
              maxLength={150}
              defaultValue={a.receiverName}
            />
          </label>
          <label>
            Số điện thoại
            <input
              name="phone"
              required
              pattern="[+0-9 .()\-]{8,20}"
              defaultValue={a.receiverPhone}
            />
          </label>
          <label>
            Địa chỉ
            <textarea
              name="address"
              required
              maxLength={500}
              defaultValue={a.fullAddress}
            />
          </label>
          <label>
            <input
              name="default"
              type="checkbox"
              defaultChecked={a.defaultAddress}
            />
            Địa chỉ mặc định
          </label>
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy}>Lưu địa chỉ</Button>
        </form>
      )}
    </>
  );
}
