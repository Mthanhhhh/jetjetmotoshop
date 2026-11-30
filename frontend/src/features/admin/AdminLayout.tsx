import { Toast } from "../../components/ui";
import { NavLink, Outlet, Link } from "react-router-dom";
import { useAuth } from "../../store/auth";
import { useTitle } from "../../hooks/useTitle";
export default function AdminLayout() {
  useTitle("Quản trị MotoShop");
  const user = useAuth((s) => s.user);
  const links = [
    ["/admin", "Tổng quan"],
    ["/admin/products", "Sản phẩm"],
    ["/admin/media", "Ảnh / Cloudinary"],
    ["/admin/references", "Danh mục / Thương hiệu"],
    ["/admin/reviews", "Đánh giá"],
    ["/admin/history", "Tra cứu lịch sử"],
    ["/admin/password-resets", "Khôi phục tài khoản"],
    ["/admin/orders", "Đơn hàng"],
    ["/admin/store", "Kho và hậu mãi"],
    ["/admin/commerce", "Bán hàng / chăm sóc xe"],
    ["/admin/consultations", "Yêu cầu tư vấn"],
    ["/admin/articles", "Bài viết"],
    ...(user?.role === "ROLE_ADMIN"
      ? [
          ["/admin/users", "Người dùng"],
          ["/admin/analytics", "Analytics hành vi"],
          ["/admin/ai", "AI / nhật ký tư vấn"],
        ]
      : []),
  ];
  return (
    <div className="admin-shell">
      <a className="skip-link" href="#admin-main">
        Đến nội dung quản trị
      </a>
      <aside className="admin-sidebar">
        <Link className="admin-brand" to="/admin">
          MOTO<span>SHOP</span>
          <small>KHÔNG GIAN QUẢN TRỊ</small>
        </Link>
        <nav aria-label="Menu quản trị">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/admin"}>
              {label}
            </NavLink>
          ))}
        </nav>
        <Link className="admin-store" to="/">
          Về cửa hàng
        </Link>
      </aside>
      <div className="admin-workspace">
        <header className="admin-topbar">
          <span>Quản lý rõ ràng. Đồng hành bền lâu.</span>
          <Link to="/tai-khoan">{user?.fullName} · Quản lý</Link>
        </header>
        <main id="admin-main" className="admin-main" tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="admin-foot">
          MotoShop · Quản lý cửa hàng · Thu và hoàn tiền mặt
        </footer>
      </div>
      <Toast />
    </div>
  );
}
