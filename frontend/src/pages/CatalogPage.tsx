import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { catalog } from "../api/catalog";
import { ProductCard } from "../components/ProductCard";
import { Button, Input, Pagination, Skeleton, State } from "../components/ui";
import { useTitle } from "../hooks/useTitle";
export default function CatalogPage({
  accessories = false,
}: {
  accessories?: boolean;
}) {
  const title = accessories
    ? "Phụ kiện cho mọi cung đường"
    : "Chiếc xe dành cho bạn";
  useTitle(title);
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const page = Math.max(0, Number(params.get("page")) || 0);
  const filters = {
    type: accessories ? "ACCESSORY" : "MOTORBIKE",
    page,
    size: 12,
    sort: params.get("sort") || "newest",
    brandId: params.get("brandId") || undefined,
    categoryId: params.get("categoryId") || undefined,
    minPrice: params.get("minPrice") || undefined,
    maxPrice: params.get("maxPrice") || undefined,
    keyword: params.get("keyword") || undefined,
    compatibleModelId: accessories
      ? params.get("compatibleModelId") || undefined
      : undefined,
  };
  const query = useQuery({
    queryKey: ["products", filters],
    queryFn: () => catalog.products(filters),
    placeholderData: keepPreviousData,
  });
  const brands = useQuery({
    queryKey: ["brands"],
    queryFn: catalog.brands,
    staleTime: 300000,
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: catalog.categories,
    staleTime: 300000,
  });
  const models = useQuery({
    queryKey: ["models"],
    queryFn: () =>
      catalog.products({ type: "MOTORBIKE", size: 100, sort: "name" }),
    enabled: accessories,
  });
  function change(key: string, value: string) {
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });
  }
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <div className="breadcrumb">
            TRANG CHỦ / {accessories ? "PHỤ KIỆN" : "XE MÁY"}
          </div>
          <span className="eyebrow">
            {accessories
              ? "THÊM AN TÂM, THÊM PHONG CÁCH"
              : "TÌM MỘT NGƯỜI BẠN ĐỒNG HÀNH"}
          </span>
          <h1>{title}</h1>
          <p>
            {accessories
              ? "Từng chi tiết nhỏ, trọn vẹn từng hành trình."
              : "Lọc theo hãng, ngân sách và nhu cầu để tìm lựa chọn phù hợp."}
          </p>
        </div>
      </div>
      <div className="container catalog-layout">
        <aside
          className={`filters ${showFilters ? "visible" : ""}`}
          aria-label="Bộ lọc sản phẩm"
        >
          <div className="filter-head">
            <h2>
              <SlidersHorizontal size={18} /> Bộ lọc
            </h2>
            <Button variant="ghost" onClick={() => setParams({})}>
              Xóa lọc
            </Button>
          </div>
          <label>
            Từ khóa
            <Input
              value={params.get("keyword") || ""}
              onChange={(e) => change("keyword", e.target.value)}
              placeholder="Tên xe, mã sản phẩm…"
              maxLength={200}
            />
          </label>
          <label>
            Thương hiệu
            <select
              value={filters.brandId || ""}
              onChange={(e) => change("brandId", e.target.value)}
            >
              <option value="">Tất cả thương hiệu</option>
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
              value={filters.categoryId || ""}
              onChange={(e) => change("categoryId", e.target.value)}
            >
              <option value="">Tất cả danh mục</option>
              {categories.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Khoảng giá (₫)</legend>
            <label className="sr-only" htmlFor="minPrice">
              Giá thấp nhất
            </label>
            <Input
              id="minPrice"
              type="number"
              min="0"
              placeholder="Từ"
              value={filters.minPrice || ""}
              onChange={(e) => change("minPrice", e.target.value)}
            />
            <span className="price-divider">đến</span>
            <label className="sr-only" htmlFor="maxPrice">
              Giá cao nhất
            </label>
            <Input
              id="maxPrice"
              type="number"
              min="0"
              placeholder="Đến"
              value={filters.maxPrice || ""}
              onChange={(e) => change("maxPrice", e.target.value)}
            />
          </fieldset>
          {accessories && (
            <label>
              Xe tương thích
              <select
                value={filters.compatibleModelId || ""}
                onChange={(e) => change("compatibleModelId", e.target.value)}
              >
                <option value="">Tất cả mẫu xe</option>
                {models.data?.content.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="filter-help">
            <strong>Bạn cần thêm tư vấn?</strong>
            <p>Để lại nhu cầu, chúng tôi giúp bạn tìm lựa chọn phù hợp.</p>
            <a className="text-link" href="/lien-he">
              Kết nối MotoShop
            </a>
          </div>
        </aside>
        <section className="catalog-results" aria-label="Kết quả sản phẩm">
          <div className="catalog-toolbar">
            <span>
              {query.data
                ? `${query.data.totalElements} sản phẩm`
                : "Đang tìm sản phẩm…"}
              {query.isFetching && query.data && " · Đang cập nhật"}
            </span>
            <div>
              <button
                className="button secondary filter-toggle"
                onClick={() => setShowFilters(!showFilters)}
                aria-expanded={showFilters}
              >
                {showFilters ? (
                  <X size={16} />
                ) : (
                  <SlidersHorizontal size={16} />
                )}{" "}
                Bộ lọc
              </button>
              <label className="sort-label">
                <span className="sr-only">Sắp xếp</span>
                <select
                  value={filters.sort}
                  onChange={(e) => change("sort", e.target.value)}
                >
                  <option value="newest">Mới nhất</option>
                  <option value="priceAsc">Giá tăng dần</option>
                  <option value="priceDesc">Giá giảm dần</option>
                  <option value="name">Tên A–Z</option>
                </select>
              </label>
            </div>
          </div>
          {query.isPending ? (
            <Skeleton count={6} />
          ) : query.isError ? (
            <State
              title="Chưa tải được danh sách"
              retry={() => void query.refetch()}
            >
              Kiểm tra bộ lọc và kết nối rồi thử lại.
            </State>
          ) : query.data.content.length ? (
            <>
              <div
                className={`product-grid catalog-grid ${query.isFetching ? "updating" : ""}`}
              >
                {query.data.content.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              <Pagination
                page={page}
                pages={query.data.totalPages}
                onChange={(p) => change("page", String(p))}
              />
            </>
          ) : (
            <State title="Chưa tìm thấy lựa chọn phù hợp">
              Hãy thử mở rộng khoảng giá hoặc xóa bớt bộ lọc.
            </State>
          )}
        </section>
      </div>
    </>
  );
}
