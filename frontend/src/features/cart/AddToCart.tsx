import { Link } from "react-router-dom";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, useToast } from "../../components/ui";
import { useAuth } from "../../store/auth";
import type { Product } from "../../api/types";
import { sales } from "../../api/sales";
import { api, errorMessage } from "../../api/client";
import { guestQuantity, useGuestCart, lineKey } from "./guest";
export function AddToCart({
  product,
  colorCode = product.colors[0]?.code ?? null,
}: {
  product: Product;
  colorCode?: string | null;
}) {
  const user = useAuth((s) => s.user),
    show = useToast((s) => s.show),
    cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [variantId, setVariantId] = useState<number | null>(null);
  const variants = useQuery({
    queryKey: ["variants", product.id],
    queryFn: async () =>
      (
        await api.get<
          {
            id: number;
            name: string;
            colorCode: string | null;
            size: string | null;
            price: number;
            stockQuantity: number;
          }[]
        >(`/products/${product.id}/variants`)
      ).data,
  });
  const options = (variants.data || []).filter(
    (v) => !colorCode || !v.colorCode || v.colorCode === colorCode,
  );
  const selected =
    options.find((v) => v.id === variantId) ||
    (options.length === 1 ? options[0] : null);
  const requiresChoice = (variants.data?.length || 0) > 0;
  if (user && user.role !== "ROLE_CUSTOMER")
    return <p>Chức năng mua hàng dành cho tài khoản khách hàng.</p>;
  async function add() {
    setBusy(true);
    try {
      if (user) await sales.add(product.id, 1, colorCode, selected?.id ?? null);
      else
        guestQuantity(
          product.id,
          (useGuestCart.getState().items.find(
            (i) =>
              lineKey(i) ===
              lineKey({
                productId: product.id,
                colorCode,
                variantId: selected?.id ?? null,
              }),
          )?.quantity || 0) + 1,
          colorCode,
          selected?.id ?? null,
        );
      await cache.invalidateQueries({ queryKey: ["cart"] });
      show("Đã thêm vào giỏ hàng.");
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="form-stack">
      {requiresChoice && (
        <label>
          Phiên bản / Kích cỡ
          <select
            value={selected?.id ?? ""}
            onChange={(e) => setVariantId(Number(e.target.value) || null)}
          >
            <option value="">Chọn phiên bản</option>
            {options.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
                {v.size ? ` · ${v.size}` : ""} ·{" "}
                {v.price > 0
                  ? v.price.toLocaleString("vi-VN") + " đ"
                  : "Liên hệ báo giá"}{" "}
                · còn {v.stockQuantity}
              </option>
            ))}
          </select>
        </label>
      )}
      {(selected?.price ?? product.price) <= 0 && (
        <Link
          className="button"
          to={`/lien-he?productId=${product.id}&variant=${encodeURIComponent(selected?.name || colorCode || "")}`}
        >
          Gửi yêu cầu báo giá phiên bản này
        </Link>
      )}
      <Button
        disabled={
          busy ||
          (selected?.price ?? product.price) <= 0 ||
          variants.isPending ||
          variants.isError ||
          !product.stockQuantity ||
          (requiresChoice && (!selected || !selected.stockQuantity))
        }
        onClick={() => void add()}
      >
        {busy
          ? "Đang thêm…"
          : product.type === "MOTORBIKE"
            ? "Thêm xe vào giỏ"
            : "Thêm vào giỏ"}
      </Button>
      {user && (
        <Button
          variant="ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api.put("/me/wishlist", {
                productId: product.id,
                variantId: selected?.id ?? null,
              });
              show("Đã lưu vào danh sách yêu thích.");
            } catch (e) {
              show(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Lưu yêu thích
        </Button>
      )}
      {variants.isError && (
        <p role="alert">
          Chưa tải được phiên bản.{" "}
          <button onClick={() => void variants.refetch()}>Thử lại</button>
        </p>
      )}
    </div>
  );
}
