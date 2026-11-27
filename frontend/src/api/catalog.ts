import { api } from "./client";
import type {
  Article,
  Page,
  Product,
  Reference,
  Review,
  Recommendation,
} from "./types";
export type Filters = {
  type?: string;
  brandId?: string;
  categoryId?: string;
  minPrice?: string;
  maxPrice?: string;
  keyword?: string;
  page?: number;
  size?: number;
  sort?: string;
  compatibleModelId?: string;
};
export const catalog = {
  products: async (params: Filters) =>
    (await api.get<Page<Product>>("/products", { params })).data,
  product: async (id: string) =>
    (await api.get<Product>(`/products/${encodeURIComponent(id)}`)).data,
  brands: async () =>
    (await api.get<Page<Reference>>("/brands", { params: { size: 100 } })).data
      .content,
  categories: async () =>
    (await api.get<Page<Reference>>("/categories", { params: { size: 100 } }))
      .data.content,
  articles: async (page = 0, kind?: "news" | "policies") =>
    (
      await api.get<Page<Article>>("/articles", {
        params: { page, size: 12, kind },
      })
    ).data,
  article: async (slug: string) =>
    (await api.get<Article>(`/articles/${encodeURIComponent(slug)}`)).data,
  reviews: async (id: number, page = 0) =>
    (
      await api.get<Page<Review>>(`/products/${id}/reviews`, {
        params: { page, size: 5 },
      })
    ).data,
  recommendations: async (
    context: string,
    productId?: number,
    anonymousId?: string,
  ) =>
    (
      await api.get<Recommendation[]>("/recommendations", {
        params: { context, productId, anonymousId, limit: 4 },
      })
    ).data,
  semantic: async (q: string, type?: string, maxPrice?: string) =>
    (
      await api.get<{ product: Product; similarity: number; mode: string }[]>(
        "/products/semantic-search",
        { params: { q, type, maxPrice }, timeout: 45000 },
      )
    ).data,
};
