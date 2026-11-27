import { useState } from "react";
import { Button } from "../../components/ui";
import { HistoryPanel } from "../../features/account/HistoryPanel";
const types = [
  ["orders", "history", "Trạng thái đơn hàng"],
  ["orders", "fulfillment-history", "Giao nhận và hàng hoàn"],
  ["orders", "applied-promotions", "Ưu đãi đã áp dụng"],
  ["orders", "cash-documents", "Phiếu thu / hoàn"],
  ["orders", "cash-corrections", "Điều chỉnh tiền mặt"],
  ["products", "price-history", "Lịch sử giá"],
  ["products", "stocktakes", "Lịch sử kiểm kê"],
  ["vehicle-units", "inspections", "Kiểm tra xe"],
  ["warranty", "history", "Xử lý bảo hành"],
];
export default function Audit() {
  const [kind, setKind] = useState(0),
    [id, setId] = useState(""),
    [selected, setSelected] = useState<{ kind: number; id: string } | null>(
      null,
    );
  return (
    <>
      <h1>Tra cứu lịch sử</h1>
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
