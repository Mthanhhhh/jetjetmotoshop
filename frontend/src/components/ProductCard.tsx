import { useMediaUrls, mediaUrl } from "../features/catalog/mediaUrls";
import { useTrackImpression } from "../hooks/useTrackImpression";
import { track } from "../features/tracking/tracker";
import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import type { Product } from "../api/types";
import { money, productName } from "../utils/format";
import { motorcycleCutouts } from "../features/catalog/motorcycleCutouts";
export function ProductImage({
  product,
  hero = false,
  className = "",
}: {
  product: Product;
  hero?: boolean;
  className?: string;
}) {
  const urls = useMediaUrls((s) => s.urls);
  const fallback =
    product.type === "MOTORBIKE"
      ? "/art/scooter.svg"
      : product.name.includes("Mũ")
        ? "/art/helmet.svg"
        : "/art/accessory.svg";
  const image = product.thumbnailUrl;
  const rawOriginal =
    image &&
    !image.includes("placeholder") &&
    /^(https:\/\/|\/(?!\/))/.test(image)
      ? image
      : fallback;
  const original = mediaUrl(rawOriginal, urls);
  const derivative =
    motorcycleCutouts[original] ||
    Object.entries(motorcycleCutouts).find(
      ([local]) => mediaUrl(local, urls) === original,
    )?.[1];
  const src = mediaUrl(
    product.type === "MOTORBIKE" ? derivative || original : original,
    urls,
  );
  return (
    <img
      className={[
        hero ? "detail-image" : "",
        product.type === "MOTORBIKE" ? "motorcycle-photo" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      src={src}
      alt={productName(product.name)}
      loading={hero ? "eager" : "lazy"}
      onError={(e) => {
        if (src !== original && e.currentTarget.src.endsWith(src))
          e.currentTarget.src = original;
        else if (!e.currentTarget.src.endsWith(fallback))
          e.currentTarget.src = fallback;
      }}
    />
  );
}
export function ProductCard({
  product,
  reason,
  source,
  turn,
}: {
  product: Product;
  reason?: string;
  source?: "reco:home" | "reco:product";
  turn?: string;
}) {
  const ref = useTrackImpression(product.id, source, turn);
  return (
    <article
      ref={ref}
      className="product-card"
      onClick={(e) => {
        if (source && (e.target as HTMLElement).closest("a"))
          track("RECO_CLICK", { productId: product.id, source });
      }}
    >
      <Link
        to={`/san-pham/${product.slug}`}
        className={`product-image${product.type === "MOTORBIKE" ? " motorcycle-stage" : ""}`}
      >
        <ProductImage product={product} />
        <span className="product-badge">
          {product.type === "MOTORBIKE" ? "Xe máy" : "Phụ kiện"}
        </span>
        {product.stockQuantity === 0 && (
          <span className="sold-out">Tạm hết hàng</span>
        )}
      </Link>
      <div className="product-card-body">
        <div className="eyebrow subtle">
          {product.brand.name} <span>·</span> {product.category.name}
        </div>
        <h3>
          <Link to={`/san-pham/${product.slug}`}>
            {productName(product.name)}
          </Link>
        </h3>
        <div className="product-price">
          {product.price > 0
            ? `${product.colors.length > 1 ? "Từ " : ""}${money(product.price)}`
            : "Liên hệ báo giá"}
        </div>
        <div className="product-meta">
          <span>
            <Star size={14} fill="currentColor" />{" "}
            {product.avgRating ? product.avgRating.toFixed(1) : "Mới"}{" "}
            {product.reviewCount > 0 && `(${product.reviewCount})`}
          </span>
          <span>{product.stockQuantity > 0 ? "Còn hàng" : "Hết hàng"}</span>
        </div>
        {reason && <p className="reco-reason">{reason}</p>}
      </div>
    </article>
  );
}
