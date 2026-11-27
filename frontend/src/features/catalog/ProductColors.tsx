import { useState } from "react";
import type { Product, ProductColor } from "../../api/types";
import { ProductImage } from "../../components/ProductCard";

export function ProductColorPicker({
  colors,
  selected,
  onSelect,
}: {
  colors: ProductColor[];
  selected?: ProductColor;
  onSelect: (code: string) => void;
}) {
  if (!colors.length) return null;
  return (
    <fieldset className="color-options">
      <legend>Màu sắc{selected ? `: ${selected.name}` : ""}</legend>
      <div>
        {colors.map((color, index) => (
          <button
            type="button"
            key={color.code}
            aria-pressed={color.code === selected?.code}
            onClick={() => onSelect(color.code)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % colors.length
                  : event.key === "ArrowLeft"
                    ? (index + colors.length - 1) % colors.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? colors.length - 1
                        : null;
              if (next === null) return;
              event.preventDefault();
              onSelect(colors[next].code);
              const buttons =
                event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                  "button",
                );
              buttons?.item(next)?.focus();
            }}
          >
            <span
              className="color-swatch"
              aria-hidden="true"
              style={{ backgroundColor: color.hex || "#d8d8d8" }}
            />
            {color.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function ProductGallery({
  product,
  color,
}: {
  product: Product;
  color?: ProductColor;
}) {
  const [index, setIndex] = useState(0);
  const images = [
    ...new Set(
      [
        color?.image || product.thumbnailUrl,
        ...(color?.gallery?.length
          ? color.gallery
          : color?.image
            ? []
            : product.gallery),
      ].filter((url): url is string => !!url),
    ),
  ];
  const image = images[index] || images[0] || product.thumbnailUrl;
  return (
    <div
      className={`product-gallery${product.type === "MOTORBIKE" ? " motorcycle-stage" : ""}`}
    >
      <ProductImage
        key={image}
        product={{ ...product, thumbnailUrl: image }}
        hero
      />
      {images.length > 1 && (
        <div className="product-thumbnails" aria-label="Thư viện ảnh sản phẩm">
          {images.map((url, i) => (
            <button
              type="button"
              key={url}
              aria-label={`Xem ảnh ${i + 1}${color ? ` · ${color.name}` : ""}`}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              <ProductImage product={{ ...product, thumbnailUrl: url }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
