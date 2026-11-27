import { Link } from "react-router-dom";
import { useTitle } from "../hooks/useTitle";
import { useAuth } from "../store/auth";
export function StatusPage({ code = 404 }: { code?: 401 | 403 | 404 }) {
  useTitle(String(code));
  return (
    <div className="status-page container">
      <span className="status-number">{code}</span>
      <span className="eyebrow">CÓ LẼ BẠN ĐANG RẼ SANG MỘT LỐI KHÁC</span>
      <h1>
        {code === 401
          ? "Đăng nhập để tiếp tục"
          : code === 403
            ? "Bạn chưa có quyền truy cập"
            : "Chưa tìm thấy cung đường này"}
      </h1>
      <p>
        {code === 401
          ? "Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại để tiếp tục."
          : code === 403
            ? "Tài khoản hiện tại không có quyền sử dụng chức năng này."
            : "Trang bạn tìm có thể đã thay đổi. Hãy bắt đầu lại từ trang chủ."}
      </p>
      <Link className="button primary" to={code === 401 ? "/dang-nhap" : "/"}>
        {code === 401 ? "Đăng nhập" : "Về trang chủ"}
      </Link>
    </div>
  );
}
export function AccountPage() {
  useTitle("Tài khoản");
  const user = useAuth((s) => s.user);
  return (
    <div className="container section narrow">
      <span className="eyebrow">TÀI KHOẢN CỦA BẠN</span>
      <h1>Xin chào, {user?.fullName}</h1>
      <dl className="specs">
        <div>
          <dt>Tên đăng nhập</dt>
          <dd>{user?.username}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{user?.email}</dd>
        </div>
        <div>
          <dt>Vai trò</dt>
          <dd>{user?.role === "ROLE_ADMIN" ? "Người bán" : "Khách hàng"}</dd>
        </div>
      </dl>
      <p>Thông tin tài khoản của bạn được đồng bộ từ MotoShop.</p>
    </div>
  );
}
export function StaffPage() {
  useTitle("Khu nhân viên");
  return (
    <div className="container section narrow">
      <span className="eyebrow">KHU VỰC NHÂN VIÊN</span>
      <h1>Chào mừng đội ngũ MotoShop</h1>
      <p>Chúc bạn một ngày làm việc hiệu quả cùng MotoShop.</p>
      <Link className="button secondary" to="/">
        Về cửa hàng
      </Link>
    </div>
  );
}
