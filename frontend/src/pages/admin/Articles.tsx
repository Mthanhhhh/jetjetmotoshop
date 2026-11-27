import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminArticle } from "../../api/admin";
import { errorMessage } from "../../api/client";
import {
  Button,
  Modal,
  Pagination,
  State,
  useToast,
} from "../../components/ui";
import { Heading, Badge, Confirm } from "../../features/admin/common";
import { Link } from "react-router-dom";
export default function Articles() {
  const [page, setPage] = useState(0),
    [editing, setEditing] = useState<AdminArticle | "new" | null>(null),
    [archive, setArchive] = useState<AdminArticle | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    show = useToast((s) => s.show),
    cache = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-articles", page],
    queryFn: () => adminApi.articles(page),
  });
  const current = editing && editing !== "new" ? editing : undefined;
  async function refresh() {
    await q.refetch();
    await cache.invalidateQueries({ queryKey: ["articles"] });
    await cache.invalidateQueries({ queryKey: ["article"] });
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget),
      value = (k: string) => String(f.get(k) || "").trim();
    try {
      await adminApi.saveArticle(
        {
          slug: value("slug"),
          title: value("title"),
          type: value("type"),
          status: value("status"),
          content: value("content"),
        },
        current?.id,
      );
      await refresh();
      setEditing(null);
      show("Đã lưu bài viết. Admin có thể reindex để cập nhật RAG.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function hide() {
    if (!archive) return;
    setBusy(true);
    try {
      await adminApi.archiveArticle(archive.id);
      await refresh();
      setArchive(null);
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading title="Bài viết">
        <Button
          onClick={() => {
            setError("");
            setEditing("new");
          }}
        >
          Thêm bài viết
        </Button>
      </Heading>
      <p>
        Nội dung được hiển thị như văn bản an toàn. Sau thay đổi, ADMIN chạy
        Reindex để cập nhật nguồn RAG.
      </p>
      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : q.isError ? (
        <State title="Chưa tải được bài viết" retry={() => void q.refetch()} />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Tiêu đề / Slug</th>
                  <th>Loại</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {q.data.content.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.title}</strong>
                      <small>{a.slug}</small>
                    </td>
                    <td>{a.type}</td>
                    <td>
                      <Badge status={a.status} />
                    </td>
                    <td>
                      <div className="admin-actions">
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setError("");
                            setEditing(a);
                          }}
                        >
                          Sửa
                        </Button>
                        {a.status === "ACTIVE" && (
                          <Link to={`/bai-viet/${a.slug}`}>Xem công khai</Link>
                        )}
                        <Button
                          variant="ghost"
                          disabled={a.status === "ARCHIVED"}
                          onClick={() => setArchive(a)}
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
          <Pagination
            page={page}
            pages={q.data.totalPages}
            onChange={setPage}
          />
        </>
      )}
      <Modal
        title={current ? "Sửa bài viết" : "Thêm bài viết"}
        open={!!editing}
        onClose={() => {
          if (!busy) setEditing(null);
        }}
      >
        {editing && (
          <form
            className="form-stack"
            key={current?.id || "new"}
            onSubmit={(e) => void save(e)}
          >
            <label>
              Tiêu đề
              <input
                name="title"
                required
                maxLength={200}
                defaultValue={current?.title}
              />
            </label>
            <label>
              Slug bài viết
              <input
                name="slug"
                required
                maxLength={220}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                defaultValue={current?.slug}
              />
            </label>
            <label>
              Loại nội dung
              <select
                aria-label="Loại nội dung"
                name="type"
                defaultValue={current?.type || "ARTICLE"}
              >
                <option value="ARTICLE">Tin tức</option>
                <option value="POLICY">Chính sách</option>
                <option value="FAQ">FAQ</option>
              </select>
            </label>
            <label>
              Trạng thái bài
              <select
                aria-label="Trạng thái bài"
                name="status"
                defaultValue={current?.status || "DRAFT"}
              >
                <option value="DRAFT">Nháp</option>
                <option value="ACTIVE">Công khai</option>
                <option value="ARCHIVED">Ẩn</option>
              </select>
            </label>
            <label>
              Nội dung
              <textarea
                name="content"
                rows={9}
                required
                maxLength={50000}
                defaultValue={current?.content}
              />
            </label>
            {error && (
              <p role="alert" className="field-error">
                {error}
              </p>
            )}
            <Button disabled={busy}>
              {busy ? "Đang lưu…" : "Lưu bài viết"}
            </Button>
          </form>
        )}
      </Modal>
      <Confirm
        title="Ẩn bài viết"
        open={!!archive}
        onClose={() => setArchive(null)}
        onConfirm={() => void hide()}
        busy={busy}
      >
        Bài {archive?.title} sẽ không còn công khai; dữ liệu vẫn được giữ.
      </Confirm>
    </>
  );
}
