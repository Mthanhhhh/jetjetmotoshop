import { useState } from "react";
import { Button } from "../../components/ui";
import { HistoryPanel } from "../../features/account/HistoryPanel";
const types = [
  ["orders", "applied-promotions", "Ưu đãi đã áp dụng"],
  ["orders", "cash-documents", "Tiền mặt / hoàn tiền"],
  ["products", "price-history", "Lịch sử giá"],
];
export default function Audit() {
  const [kind, setKind] = useState(0),
    [id, setId] = useState(""),
    [selected, setSelected] = useState<{ kind: number; id: string } | null>(
      null,
    );
  return (
    <>
      <h1>Giá và chứng từ</h1>
      <form
        className="card form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          setSelected({ kind, id });
        }}
      >
        <label>
          Nghiệp vụ
          <select
            value={kind}
            onChange={(e) => setKind(Number(e.target.value))}
          >
            {types.map((t, i) => (
              <option key={i} value={i}>
                {t[2]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mã{" "}
          {types[kind][0] === "products"
            ? "sản phẩm"
            : types[kind][0] === "vehicle-units"
              ? "xe"
              : types[kind][0] === "warranty"
                ? "yêu cầu bảo hành"
                : "đơn hàng"}
          <input
            type="number"
            required
            min={1}
            step={1}
            value={id}
            onChange={(e) => setId(e.target.value)}
          />
        </label>
        <Button>Tra cứu</Button>
      </form>
      {selected && (
        <HistoryPanel
          title={types[selected.kind][2]}
          path={`/admin/${types[selected.kind][0]}/${selected.id}/${types[selected.kind][1]}`}
        />
      )}
      <HistoryPanel
        title="Biến động tồn gần đây"
        path="/admin/stock-movements"
      />
    </>
  );
}
