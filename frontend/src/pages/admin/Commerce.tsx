import { useState, type ReactNode } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
import { money } from "../../utils/format";
import {
  display,
  RescheduleForm,
  ServiceDetails,
  TicketThread,
  type Row,
} from "../../features/account/CommercePanel";

type Variant = {
  id: number;
  product_id: number;
  product_name: string;
  name: string;
  color_name: string;
  size: string;
  price: number;
  stock_quantity: number;
  product_type: string;
};
type Choices = {
  deliveredVehicles: {
    id: number;
    chassis_number: string;
    name: string;
    customer_name: string;
  }[];
  variants: Variant[];
  customers: { id: number; full_name: string; phone: string }[];
  vehicles: {
    id: number;
    variant_id: number;
    chassis_number: string;
    engine_number: string;
  }[];
};
const tabs: Record<string, string> = {
  counter: "Bán tại quầy",
  purchases: "Mua hàng / nhập kho",
  suppliers: "Nhà cung cấp",
  quotes: "Báo giá riêng",
  appointments: "Lịch hẹn",
  services: "Dịch vụ xe",
  tickets: "Chăm sóc khách",
  handovers: "Hồ sơ bàn giao",
  profit: "Giá vốn / lợi nhuận",
  notifications: "Thông báo",
  audit: "Nhật ký quản trị",
  reconciliation: "Đối soát dữ liệu",
};
const columns: Record<string, [string, string][]> = {
  suppliers: [
    ["name", "Nhà cung cấp"],
    ["phone", "Điện thoại"],
    ["email", "Email"],
    ["active", "Đang dùng"],
  ],
  purchases: [
    ["reference", "Mã phiếu"],
    ["supplier_id", "Nhà cung cấp"],
    ["status", "Trạng thái"],
    ["created_at", "Ngày lập"],
  ],
  quotes: [
    ["customer_id", "Khách hàng"],
    ["variant_id", "Phiên bản"],
    ["quantity", "Số lượng"],
    ["unit_price", "Đơn giá"],
    ["status", "Trạng thái"],
    ["expires_at", "Hết hạn"],
  ],
  appointments: [
    ["customer_name", "Khách hàng"],
    ["phone", "Điện thoại"],
    ["starts_at", "Bắt đầu"],
    ["ends_at", "Kết thúc"],
    ["status", "Trạng thái"],
  ],
  services: [
    ["customer_id", "Khách hàng"],
    ["vehicle_id", "Xe"],
    ["issue", "Yêu cầu"],
    ["status", "Trạng thái"],
    ["amount_received", "Đã thu"],
  ],
  tickets: [
    ["subject", "Yêu cầu"],
    ["contact_name", "Người liên hệ"],
    ["contact_phone", "Điện thoại"],
    ["status", "Trạng thái"],
    ["updated_at", "Cập nhật"],
  ],
  notifications: [
    ["title", "Tiêu đề"],
    ["content", "Nội dung"],
    ["email_status", "Email"],
    ["created_at", "Ngày tạo"],
  ],
  audit: [
    ["actor_id", "Người thực hiện"],
    ["action", "Thao tác"],
    ["resource", "Đối tượng"],
    ["summary", "Kết quả"],
    ["created_at", "Thời gian"],
  ],
  handovers: [
    ["order_id", "Đơn hàng"],
    ["receiver_name", "Người nhận"],
    ["receiver_phone", "Điện thoại"],
    ["accepted", "Đã xác nhận"],
    ["created_at", "Ngày bàn giao"],
  ],
};
function Field({
  label,
  name,
  type = "text",
  required = true,
  children,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  children?: ReactNode;
  defaultValue?: string | number;
}) {
  return (
    <label>
      {label}
      {children ? (
        <select name={name} required={required} defaultValue={defaultValue}>
          {children}
        </select>
      ) : type === "textarea" ? (
        <textarea
          name={name}
          required={required}
          maxLength={2000}
          defaultValue={defaultValue}
        />
      ) : (
        <input
          name={name}
          type={type}
          required={required}
          min={type === "number" ? 0 : undefined}
          step={type === "number" ? "0.01" : undefined}
          defaultValue={defaultValue}
          maxLength={500}
        />
      )}
    </label>
  );
}
export default function Commerce() {
  const [params, setParams] = useSearchParams(),
    tab = params.get("tab") || "counter",
    cache = useQueryClient();
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(0),
    [selectedBackup, setSelected] = useState<Row | null>(null),
    [requestKey, setRequestKey] = useState(crypto.randomUUID());
  const choices = useQuery({
    queryKey: ["commerce-choices"],
    queryFn: async () =>
      (await api.get<Choices>("/admin/commerce-choices")).data,
  });
  const q = useQuery({
    queryKey: ["admin-commerce", tab, page],
    enabled: !!columns[tab],
    queryFn: async () =>
      (await api.get<Row[]>(`/admin/commerce/${tab}?page=${page}`)).data,
  });
  const selected =
    q.data?.find((row) => row.id === selectedBackup?.id) || selectedBackup;
  const suppliers = useQuery({
    queryKey: ["commerce-suppliers"],
    queryFn: async () =>
      (await api.get<Row[]>("/admin/commerce/suppliers")).data,
  });
  async function run(
    path: string,
    body?: unknown,
    method: "post" | "put" | "patch" | "delete" = "post",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await (method === "delete"
        ? api.delete(path)
        : api[method](path, body));
      setNotice("Đã lưu thành công.");
      await cache.invalidateQueries({ queryKey: ["admin-commerce"] });
      await cache.invalidateQueries({ queryKey: ["commerce-choices"] });
      await cache.invalidateQueries({ queryKey: ["commerce-suppliers"] });
      await cache.invalidateQueries({ queryKey: ["service-details"] });
      return res.data;
    } catch (err) {
      setError(errorMessage(err));
      throw err;
    } finally {
      setBusy(false);
    }
  }
  const safe = (
    p: string,
    b?: unknown,
    m?: "post" | "put" | "patch" | "delete",
  ) => void run(p, b, m).catch(() => {});
  function variantSelect(name = "variantId", accessory = false) {
    return (
      <Field label="Sản phẩm / phiên bản" name={name}>
        <option value="">Chọn phiên bản</option>
        {choices.data?.variants
          .filter((v) => !accessory || v.product_type === "ACCESSORY")
          .map((v) => (
            <option key={v.id} value={v.id}>
              {v.product_name} · {v.name} · {v.color_name} {v.size} · tồn{" "}
              {v.stock_quantity}
            </option>
          ))}
      </Field>
    );
  }
  const customers = (
    <>
      <option value="">Chọn khách hàng</option>
      {choices.data?.customers.map((c) => (
        <option key={c.id} value={c.id}>
          {c.full_name} · {c.phone || "Chưa có số điện thoại"}
        </option>
      ))}
    </>
  );
  return (
    <div className="commerce-workspace">
      <h1>Vận hành cửa hàng</h1>
      <p>Quản lý bán hàng, nhập kho và chăm sóc xe sau bàn giao.</p>
      <nav className="commerce-tabs" aria-label="Nghiệp vụ cửa hàng">
        {Object.entries(tabs).map(([key, label]) => (
          <Button
            variant={tab === key ? "primary" : "ghost"}
            key={key}
            onClick={() => {
              setParams({ tab: key });
              setPage(0);
              setSelected(null);
              setError("");
              setNotice("");
            }}
          >
            {label}
          </Button>
        ))}
      </nav>
      <h2>{tabs[tab] || "Chọn nghiệp vụ"}</h2>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {choices.isError && (
        <p role="alert">
          Chưa tải được danh mục lựa chọn.{" "}
          <Button onClick={() => void choices.refetch()}>Thử lại</Button>
        </p>
      )}
      {q.isFetching && <p role="status">Đang tải danh sách…</p>}
      {q.isError && (
        <Button onClick={() => void q.refetch()}>Thử tải lại</Button>
      )}
      {columns[tab] && (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  {columns[tab].map(([k, l]) => (
                    <th key={k}>{l}</th>
                  ))}
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {q.data?.map((row) => (
                  <tr key={String(row.id)}>
                    <td>#{String(row.id)}</td>
                    {columns[tab].map(([k]) => (
                      <td key={k}>
                        {k === "variant_id"
                          ? choices.data?.variants.find(
                              (v) => v.id === Number(row[k]),
                            )?.product_name || display(row[k])
                          : k === "customer_id"
                            ? choices.data?.customers.find(
                                (c) => c.id === Number(row[k]),
                              )?.full_name || `Khách #${row[k]}`
                            : k === "supplier_id"
                              ? String(
                                  suppliers.data?.find((s) => s.id === row[k])
                                    ?.name || row[k],
                                )
                              : ["unit_price", "amount_received"].includes(k)
                                ? money(Number(row[k]))
                                : display(row[k])}
                      </td>
                    ))}
                    <td>
                      <Button variant="ghost" onClick={() => setSelected(row)}>
                        Xem / xử lý
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {q.data?.length === 0 && <p>Chưa có bản ghi trong trang này.</p>}
          <div className="commerce-tabs">
            <Button
              variant="ghost"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Trang trước
            </Button>
            <span>Trang {page + 1}</span>
            <Button
              variant="ghost"
              disabled={(q.data?.length || 0) < 50}
              onClick={() => setPage((p) => p + 1)}
            >
              Trang sau
            </Button>
          </div>
        </>
      )}
      {tab === "counter" && (
        <>
          <p>
            Chọn phiên bản và xe thực tế. Có thể để tiền đã nhận bằng 0, xem
            tổng đơn rồi ghi phiếu thu. Đơn có xe cần biên bản bàn giao trước
            khi hoàn tất.
          </p>
          <form
            className="card form-stack commerce-form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const items = Array.from(f.getAll("variantId")).map((id, n) => {
                const v = choices.data?.variants.find(
                  (v) => v.id === Number(id),
                );
                return {
                  productId: v?.product_id,
                  variantId: Number(id),
                  quantity: Number(f.getAll("quantity")[n]),
                  vehicleIds: String(f.getAll("vehicleIds")[n] || "")
                    .split(",")
                    .filter(Boolean)
                    .map(Number),
                };
              });
              try {
                const order = (await run("/admin/commerce/counter-sales", {
                  requestId: requestKey,
                  customerId: f.get("customerId")
                    ? Number(f.get("customerId"))
                    : null,
                  customerName: f.get("customerName"),
                  phone: f.get("phone"),
                  items,
                  cashReceived: Number(f.get("cashReceived") || 0),
                  note: f.get("note"),
                })) as { id: number };
                setNotice(
                  `Đã tạo đơn tại quầy #${order.id}. Mở đơn để bàn giao.`,
                );
                setSelected({ id: order.id });
              } catch {
                /* Show the API error and preserve request id for a safe retry. */
              }
            }}
          >
            <Field
              label="Tài khoản khách (bỏ trống cho khách vãng lai)"
              name="customerId"
              required={false}
            >
              {customers}
            </Field>
            <Field label="Tên khách nhận" name="customerName" />
            <Field label="Điện thoại" name="phone" />
            <LineEditor choices={choices.data} mode="counter" />
            <Field
              label="Tiền mặt đã nhận"
              name="cashReceived"
              type="number"
              defaultValue={0}
            />
            <Field
              label="Ghi chú"
              name="note"
              type="textarea"
              required={false}
            />
            <Button disabled={busy || !choices.data}>
              Tạo đơn bán tại quầy
            </Button>
          </form>
          {selected && (
            <p>
              <Link to={`/admin/orders/${selected.id}`}>
                Mở đơn #{String(selected.id)} để lập bàn giao
              </Link>{" "}
              ·{" "}
              <Button
                variant="ghost"
                onClick={() => {
                  setRequestKey(crypto.randomUUID());
                  setSelected(null);
                  setNotice("");
                }}
              >
                Bắt đầu đơn mới
              </Button>
            </p>
          )}
        </>
      )}
      {tab === "suppliers" && (
        <form
          className="card form-stack"
          key={String(selected?.id || "new")}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            safe(
              `/admin/commerce/suppliers${selected ? `/${selected.id}` : ""}`,
              {
                name: f.get("name"),
                phone: f.get("phone"),
                email: f.get("email") || null,
                address: f.get("address"),
                active: f.get("active") === "on",
              },
              selected ? "put" : "post",
            );
          }}
        >
          <h3>{selected ? "Sửa nhà cung cấp" : "Thêm nhà cung cấp"}</h3>
          {["name", "phone", "email", "address"].map((n, i) => (
            <Field
              key={n}
              label={["Tên nhà cung cấp", "Điện thoại", "Email", "Địa chỉ"][i]}
              name={n}
              required={n === "name"}
              defaultValue={String(selected?.[n] || "")}
            />
          ))}
          <label>
            <input
              type="checkbox"
              name="active"
              defaultChecked={selected ? !!selected.active : true}
            />{" "}
            Đang hợp tác
          </label>
          <Button disabled={busy}>Lưu nhà cung cấp</Button>
          <Button
            variant="ghost"
            type="button"
            onClick={() => setSelected(null)}
          >
            Tạo mới
          </Button>
        </form>
      )}
      {tab === "purchases" && (
        <>
          <form
            className="card form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              safe("/admin/commerce/purchases", {
                supplierId: Number(f.get("supplierId")),
                reference: f.get("reference"),
                note: f.get("note"),
                lines: f.getAll("variantId").map((v, n) => ({
                  variantId: Number(v),
                  quantity: Number(f.getAll("quantity")[n]),
                  unitCost: Number(f.getAll("unitCost")[n]),
                  serials: String(f.getAll("serials")[n] || "")
                    .split("\n")
                    .filter((s) => s.trim())
                    .map((s) => {
                      const [chassisNumber, engineNumber] = s
                        .split(",")
                        .map((x) => x.trim());
                      return { chassisNumber, engineNumber };
                    }),
                })),
              });
            }}
          >
            <h3>Lập phiếu nhập</h3>
            <Field label="Nhà cung cấp" name="supplierId">
              <option value="">Chọn nhà cung cấp</option>
              {suppliers.data
                ?.filter((s) => s.active)
                .map((s) => (
                  <option key={String(s.id)} value={String(s.id)}>
                    {String(s.name)}
                  </option>
                ))}
            </Field>
            <Field label="Mã phiếu từ nhà cung cấp" name="reference" />
            <LineEditor choices={choices.data} mode="purchase" />
            <Field
              label="Ghi chú"
              name="note"
              type="textarea"
              required={false}
            />
            <Button disabled={busy}>Lưu phiếu nháp</Button>
          </form>
          {selected && (
            <>
              <PurchaseLines id={Number(selected.id)} />
              {selected.status === "DRAFT" && (
                <div className="commerce-tabs">
                  <Button
                    disabled={busy}
                    onClick={() =>
                      safe(`/admin/commerce/purchases/${selected.id}/receive`)
                    }
                  >
                    Xác nhận hàng đã nhận và nhập kho
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      safe(
                        `/admin/commerce/purchases/${selected.id}`,
                        undefined,
                        "delete",
                      )
                    }
                  >
                    Hủy phiếu nháp
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {tab === "quotes" && (
        <form
          className="card form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            safe("/admin/commerce/quotes", {
              customerId: Number(f.get("customerId")),
              variantId: Number(f.get("variantId")),
              quantity: Number(f.get("quantity")),
              unitPrice: Number(f.get("unitPrice")),
              expiresAt: new Date(String(f.get("expiresAt"))).toISOString(),
              note: f.get("note"),
            });
          }}
        >
          <h3>Gửi giá riêng cho khách</h3>
          <Field label="Khách hàng" name="customerId">
            {customers}
          </Field>
          {variantSelect()}
          <Field
            label="Số lượng"
            name="quantity"
            type="number"
            defaultValue={1}
          />
          <Field label="Đơn giá đã thỏa thuận" name="unitPrice" type="number" />
          <Field label="Hiệu lực tới" name="expiresAt" type="datetime-local" />
          <Field
            label="Điều kiện / ghi chú"
            name="note"
            type="textarea"
            required={false}
          />
          <Button disabled={busy}>Gửi báo giá</Button>
          {selected?.status === "OFFERED" && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() =>
                safe(
                  `/admin/commerce/quotes/${selected.id}`,
                  undefined,
                  "delete",
                )
              }
            >
              Thu hồi báo giá #{String(selected.id)}
            </Button>
          )}
        </form>
      )}
      {tab === "appointments" && selected && (
        <section className="card form-stack">
          <h3>Xử lý lịch #{String(selected.id)}</h3>
          <RescheduleForm id={Number(selected.id)} admin />
          <p>
            {display(selected.starts_at)} — {display(selected.ends_at)}
          </p>
          <p>{String(selected.note || "")}</p>
          <StateForm
            busy={busy}
            states={
              selected.status === "REQUESTED"
                ? ["CONFIRMED", "CANCELLED"]
                : selected.status === "CONFIRMED"
                  ? ["DONE", "NO_SHOW", "CANCELLED"]
                  : []
            }
            submit={(status) =>
              safe(
                `/admin/commerce/appointments/${selected.id}`,
                { status },
                "patch",
              )
            }
          />
        </section>
      )}
      {tab === "tickets" && selected && (
        <section className="card form-stack">
          <TicketThread
            key={String(selected.id)}
            id={Number(selected.id)}
            admin
          />
          <StateForm
            busy={busy}
            states={["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]}
            submit={(status) =>
              safe(
                `/admin/commerce/tickets/${selected.id}`,
                { status },
                "patch",
              )
            }
          />
        </section>
      )}
      {tab === "services" && (
        <form
          className="card form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            safe("/admin/commerce/services", {
              vehicleId: Number(f.get("vehicleId")),
              kind: f.get("kind"),
              odometer: Number(f.get("odometer")),
              issue: f.get("issue"),
              scheduledAt: f.get("scheduledAt")
                ? new Date(String(f.get("scheduledAt"))).toISOString()
                : null,
            });
          }}
        >
          <h3>Tiếp nhận dịch vụ tại cửa hàng</h3>
          <Field label="Xe đã bán / khách hàng" name="vehicleId">
            <option value="">Chọn xe</option>
            {choices.data?.deliveredVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.chassis_number} · {v.customer_name}
              </option>
            ))}
          </Field>
          <Field label="Dịch vụ" name="kind">
            <option value="MAINTENANCE">Bảo dưỡng</option>
            <option value="REPAIR">Sửa chữa</option>
          </Field>
          <Field label="Số km hiện tại" name="odometer" type="number" />
          <Field
            label="Lịch dự kiến (nếu có)"
            name="scheduledAt"
            type="datetime-local"
            required={false}
          />
          <Field label="Tình trạng / yêu cầu" name="issue" type="textarea" />
          <Button disabled={busy}>Lập phiếu dịch vụ</Button>
        </form>
      )}
      {tab === "services" && selected && (
        <ServiceEditor
          key={String(selected.id)}
          row={selected}
          choices={choices.data}
          run={run}
          busy={busy}
        />
      )}
      {tab === "handovers" && <HandoverForm run={run} busy={busy} />}
      {tab === "profit" && (
        <>
          <Profit />
          <form
            className="card form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              safe(
                `/admin/commerce/variants/${f.get("variantId")}/opening-cost`,
                { cost: Number(f.get("cost")), reason: f.get("reason") },
                "put",
              );
            }}
          >
            <h3>Xác lập giá vốn tồn đầu</h3>
            <p>
              Chỉ dùng khi đã kiểm kê giá nhập thực tế. Đơn bán cũ thiếu giá vốn
              sẽ được báo thiếu dữ liệu.
            </p>
            {variantSelect()}
            <Field label="Giá vốn một đơn vị" name="cost" type="number" />
            <Field label="Căn cứ điều chỉnh" name="reason" type="textarea" />
            <Button disabled={busy}>Lưu giá vốn</Button>
          </form>
          <form
            className="card form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              safe("/admin/commerce/expenses", {
                orderId: f.get("orderId") ? Number(f.get("orderId")) : null,
                amount: Number(f.get("amount")),
                category: f.get("category"),
                note: f.get("note"),
              });
            }}
          >
            <h3>Ghi nhận chi phí</h3>
            <Field
              label="Mã đơn liên quan (nếu có)"
              name="orderId"
              type="number"
              required={false}
            />
            <Field label="Số tiền" name="amount" type="number" />
            <Field label="Loại chi phí" name="category" />
            <Field label="Nội dung / căn cứ" name="note" type="textarea" />
            <Button disabled={busy}>Lưu chi phí</Button>
          </form>
        </>
      )}
      {tab === "notifications" && selected && (
        <section className="card form-stack">
          <h3>{String(selected.title)}</h3>
          <p>{String(selected.content)}</p>
          <p>{display(selected.email_status)}</p>
          {selected.email_status !== "SENT" &&
            selected.email_status !== "NONE" && (
              <Button
                disabled={busy}
                onClick={() =>
                  safe(`/admin/commerce/notifications/${selected.id}/retry`)
                }
              >
                Đưa vào hàng đợi gửi lại khi email đã kết nối
              </Button>
            )}
        </section>
      )}
      {tab === "reconciliation" && <Reconciliation />}
    </div>
  );
}
function StateForm({
  states,
  busy,
  submit,
}: {
  states: string[];
  busy: boolean;
  submit: (s: string) => void;
}) {
  return states.length ? (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        submit(String(new FormData(e.currentTarget).get("status")));
      }}
    >
      <Field label="Bước xử lý tiếp theo" name="status">
        {states.map((s) => (
          <option key={s} value={s}>
            {display(s)}
          </option>
        ))}
      </Field>
      <Button disabled={busy}>Cập nhật trạng thái</Button>
    </form>
  ) : (
    <p>Phiếu đã kết thúc.</p>
  );
}
function LineEditor({
  choices,
  mode,
}: {
  choices?: Choices;
  mode: "purchase" | "counter" | "service";
}) {
  const [lines, setLines] = useState<{ key: number; variant: string }[]>([
    { key: 0, variant: "" },
  ]);
  return (
    <div className="form-stack commerce-lines">
      {lines.map((line, n) => (
        <fieldset className="form-stack" key={line.key}>
          <legend>Dòng {n + 1}</legend>
          <label>
            Sản phẩm / phiên bản
            <select
              name="variantId"
              required
              value={line.variant}
              onChange={(e) =>
                setLines((items) =>
                  items.map((i) =>
                    i.key === line.key ? { ...i, variant: e.target.value } : i,
                  ),
                )
              }
            >
              <option value="">Chọn phiên bản</option>
              {choices?.variants
                .filter(
                  (v) => mode !== "service" || v.product_type === "ACCESSORY",
                )
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.product_name} · {v.name} · {v.color_name} {v.size} · tồn{" "}
                    {v.stock_quantity}
                  </option>
                ))}
            </select>
          </label>
          <Field
            label="Số lượng"
            name="quantity"
            type="number"
            defaultValue={1}
          />
          {mode === "purchase" ? (
            <>
              <Field
                label="Giá nhập một đơn vị"
                name="unitCost"
                type="number"
              />
              <Field
                label="Số khung, số máy (mỗi xe một dòng; phụ kiện để trống)"
                name="serials"
                type="textarea"
                required={false}
              />
            </>
          ) : mode === "counter" ? (
            choices?.variants.find((v) => v.id === Number(line.variant))
              ?.product_type === "MOTORBIKE" ? (
              <label>
                Xe có sẵn (giữ Ctrl để chọn nhiều)
                <select
                  multiple
                  aria-label={`Xe cho dòng ${n + 1}`}
                  onChange={(e) => {
                    const hidden = e.currentTarget
                      .nextElementSibling as HTMLInputElement;
                    hidden.value = Array.from(e.currentTarget.selectedOptions)
                      .map((o) => o.value)
                      .join(",");
                  }}
                >
                  {choices?.vehicles
                    .filter((v) => v.variant_id === Number(line.variant))
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.chassis_number} · {v.engine_number}
                      </option>
                    ))}
                </select>
                <input type="hidden" name="vehicleIds" defaultValue="" />
              </label>
            ) : (
              <input type="hidden" name="vehicleIds" value="" />
            )
          ) : (
            <>
              <Field label="Mô tả hạng mục" name="description" />
              <Field label="Giá bán linh kiện" name="unitPrice" type="number" />
            </>
          )}
          {lines.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                setLines((items) => items.filter((i) => i.key !== line.key))
              }
            >
              Bỏ dòng
            </Button>
          )}
        </fieldset>
      ))}
      <Button
        type="button"
        variant="ghost"
        onClick={() =>
          setLines((items) => [...items, { key: Date.now(), variant: "" }])
        }
      >
        Thêm dòng sản phẩm
      </Button>
    </div>
  );
}
function PurchaseLines({ id }: { id: number }) {
  const q = useQuery({
    queryKey: ["purchase-lines", id],
    queryFn: async () =>
      (await api.get<Row[]>(`/admin/commerce/purchases/${id}/lines`)).data,
  });
  return (
    <section className="card">
      <h3>Dòng nhập kho #{id}</h3>
      {q.isError && <Button onClick={() => void q.refetch()}>Tải lại</Button>}
      {q.data?.map((l) => (
        <p key={String(l.id)}>
          {String(l.product_name)} · {String(l.variant_name)} ×{" "}
          {String(l.quantity)} · giá nhập {money(Number(l.unit_cost))}
        </p>
      ))}
    </section>
  );
}
type Run = (
  p: string,
  b?: unknown,
  m?: "post" | "put" | "patch" | "delete",
) => Promise<unknown>;
function ServiceEditor({
  row,
  choices,
  run,
  busy,
}: {
  row: Row;
  choices?: Choices;
  run: Run;
  busy: boolean;
}) {
  const [status, setStatus] = useState(""),
    [hasParts, setHasParts] = useState(false);
  const [cashKey, setCashKey] = useState(crypto.randomUUID());
  const transitions: Record<string, string[]> = {
    REQUESTED: ["SCHEDULED", "RECEIVED", "CANCELLED"],
    SCHEDULED: ["RECEIVED", "CANCELLED"],
    RECEIVED: ["IN_REPAIR", "WAITING_PARTS", "READY"],
    IN_REPAIR: ["WAITING_PARTS", "READY"],
    WAITING_PARTS: ["IN_REPAIR", "READY"],
    READY: ["RETURNED"],
  };
  return (
    <section className="card form-stack">
      <ServiceDetails id={Number(row.id)} admin />
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void run(
            `/admin/commerce/services/${row.id}`,
            {
              status,
              scheduledAt: f.get("scheduledAt")
                ? new Date(String(f.get("scheduledAt"))).toISOString()
                : null,
              resolution: f.get("resolution"),
              laborFee: Number(f.get("laborFee") || 0),
              nextDueAt: f.get("nextDueAt")
                ? new Date(String(f.get("nextDueAt"))).toISOString()
                : null,
              parts:
                status === "READY"
                  ? f
                      .getAll("variantId")
                      .filter(Boolean)
                      .map((v, n) => ({
                        variantId: Number(v),
                        description: f.getAll("description")[n],
                        quantity: Number(f.getAll("quantity")[n]),
                        unitPrice: Number(f.getAll("unitPrice")[n]),
                      }))
                  : [],
            },
            "patch",
          ).catch(() => {});
        }}
      >
        <label>
          Bước xử lý
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            required
          >
            <option value="">Chọn bước</option>
            {transitions[String(row.status)]?.map((s) => (
              <option key={s} value={s}>
                {display(s)}
              </option>
            ))}
          </select>
        </label>
        {status === "SCHEDULED" && (
          <Field
            label="Thời gian xác nhận hẹn nhận xe"
            name="scheduledAt"
            type="datetime-local"
          />
        )}
        {status === "READY" && (
          <>
            <Field label="Kết quả xử lý" name="resolution" type="textarea" />
            <Field
              label="Tiền công"
              name="laborFee"
              type="number"
              defaultValue={0}
            />
            <Field
              label="Lịch bảo dưỡng tiếp"
              name="nextDueAt"
              type="datetime-local"
              required={false}
            />
            <label>
              <input
                type="checkbox"
                checked={hasParts}
                onChange={(e) => setHasParts(e.target.checked)}
              />{" "}
              Có thay linh kiện
            </label>
            {hasParts && <LineEditor choices={choices} mode="service" />}
          </>
        )}
        <Button disabled={busy || !status}>Lưu bước xử lý</Button>
      </form>
      {row.status === "READY" && (
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try {
              await run(`/admin/commerce/services/${row.id}/cash`, {
                requestKey: cashKey,
                amount: Number(f.get("amount")),
                reason: f.get("reason"),
              });
              setCashKey(crypto.randomUUID());
            } catch {
              /* Preserve retry key. */
            }
          }}
        >
          <h4>Thu tiền dịch vụ</h4>
          <Field label="Số tiền nhận" name="amount" type="number" />
          <Field label="Nội dung thu" name="reason" />
          <Button disabled={busy}>Ghi phiếu thu tiền mặt</Button>
        </form>
      )}
      {row.status !== "RETURNED" && (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(
              `/admin/commerce/services/${row.id}/cash/${f.get("entryId")}/reverse`,
              { requestKey: crypto.randomUUID(), reason: f.get("reason") },
            ).catch(() => {});
          }}
        >
          <h4>Đảo phiếu thu nhập sai</h4>
          <Field
            label="Mã phiếu thu trong sổ tiền"
            name="entryId"
            type="number"
          />
          <Field label="Lý do đảo" name="reason" />
          <Button disabled={busy} variant="ghost">
            Đảo phiếu, giữ lịch sử
          </Button>
        </form>
      )}
    </section>
  );
}
export function HandoverForm({
  run,
  busy,
  orderId,
}: {
  run: Run;
  busy: boolean;
  orderId?: number;
}) {
  return (
    <form
      className="card form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void run(
          `/admin/commerce/orders/${orderId || f.get("orderId")}/handover`,
          Object.fromEntries([
            ...Array.from(f.entries()),
            ...[
              "identityChecked",
              "vehicleChecked",
              "documentsChecked",
              "accessoriesChecked",
              "accepted",
            ].map((k) => [k, f.get(k) === "on"]),
          ]),
        ).catch(() => {});
      }}
    >
      <h3>Lập biên bản bàn giao</h3>
      {!orderId && (
        <Field
          label="Mã đơn đã sẵn sàng nhận / đang giao"
          name="orderId"
          type="number"
        />
      )}
      <Field label="Người nhận" name="receiverName" />
      <Field label="Điện thoại" name="receiverPhone" />
      {[
        ["identityChecked", "Đã đối chiếu người nhận"],
        ["vehicleChecked", "Đã kiểm tra xe / hàng và số khung, số máy"],
        ["documentsChecked", "Đã kiểm tra giấy tờ"],
        ["accessoriesChecked", "Đã đối chiếu phụ kiện, quà tặng"],
        ["accepted", "Khách đã kiểm tra và đồng ý nhận"],
      ].map(([k, l]) => (
        <label key={k}>
          <input name={k} type="checkbox" required />
          {l}
        </label>
      ))}
      <Field
        label="Giấy tờ đã giao"
        name="documents"
        type="textarea"
        required={false}
      />
      <Field
        label="Phụ kiện đã giao"
        name="accessories"
        type="textarea"
        required={false}
      />
      <Field label="Ghi chú" name="note" type="textarea" required={false} />
      <Button disabled={busy}>Lưu biên bản bàn giao</Button>
    </form>
  );
}
function Profit() {
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const q = useQuery({
    queryKey: ["commerce-profit", range],
    enabled: !!range,
    queryFn: async () =>
      (await api.get<Row>("/admin/commerce-profit", { params: range })).data,
  });
  return (
    <section className="card form-stack">
      <h3>Lợi nhuận bán hàng theo ngày hoàn tất</h3>
      <p>
        Doanh thu dòng hàng đã trừ hàng trả; giá vốn chốt lúc bán, cộng chi phí
        phát sinh trong kỳ. Phí giao hàng không nằm trong doanh thu dòng hàng.
      </p>
      <form
        className="commerce-tabs"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setRange({
            from: new Date(String(f.get("from"))).toISOString(),
            to: new Date(String(f.get("to"))).toISOString(),
          });
        }}
      >
        <Field label="Từ ngày" name="from" type="date" />
        <Field label="Đến trước ngày" name="to" type="date" />
        <Button>Xem báo cáo</Button>
      </form>
      {q.isPending && range && <p>Đang tính…</p>}
      {q.isError && <p role="alert">{errorMessage(q.error)}</p>}
      {q.data && (
        <dl className="commerce-totals">
          {[
            ["Doanh thu thuần", q.data.net_sales],
            ["Giá vốn hàng bán đã xác định", q.data.known_cost],
            ["Doanh thu dịch vụ", q.data.service_sales],
            ["Giá vốn linh kiện dịch vụ", q.data.service_cost],
            ["Chi phí", q.data.expenses],
            ["Dòng thiếu giá vốn", q.data.unknown_cost_lines],
            ["Lợi nhuận", q.data.profit],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <dt>{label}</dt>
              <dd>
                {label === "Dòng thiếu giá vốn"
                  ? display(value)
                  : value == null
                    ? "Chưa đủ dữ liệu"
                    : money(Number(value))}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
function Reconciliation() {
  const q = useQuery({
    queryKey: ["commerce-reconciliation"],
    queryFn: async () =>
      (
        await api.get<Record<string, (Row | number)[]>>(
          "/admin/commerce-reconciliation",
        )
      ).data,
  });
  const labels: Record<string, string> = {
    missingDetails: "Sản phẩm thiếu nội dung chi tiết",
    orphanDetails: "Nội dung không còn sản phẩm SQL",
    draftProducts: "Sản phẩm chờ hoàn thiện",
    stockDrifts: "Lệch tồn tổng và phiên bản",
    missingVectors: "Sản phẩm chưa có chỉ mục AI",
  };
  return (
    <section className="form-stack">
      <p>
        Đối chiếu trước khi sửa. Mở sản phẩm để bổ sung nội dung; dùng kiểm kê
        có lý do khi tồn lệch; cập nhật chỉ mục AI sau khi nội dung đúng.
      </p>
      <Button onClick={() => void q.refetch()}>Chạy đối soát lại</Button>
      {q.isError && <p role="alert">{errorMessage(q.error)}</p>}
      {q.data &&
        Object.entries(q.data).map(([k, rows]) => (
          <section key={k} className="card">
            <h3>
              {labels[k] || k} · {rows.length}
            </h3>
            {rows.length === 0 ? (
              <p>Không phát hiện sai lệch.</p>
            ) : (
              rows.map((r, n) => {
                const id = typeof r === "number" ? r : r.id;
                return (
                  <p key={n}>
                    <Link to={`/admin/products/${id}/edit`}>
                      Sản phẩm #{display(id)}{" "}
                      {typeof r === "object" ? display(r.name) : ""}
                    </Link>
                  </p>
                );
              })
            )}
          </section>
        ))}
      <Link to="/admin/store">Mở kiểm kê kho</Link>
      <Link to="/admin/ai">Quản lý chỉ mục AI</Link>
    </section>
  );
}
