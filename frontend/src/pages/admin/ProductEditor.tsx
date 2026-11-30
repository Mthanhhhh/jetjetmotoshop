import { MediaUpload } from "../../features/admin/MediaUpload";
import { parseColorInput } from "../../features/catalog/colorInput";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminProduct, type ProductBody } from "../../api/admin";
import { catalog } from "../../api/catalog";
import { errorMessage } from "../../api/client";
import { Button, State, useToast } from "../../components/ui";
import { Heading, Badge } from "../../features/admin/common";
const templates = {
  MOTORBIKE: { engineCc: "", transmission: "", fuelType: "", weightKg: "" },
  ACCESSORY: { size: "", material: "", certification: "" },
};
export default function ProductEditor() {
  const { id } = useParams();
  const q = useQuery({
    queryKey: ["admin-product", id],
    enabled: !!id,
    queryFn: () => adminApi.product(id!),
  });
  return id && q.isPending ? (
    <p role="status">Đang tải sản phẩm…</p>
  ) : id && q.isError ? (
    <State title="Chưa tải được sản phẩm" retry={() => void q.refetch()} />
  ) : (
    <Editor
      key={`${id || "new"}:${q.data?.version}`}
      product={q.data}
      id={id}
    />
  );
}
function Editor({ product, id }: { product?: AdminProduct; id?: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [uploading, setUploading] = useState(false);
  const [type, setType] = useState<"MOTORBIKE" | "ACCESSORY">(
      product?.type || "MOTORBIKE",
    ),
    [specs, setSpecs] = useState<[string, string][]>(
      Object.entries(product?.specs || templates.MOTORBIKE),
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [brandId, setBrandId] = useState(String(product?.brand.id || ""));
  const [categoryId, setCategoryId] = useState(
    String(product?.category.id || ""),
  );
  const navigate = useNavigate(),
    cache = useQueryClient(),
    show = useToast((s) => s.show);
  const brands = useQuery({ queryKey: ["brands"], queryFn: catalog.brands }),
    categories = useQuery({
      queryKey: ["categories"],
      queryFn: catalog.categories,
    });
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (uploading) {
      setError("Vui lòng chờ tải ảnh xong trước khi lưu");
      return;
    }
    setError("");
    const form = new FormData(e.currentTarget),
      text = (key: string) => String(form.get(key) || "").trim(),
      lines = (key: string) =>
        text(key)
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
    const keys = specs.filter(([, v]) => v.trim()).map(([k]) => k.trim());
    if (
      keys.some((k) => !/^[a-zA-Z][a-zA-Z0-9]{0,49}$/.test(k)) ||
      new Set(keys).size !== keys.length
    ) {
      setError("Khóa thông số phải hợp lệ, không trùng và bắt đầu bằng chữ.");
      return;
    }
    const compatible = text("compatibleModels")
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number);
    if (compatible.some((n) => !Number.isSafeInteger(n) || n < 1)) {
      setError("ID xe tương thích phải là số nguyên dương.");
      return;
    }
    let colors;
    try {
      colors = parseColorInput(text("colors"));
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "JSON màu không hợp lệ",
      );
      return;
    }
    const body: ProductBody = {
      sku: text("sku"),
      name: text("name"),
      slug: text("slug"),
      type,
      brandId: Number(form.get("brandId")),
      categoryId: Number(form.get("categoryId")),
      price: Number(form.get("price")),
      stockQuantity: Number(form.get("stockQuantity")),
      thumbnailUrl: text("thumbnailUrl") || null,
      version: product?.version ?? 0,
      description: text("description"),
      specs: Object.fromEntries(
        specs.filter(([, v]) => v.trim()).map(([k, v]) => [k.trim(), v.trim()]),
      ),
      features: lines("features"),
      colors,
      gallery: lines("gallery"),
      tags: lines("tags"),
      compatibleModels: compatible,
      seoTitle: text("seoTitle"),
      seoDescription: text("seoDescription"),
    };
    setBusy(true);
    try {
      const p = await adminApi.saveProduct(
        body,
        id,
        product?.status === "DRAFT",
      );
      await cache.invalidateQueries({ queryKey: ["admin-products"] });
      await cache.invalidateQueries({ queryKey: ["products"] });
      await cache.invalidateQueries({ queryKey: ["product"] });
      await cache.invalidateQueries({ queryKey: ["recommendations"] });
      await cache.invalidateQueries({ queryKey: ["search"] });
      show("Đã lưu lõi SQL và chi tiết Mongo.");
      navigate(`/admin/products/${p.id}/edit`, { replace: true });
      cache.setQueryData(["admin-product", String(p.id)], p);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading title={id ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm"}>
        <Link to="/admin/products">Danh sách sản phẩm</Link>
        {product && <Badge status={product.status} />}
      </Heading>
      <MediaUpload
        form={formRef}
        colors={product?.colors}
        onBusyChange={setUploading}
      />
      <form
        ref={formRef}
        className="admin-editor"
        onSubmit={(e) => void save(e)}
      >
        <fieldset className="card form-stack">
          <legend>Lõi sản phẩm · PostgreSQL</legend>
          <div className="form-grid">
            <label>
              Tên sản phẩm
              <input
                name="name"
                defaultValue={product?.name}
                required
                maxLength={200}
              />
            </label>
            <label>
              SKU
              <input
                name="sku"
                defaultValue={product?.sku}
                required
                maxLength={64}
                pattern="[A-Za-z0-9_\-]+"
              />
            </label>
            <label>
              Slug
              <input
                name="slug"
                defaultValue={product?.slug}
                required
                maxLength={220}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
              />
            </label>
            <label>
              Loại sản phẩm
              <select
                aria-label="Loại sản phẩm"
                value={type}
                onChange={(e) => {
                  const t = e.target.value as typeof type;
                  setType(t);
                  setSpecs(Object.entries(templates[t]));
                }}
              >
                <option value="MOTORBIKE">Xe máy</option>
                <option value="ACCESSORY">Phụ kiện</option>
              </select>
            </label>
            <label>
              Thương hiệu
              <select
                aria-label="Thương hiệu"
                name="brandId"
                required
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
              >
                <option value="">Chọn hãng</option>
                {brands.data?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Danh mục
              <select
                aria-label="Danh mục"
                name="categoryId"
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Chọn danh mục</option>
                {categories.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Giá (VND)
              <input
                name="price"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={product?.price}
              />
            </label>
            <label>
              Tồn kho
              <input
                name="stockQuantity"
                type="number"
                min="0"
                step="1"
                required
                defaultValue={product?.stockQuantity ?? 0}
              />
            </label>
          </div>
          <label>
            URL ảnh đại diện
            <input
              name="thumbnailUrl"
              type="text"
              defaultValue={product?.thumbnailUrl || ""}
              maxLength={1000}
              placeholder="https://… hoặc /images/…"
            />
          </label>
          {(brands.isError || categories.isError) && (
            <p role="alert">
              Chưa tải được hãng/danh mục.{" "}
              <Button
                type="button"
                onClick={() => {
                  void brands.refetch();
                  void categories.refetch();
                }}
              >
                Thử lại
              </Button>
            </p>
          )}
          <p className="fine-print">
            Phiên bản hiện tại: {product?.version ?? "sản phẩm mới"}. Máy chủ
            kiểm tra xung đột và chỉ công khai sau đồng bộ hai kho.
          </p>
        </fieldset>
        <fieldset className="card form-stack">
          <legend>Thông số & nội dung · MongoDB</legend>
          <label>
            Mô tả
            <textarea
              name="description"
              maxLength={20000}
              rows={4}
              defaultValue={product?.description || ""}
            />
          </label>
          <div>
            <h2>Thông số theo loại</h2>
            <p>
              Xe: dung tích, động cơ, hộp số… Mũ: kích cỡ, vật liệu, chứng nhận…
              Khóa trống giá trị sẽ không gửi.
            </p>
            {specs.map(([key, value], index) => (
              <div className="spec-edit" key={index}>
                <label>
                  Khóa thông số {index + 1}
                  <input
                    aria-label={`Khóa thông số ${index + 1}`}
                    value={key}
                    maxLength={50}
                    onChange={(e) =>
                      setSpecs((rows) =>
                        rows.map((r, i) =>
                          i === index ? [e.target.value, r[1]] : r,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Giá trị {index + 1}
                  <input
                    aria-label={`Giá trị ${index + 1}`}
                    value={value}
                    maxLength={500}
                    onChange={(e) =>
                      setSpecs((rows) =>
                        rows.map((r, i) =>
                          i === index ? [r[0], e.target.value] : r,
                        ),
                      )
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    setSpecs((rows) => rows.filter((_, i) => i !== index))
                  }
                >
                  Xóa dòng
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              disabled={specs.length >= 50}
              onClick={() => setSpecs((rows) => [...rows, ["", ""]])}
            >
              Thêm thông số
            </Button>
          </div>
          <div className="form-grid">
            {(
              [
                ["features", "Tính năng"],
                ["colors", "Màu sắc"],
                ["tags", "Tags"],
                ["gallery", "URL ảnh thư viện"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label} ·{" "}
                {key === "colors"
                  ? "JSON [{name, code, hex, image, gallery}] — code ổn định, không đổi khi sửa tên"
                  : "mỗi dòng một mục"}
                <textarea
                  name={key}
                  rows={3}
                  defaultValue={
                    key === "colors"
                      ? JSON.stringify(product?.colors || [], null, 2)
                      : product?.[key].join("\n") || ""
                  }
                />
              </label>
            ))}
          </div>
          <label>
            ID xe tương thích (ngăn bằng dấu phẩy)
            <input
              name="compatibleModels"
              defaultValue={product?.compatibleModels.join(", ") || ""}
            />
          </label>
          <label>
            Tiêu đề SEO
            <input
              name="seoTitle"
              defaultValue={product?.seoTitle || ""}
              maxLength={200}
            />
          </label>
          <label>
            Mô tả SEO
            <textarea
              name="seoDescription"
              defaultValue={product?.seoDescription || ""}
              maxLength={500}
            />
          </label>
        </fieldset>
        {error && (
          <div className="notice" role="alert">
            <p>{error}</p>
            {id && (
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  void cache.invalidateQueries({
                    queryKey: ["admin-product", id],
                  })
                }
              >
                Đọc lại phiên bản từ máy chủ
              </Button>
            )}
          </div>
        )}
        <div className="admin-actions">
          <Button
            disabled={
              busy || uploading || brands.isPending || categories.isPending
            }
          >
            {busy
              ? "Đang đồng bộ…"
              : product?.status === "DRAFT"
                ? "Đồng bộ lại và công khai"
                : "Lưu sản phẩm"}
          </Button>
          {product?.status === "ACTIVE" && (
            <Link className="button secondary" to={`/san-pham/${product.slug}`}>
              Xem trang công khai
            </Link>
          )}
        </div>
      </form>
    </>
  );
}
