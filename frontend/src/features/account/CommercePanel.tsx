import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../../api/client";
import { useAuth } from "../../store/auth";
import { Button } from "../../components/ui";
import { money } from "../../utils/format";

export type Row = Record<string, string | number | boolean | null>;
export const states: Record<string, string> = {
  REQUESTED: "Chờ tiếp nhận",
  CONFIRMED: "Đã xác nhận",
  DONE: "Hoàn tất",
  NO_SHOW: "Khách chưa đến",
  CANCELLED: "Đã hủy",
  OPEN: "Mới",
  IN_PROGRESS: "Đang hỗ trợ",
  RESOLVED: "Đã giải quyết",
  CLOSED: "Đã đóng",
  SCHEDULED: "Đã hẹn",
  RECEIVED: "Đã nhận",
  IN_REPAIR: "Đang sửa",
  WAITING_PARTS: "Chờ linh kiện",
  READY: "Sẵn sàng trả",
  RETURNED: "Đã trả khách",
  DRAFT: "Nháp",
  OFFERED: "Đang hiệu lực",
  ACCEPTED: "Đã chấp nhận",
  WITHDRAWN: "Đã thu hồi",
  DECLINED: "Đã từ chối",
  SENT: "Đã gửi",
  UNCONFIGURED: "Chưa kết nối email",
  NONE: "Không gửi email",
  PENDING: "Chờ gửi",
  RETRY: "Đang thử lại",
  FAILED: "Gửi thất bại",
};
export function display(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  const str = String(value);
  return (
    states[str] ||
    (/^\d{4}-\d\d-\d\d[T ]/.test(str)
      ? new Date(str).toLocaleString("vi-VN")
      : str)
  );
}
export function TicketThread({
  id,
  admin = false,
}: {
  id: number;
  admin?: boolean;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const base = admin ? "/admin" : "/me";
  const q = useQuery({
    queryKey: ["ticket-messages", id],
    queryFn: async () =>
      (await api.get<Row[]>(`${base}/commerce/tickets/${id}/messages`)).data,
  });
  return (
    <section className="form-stack">
      <h3>Trao đổi hỗ trợ #{id}</h3>
      {q.isPending && <p>Đang tải trao đổi…</p>}
      {q.isError && (
        <Button onClick={() => void q.refetch()}>Tải lại trao đổi</Button>
      )}
      {q.data?.map((m) => (
        <blockquote key={String(m.id)}>
          <strong>{String(m.author || "Hội thoại được chuyển")}</strong>
          <p style={{ whiteSpace: "pre-wrap" }}>{String(m.content)}</p>
          <small>{display(m.created_at)}</small>
        </blockquote>
      ))}
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setBusy(true);
          try {
            await api.post(`${base}/commerce/tickets/${id}/messages`, {
              content: new FormData(form).get("content"),
            });
            form.reset();
            await q.refetch();
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Nội dung trao đổi
          <textarea name="content" required maxLength={5000} />
        </label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>Gửi trao đổi</Button>
      </form>
    </section>
  );
}
export function ServiceDetails({
  id,
  admin = false,
}: {
  id: number;
  admin?: boolean;
}) {
  const q = useQuery({
    queryKey: ["service-details", id],
    queryFn: async () =>
      (
        await api.get<{
          parts: Row[];
          history: Row[];
          cash: Row[];
          total: number;
        }>(`${admin ? "/admin" : "/me"}/commerce/services/${id}/details`)
      ).data,
  });
  if (q.isPending) return <p>Đang tải phiếu…</p>;
  if (q.isError)
    return <Button onClick={() => void q.refetch()}>Thử tải lại phiếu</Button>;
  return (
    <section className="form-stack">
      <h3>Chi tiết dịch vụ #{id}</h3>
      {q.data?.parts.map((p) => (
        <p key={String(p.id)}>
          {String(p.description)} × {String(p.quantity)} ·{" "}
          {money(Number(p.unit_price) * Number(p.quantity))}
        </p>
      ))}
      <strong>Tổng tiền: {money(q.data?.total || 0)}</strong>
      <h4>Lịch sử xử lý</h4>
      {q.data?.history.map((h, n) => (
        <p key={n}>
          {display(h.created_at)} · {display(h.status)} · {String(h.note || "")}
        </p>
      ))}
      <h4>Sổ tiền mặt</h4>
      {q.data?.cash.map((c) => (
        <p key={String(c.id)}>
          Phiếu #{String(c.id)} · {money(Number(c.amount))} · {String(c.reason)}{" "}
          · {display(c.created_at)}
        </p>
      ))}
    </section>
  );
}
export function RescheduleForm({
  id,
  admin = false,
}: {
  id: number;
  admin?: boolean;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const cache = useQueryClient();
  return (
    <details>
      <summary>Đổi lịch hẹn</summary>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          try {
            await api.put(
              `${admin ? "/admin" : "/me"}/commerce/appointments/${id}/schedule`,
              {
                startsAt: new Date(String(f.get("startsAt"))).toISOString(),
                endsAt: new Date(String(f.get("endsAt"))).toISOString(),
              },
            );
            await cache.invalidateQueries({
              queryKey: [admin ? "admin-commerce" : "my-commerce"],
            });
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Bắt đầu mới
          <input name="startsAt" type="datetime-local" required />
        </label>
        <label>
          Kết thúc mới
          <input name="endsAt" type="datetime-local" required />
        </label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>Gửi lịch mới để xác nhận</Button>
      </form>
    </details>
  );
}
export function CommercePanel() {
  const user = useAuth((s) => s.user),
    cache = useQueryClient();
  const [tab, setTab] = useState("notifications"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [thread, setThread] = useState<number | null>(null);
  const q = useQuery({
    queryKey: ["my-commerce", user?.id, tab],
    queryFn: async () => (await api.get<Row[]>(`/me/commerce/${tab}`)).data,
  });
  const vehicles = useQuery({
    queryKey: ["my-vehicles", user?.id],
    enabled: user?.role === "ROLE_CUSTOMER",
    queryFn: async () => (await api.get<Row[]>("/me/commerce-vehicles")).data,
  });
  async function act(
    path: string,
    body?: unknown,
    method: "post" | "patch" | "delete" = "post",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await (method === "delete"
        ? api.delete(path)
        : api[method](path, body));
      await cache.invalidateQueries({ queryKey: ["my-commerce"] });
      await cache.invalidateQueries({ queryKey: ["chat-order-drafts"] });
      if (path.endsWith("/prepare")) {
        setNotice(
          "Đã chuẩn bị báo giá. Hãy kiểm tra và xác nhận trong biểu mẫu đặt hàng bên dưới.",
        );
        const id = result.data?.draftId;
        requestAnimationFrame(() =>
          document
            .querySelector(`[data-draft-id="${id}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        );
      } else setNotice("Đã cập nhật.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const tabs =
    user?.role === "ROLE_CUSTOMER"
      ? {
          notifications: "Thông báo",
          quotes: "Báo giá riêng",
          appointments: "Lịch hẹn",
          services: "Dịch vụ xe",
          tickets: "Hỗ trợ",
        }
      : { notifications: "Thông báo" };
  return (
    <section className="card form-stack">
      <h2>Đồng hành cùng MotoShop</h2>
      <div
        className="commerce-tabs"
        role="group"
        aria-label="Dịch vụ tài khoản"
      >
        {Object.entries(tabs).map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? "primary" : "ghost"}
            onClick={() => {
              setTab(key);
              setThread(null);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {q.isPending && <p>Đang tải…</p>}
      {q.isError && (
        <Button onClick={() => void q.refetch()}>Tải lại danh sách</Button>
      )}
      {q.data?.length === 0 && (
        <p>Chưa có {tabs[tab as keyof typeof tabs]?.toLowerCase()}.</p>
      )}
      {q.data?.map((r) => (
        <article className="commerce-row" key={String(r.id)}>
          <strong>
            {String(
              r.title ||
                r.subject ||
                (tab === "quotes" ? `Báo giá #${r.id}` : `Phiếu #${r.id}`),
            )}
          </strong>
          <p>{String(r.content || r.issue || r.note || "")}</p>
          <p>
            {r.status && display(r.status)}{" "}
            {r.starts_at && ` · ${display(r.starts_at)}`}{" "}
            {r.expires_at && ` · Hết hạn ${display(r.expires_at)}`}
          </p>
          {tab === "notifications" && (
            <>
              {r.link && <Link to={String(r.link)}>Xem chi tiết</Link>}
              {!r.read_at && (
                <Button
                  disabled={busy}
                  variant="ghost"
                  onClick={() =>
                    void act(`/me/commerce/notifications/${r.id}/read`)
                  }
                >
                  Đánh dấu đã đọc
                </Button>
              )}
            </>
          )}
          {tab === "quotes" && (
            <>
              <p>
                {money(Number(r.unit_price))} × {String(r.quantity)}
              </p>
              {r.status === "OFFERED" && (
                <>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void act(`/me/commerce/quotes/${r.id}/prepare`)
                    }
                  >
                    Xem và xác nhận báo giá
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void act(
                        `/me/commerce/quotes/${r.id}`,
                        undefined,
                        "delete",
                      )
                    }
                  >
                    Từ chối
                  </Button>
                </>
              )}
            </>
          )}
          {tab === "appointments" &&
            ["REQUESTED", "CONFIRMED"].includes(String(r.status)) && (
              <RescheduleForm id={Number(r.id)} />
            )}
          {tab === "appointments" &&
            ["REQUESTED", "CONFIRMED"].includes(String(r.status)) && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void act(
                    `/me/commerce/appointments/${r.id}`,
                    { status: "CANCELLED" },
                    "patch",
                  )
                }
              >
                Hủy lịch hẹn
              </Button>
            )}
          {tab === "tickets" && (
            <>
              <Button variant="ghost" onClick={() => setThread(Number(r.id))}>
                Xem trao đổi
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void act(
                    `/me/commerce/tickets/${r.id}`,
                    { status: r.status === "CLOSED" ? "OPEN" : "CLOSED" },
                    "patch",
                  )
                }
              >
                {r.status === "CLOSED" ? "Mở lại" : "Đóng yêu cầu"}
              </Button>
            </>
          )}
          {tab === "services" && (
            <>
              <ServiceDetails id={Number(r.id)} />
              {["REQUESTED", "SCHEDULED"].includes(String(r.status)) && (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void act(
                      `/me/commerce/services/${r.id}`,
                      undefined,
                      "delete",
                    )
                  }
                >
                  Hủy yêu cầu trước tiếp nhận
                </Button>
              )}
            </>
          )}
        </article>
      ))}
      {thread && <TicketThread key={thread} id={thread} />}
      {tab === "appointments" && <AppointmentForm run={act} busy={busy} />}
      {tab === "tickets" && (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act("/me/commerce/tickets", {
              subject: f.get("subject"),
              message: f.get("message"),
              orderId: f.get("orderId") ? Number(f.get("orderId")) : null,
            });
          }}
        >
          <h3>Gửi yêu cầu hỗ trợ</h3>
          <label>
            Tiêu đề
            <input name="subject" required maxLength={200} />
          </label>
          <label>
            Mã đơn hàng (nếu có)
            <input name="orderId" type="number" min={1} />
          </label>
          <label>
            Nội dung
            <textarea name="message" required maxLength={5000} />
          </label>
          <Button disabled={busy}>Gửi yêu cầu</Button>
        </form>
      )}
      {tab === "services" && (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act("/me/commerce/services", {
              vehicleId: Number(f.get("vehicleId")),
              kind: f.get("kind"),
              odometer: Number(f.get("odometer")),
              scheduledAt: f.get("scheduledAt")
                ? new Date(String(f.get("scheduledAt"))).toISOString()
                : null,
              issue: f.get("issue"),
            });
          }}
        >
          <h3>Đăng ký dịch vụ sau bán</h3>
          {vehicles.isError && <p role="alert">Chưa tải được xe của bạn.</p>}
          <label>
            Xe đã nhận
            <select name="vehicleId" required>
              <option value="">Chọn xe</option>
              {vehicles.data?.map((v) => (
                <option key={String(v.id)} value={String(v.id)}>
                  {String(v.name)} · Số khung {String(v.chassis_number)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Dịch vụ
            <select name="kind">
              <option value="MAINTENANCE">Bảo dưỡng</option>
              <option value="REPAIR">Sửa chữa</option>
            </select>
          </label>
          <label>
            Số km hiện tại
            <input name="odometer" type="number" min={0} required />
          </label>
          <label>
            Lịch mong muốn
            <input name="scheduledAt" type="datetime-local" />
          </label>
          <label>
            Tình trạng / yêu cầu
            <textarea name="issue" required maxLength={2000} />
          </label>
          <Button disabled={busy || !vehicles.data?.length}>
            Gửi yêu cầu dịch vụ
          </Button>
        </form>
      )}
    </section>
  );
}
function AppointmentForm({
  run,
  busy,
}: {
  run: (p: string, b: unknown) => Promise<void>;
  busy: boolean;
}) {
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["appointment-products", search],
    queryFn: async () =>
      (
        await api.get<{ content: { id: number; name: string }[] }>(
          "/products",
          { params: { keyword: search, size: 30 } },
        )
      ).data,
  });
  const user = useAuth((s) => s.user);
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void run("/me/commerce/appointments", {
          productId: Number(f.get("productId")),
          kind: f.get("kind"),
          startsAt: new Date(String(f.get("start"))).toISOString(),
          endsAt: new Date(String(f.get("end"))).toISOString(),
          customerName: f.get("name"),
          phone: f.get("phone"),
          note: f.get("note"),
        });
      }}
    >
      <h3>Đặt lịch tư vấn / lái thử</h3>
      <label>
        Tìm mẫu xe
        <input value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <label>
        Sản phẩm
        <select name="productId" required>
          <option value="">Chọn sản phẩm</option>
          {q.data?.content.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Loại lịch
        <select name="kind">
          <option value="CONSULTATION">Tư vấn</option>
          <option value="TEST_RIDE">Lái thử</option>
        </select>
      </label>
      <label>
        Bắt đầu
        <input name="start" type="datetime-local" required />
      </label>
      <label>
        Kết thúc
        <input name="end" type="datetime-local" required />
      </label>
      <label>
        Họ tên
        <input
          name="name"
          defaultValue={user?.fullName}
          required
          maxLength={150}
        />
      </label>
      <label>
        Điện thoại
        <input
          name="phone"
          defaultValue={user?.phone || ""}
          required
          pattern="[+0-9 .()\-]{8,20}"
        />
      </label>
      <label>
        Ghi chú
        <textarea name="note" maxLength={1000} />
      </label>
      <Button disabled={busy}>Đặt lịch hẹn</Button>
    </form>
  );
}
