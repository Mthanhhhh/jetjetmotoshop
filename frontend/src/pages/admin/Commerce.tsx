import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, errorMessage } from "../../api/client";
import { Button } from "../../components/ui";
import { display, type Row } from "../../features/account/CommercePanel";
import { money } from "../../utils/format";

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
  stock: "Nhập kho",

  quotes: "Báo giá riêng",

  profit: "Giá vốn / lợi nhuận",

  reconciliation: "Đối soát dữ liệu",
};
const columns: Record<string, [string, string][]> = {
  quotes: [
    ["customer_id", "Khách hàng"],
    ["variant_id", "Phiên bản"],
    ["quantity", "Số lượng"],
    ["unit_price", "Đơn giá"],
    ["status", "Trạng thái"],
    ["expires_at", "Hết hạn"],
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
    tab = Object.hasOwn(tabs, params.get("tab") || "")
      ? params.get("tab")!
      : "counter",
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
      <p>Quản lý bán hàng và nhập kho.</p>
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
            <LineEditor choices={choices.data} />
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

      {tab === "stock" && (
        <StockReceiptForm choices={choices.data} run={run} busy={busy} />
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
        </>
      )}

      {tab === "reconciliation" && <Reconciliation />}
    </div>
  );
}

function LineEditor({ choices }: { choices?: Choices }) {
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
              {choices?.variants.map((v) => (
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
          {choices?.variants.find((v) => v.id === Number(line.variant))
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
      <h3>Lợi nhuận gộp theo ngày hoàn tất</h3>
      <p>
        Doanh thu dòng hàng đã trừ hàng trả; giá vốn chốt lúc bán. Phí giao hàng
        không nằm trong doanh thu dòng hàng.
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

            ["Dòng thiếu giá vốn", q.data.unknown_cost_lines],
            ["Lợi nhuận gộp", q.data.profit],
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
        Đối chiếu trước khi sửa. Mở sản phẩm để bổ sung nội dung; kiểm tra
        nhập/xuất kho khi tồn lệch; cập nhật chỉ mục AI sau khi nội dung đúng.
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

function StockReceiptForm({
  choices,
  run,
  busy,
}: {
  choices?: Choices;
  run: (path: string, body?: unknown) => Promise<unknown>;
  busy: boolean;
}) {
  const [variant, setVariant] = useState("");
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const selected = choices?.variants.find((v) => v.id === Number(variant));
  return (
    <form
      className="card form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget,
          f = new FormData(form);
        try {
          await run("/admin/commerce/stock-receipts", {
            requestKey,
            variantId: Number(variant),
            quantity: Number(f.get("quantity")),
            unitCost: Number(f.get("unitCost")),
            note: f.get("note"),
            serials: String(f.get("serials") || "")
              .split("\n")
              .filter((s) => s.trim())
              .map((s) => {
                const [chassisNumber, engineNumber] = s
                  .split(",")
                  .map((v) => v.trim());
                return { chassisNumber, engineNumber };
              }),
          });
          form.reset();
          setVariant("");
          setRequestKey(crypto.randomUUID());
        } catch {
          /* The shared action displays the server error and keeps the request key for retry. */
        }
      }}
    >
      <h3>Nhập hàng trực tiếp</h3>
      <label>
        Sản phẩm / phiên bản
        <select
          required
          value={variant}
          onChange={(e) => setVariant(e.target.value)}
        >
          <option value="">Chọn phiên bản</option>
          {choices?.variants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.product_name} · {v.name} · {v.color_name} {v.size} · tồn{" "}
              {v.stock_quantity}
            </option>
          ))}
        </select>
      </label>
      <label>
        Số lượng nhập
        <input
          type="number"
          name="quantity"
          min={1}
          max={selected?.product_type === "MOTORBIKE" ? 100 : 9999}
          step={1}
          defaultValue={1}
          required
        />
      </label>
      <label>
        Giá vốn một đơn vị
        <input type="number" name="unitCost" min={0} step="0.01" required />
      </label>
      {selected?.product_type === "MOTORBIKE" && (
        <label>
          Số khung, số máy (mỗi xe một dòng)
          <textarea name="serials" required placeholder="Số khung, Số máy" />
        </label>
      )}
      <label>
        Ghi chú nhập hàng
        <textarea name="note" maxLength={1000} />
      </label>
      <Button disabled={busy}>Xác nhận nhập kho</Button>
    </form>
  );
}
