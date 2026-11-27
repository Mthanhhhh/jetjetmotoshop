import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi, type Consultation } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { Pagination, State, useToast } from "../../components/ui";
import {
  Heading,
  Badge,
  Confirm,
  statusLabel,
} from "../../features/admin/common";
import { date } from "../../utils/format";
export default function Consultations() {
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState<{
      item: Consultation;
      status: string;
    } | null>(null),
    [busy, setBusy] = useState(false),
    show = useToast((s) => s.show);
  const q = useQuery({
    queryKey: ["admin-consultations", page],
    queryFn: () => adminApi.consultations(page),
  });
  async function update() {
    if (!selected) return;
    setBusy(true);
    try {
      await adminApi.consultationStatus(selected.item.id, selected.status);
      await q.refetch();
      setSelected(null);
      show("Đã cập nhật yêu cầu tư vấn.");
    } catch (e) {
      show(errorMessage(e));
      void q.refetch();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading title="Yêu cầu tư vấn" />
      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : q.isError ? (
        <State title="Chưa tải được yêu cầu" retry={() => void q.refetch()} />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Khách hàng</th>
                  <th>Sản phẩm / Nhu cầu</th>
                  <th>Lời nhắn</th>
                  <th>Trạng thái</th>
                  <th>Xử lý</th>
                </tr>
              </thead>
              <tbody>
                {q.data.content.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.customerName}</strong>
                      <small>
                        {c.phone} · {date(c.createdAt)}
                      </small>
                    </td>
                    <td>
                      {c.productName}
                      <small>
                        {c.requestType === "TEST_RIDE"
                          ? "Lái thử"
                          : "Xin báo giá"}
                      </small>
                    </td>
                    <td className="wrap-cell">
                      {c.note || "Không có lời nhắn"}
                    </td>
                    <td>
                      <Badge status={c.status} />
                    </td>
                    <td>
                      {["NEW", "CONTACTED"].includes(c.status) && (
                        <select
                          value=""
                          aria-label={`Xử lý yêu cầu ${c.id}`}
                          disabled={busy}
                          onChange={(e) =>
                            setSelected({ item: c, status: e.target.value })
                          }
                        >
                          <option value="">Chọn xử lý</option>
                          {(c.status === "NEW"
                            ? ["CONTACTED", "CANCELLED"]
                            : ["DONE", "CANCELLED"]
                          ).map((s) => (
                            <option key={s} value={s}>
                              {statusLabel[s]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!q.data.content.length && <State title="Chưa có yêu cầu tư vấn" />}
          <Pagination
            page={page}
            pages={q.data.totalPages}
            onChange={setPage}
          />
        </>
      )}
      <Confirm
        title="Cập nhật yêu cầu tư vấn"
        open={!!selected}
        onClose={() => setSelected(null)}
        onConfirm={() => void update()}
        busy={busy}
      >
        Chuyển yêu cầu #{selected?.item.id} sang{" "}
        {statusLabel[selected?.status || ""]}?
      </Confirm>
    </>
  );
}
