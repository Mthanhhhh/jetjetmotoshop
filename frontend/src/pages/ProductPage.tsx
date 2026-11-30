import { ReviewImages } from "../features/reviews/ReviewImages";
import {
  ProductColorPicker,
  ProductGallery,
} from "../features/catalog/ProductColors";
import { useProductColor } from "../hooks/useProductColor";
import { AddToCart } from "../features/cart/AddToCart";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Star, ShieldCheck, MapPin, Check, Info } from "lucide-react";
import axios from "axios";
import { catalog } from "../api/catalog";
import { ProductCard } from "../components/ProductCard";
import { Button, Modal, Pagination, Skeleton, State } from "../components/ui";
import { money, productName, date } from "../utils/format";
import { Recommendations } from "../features/reco/Recommendations";
import { useTitle } from "../hooks/useTitle";
import { useTrackProductView } from "../hooks/useTrackProductView";
export default function ProductPage() {
  const { slug = "" } = useParams();
  return <ProductDetails key={slug} slug={slug} />;
}
function ProductDetails({ slug }: { slug: string }) {
  const query = useQuery({
    queryKey: ["product", slug],
    queryFn: () => catalog.product(slug),
    retry: false,
  });
  useTitle(query.data ? productName(query.data.name) : "Chi tiết sản phẩm");
  const [open, setOpen] = useState(false);
  const [reviewPage, setReviewPage] = useState(0);
  const p = query.data;
  const { selected, select } = useProductColor(p);
  useTrackProductView(p?.id, selected?.code);
  const reviews = useQuery({
    queryKey: ["reviews", p?.id, reviewPage],
    queryFn: () => catalog.reviews(p!.id, reviewPage),
    enabled: !!p,
  });
  const accessories = useQuery({
    queryKey: ["compatible", p?.id],
    queryFn: () =>
      catalog.products({
        type: "ACCESSORY",
        compatibleModelId: String(p!.id),
        size: 4,
      }),
    enabled: p?.type === "MOTORBIKE",
  });
  if (query.isPending)
    return (
      <div className="container section">
        <Skeleton count={2} />
      </div>
    );
  if (query.isError || !p)
    return (
      <div className="container section">
        <State
          title={
            axios.isAxiosError(query.error) &&
            query.error.response?.status === 404
              ? "Không tìm thấy sản phẩm"
              : "Chưa tải được sản phẩm"
          }
          retry={() => void query.refetch()}
        >
          <Link to="/xe-may">Khám phá các sản phẩm khác</Link>
        </State>
      </div>
    );
  return (
    <div className="container">
      <div className="breadcrumb">
        <Link to="/">Trang chủ</Link> /{" "}
        <Link to={p.type === "MOTORBIKE" ? "/xe-may" : "/phu-kien"}>
          {p.type === "MOTORBIKE" ? "Xe máy" : "Phụ kiện"}
        </Link>{" "}
        / {productName(p.name)}
      </div>
      <section className="product-detail">
        <div className="product-visual">
          <div className="detail-image-wrap">
            <ProductGallery
              key={`${p.id}:${selected?.code || ""}`}
              product={p}
              color={selected}
            />
            <span className="visual-label">
              {p.source ? "ẢNH SẢN PHẨM TỪ NGUỒN" : "ẢNH SẢN PHẨM"}
            </span>
          </div>
          <div className="image-note">
            <Info size={16} />
            {p.imageSource || p.source ? (
              <span>
                Ảnh từ{" "}
                <a
                  href={(p.imageSource || p.source)!.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {(p.imageSource || p.source)!.name}
                </a>
                .
              </span>
            ) : (
              "Ảnh và thông tin sản phẩm đang được cập nhật."
            )}
          </div>
          {selected && !selected.image && (
            <p className="fine-print">
              Ảnh tham khảo mẫu xe; chưa có ảnh riêng cho lựa chọn{" "}
              {selected.name}.
            </p>
          )}
        </div>
        <div className="product-info">
          <span className="eyebrow">
            {p.brand.name} / {p.category.name}
          </span>
          <h1>{productName(p.name)}</h1>
          <div className="detail-rating">
            <Star size={17} fill="currentColor" />
            {p.avgRating ? p.avgRating.toFixed(1) : "Chưa có điểm"}{" "}
            <a href="#reviews">({p.reviewCount} đánh giá)</a>
            <span>SKU: {p.sku}</span>
          </div>
          <div className="detail-price">
            {p.price > 0
              ? `${p.colors.length > 1 ? "Từ " : ""}${money(p.price)}`
              : "Liên hệ báo giá"}
          </div>
          {p.source && (
            <p className="fine-print">
              {p.source.priceKind} · Cập nhật {date(p.source.retrievedAt)}.
            </p>
          )}
          <span className={`stock ${p.stockQuantity ? "in-stock" : ""}`}>
            <Check size={16} />
            {p.stockQuantity
              ? `${p.tags.includes("local-test-inventory") ? "Tồn chạy thử:" : "Còn"} ${p.stockQuantity} sản phẩm`
              : "Tạm hết hàng"}
          </span>
          <p className="product-description">
            {p.description ||
              "Thông tin chi tiết đang được cập nhật. Vui lòng liên hệ cửa hàng để được tư vấn."}
          </p>
          <ProductColorPicker
            colors={p.colors}
            selected={selected}
            onSelect={select}
          />
          <div className="detail-actions">
            <AddToCart product={p} colorCode={selected?.code ?? null} />
            <Button onClick={() => setOpen(true)}>
              {p.type === "MOTORBIKE"
                ? "Đăng ký tư vấn / lái thử"
                : "Hỏi thêm về sản phẩm"}
            </Button>
            <Link className="button secondary" to="/lien-he">
              Liên hệ cửa hàng
            </Link>
          </div>
          <div className="detail-assurances">
            <span>
              <ShieldCheck size={19} /> Ảnh, giá và thông số có nguồn tham khảo
            </span>
            <span>
              <MapPin size={19} /> Thanh toán tiền mặt khi nhận hàng
            </span>
          </div>
          <p className="fine-print">
            {p.source?.warrantyNote ||
              "Điều kiện bảo hành cần được xác nhận theo từng sản phẩm."}
          </p>
        </div>
      </section>
      <section className="section detail-sections">
        <div>
          <span className="eyebrow">HIỂU TRƯỚC KHI CHỌN</span>
          <h2>Thông số & đặc điểm</h2>
          {Object.keys(p.specs).length ? (
            <dl className="specs">
              {Object.entries(p.specs).map(([key, value]) => (
                <div key={key}>
                  <dt>
                    {p.specLabels?.[key] ||
                      (
                        {
                          engineCc: "Dung tích động cơ (cc)",
                          weightKg: "Khối lượng (kg)",
                          transmission: "Hộp số",
                          fuelType: "Nhiên liệu",
                          size: "Kích thước",
                          material: "Chất liệu",
                          certification: "Chứng nhận",
                          viscosity: "Độ nhớt",
                          volume: "Dung tích",
                        } as Record<string, string>
                      )[key] ||
                      key}
                  </dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>Chưa có bảng thông số. Liên hệ cửa hàng để xác nhận.</p>
          )}
        </div>
        <div className="features-panel">
          <h3>Điểm đáng chú ý</h3>
          {p.features.length ? (
            <ul>
              {p.features.map((f) => (
                <li key={f}>
                  <Check size={18} />
                  {f}
                </li>
              ))}
            </ul>
          ) : (
            <p>Thông tin tính năng đang được cập nhật.</p>
          )}
          <div className="tags">
            {p.tags
              .filter(
                (t) =>
                  !["public-source-catalog", "local-test-inventory"].includes(
                    t,
                  ),
              )
              .map((t) => (
                <span key={t}>{t}</span>
              ))}
          </div>
        </div>
      </section>
      {p.type === "MOTORBIKE" && (
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">VỪA VẶN VỚI CHIẾC XE CỦA BẠN</span>
              <h2>Phụ kiện tương thích</h2>
            </div>
            <Link
              className="text-link"
              to={`/phu-kien?compatibleModelId=${p.id}`}
            >
              Xem tất cả
            </Link>
          </div>
          {accessories.isPending ? (
            <Skeleton />
          ) : accessories.isError ? (
            <State
              title="Chưa tải được phụ kiện"
              retry={() => void accessories.refetch()}
            />
          ) : accessories.data?.content.length ? (
            <div className="product-grid">
              {accessories.data.content.map((a) => (
                <ProductCard key={a.id} product={a} />
              ))}
            </div>
          ) : (
            <p>Chưa có phụ kiện tương thích được xác nhận cho mẫu xe này.</p>
          )}
        </section>
      )}
      <section className="section" id="reviews">
        <div className="section-head">
          <div>
            <span className="eyebrow">TRẢI NGHIỆM TỪ NGƯỜI ĐI TRƯỚC</span>
            <h2>Đánh giá sản phẩm</h2>
          </div>
          <span>Chỉ khách đã mua mới được đánh giá</span>
        </div>
        {reviews.isPending ? (
          <p>Đang tải đánh giá…</p>
        ) : reviews.isError ? (
          <State
            title="Chưa tải được đánh giá"
            retry={() => void reviews.refetch()}
          />
        ) : reviews.data?.content.length ? (
          <>
            <div className="review-grid">
              {reviews.data.content.map((r) => (
                <article className="review-card" key={r.id}>
                  <div
                    className="review-stars"
                    aria-label={`${r.rating} trên 5 sao`}
                  >
                    {"★".repeat(r.rating)}
                    {"☆".repeat(5 - r.rating)}
                  </div>
                  <p>{r.content}</p>
                  <ReviewImages images={r.images || []} />
                  {r.adminReply && (
                    <blockquote>
                      <strong>MotoShop phản hồi</strong>
                      <p>{r.adminReply}</p>
                    </blockquote>
                  )}
                  <strong>{r.author}</strong>
                  <time>{date(r.createdAt)}</time>
                </article>
              ))}
            </div>
            <Pagination
              page={reviewPage}
              pages={reviews.data.totalPages}
              onChange={setReviewPage}
            />
          </>
        ) : (
          <State title="Hãy là người đầu tiên chia sẻ trải nghiệm">
            Chưa có đánh giá cho sản phẩm này.
          </State>
        )}
      </section>
      <Recommendations productId={p.id} />
      <Modal
        title="Cùng tìm lựa chọn phù hợp"
        open={open}
        onClose={() => setOpen(false)}
      >
        <p>
          Gửi yêu cầu tư vấn cho <strong>{productName(p.name)}</strong>. Cửa
          hàng sẽ giúp bạn xác nhận thông số, giá và lịch lái thử.
        </p>
        <Link className="button primary" to={`/lien-he?productId=${p.id}`}>
          Điền yêu cầu tư vấn
        </Link>
      </Modal>
    </div>
  );
}
