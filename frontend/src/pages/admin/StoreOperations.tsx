import { ReturnSettlement } from "../../features/admin/ReturnSettlement";
import {
  ReconciliationPanel,
  RecoveryPanel,
  WarrantyWorkflow,
} from "../../features/admin/LifecyclePanels";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { Button, useToast } from "../../components/ui";
import { Heading } from "../../features/admin/common";
import { money } from "../../utils/format";

type Variant = {
  id: number;
  productId: number;
  sku: string;
  name: string;
  colorCode: string | null;
  colorName: string | null;
  size: string | null;
  price: number;
  stockQuantity: number;
  warrantyMonths: number;
  active: boolean;
};
type Return = {
  refundReview?: boolean;
  id: number;
  orderId: number;
  itemId: number;
  quantity: number;
  reason: string;
  status: string;
};
type Warranty = {
  id: number;
  orderId: number;
  itemId: number;
  issue: string;
  status: string;
};
export default function StoreOperations() {
  const show = useToast((s) => s.show),
    [product, setProduct] = useState(""),
    [editing, setEditing] = useState<Variant | null>(null),
    [busy, setBusy] = useState(false);
  const variants = useQuery({
    queryKey: ["admin-variants", product],
    enabled: Number(product) > 0,
    queryFn: async () =>
      (await api.get<Variant[]>(`/admin/products/${product}/variants`)).data,
  });
  const returns = useQuery({
    queryKey: ["admin-returns"],
    queryFn: async () => (await api.get<Return[]>("/admin/returns")).data,
  });
  const warranty = useQuery({
    queryKey: ["admin-warranty"],
    queryFn: async () => (await api.get<Warranty[]>("/admin/warranty")).data,
  });
  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await Promise.all([
        ...(Number(product) > 0 ? [variants.refetch()] : []),
        returns.refetch(),
        warranty.refetch(),
      ]);
      show("Đã lưu thay đổi.");
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function data(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return new FormData(event.currentTarget);
  }
  function number(form: FormData, key: string) {
    return Number(form.get(key));
  }
  async function saveVariant(event: React.FormEvent<HTMLFormElement>) {
    const f = data(event),
      body = {
        sku: f.get("sku"),
        name: f.get("name"),
        colorCode: f.get("colorCode") || null,
        colorName: f.get("colorName") || null,
        size: f.get("size") || null,
        price: number(f, "price"),
        stockQuantity: number(f, "stock"),
        warrantyMonths: number(f, "warranty"),
        active: f.get("active") === "on",
      };
    await mutate(() =>
      editing
        ? api.put(`/admin/products/${product}/variants/${editing.id}`, body)
        : api.post(`/admin/products/${product}/variants`, body),
    );
  }
  return (
    <div className="form-stack">
      <Heading title="Kho và hậu mãi" />
      <ReconciliationPanel productId={product} />
      <section className="card form-stack">
        <h2>Biến thể và tồn kho</h2>
        <label>
          Mã sản phẩm
          <input
            type="number"
            min="1"
            value={product}
            onChange={(e) => {
              setProduct(e.target.value);
              setEditing(null);
            }}
          />
        </label>
        {variants.isError && (
          <p role="alert">Chưa tải được biến thể. Kiểm tra mã sản phẩm.</p>
        )}
        {variants.data?.map((v) => (
          <div className="order-line" key={v.id}>
            <strong>
              #{v.id} · {v.name} · {v.sku}
            </strong>
            <p>
              {v.colorName} {v.size} · {money(v.price)} · tồn {v.stockQuantity}{" "}
              · bảo hành {v.warrantyMonths} tháng
            </p>
            <Button variant="ghost" onClick={() => setEditing(v)}>
              Sửa biến thể
            </Button>
          </div>
        ))}
        {Number(product) > 0 && (
          <>
            <details open={!!editing}>
              <summary>
                {editing ? "Sửa biến thể #" + editing.id : "Tạo biến thể"}
              </summary>
              <form
                key={editing?.id ?? "new"}
                className="form-stack"
                onSubmit={(e) => void saveVariant(e)}
              >
                <label>
                  SKU
                  <input
                    name="sku"
                    required
                    maxLength={64}
                    defaultValue={editing?.sku}
                  />
                </label>
                <label>
                  Tên phiên bản
                  <input
                    name="name"
                    required
                    maxLength={150}
                    defaultValue={editing?.name}
                  />
                </label>
                <label>
                  Mã màu
                  <input
                    name="colorCode"
                    pattern="[a-z0-9][a-z0-9_-]{0,39}"
                    defaultValue={editing?.colorCode ?? ""}
                  />
                </label>
                <label>
                  Tên màu
                  <input
                    name="colorName"
                    defaultValue={editing?.colorName ?? ""}
                  />
                </label>
                <label>
                  Kích cỡ
                  <input name="size" defaultValue={editing?.size ?? ""} />
                </label>
                <label>
                  Giá bán
                  <input
                    name="price"
                    type="number"
                    min="0"
                    required
                    defaultValue={editing?.price}
                  />
                </label>
                <label>
                  Tồn đầu kỳ
                  <input
                    name="stock"
                    type="number"
                    min="0"
                    required
                    defaultValue={editing?.stockQuantity ?? 0}
                    readOnly={!!editing}
                  />
                </label>
                <label>
                  Bảo hành (tháng)
                  <input
                    name="warranty"
                    type="number"
                    min="0"
                    max="120"
                    defaultValue={editing?.warrantyMonths ?? 0}
                  />
                </label>
                <label className="checkbox-label">
                  <input
                    name="active"
                    type="checkbox"
                    defaultChecked={editing?.active ?? true}
                  />{" "}
                  Đang bán
                </label>
                <Button disabled={busy}>Lưu biến thể</Button>
                {editing && (
                  <Button variant="ghost" onClick={() => setEditing(null)}>
                    Kết thúc sửa
                  </Button>
                )}
              </form>
            </details>
            <details>
              <summary>Nhập / Điều chỉnh phụ kiện</summary>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  const f = data(e);
                  void mutate(() =>
                    api.post(`/admin/variants/${f.get("variant")}/stock`, {
                      quantity: number(f, "quantity"),
                      reason: f.get("reason"),
                    }),
                  );
                }}
              >
                <label>
                  Mã biến thể
                  <input name="variant" type="number" min="1" required />
                </label>
                <label>
                  Số lượng tăng hoặc giảm
                  <input name="quantity" type="number" required />
                </label>
                <label>
                  Lý do
                  <input name="reason" required maxLength={255} />
                </label>
                <Button disabled={busy}>Ghi nhận kho</Button>
              </form>
            </details>
            <details>
              <summary>Nhập xe theo số khung và số máy</summary>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  const f = data(e);
                  void mutate(() =>
                    api.post("/admin/vehicle-units", {
                      variantId: number(f, "variant"),
                      chassisNumber: f.get("chassis"),
                      engineNumber: f.get("engine"),
                      addStock: f.get("add") === "on",
                    }),
                  );
                }}
              >
                <label>
                  Mã biến thể xe
                  <input name="variant" type="number" min="1" required />
                </label>
                <label>
                  Số khung
                  <input name="chassis" required maxLength={100} />
                </label>
                <label>
                  Số máy
                  <input name="engine" required maxLength={100} />
                </label>
                <label className="checkbox-label">
                  <input name="add" type="checkbox" defaultChecked /> Xe nhập
                  mới, tăng tồn thêm một chiếc
                </label>
                <p>
                  Bỏ chọn khi đăng ký số khung cho xe đã nằm trong số tồn cũ.
                </p>
                <Button disabled={busy}>Lưu xe</Button>
              </form>
            </details>
            <details>
              <summary>Khuyến mãi cho sản phẩm</summary>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  const f = data(e);
                  void mutate(() =>
                    api.post("/admin/promotions", {
                      productId: Number(product),
                      name: f.get("name"),
                      type: f.get("type"),
                      discountValue: number(f, "discount"),
                      startAt: new Date(String(f.get("start"))).toISOString(),
                      endAt: new Date(String(f.get("end"))).toISOString(),
                      giftVariantId: number(f, "gift") || null,
                      giftQuantity: number(f, "giftQuantity") || null,
                      active: true,
                    }),
                  );
                }}
              >
                <label>
                  Tên chương trình
                  <input name="name" required maxLength={150} />
                </label>
                <label>
                  Loại
                  <select name="type">
                    <option value="PERCENTAGE">Giảm phần trăm</option>
                    <option value="FIXED_AMOUNT">Giảm số tiền</option>
                    <option value="GIFT">Tặng phụ kiện</option>
                  </select>
                </label>
                <label>
                  Mức giảm
                  <input
                    name="discount"
                    type="number"
                    min="0"
                    defaultValue="0"
                    required
                  />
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
                  Mã biến thể quà
                  <input name="gift" type="number" min="1" />
                </label>
                <label>
                  Số quà mỗi sản phẩm
                  <input name="giftQuantity" type="number" min="1" />
                </label>
                <Button disabled={busy}>Tạo khuyến mãi</Button>
              </form>
            </details>
          </>
        )}
      </section>
      <section className="card form-stack">
        <h2>Yêu cầu trả hàng</h2>
        {returns.isError ? (
          <p role="alert">Chưa tải được yêu cầu trả.</p>
        ) : (
          returns.data
            ?.filter((r) => r.status === "PENDING" || r.refundReview)
            .map((r) =>
              r.refundReview ? (
                <ReturnSettlement
                  key={r.id}
                  id={r.id}
                  onSaved={() => returns.refetch()}
                />
              ) : (
                <ReturnForm key={r.id} request={r} busy={busy} save={mutate} />
              ),
            )
        )}
        {returns.data &&
          !returns.data.some(
            (r) => r.status === "PENDING" || r.refundReview,
          ) && <p>Không có yêu cầu đang chờ.</p>}
      </section>
      <section className="card form-stack">
        <h2>Yêu cầu bảo hành</h2>
        {warranty.isError ? (
          <p role="alert">Chưa tải được bảo hành.</p>
        ) : (
          warranty.data?.map((w) => (
            <WarrantyWorkflow
              key={w.id}
              claim={w}
              onSaved={() => warranty.refetch()}
            />
          ))
        )}
        {warranty.data?.length === 0 && <p>Không có yêu cầu bảo hành.</p>}
      </section>
      <RecoveryPanel />
    </div>
  );
}
function ReturnForm({
  request: r,
  busy,
  save,
}: {
  request: Return;
  busy: boolean;
  save: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const [receiptKey] = useState(() => crypto.randomUUID());
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void save(() =>
          api.put(`/admin/returns/${r.id}`, {
            approved: f.get("decision") === "approved",
            restock: f.get("restock") === "on",
            giftsReturned: f.get("gift") === "on",
            receiptKey,
          }),
        );
      }}
    >
      <strong>
        Yêu cầu #{r.id} · Đơn #{r.orderId} · Số lượng {r.quantity}
      </strong>
      <p>{r.reason}</p>
      <label>
        Kết quả
        <select name="decision">
          <option value="approved">Đã nhận hàng và hoàn tiền mặt</option>
          <option value="rejected">Từ chối</option>
        </select>
      </label>
      <label className="checkbox-label">
        <input name="restock" type="checkbox" /> Hàng đã kiểm tra, đủ điều kiện
        nhập lại kho bán
      </label>
      <label className="checkbox-label">
        <input name="gift" type="checkbox" /> Đã nhận lại quà tặng kèm, nếu có
      </label>
      <Button disabled={busy}>Xác nhận kết quả</Button>
    </form>
  );
}
