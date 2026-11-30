import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { Button } from "../components/ui";
import { display, type Row } from "../features/account/CommercePanel";
import { money } from "../utils/format";

export default function SaleDocumentPage() {
  const { id } = useParams();
  const q = useQuery({
    queryKey: ["sale-document", id],
    queryFn: async () =>
      (
        await api.get<{
          order: Row;
          lines: Row[];
          payments: Row[];
          refunds: Row[];
          corrections: Row[];
          vehicles: Row[];
          handover: Row[];
          notice: string;
        }>(`/orders/${id}/documents`)
      ).data,
  });
  if (q.isPending)
    return <p className="container section">Đang chuẩn bị chứng từ…</p>;
  if (q.isError)
    return (
      <div className="container section">
        <p role="alert">{errorMessage(q.error)}</p>
        <Button onClick={() => void q.refetch()}>Thử lại</Button>
      </div>
    );
  const d = q.data!;
  return (
    <article className="container section sale-document">
      <div className="no-print">
        <Button onClick={() => window.print()}>In / lưu PDF chứng từ</Button>
      </div>
      <p className="eyebrow">MOTOSHOP</p>
      <h1>Chứng từ bán hàng #{id}</h1>
      <p>
        {display(d.order.created_at)} · {display(d.order.status)} · Thanh toán
        tiền mặt
      </p>
      <h2>Người nhận</h2>
      <p>
        {String(d.order.customer_name)} · {String(d.order.phone)}
      </p>
      <p>{String(d.order.address)}</p>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Sản phẩm / phiên bản</th>
              <th>Số lượng</th>
              <th>Đơn giá sau ưu đãi</th>
              <th>Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l) => (
              <tr key={String(l.id)}>
                <td>
                  {String(l.product_name_snapshot)}
                  <br />
                  {String(l.variant_name_snapshot || "")} ·{" "}
                  {String(l.color_name || "")} {String(l.size_snapshot || "")}
                  {l.gift && " · Quà tặng"}
                </td>
                <td>{String(l.quantity)}</td>
                <td>{money(Number(l.unit_price))}</td>
                <td>{money(Number(l.quantity) * Number(l.unit_price))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Phí giao hàng: {money(Number(d.order.shipping_fee))}</p>
      <h2>Tổng thanh toán: {money(Number(d.order.total_amount))}</h2>
      <h2>Phiếu thu tiền mặt</h2>
      {d.payments.length ? (
        d.payments.map((p) => (
          <p key={String(p.id)}>
            Phiếu thu #{String(p.id)} · {display(p.collected_at)} ·{" "}
            {money(Number(p.amount))} · Mã đối chiếu {String(p.receipt_key)}
          </p>
        ))
      ) : (
        <p>Chưa có phiếu thu.</p>
      )}
      <h2>Phiếu hoàn tiền</h2>
      {d.refunds.length ? (
        d.refunds.map((p) => (
          <p key={String(p.id)}>
            Phiếu hoàn #{String(p.id)} · {display(p.refunded_at)} ·{" "}
            {money(Number(p.amount))} · {String(p.reason)}
          </p>
        ))
      ) : (
        <p>Không có phiếu hoàn.</p>
      )}
      {d.corrections.length > 0 && (
        <>
          <h2>Điều chỉnh phiếu</h2>
          {d.corrections.map((c) => (
            <p key={String(c.id)}>
              #{String(c.id)} · {String(c.reason)} · {display(c.created_at)} ·
              Phiếu thu {display(c.payment_id)} →{" "}
              {display(c.replacement_payment_id)}; phiếu hoàn{" "}
              {display(c.refund_id)} → {display(c.replacement_refund_id)}
            </p>
          ))}
          <p>
            Các phiếu gốc được giữ để đối chiếu; số dư thực tế xem trong sổ tiền
            mặt của đơn.
          </p>
        </>
      )}
      {d.vehicles.length > 0 && (
        <>
          <h2>Xe bàn giao</h2>
          {d.vehicles.map((v, n) => (
            <p key={n}>
              {String(v.variant_name_snapshot || "")} · Số khung:{" "}
              {String(v.chassis_number)} · Số máy: {String(v.engine_number)}
            </p>
          ))}
        </>
      )}
      <h2>Biên bản bàn giao</h2>
      {d.handover.length ? (
        d.handover.map((h, n) => (
          <section key={n}>
            <p>
              Người nhận: {String(h.receiver_name)} · {String(h.receiver_phone)}
            </p>
            <p>
              Đã đối chiếu người nhận, tình trạng xe/hàng, giấy tờ, phụ kiện;
              khách đã đồng ý nhận.
            </p>
            <p>Giấy tờ: {String(h.documents || "—")}</p>
            <p>Phụ kiện: {String(h.accessories || "—")}</p>
            <p>Ghi chú: {String(h.note || "—")}</p>
            <p>Ngày xác nhận: {display(h.created_at)}</p>
          </section>
        ))
      ) : (
        <p>Chưa lập biên bản bàn giao.</p>
      )}
      <p className="fine-print">{d.notice}</p>
      <div className="commerce-signatures">
        <p>
          Người lập / thu tiền
          <br />
          <br />
          <br />
          Ký, ghi rõ họ tên
        </p>
        <p>
          Khách hàng / người nhận
          <br />
          <br />
          <br />
          Ký, ghi rõ họ tên
        </p>
      </div>
    </article>
  );
}
