import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { statusLabel } from "../admin/common";
const labels: Record<string, string> = {
  id: "Mã",
  itemId: "Dòng đơn",
  variantId: "Biến thể",
  productId: "Sản phẩm",
  previousStatus: "Trước",
  status: "Trạng thái",
  type: "Loại",
  reason: "Lý do",
  note: "Ghi chú",
  actorId: "Người xử lý",
  at: "Thời gian",
  name: "Ưu đãi",
  discountValue: "Mức giảm",
  unitDiscount: "Giảm mỗi sản phẩm",
  giftSku: "Mã quà",
  giftQuantity: "Số quà",
  oldPrice: "Giá cũ",
  newPrice: "Giá mới",
  beforeQuantity: "Tồn trước",
  countedQuantity: "Kiểm đếm",
  productBefore: "Tổng trước",
  productAfter: "Tổng sau",
  quantity: "Số lượng",
  delta: "Thay đổi",
  orderId: "Đơn hàng",
  kind: "Loại phiếu",
  amount: "Số tiền",
  createdAt: "Thời gian",
  paymentId: "Phiếu thu",
  refundId: "Phiếu hoàn",
  replacementId: "Phiếu thay thế",
  replacementAmount: "Số tiền thay thế",
};
function value(v: unknown) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Có" : "Không";
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(v))
      return new Date(v).toLocaleString("vi-VN");
    return statusLabel[v] || v;
  }
  return String(v);
}
export function HistoryPanel({ title, path }: { title: string; path: string }) {
  const q = useQuery({
    queryKey: ["history-panel", path],
    queryFn: async () => (await api.get<Record<string, unknown>[]>(path)).data,
  });
  const columns = q.data?.[0]
    ? Object.keys(q.data[0]).filter(
        (k) =>
          labels[k] &&
          (q.data![0][k] === null || typeof q.data![0][k] !== "object"),
      )
    : [];
  return (
    <section className="card form-stack">
      <h2>{title}</h2>
      {q.isPending ? (
        <p>Đang tải…</p>
      ) : q.isError ? (
        <p role="alert">
          Chưa tải được lịch sử.{" "}
          <button type="button" onClick={() => void q.refetch()}>
            Thử lại
          </button>
        </p>
      ) : !q.data.length ? (
        <p>Chưa có dữ liệu.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {columns.map((k) => (
                  <th key={k}>{labels[k]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.data.map((row, i) => (
                <tr key={i}>
                  {columns.map((k) => (
                    <td key={k}>{value(row[k])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
