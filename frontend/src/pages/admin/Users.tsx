import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import type { User } from "../../api/types";
import { useAuth } from "../../store/auth";
import { errorMessage } from "../../api/client";
import { Button, Pagination, State, useToast } from "../../components/ui";
import { Heading, Confirm } from "../../features/admin/common";
const roles = {
  ROLE_CUSTOMER: "Khách hàng",
  ROLE_ADMIN: "Quản lý",
};
export default function Users() {
  const self = useAuth((s) => s.user),
    [page, setPage] = useState(0),
    [action, setAction] = useState<{
      user: User;
      role?: string;
      enabled?: boolean;
    } | null>(null),
    [busy, setBusy] = useState(false),
    show = useToast((s) => s.show);
  const q = useQuery({
    queryKey: ["admin-users", page],
    queryFn: () => adminApi.users(page),
  });
  async function apply() {
    if (!action) return;
    setBusy(true);
    try {
      if (action.role) await adminApi.role(action.user.id, action.role);
      else await adminApi.enabled(action.user.id, !!action.enabled);
      await q.refetch();
      setAction(null);
      show("Đã cập nhật tài khoản.");
    } catch (e) {
      show(errorMessage(e));
      void q.refetch();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading title="Người dùng" />
      <p>
        Chỉ ADMIN. Không thể tự khóa hoặc tự hạ quyền; server kiểm tra lại mọi
        yêu cầu.
      </p>
      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : q.isError ? (
        <State
          title="Chưa tải được người dùng"
          retry={() => void q.refetch()}
        />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Tài khoản</th>
                  <th>Email</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {q.data.content.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.fullName}</strong>
                      <small>
                        {u.username}
                        {u.id === self?.id ? " · Bạn" : ""}
                      </small>
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        aria-label={`Vai trò ${u.username}`}
                        value={u.role}
                        disabled={busy || u.id === self?.id}
                        onChange={(e) =>
                          setAction({ user: u, role: e.target.value })
                        }
                      >
                        {Object.entries(roles).map(([role, title]) => (
                          <option key={role} value={role}>
                            {title}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        disabled={busy || u.id === self?.id}
                        onClick={() =>
                          setAction({ user: u, enabled: !u.enabled })
                        }
                      >
                        {u.enabled ? "Khóa tài khoản" : "Mở khóa"}
                      </Button>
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
      <Confirm
        title="Thay đổi quyền truy cập"
        open={!!action}
        onClose={() => setAction(null)}
        onConfirm={() => void apply()}
        busy={busy}
      >
        {action?.user.username}:{" "}
        {action?.role
          ? `chuyển thành ${roles[action.role as keyof typeof roles]}`
          : action?.enabled
            ? "mở khóa"
            : "khóa tài khoản"}
        . Thay đổi có hiệu lực ở các yêu cầu tiếp theo.
      </Confirm>
    </>
  );
}
