import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminProduct } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { Button, Pagination, State, useToast } from "../../components/ui";
import { Heading, Badge, Confirm } from "../../features/admin/common";
import { money } from "../../utils/format";
export default function Products() {
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState<AdminProduct | null>(null),
    [busy, setBusy] = useState(false),
    cache = useQueryClient(),
    show = useToast((s) => s.show);
  const q = useQuery({
    queryKey: ["admin-products", page],
    queryFn: () => adminApi.products(page),
  });
  async function archive() {
    if (!selected) return;
    setBusy(true);
    try {
      await adminApi.archiveProduct(selected.id);
      await cache.invalidateQueries({ queryKey: ["admin-products"] });
      await cache.invalidateQueries({ queryKey: ["products"] });
      await cache.invalidateQueries({ queryKey: ["product"] });
      await cache.invalidateQueries({ queryKey: ["search"] });
      await cache.invalidateQueries({ queryKey: ["recommendations"] });
      await cache.invalidateQueries({
        queryKey: ["admin-product", String(selected.id)],
      });
      setSelected(null);
      show("Đã ẩn sản phẩm.");
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading title="Sản phẩm">
        <Link className="button primary" to="/admin/products/new">
          Thêm sản phẩm
        </Link>
      </Heading>
      <p>
        Lõi giá/tồn kho trong PostgreSQL; thông số và nội dung trong MongoDB.
        DRAFT cần đọc lại phiên bản và đồng bộ.
      </p>
      {q.isPending ? (
        <p role="status">Đang tải sản phẩm…</p>
      ) : q.isError ? (
        <State title="Chưa tải được sản phẩm" retry={() => void q.refetch()} />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Loại</th>
                  <th>Giá / tồn kho</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {q.data.content.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <small>
                        {p.sku} · #{p.id}
                      </small>
                    </td>
                    <td>{p.type === "MOTORBIKE" ? "Xe máy" : "Phụ kiện"}</td>
                    <td>
                      {money(p.price)}
                      <small>Tồn: {p.stockQuantity}</small>
                    </td>
                    <td>
                      <Badge status={p.status} />
                    </td>
                    <td>
                      <div className="admin-actions">
                        <Link to={`/admin/products/${p.id}/edit`}>
                          {p.status === "DRAFT" ? "Sửa / Đồng bộ" : "Chỉnh sửa"}
                        </Link>
                        {p.status === "ACTIVE" && (
                          <Link to={`/san-pham/${p.slug}`}>Xem công khai</Link>
                        )}
                        <Button
                          variant="ghost"
                          disabled={p.status === "ARCHIVED"}
                          onClick={() => setSelected(p)}
                        >
                          Ẩn
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!q.data.content.length && <State title="Chưa có sản phẩm" />}
          <Pagination
            page={page}
            pages={q.data.totalPages}
            onChange={setPage}
          />
        </>
      )}
      <Confirm
        title="Ẩn sản phẩm?"
        open={!!selected}
        onClose={() => setSelected(null)}
        onConfirm={() => void archive()}
        busy={busy}
      >
        Sản phẩm {selected?.name} sẽ chuyển ARCHIVED và không còn xuất hiện công
        khai. Lịch sử đơn hàng được giữ nguyên.
      </Confirm>
    </>
  );
}
