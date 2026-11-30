import type { ReactNode } from "react";
import { Button, Modal } from "../../components/ui";
export const statusLabel: Record<string, string> = {
  CASH_TOTAL: "Tổng tiền mặt đã nhận",
  CASH_REFUND: "Hoàn tiền mặt",
  REFUND: "Hoàn tiền mặt",
  NEW: "Chờ xử lý",
  DELIVERY_FAILED: "Giao thất bại",
  NO_SHOW: "Khách không đến nhận",
  RETURN_INSPECTION: "Chờ kiểm tra hàng nhận lại",
  CONFIRMED: "Đã xác nhận",
  READY_FOR_PICKUP: "Sẵn sàng nhận tại cửa hàng",
  PAID: "Đã thanh toán",
  SHIPPING: "Đang giao",
  DONE: "Hoàn thành",
  CANCELLED: "Đã hủy",
  CONTACTED: "Đã liên hệ",
  ACTIVE: "Công khai",
  DRAFT: "Chờ đồng bộ",
  ARCHIVED: "Đã ẩn",
};
export function Badge({ status }: { status: string }) {
  return (
    <span className={`admin-badge ${status.toLowerCase()}`}>
      {statusLabel[status] || status}
    </span>
  );
}
export function Heading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="admin-heading">
      <div>
        <span className="eyebrow">MOTOSHOP / QUẢN TRỊ</span>
        <h1>{title}</h1>
      </div>
      <div>{children}</div>
    </div>
  );
}
export function Confirm({
  title,
  children,
  open,
  onClose,
  onConfirm,
  busy,
}: {
  title: string;
  children: ReactNode;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <Modal title={title} open={open} onClose={onClose}>
      <p>{children}</p>
      <div className="admin-actions">
        <Button disabled={busy} onClick={onConfirm}>
          {busy ? "Đang xử lý…" : "Xác nhận"}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Quay lại
        </Button>
      </div>
    </Modal>
  );
}
export function Bars({
  title,
  rows,
  currency = false,
}: {
  title: string;
  rows: { label: string; value: number }[];
  currency?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="admin-chart">
      <figcaption>{title}</figcaption>
      {rows.length ? (
        <>
          <svg
            viewBox={`0 0 600 ${Math.max(90, rows.length * 44)}`}
            role="img"
            aria-label={title}
          >
            {rows.map((r, i) => (
              <g key={r.label}>
                <text x="0" y={i * 44 + 20} fontSize="14" fill="#183139">
                  {r.label.slice(0, 24)}
                </text>
                <rect
                  x="190"
                  y={i * 44 + 5}
                  width={(Math.max(0, r.value) / max) * 290}
                  height="24"
                  rx="3"
                  fill="#cd4d21"
                />
                <text x="492" y={i * 44 + 22} fontSize="13" fill="#183139">
                  {new Intl.NumberFormat("vi-VN", {
                    notation: currency ? "compact" : "standard",
                  }).format(r.value)}
                  {currency ? " ₫" : ""}
                </text>
                <title>
                  {r.label}: {r.value}
                </title>
              </g>
            ))}
          </svg>
          <details>
            <summary>Xem dữ liệu biểu đồ</summary>
            <table>
              <thead>
                <tr>
                  <th>Nhãn</th>
                  <th>Giá trị{currency ? " (VND)" : ""}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label}>
                    <td>{r.label}</td>
                    <td>{r.value.toLocaleString("vi-VN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <p>Chưa có dữ liệu trong khoảng thời gian này.</p>
      )}
    </figure>
  );
}
