import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
type Reference = { id: number; name: string; slug: string };
export default function References() {
  const [kind, setKind] = useState("categories"),
    [editing, setEditing] = useState<Reference | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    cache = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-references", kind],
    queryFn: async () =>
      (await api.get<Reference[]>(`/admin/references/${kind}`)).data,
  });
  return (
    <>
      <h1>Danh mục và thương hiệu</h1>
      <label>
        Nhóm dữ liệu
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setEditing(null);
            setError("");
          }}
        >
          <option value="categories">Danh mục</option>
          <option value="brands">Thương hiệu</option>
        </select>
      </label>
      <form
        className="card form-stack"
        key={kind + ":" + (editing?.id || "new")}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          setBusy(true);
          setError("");
          try {
            await api.request({
              method: editing ? "PUT" : "POST",
              url: `/admin/references/${kind}${editing ? "/" + editing.id : ""}`,
              data: { name: f.get("name"), slug: f.get("slug") },
            });
            setEditing(null);
            form.reset();
            await cache.invalidateQueries({ queryKey: ["admin-references"] });
            await cache.invalidateQueries({ queryKey: ["references"] });
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>{editing ? "Sửa thông tin" : "Thêm mới"}</h2>
        <label>
          Tên
          <input
            name="name"
            required
            maxLength={150}
            defaultValue={editing?.name}
          />
        </label>
        <label>
          Mã đường dẫn
          <input
            name="slug"
            required
            maxLength={150}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            defaultValue={editing?.slug}
          />
        </label>
        <Button disabled={busy}>Lưu</Button>
        {editing && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setEditing(null)}
          >
            Hủy sửa
          </Button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {q.isPending ? (
        <p>Đang tải…</p>
      ) : q.isError ? (
        <p role="alert">Chưa tải được dữ liệu.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Tên</th>
                <th>Mã đường dẫn</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{r.slug}</td>
                  <td>
                    <Button variant="ghost" onClick={() => setEditing(r)}>
                      Sửa
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          !window.confirm(
                            `Xóa ${r.name}? Chỉ xóa khi chưa có sản phẩm sử dụng.`,
                          )
                        )
                          return;
                        setBusy(true);
                        try {
                          await api.delete(`/admin/references/${kind}/${r.id}`);
                          await q.refetch();
                        } catch (err) {
                          setError(errorMessage(err));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Xóa
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!q.data.length && <p>Chưa có dữ liệu.</p>}
        </div>
      )}
    </>
  );
}
