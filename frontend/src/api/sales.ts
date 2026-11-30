import { api } from "./client";
import type { Cart, Order, OrderSummary, Page, User } from "./types";
export interface Checkout {
  requestId: string;
  orderType: "RETAIL" | "DEPOSIT";
  paymentMethod: "CASH";
  customerName: string;
  phone: string;
  address: string;
  note: string;
  fulfillmentMethod?: "DELIVERY" | "PICKUP";
  pickupAt?: string;
  addressId?: number;
}
export const sales = {
  cart: async () => (await api.get<Cart>("/cart")).data,
  add: async (
    productId: number,
    quantity: number,
    colorCode: string | null = null,
    variantId: number | null = null,
  ) =>
    (
      await api.post<Cart>("/cart/items", {
        productId,
        quantity,
        colorCode,
        variantId,
      })
    ).data,
  quantity: async (
    id: number,
    quantity: number,
    colorCode: string | null = null,
    variantId: number | null = null,
  ) =>
    (
      await api.put<Cart>(
        `/cart/items/${id}`,
        { quantity },
        { params: { colorCode, variantId } },
      )
    ).data,
  remove: async (
    id: number,
    colorCode: string | null = null,
    variantId: number | null = null,
  ) =>
    (
      await api.delete<Cart>(`/cart/items/${id}`, {
        params: { colorCode, variantId },
      })
    ).data,
  merge: async (
    items: {
      productId: number;
      quantity: number;
      colorCode?: string | null;
      variantId?: number | null;
    }[],
  ) => (await api.post<Cart>("/cart/merge", { items })).data,
  checkout: async (body: Checkout) =>
    (await api.post<Order>("/orders", body)).data,
  orders: async (page: number) =>
    (
      await api.get<Page<OrderSummary>>("/orders", {
        params: { page, size: 10 },
      })
    ).data,
  order: async (id: string) =>
    (await api.get<Order>(`/orders/${encodeURIComponent(id)}`)).data,
  cancel: async (id: number) =>
    (await api.post<Order>(`/orders/${id}/cancel`)).data,
  pay: async (id: number) => (await api.post<Order>(`/orders/${id}/pay`)).data,
  me: async () => (await api.get<User>("/me")).data,
  profile: async (body: { fullName: string; phone: string; address: string }) =>
    (await api.patch<User>("/me", body)).data,
  review: async (
    id: number,
    rating: number,
    content: string,
    images: string[] = [],
  ) =>
    (await api.post(`/products/${id}/reviews`, { rating, content, images }))
      .data,
};
