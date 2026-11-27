import { usePageTracking } from "../hooks/usePageTracking";
import { clearTracking } from "../features/tracking/tracker";
import { rotateIdentity } from "../features/tracking/identity";
import { ChatWidget } from "../features/chat/ChatWidget";
import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  Search,
  Menu,
  X,
  UserRound,
  LogOut,
  ShieldCheck,
  Phone,
  MapPin,
  Bike,
  SlidersHorizontal,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../store/auth";
import { logout, errorMessage, api } from "../api/client";
import { Button, Toast, useToast } from "./ui";
import {
  anonymousId,
  sessionId,
  trackingConsent,
} from "../features/tracking/identity";
const links = [
  ["/xe-may", "Xe máy"],
  ["/phu-kien", "Phụ kiện"],
  ["/gioi-thieu", "Về MotoShop"],
  ["/tin-tuc", "Góc đam mê"],
  ["/chinh-sach", "Chính sách"],
];
export function Layout() {
  usePageTracking();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuth((s) => s.user);
  const cache = useQueryClient();
  const show = useToast((s) => s.show);
  useEffect(() => {
    window.scrollTo(0, 0);
    const main = document.getElementById("main");
    main?.focus({ preventScroll: true });
  }, [location.pathname]);
  async function signOut() {
    try {
      clearTracking();
      await logout();
      rotateIdentity();
      window.dispatchEvent(new Event("motoshop:logout"));
      cache.clear();
      try {
        localStorage.removeItem("motoshop.anonymousId");
        localStorage.removeItem("motoshop.consent");
      } catch {
        /* Trình duyệt có thể chặn storage. */
      }
      navigate("/");
      show("Bạn đã đăng xuất.");
    } catch (error) {
      show(errorMessage(error));
    }
  }
  return (
    <>
      <a href="#main" className="skip-link">
        Đến nội dung chính
      </a>
      <div className="announcement">
        <span>KHỞI ĐẦU CHO MỌI HÀNH TRÌNH</span>
        <span>
          <MapPin size={13} /> Môi trường chạy thử · Danh mục từ nguồn công khai
        </span>
      </div>
      <header className="header">
        <div className="container header-main">
          <Link to="/" className="logo" aria-label="MotoShop — Trang chủ">
            <span className="logo-icon">
              <Bike size={27} />
            </span>
            MOTO<span>SHOP</span>
            <i>ĐỒNG HÀNH CÙNG BẠN</i>
          </Link>
          <form
            className="header-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              navigate(`/tim-kiem?q=${encodeURIComponent(keyword.trim())}`);
              setOpen(false);
            }}
          >
            <Search size={19} />
            <input
              aria-label="Tìm xe máy, phụ kiện"
              placeholder="Bạn đang tìm chiếc xe nào?"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              maxLength={200}
            />
            <button type="submit" aria-label="Tìm kiếm">
              <SlidersHorizontal size={18} />
            </button>
          </form>
          <div className="header-actions">
            {user ? (
              <>
                <Link className="account-link" to="/tai-khoan">
                  <UserRound size={20} />
                  <span>{user.fullName}</span>
                </Link>
                <button
                  className="icon-button"
                  onClick={() => void signOut()}
                  aria-label="Đăng xuất"
                >
                  <LogOut size={19} />
                </button>
              </>
            ) : (
              <Link className="account-link" to="/dang-nhap">
                <UserRound size={21} />
                <span>Đăng nhập</span>
              </Link>
            )}
            <button
              className="icon-button mobile-menu"
              aria-label={open ? "Đóng menu" : "Mở menu"}
              aria-expanded={open}
              aria-controls="main-menu"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <nav
          id="main-menu"
          className={`main-nav ${open ? "open" : ""}`}
          aria-label="Menu chính"
        >
          <div className="container nav-inner">
            <div className="nav-links">
              {links.map(([url, title]) => (
                <NavLink key={url} to={url} onClick={() => setOpen(false)}>
                  {title}
                </NavLink>
              ))}
              <NavLink to="/lien-he" onClick={() => setOpen(false)}>
                Liên hệ
              </NavLink>
              {user && user.role === "ROLE_ADMIN" && (
                <NavLink to="/admin" onClick={() => setOpen(false)}>
                  Quản trị
                </NavLink>
              )}
            </div>
            <div className="shopping-nav">
              <NavLink to="/gio-hang">Giỏ hàng</NavLink>
              {user?.role === "ROLE_CUSTOMER" && (
                <NavLink to="/don-hang">Đơn của tôi</NavLink>
              )}
            </div>
            <span className="nav-note">
              <ShieldCheck size={16} /> An tâm trên mọi cung đường
            </span>
          </div>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <Link to="/" className="footer-brand">
              MOTO<span>SHOP</span>
            </Link>
            <p>
              Chọn đúng chiếc xe.
              <br />
              Sẵn sàng cho hành trình của riêng bạn.
            </p>
            <p className="fine-print">
              Danh mục tham khảo từ website hãng và nhà bán lẻ. Giá được ghi
              nhận tại thời điểm thu thập; tồn kho dùng để chạy thử.
            </p>
          </div>
          <div>
            <h3>Khám phá</h3>
            <Link to="/xe-may">Xe máy</Link>
            <Link to="/phu-kien">Phụ kiện</Link>
            <Link to="/tin-tuc">Góc đam mê</Link>
          </div>
          <div>
            <h3>Đồng hành</h3>
            <Link to="/gioi-thieu">Về MotoShop</Link>
            <Link to="/chinh-sach">Chính sách & bảo hành</Link>
            <Link to="/lien-he">Liên hệ cửa hàng</Link>
          </div>
          <div>
            <h3>Ghé thăm chúng tôi</h3>
            <p>
              <MapPin size={17} /> Không gian cửa hàng demo, TP. Hồ Chí Minh
            </p>
            <p>
              <Phone size={17} /> Liên hệ qua trang tư vấn
            </p>
            <span className="footer-pill">THIẾT KẾ CHO NHỮNG HÀNH TRÌNH</span>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>
            © {new Date().getFullYear()} MotoShop. Dự án môn Lập trình WWW Java.
          </span>
          <span>VIỆT NAM / TIẾNG VIỆT</span>
        </div>
      </footer>
      <ChatWidget />
      <ConsentBanner />
      <Toast />
    </>
  );
}
function ConsentBanner() {
  const [visible, setVisible] = useState(() => {
    try {
      return !localStorage.getItem("motoshop.consent");
    } catch {
      return true;
    }
  });
  useEffect(() => {
    const reset = () => setVisible(true);
    window.addEventListener("motoshop:logout", reset);
    return () => window.removeEventListener("motoshop:logout", reset);
  }, []);
  const [busy, setBusy] = useState(false);
  const show = useToast((s) => s.show);
  const cache = useQueryClient();
  async function choose(consent: boolean) {
    setBusy(true);
    if (!consent) {
      try {
        localStorage.setItem("motoshop.consent", "no");
      } catch {
        /* optional */
      }
      window.dispatchEvent(new Event("motoshop:consent"));
    }
    try {
      const id = anonymousId();
      if (id) {
        await api.post(
          "/track/consent",
          {
            anonymousId: id,
            sessionId: sessionId(),
            consent,
          },
          { headers: { "X-Requested-With": "MotoShop" } },
        );
      }
      try {
        localStorage.setItem("motoshop.consent", consent ? "yes" : "no");
      } catch {
        /* Không bắt buộc storage. */
      }
      window.dispatchEvent(new Event("motoshop:consent"));
      setVisible(false);
      void cache.invalidateQueries({ queryKey: ["recommendations"] });
    } catch (error) {
      show(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return visible ? (
    <aside className="consent" aria-label="Lựa chọn theo dõi">
      <div>
        <strong>Trải nghiệm theo cách của bạn</strong>
        <p>
          Cho phép lưu hành vi xem hàng để gợi ý phù hợp hơn. Bạn vẫn xem hàng
          bình thường khi từ chối.
        </p>
      </div>
      <div>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void choose(false)}
        >
          Từ chối
        </Button>
        <Button disabled={busy} onClick={() => void choose(true)}>
          Đồng ý
        </Button>
      </div>
    </aside>
  ) : (
    <button className="privacy-link" onClick={() => setVisible(true)}>
      Tùy chọn riêng tư{trackingConsent() ? " · Đã đồng ý" : ""}
    </button>
  );
}
