import { useQuery, useQueryClient } from "@tanstack/react-query";
import { catalog } from "../api/catalog";
import { api } from "../api/client";
import { sales } from "../api/sales";
import type { Cart } from "../api/types";
import { useAuth } from "../store/auth";
import { useGuestCart, guestQuantity } from "../features/cart/guest";
export function useCart() {
  const user = useAuth((s) => s.user),
    items = useGuestCart((s) => s.items),
    cache = useQueryClient();
  const key = ["cart", user?.id ?? "guest", user ? null : items];
  const query = useQuery({
    queryKey: key,
    enabled: !user || user.role === "ROLE_CUSTOMER",
    queryFn: async (): Promise<Cart> => {
      if (user) return sales.cart();
      const rows = await Promise.all(
        items.map(async (line) => {
          try {
            const p = await catalog.product(String(line.productId));
            const variant = line.variantId
              ? (
                  await api.get<
                    {
                      id: number;
                      price: number;
                      stockQuantity: number;
                      size: string;
                      colorName: string;
                    }[]
                  >(`/products/${p.id}/variants`)
                ).data.find((v) => v.id === line.variantId)
              : null;
            const price = variant?.price ?? p.price;
            const stock = variant?.stockQuantity ?? p.stockQuantity;
            return {
              ...line,
              size: variant?.size,
              name: p.name,
              colorName:
                (line.colorCode
                  ? p.colors.find((c) => c.code === line.colorCode)
                  : p.colors[0]
                )?.name ?? null,
              type: p.type,
              price,
              stockQuantity: stock,
              available:
                (!line.variantId || !!variant) &&
                stock >=
                  items
                    .filter(
                      (i) =>
                        i.productId === p.id && i.variantId === line.variantId,
                    )
                    .reduce((sum, i) => sum + i.quantity, 0) &&
                (line.colorCode == null ||
                  p.colors.some((c) => c.code === line.colorCode)),
              subtotal: price * line.quantity,
            };
          } catch {
            return {
              ...line,
              name: `Sản phẩm #${line.productId}`,
              type: "ACCESSORY" as const,
              price: 0,
              stockQuantity: 0,
              available: false,
              subtotal: 0,
            };
          }
        }),
      );
      return {
        items: rows,
        totalAmount: rows.reduce((s, i) => s + i.subtotal, 0),
      };
    },
  });
  return {
    ...query,
    async quantity(
      id: number,
      n: number,
      colorCode: string | null = null,
      variantId: number | null = null,
    ) {
      if (user) {
        const data = n
          ? await sales.quantity(id, n, colorCode, variantId)
          : await sales.remove(id, colorCode, variantId);
        cache.setQueryData(key, data);
      } else guestQuantity(id, n, colorCode, variantId);
    },
    refresh: () => cache.invalidateQueries({ queryKey: ["cart"] }),
  };
}
