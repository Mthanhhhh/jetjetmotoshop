import { useEffect, lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { loadMediaUrls } from "../features/catalog/mediaUrls";
import { startTracking } from "../features/tracking/tracker";
import { refreshSession } from "../api/client";
import { useAuth } from "../store/auth";
import { Layout } from "../components/Layout";
const CloudinaryMedia = lazy(() => import("../pages/admin/CloudinaryMedia"));
const AdminLayout = lazy(() => import("../features/admin/AdminLayout"));
const Dashboard = lazy(() => import("../pages/admin/Dashboard"));
const Analytics = lazy(() =>
  import("../pages/admin/Dashboard").then((m) => ({
    default: m.AnalyticsPage,
  })),
);
const Commerce = lazy(() => import("../pages/admin/Commerce"));
const SaleDocumentPage = lazy(() => import("../pages/SaleDocumentPage"));
const StoreOperations = lazy(() => import("../pages/admin/StoreOperations"));
const AdminProducts = lazy(() => import("../pages/admin/Products"));
const ProductEditor = lazy(() => import("../pages/admin/ProductEditor"));
const AdminOrders = lazy(() => import("../pages/admin/Orders"));
const AdminOrder = lazy(() =>
  import("../pages/admin/Orders").then((m) => ({
    default: m.AdminOrderDetail,
  })),
);
const AdminConsultations = lazy(() => import("../pages/admin/Consultations"));
const AdminArticles = lazy(() => import("../pages/admin/Articles"));
import { PasswordRecovery } from "../features/account/AccountSecurity";
const References = lazy(() => import("../pages/admin/References"));
const Reviews = lazy(() => import("../pages/admin/Reviews"));
const PasswordResets = lazy(() => import("../pages/admin/PasswordResets"));
const Audit = lazy(() => import("../pages/admin/Audit"));
const AdminUsers = lazy(() => import("../pages/admin/Users"));
const Reindex = lazy(() => import("../pages/admin/Reindex"));
const HomePage = lazy(() => import("../pages/HomePage"));
const CatalogPage = lazy(() => import("../pages/CatalogPage"));
const ProductPage = lazy(() => import("../pages/ProductPage"));
const SearchPage = lazy(() => import("../pages/SearchPage"));
const AuthPage = lazy(() => import("../pages/AuthPage"));
const CartPage = lazy(() => import("../pages/CartPage"));
const CheckoutPage = lazy(() => import("../pages/CheckoutPage"));
const OrdersPage = lazy(() => import("../pages/OrdersPage"));
const OrderPage = lazy(() =>
  import("../pages/OrdersPage").then((m) => ({ default: m.OrderPage })),
);
const ProfilePage = lazy(() => import("../pages/ProfilePage"));
const ContactPage = lazy(() => import("../pages/ContactPage"));
import { AboutPage, ArticlesPage, ArticlePage } from "../pages/ContentPages";
import { StatusPage } from "../pages/StatusPage";
import { ProtectedRoute } from "./ProtectedRoute";
export function App() {
  const ready = useAuth((s) => s.ready);
  useEffect(() => {
    void refreshSession().catch(() => {});
    void loadMediaUrls().catch(() => {});
    return startTracking();
  }, []);
  if (!ready)
    return (
      <div className="boot-screen" role="status">
        <strong>
          MOTO<span>SHOP</span>
        </strong>
        <p>Đang chuẩn bị hành trình…</p>
      </div>
    );
  return (
    <Suspense
      fallback={
        <div className="container section" role="status">
          Đang tải trang…
        </div>
      }
    >
      <Routes>
        <Route element={<ProtectedRoute roles={["ROLE_ADMIN"]} />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="media" element={<CloudinaryMedia />} />
            <Route path="references" element={<References />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="password-resets" element={<PasswordResets />} />
            <Route path="history" element={<Audit />} />
            <Route path="store" element={<StoreOperations />} />
            <Route path="commerce" element={<Commerce />} />
            <Route path="products/new" element={<ProductEditor />} />
            <Route path="products/:id/edit" element={<ProductEditor />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="orders/:id" element={<AdminOrder />} />
            <Route path="consultations" element={<AdminConsultations />} />
            <Route path="articles" element={<AdminArticles />} />
            <Route element={<ProtectedRoute roles={["ROLE_ADMIN"]} />}>
              <Route path="users" element={<AdminUsers />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="ai" element={<Reindex />} />
            </Route>
            <Route path="*" element={<StatusPage />} />
          </Route>
        </Route>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="xe-may" element={<CatalogPage key="motorbikes" />} />
          <Route
            path="phu-kien"
            element={<CatalogPage key="accessories" accessories />}
          />
          <Route path="tim-kiem" element={<SearchPage />} />
          <Route path="san-pham/:slug" element={<ProductPage />} />
          <Route path="gioi-thieu" element={<AboutPage />} />
          <Route path="tin-tuc" element={<ArticlesPage key="news" />} />
          <Route
            path="chinh-sach"
            element={<ArticlesPage key="policies" policies />}
          />
          <Route path="bai-viet/:slug" element={<ArticlePage />} />
          <Route path="lien-he" element={<ContactPage />} />
          <Route path="khoi-phuc-mat-khau" element={<PasswordRecovery />} />
          <Route path="dang-nhap" element={<AuthPage key="login" />} />
          <Route
            path="dang-ky"
            element={<AuthPage key="register" register />}
          />
          <Route path="gio-hang" element={<CartPage />} />
          <Route element={<ProtectedRoute roles={["ROLE_CUSTOMER"]} />}>
            <Route path="thanh-toan" element={<CheckoutPage />} />
            <Route path="don-hang" element={<OrdersPage />} />
            <Route path="don-hang/:id" element={<OrderPage />} />
          </Route>
          <Route path="401" element={<StatusPage code={401} />} />
          <Route path="403" element={<StatusPage code={403} />} />
          <Route element={<ProtectedRoute />}>
            <Route path="tai-khoan" element={<ProfilePage />} />
            <Route path="chung-tu/:id" element={<SaleDocumentPage />} />
            <Route path="ho-so" element={<ProfilePage />} />
          </Route>
          <Route element={<ProtectedRoute roles={["ROLE_ADMIN"]} />}>
            <Route
              path="khu-nhan-vien"
              element={<Navigate to="/admin" replace />}
            />
          </Route>
          <Route path="*" element={<StatusPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
