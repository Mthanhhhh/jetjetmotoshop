import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../store/auth";
import type { Role } from "../api/types";
import { State } from "../components/ui";
export function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const { ready, user } = useAuth();
  const location = useLocation();
  if (!ready) return <State title="Đang khôi phục phiên…" />;
  if (!user)
    return (
      <Navigate to="/dang-nhap" state={{ from: location.pathname }} replace />
    );
  const allowed =
    !roles ||
    roles.includes(user.role) ||
    (user.role === "ROLE_ADMIN" && roles.includes("ROLE_ADMIN"));
  return allowed ? <Outlet /> : <Navigate to="/403" replace />;
}
