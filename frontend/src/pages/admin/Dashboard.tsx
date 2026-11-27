import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "../../api/admin";
import { useAuth } from "../../store/auth";
import { State } from "../../components/ui";
import { Heading, Bars, statusLabel } from "../../features/admin/common";
import { money } from "../../utils/format";
function useRange() {
  const [days, setDays] = useState(7);
  const range = useMemo(() => {
    const to = new Date();
    return {
      from: new Date(to.getTime() - days * 86400000).toISOString(),
      to: to.toISOString(),
    };
  }, [days]);
  return { days, setDays, range };
}
export default function Dashboard() {
  const { days, setDays, range } = useRange(),
    user = useAuth((s) => s.user);
  const q = useQuery({
    queryKey: ["admin-sales", range],
    queryFn: () => adminApi.sales(range),
  });
  return (
    <>
      <Heading title="Tổng quan">
        <label>
          Khoảng thời gian
          <select
            aria-label="Khoảng thống kê"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} ngày gần đây
              </option>
            ))}
          </select>
        </label>
      </Heading>
      <section>
        <h2>Bán hàng</h2>
        <p>
          Tiền mặt đã thu trừ tiền đã hoàn, theo ngày thực hiện phiếu thu và
          phiếu hoàn theo giờ Việt Nam.
        </p>
        {q.isPending ? (
          <p role="status">Đang tải thống kê bán hàng…</p>
        ) : q.isError ? (
          <State
            title="Chưa tải được thống kê bán hàng"
            retry={() => void q.refetch()}
          />
        ) : (
          <>
            <div className="admin-metrics">
              <div className="card">
                <span>Doanh thu mô phỏng đã xác nhận</span>
                <strong>
                  {money(q.data.revenue.reduce((s, r) => s + r.amount, 0))}
                </strong>
              </div>
              <div className="card">
                <span>Đơn tạo trong kỳ</span>
                <strong>
                  {q.data.statuses.reduce((s, r) => s + r.count, 0)}
                </strong>
              </div>
            </div>
            <div className="admin-charts">
              <Bars
                title="Doanh thu mô phỏng theo ngày tạo đơn"
                rows={q.data.revenue.map((r) => ({
                  label: r.day,
                  value: r.amount,
                }))}
                currency
              />
              <Bars
                title="Đơn hàng theo trạng thái"
                rows={q.data.statuses.map((r) => ({
                  label: statusLabel[r.status] || r.status,
                  value: r.count,
                }))}
              />
            </div>
          </>
        )}
      </section>
      {user?.role === "ROLE_ADMIN" && <BehaviorPanel range={range} />}
    </>
  );
}
function BehaviorPanel({ range }: { range: { from: string; to: string } }) {
  const q = useQuery({
    queryKey: ["admin-behavior", range],
    queryFn: () => adminApi.behavior(range),
  });
  return (
    <section className="admin-behavior">
      <h2>Hành vi người dùng</h2>
      <p>
        Dữ liệu tracking có consent; phễu theo phiên quan sát được, PURCHASE là
        tạo đơn thành công. Không thay thế báo cáo bán hàng.
      </p>
      {q.isPending ? (
        <p role="status">Đang tải hành vi…</p>
      ) : q.isError ? (
        <State title="Chưa tải được analytics" retry={() => void q.refetch()} />
      ) : (
        <>
          <div className="admin-metrics">
            <div className="card">
              <span>CTR gợi ý</span>
              <strong>{(q.data.ctr.ctr * 100).toFixed(1)}%</strong>
              <small>
                {q.data.ctr.clicks} click / {q.data.ctr.impressions} impression
              </small>
            </div>
          </div>
          <div className="admin-charts">
            <Bars
              title="Phễu chuyển đổi theo phiên"
              rows={[
                { label: "Xem sản phẩm", value: q.data.funnel.view },
                { label: "Thêm giỏ", value: q.data.funnel.addToCart },
                { label: "Bắt đầu đặt", value: q.data.funnel.checkout },
                { label: "Tạo đơn", value: q.data.funnel.purchase },
              ]}
            />
            <Bars
              title="Sản phẩm được xem nhiều"
              rows={q.data.products.map((r) => ({
                label: `Sản phẩm #${r.productId}`,
                value: r.views,
              }))}
            />
            <Bars
              title="Từ khóa được tìm nhiều"
              rows={q.data.keywords.map((r) => ({
                label: r.keyword,
                value: r.searches,
              }))}
            />
          </div>
        </>
      )}
    </section>
  );
}
export function AnalyticsPage() {
  const { days, setDays, range } = useRange();
  return (
    <>
      <Heading title="Analytics hành vi">
        <select
          aria-label="Khoảng thống kê hành vi"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n} ngày
            </option>
          ))}
        </select>
      </Heading>
      <BehaviorPanel range={range} />
    </>
  );
}
