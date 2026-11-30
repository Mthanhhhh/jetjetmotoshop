export type Role = "ROLE_CUSTOMER" | "ROLE_ADMIN";
export interface User {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: Role;
  enabled: boolean;
  phone?: string | null;
  address?: string | null;
}
export interface TokenResponse {
  accessToken: string;
  expiresIn: number;
  user: User;
}
export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
export interface Reference {
  id: number;
  name: string;
  slug: string;
}
export type ProductType = "MOTORBIKE" | "ACCESSORY";
export interface ProductColor {
  name: string;
  code: string;
  hex: string | null;
  image: string | null;
  gallery: string[];
}
export interface Product {
  imageSource?: { name: string; url: string } | null;
  source?: {
    name: string;
    url: string;
    retrievedAt: string;
    priceKind: string;
    stockKind: string;
    warrantySourceUrl?: string;
    warrantyNote?: string;
  } | null;
  specLabels?: Record<string, string>;
  id: number;
  sku: string;
  name: string;
  slug: string;
  type: ProductType;
  brand: Reference;
  category: Reference;
  price: number;
  stockQuantity: number;
  status: string;
  thumbnailUrl: string | null;
  description: string | null;
  specs: Record<string, string>;
  features: string[];
  gallery: string[];
  colors: ProductColor[];
  compatibleModels: number[];
  tags: string[];
  reviewCount: number;
  avgRating: number;
  detailsAvailable: boolean;
}
export interface Article {
  slug: string;
  title: string;
  type: string;
  content: string;
  createdAt: string;
}
export interface Review {
  images?: string[];
  adminReply?: string;
  repliedAt?: string;
  id: string;
  rating: number;
  content: string;
  createdAt: string;
  author: string;
}
export interface Recommendation {
  product: Product;
  reason: string;
  score: number;
}
export interface ApiError {
  message?: string;
  fieldErrors?: { field: string; message: string }[];
}

export interface CartItem {
  variantId?: number | null;
  size?: string | null;
  productId: number;
  colorCode?: string | null;
  colorName?: string | null;
  quantity: number;
  name: string;
  type: ProductType;
  price: number;
  stockQuantity: number;
  available: boolean;
  subtotal: number;
}
export interface Cart {
  items: CartItem[];
  totalAmount: number;
}
export interface OrderSummary {
  id: number;
  userId: number;
  orderType: "RETAIL" | "DEPOSIT";
  status: string;
  paymentMethod: "COD";
  totalAmount: number;
  depositAmount: number;
  createdAt: string;
}
export interface Order extends OrderSummary {
  reservedUntil?: string;
  channel?: "ONLINE" | "COUNTER";
  fulfillmentMethod?: "DELIVERY" | "PICKUP";
  shippingFee?: number;
  paymentReview?: boolean;
  trackingNumber?: string;
  pickupAt?: string;
  customerName: string;
  phone: string;
  address: string;
  note: string;
  items: {
    id?: number;
    variantId?: number;
    size?: string;
    gift?: boolean;
    variantName?: string | null;
    warrantyMonths?: number;
    productType?: ProductType;
    productId: number;
    productNameSnapshot: string;
    colorCode?: string | null;
    colorName?: string | null;
    unitPrice: number;
    quantity: number;
    subtotal: number;
  }[];
}
