import { track } from "../tracking/tracker";
import { create } from "zustand";
import { sales } from "../../api/sales";
export interface Line {
  productId: number;
  quantity: number;
  colorCode?: string | null;
  variantId?: number | null;
}
export const lineKey = (line: {
  productId: number;
  colorCode?: string | null;
  variantId?: number | null;
}) => `${line.productId}:${line.variantId || ""}:${line.colorCode || ""}`;
const key = "motoshop.cart";
export function readGuest(): Line[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(data)) return [];
    const lines = new Map<string, Line>();
    for (const item of data)
      if (
        item &&
        Number.isSafeInteger(item.productId) &&
        item.productId > 0 &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0
      ) {
        if (
          item.colorCode != null &&
          (typeof item.colorCode !== "string" ||
            !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(item.colorCode))
        )
          continue;
        const code = item.colorCode || null;
        const identity = lineKey({
          productId: item.productId,
          colorCode: code,
          variantId: item.variantId ?? null,
        });
        lines.set(identity, {
          productId: item.productId,
          ...(Number.isSafeInteger(item.variantId) && item.variantId > 0
            ? { variantId: item.variantId }
            : {}),
          ...(code ? { colorCode: code } : {}),
          quantity: Math.min(
            99,
            (lines.get(identity)?.quantity || 0) + item.quantity,
          ),
        });
      }
    return Array.from(lines.values()).slice(0, 100);
  } catch {
    return [];
  }
}
export const useGuestCart = create<{
  items: Line[];
  set: (items: Line[]) => void;
}>((set) => ({
  items: readGuest(),
  set: (items) => {
    localStorage.setItem(key, JSON.stringify(items));
    set({ items });
  },
}));
export function guestQuantity(
  productId: number,
  quantity: number,
  colorCode: string | null = null,
  variantId: number | null = null,
) {
  const previous =
    useGuestCart
      .getState()
      .items.find(
        (i) => lineKey(i) === lineKey({ productId, colorCode, variantId }),
      )?.quantity || 0;
  const lines = useGuestCart
    .getState()
    .items.filter(
      (i) => lineKey(i) !== lineKey({ productId, colorCode, variantId }),
    );
  if (quantity > 0)
    lines.push({
      productId,
      ...(variantId ? { variantId } : {}),
      ...(colorCode ? { colorCode } : {}),
      quantity: Math.min(99, quantity),
    });
  if (lines.length > 100) throw new Error("Giỏ tối đa 100 sản phẩm");
  useGuestCart.getState().set(lines);
  if (quantity !== previous)
    track(
      quantity > previous ? "GUEST_ADD_TO_CART" : "GUEST_REMOVE_FROM_CART",
      {
        productId,
        quantity: Math.abs(Math.min(99, quantity) - previous),
        ...(colorCode ? { colorCode } : {}),
      },
    );
}
// Retry merge is explicit: backend merge adds quantities and has no idempotency key.
let merging: Promise<void> | null = null;
let uncertain = false;
export function mergeGuestCart() {
  if (merging) return merging;
  if (uncertain || localStorage.getItem("motoshop.cart.merge"))
    return Promise.reject(
      new Error(
        "Lần gộp trước chưa rõ kết quả. Hãy đối chiếu giỏ trước khi gộp lại.",
      ),
    );
  const items = useGuestCart.getState().items;
  if (!items.length) return Promise.resolve();
  localStorage.setItem("motoshop.cart.merge", JSON.stringify(items));
  merging = sales
    .merge(items)
    .then(() => {
      // Remove only the submitted quantities, preserve additions made while awaiting the API.
      const left = useGuestCart
        .getState()
        .items.map((i) => ({
          ...i,
          quantity:
            i.quantity -
            (items.find((x) => lineKey(x) === lineKey(i))?.quantity || 0),
        }))
        .filter((i) => i.quantity > 0);
      useGuestCart.getState().set(left);
      localStorage.removeItem("motoshop.cart.merge");
    })
    .catch((error) => {
      uncertain = true;
      throw error;
    })
    .finally(() => {
      merging = null;
    });
  return merging;
}
export function acknowledgeMerge() {
  uncertain = false;
  localStorage.removeItem("motoshop.cart.merge");
}
