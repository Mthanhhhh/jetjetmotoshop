import { api } from "./client";
import type { Product, Page, Order, OrderSummary, User } from "./types";
export interface AdminProduct extends Product {
  version: number;
  seoTitle: string | null;
  seoDescription: string | null;
}
export type ProductBody = Pick<
  AdminProduct,
  | "sku"
  | "name"
  | "slug"
  | "type"
  | "price"
  | "stockQuantity"
  | "thumbnailUrl"
  | "version"
  | "description"
  | "specs"
  | "features"
  | "gallery"
  | "colors"
  | "compatibleModels"
  | "tags"
  | "seoTitle"
  | "seoDescription"
> & { brandId: number; categoryId: number };
export interface Consultation {
  id: number;
  productId: number;
  productName: string;
  requestType: string;
  customerName: string;
  phone: string;
  note: string;
  status: string;
  createdAt: string;
}
export interface AdminArticle {
  id: string;
  slug: string;
  title: string;
  type: string;
  content: string;
  status: string;
  createdAt: string;
}
export interface SalesStats {
  from: string;
  to: string;
  revenue: { day: string; amount: number }[];
  statuses: { status: string; count: number }[];
}
export interface Behavior {
  funnel: {
    view: number;
    addToCart: number;
    checkout: number;
    purchase: number;
  };
  products: { productId: number; views: number }[];
  keywords: { keyword: string; searches: number }[];
  ctr: { impressions: number; clicks: number; ctr: number };
}
export const adminApi = {
  products: async (page: number) =>
    (
      await api.get<Page<AdminProduct>>("/admin/products", {
        params: { page, size: 12 },
      })
    ).data,
  product: async (id: string) =>
    (await api.get<AdminProduct>(`/admin/products/${id}`)).data,
  saveProduct: async (body: ProductBody, id?: string, sync = false) =>
    (id
      ? await api.put<AdminProduct>(
          `/admin/products/${id}${sync ? "/sync" : ""}`,
          body,
        )
      : await api.post<AdminProduct>("/admin/products", body)
    ).data,
  archiveProduct: async (id: number) => api.delete(`/admin/products/${id}`),
  orders: async (page: number) =>
    (
      await api.get<Page<OrderSummary>>("/admin/orders", {
        params: { page, size: 12 },
      })
    ).data,
  order: async (id: string) =>
    (await api.get<Order>(`/admin/orders/${id}`)).data,
  orderStatus: async (id: number, status: string) =>
    (await api.patch<Order>(`/admin/orders/${id}/status`, { status })).data,
  consultations: async (page: number) =>
    (
      await api.get<Page<Consultation>>("/admin/consultations", {
        params: { page, size: 12 },
      })
    ).data,
  consultationStatus: async (id: number, status: string) =>
    (
      await api.patch<Consultation>(`/admin/consultations/${id}/status`, {
        status,
      })
    ).data,
  articles: async (page: number) =>
    (
      await api.get<Page<AdminArticle>>("/admin/articles", {
        params: { page, size: 12 },
      })
    ).data,
  saveArticle: async (
    body: Omit<AdminArticle, "id" | "createdAt">,
    id?: string,
  ) =>
    (id
      ? await api.put<AdminArticle>(
          `/admin/articles/${encodeURIComponent(id)}`,
          body,
        )
      : await api.post<AdminArticle>("/admin/articles", body)
    ).data,
  archiveArticle: async (id: string) =>
    api.delete(`/admin/articles/${encodeURIComponent(id)}`),
  users: async (page: number) =>
    (await api.get<Page<User>>("/admin/users", { params: { page, size: 12 } }))
      .data,
  role: async (id: number, role: string) =>
    api.patch(`/admin/users/${id}/role`, { role }),
  enabled: async (id: number, enabled: boolean) =>
    api.patch(`/admin/users/${id}/enabled`, { enabled }),
  sales: async (params: { from: string; to: string }) =>
    (
      await api.get<SalesStats>("/admin/orders/stats", {
        params: { view: "dashboard", ...params },
      })
    ).data,
  behavior: async (params: { from: string; to: string }): Promise<Behavior> => {
    const [funnel, products, keywords, ctr] = await Promise.all([
      api.get<Behavior["funnel"]>("/admin/analytics/funnel", { params }),
      api.get<Behavior["products"]>("/admin/analytics/top-products", {
        params,
      }),
      api.get<Behavior["keywords"]>("/admin/analytics/top-keywords", {
        params,
      }),
      api.get<Behavior["ctr"]>("/admin/analytics/recommendation-ctr", {
        params,
      }),
    ]);
    return {
      funnel: funnel.data,
      products: products.data,
      keywords: keywords.data,
      ctr: ctr.data,
    };
  },
  reindex: async (onlyMissing = false) =>
    (
      await api.post<{ products: number; articles: number }>(
        "/admin/ai/reindex",
        undefined,
        { timeout: 900000, params: { onlyMissing } },
      )
    ).data,
};
