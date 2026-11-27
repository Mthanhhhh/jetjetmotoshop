import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";

export function VehicleAssignment({
  itemId,
  variantId,
}: {
  itemId: number;
  variantId: number;
}) {
  const [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false),
    show = useToast((s) => s.show);
  const q = useQuery({
    queryKey: ["available-vehicles", variantId],
    queryFn: async () =>
      (
        await api.get<
          {
            id: number;
            variantId: number;
            chassisNumber: string;
            engineNumber: string;
            status: string;
          }[]
        >("/admin/vehicle-units", {
          params: { variantId, statuses: "AVAILABLE" },
        })
      ).data,
  });
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api.put(
            `/admin/vehicle-units/${selected}/assignment/${itemId}`,
          );
          await q.refetch();
          setSelected("");
          show("Đã gán xe.");
        } catch (error) {
          show(errorMessage(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Xe bàn giao
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          required
        >
          <option value="">Chọn số khung</option>
          {q.data
            ?.filter(
              (v) => v.variantId === variantId && v.status === "AVAILABLE",
            )
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.chassisNumber} · máy {v.engineNumber}
              </option>
            ))}
        </select>
      </label>
      {q.isError && <p role="alert">Chưa tải được danh sách xe.</p>}
      <Button disabled={busy || !selected}>Gán xe vào dòng đơn</Button>
    </form>
  );
}
