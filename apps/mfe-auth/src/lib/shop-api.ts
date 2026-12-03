import { getAccessToken } from "./session";
import { API_BASE_URL } from "./api-base";
import type { PayhereCheckout } from "./payhere";

/** Pet shop: products, orders, bank-transfer payment. Served by clinic-service under /api/shop. */

export const SHOP_CATEGORIES = ["food", "treats", "accessories", "grooming", "toys", "beds", "travel"] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number];
export type ShopSpecies = "dog" | "cat" | "all";

export const ORDER_STATUSES = ["awaiting_payment", "payment_submitted", "paid", "packed", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type ShopProduct = {
  id: string;
  name: string;
  nameSi?: string;
  nameTa?: string;
  description: string;
  category: ShopCategory;
  species: ShopSpecies;
  price: number;
  stock: number;
  active: boolean;
  /** Admin's pick for the "Featured products" row. */
  featured?: boolean;
  /** When the product was added (admin "Recently added" sort). */
  createdAt?: string;
  thumbnail?: string;
  photoCount: number;
  brand?: string;
  /** Pack size, e.g. "3 kg". */
  size?: string;
  /** Average of verified-buyer reviews; absent until the first review. */
  ratingAvg?: number;
  ratingCount?: number;
  /** Only from getProduct. */
  photos?: string[];
  highlights?: ProductHighlight[];
  benefits?: ProductBenefit[];
  feedingGuide?: string;
  ingredients?: string;
};

/** Icons an admin can pick for highlights and benefits (same list as the server's HIGHLIGHT_ICONS). */
export const HIGHLIGHT_ICONS = ["protein", "energy", "grain", "paw", "heart", "leaf", "bone", "shield", "sparkle", "drop"] as const;
export type HighlightIcon = (typeof HIGHLIGHT_ICONS)[number];
export type ProductHighlight = { icon: HighlightIcon; title: string; detail?: string };
export type ProductBenefit = { icon: HighlightIcon; label: string };

export type ShopReview = { id: string; rating: number; comment: string; author: string; mine: boolean; createdAt: string };
export type ShopReviews = { reviews: ShopReview[]; breakdown: Array<{ stars: number; count: number }>; canReview: boolean };

export type ShopSettings = {
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  deliveryFee: number;
  freeDeliveryOver: number;
  paymentDays: number;
  bankReady: boolean;
  /** Card payments run through a test-mode gateway (test cards only). */
  cardTestMode?: boolean;
  /** Card payments go through PayHere's hosted checkout (preferred when set up). */
  payhereEnabled?: boolean;
  payhereSandbox?: boolean;
};

export type OrderItem = { productId: string; name: string; price: number; qty: number; thumbnail?: string };
export type Delivery = { name: string; phone: string; address: string; city: string; notes?: string };

export type ShopOrder = {
  id: string;
  orderNumber: string;
  ownerId: string;
  ownerName?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  delivery: Delivery;
  paymentMethod: "bank_transfer" | "card";
  cardBrand?: string;
  cardLast4?: string;
  /** Card orders: published test cards, or PayHere. */
  gateway?: "test" | "payhere";
  paymentReference?: string;
  paymentSubmittedAt?: string;
  hasPaymentSlip: boolean;
  status: OrderStatus;
  history: Array<{ status: OrderStatus; at: string; by: "owner" | "admin" | "system"; note?: string }>;
  adminNote?: string;
  createdAt: string;
};

export class ShopError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = "ShopError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/shop${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.success === false) throw new ShopError(body?.message || "Request failed", body?.code);
  return body.data as T;
}
const json = (method: string, data: unknown): RequestInit => ({ method, body: JSON.stringify(data) });

// The host tells the server whether PayHere has approved this address (else the card option is the test checkout).
export const getShopSettings = () => request<ShopSettings>(`/settings?host=${encodeURIComponent(window.location.hostname)}`);
export const saveShopSettings = (s: Omit<ShopSettings, "bankReady">) => request<ShopSettings>("/settings", json("PUT", s));

export function listProducts(filter: { category?: ShopCategory; species?: "dog" | "cat"; q?: string; all?: boolean } = {}) {
  const params = new URLSearchParams();
  if (filter.category) params.set("category", filter.category);
  if (filter.species) params.set("species", filter.species);
  if (filter.q) params.set("q", filter.q);
  if (filter.all) params.set("all", "1");
  const qs = params.toString();
  return request<ShopProduct[]>(`/products${qs ? `?${qs}` : ""}`);
}
export const getProduct = (id: string) => request<ShopProduct>(`/products/${encodeURIComponent(id)}`);
export type ProductInput = Omit<ShopProduct, "id" | "photoCount" | "thumbnail" | "ratingAvg" | "ratingCount"> & { thumbnail?: string };
export const createProduct = (p: ProductInput) => request<ShopProduct>("/products", json("POST", p));
export const updateProduct = (id: string, p: Partial<ProductInput>) => request<ShopProduct>(`/products/${encodeURIComponent(id)}`, json("PATCH", p));
export const deleteProduct = (id: string) => request<void>(`/products/${encodeURIComponent(id)}`, { method: "DELETE" });
export const listReviews = (productId: string) => request<ShopReviews>(`/products/${encodeURIComponent(productId)}/reviews`);
export const addReview = (productId: string, rating: number, comment: string) =>
  request<void>(`/products/${encodeURIComponent(productId)}/reviews`, json("POST", { rating, comment }));

/** Bank transfer (receipt now or later) or a test-mode card: only brand, last four and the gateway token. */
export type OrderPayment =
  | { method: "bank_transfer"; slip?: string; reference?: string }
  | { method: "card"; token: string; brand: string; last4: string }
  | { method: "payhere"; email: string; returnBase: string; notifyBase: string };

export const placeOrder = (items: Array<{ productId: string; qty: number }>, delivery: Delivery, payment: OrderPayment) =>
  request<ShopOrder & { payhere?: PayhereCheckout }>("/orders", json("POST", { items, delivery, payment }));
/** A fresh PayHere checkout for an order still waiting for its card payment. */
export const retryPayhere = (id: string, body: { email: string; returnBase: string; notifyBase: string }) =>
  request<PayhereCheckout>(`/orders/${encodeURIComponent(id)}/payhere`, json("POST", body));
export const confirmReceived = (id: string) => request<ShopOrder>(`/orders/${encodeURIComponent(id)}/received`, { method: "POST" });
export const listOrders = (status?: OrderStatus) => request<ShopOrder[]>(`/orders${status ? `?status=${status}` : ""}`);
export const getOrderSlip = (id: string) => request<{ image: string }>(`/orders/${encodeURIComponent(id)}/slip`).then((d) => d.image);
export const sendPaymentSlip = (id: string, slip: string, reference?: string) =>
  request<ShopOrder>(`/orders/${encodeURIComponent(id)}/payment`, json("POST", { slip, reference }));
export const cancelOrder = (id: string, note?: string) => request<ShopOrder>(`/orders/${encodeURIComponent(id)}/cancel`, json("POST", { note }));
export const setOrderStatus = (id: string, status: OrderStatus, note?: string) =>
  request<ShopOrder>(`/orders/${encodeURIComponent(id)}/status`, json("POST", { status, note }));

/** A shop item a vet recommended for one pet. */
export type ShopRecommendation = {
  id: string;
  petId: string;
  productId: string;
  note?: string;
  vetUserId: string;
  vetName?: string;
  /** True when the signed-in vet made it (only they can withdraw it). */
  byMe: boolean;
  createdAt: string;
  product: ShopProduct;
};

export const listRecommendations = (petId?: string) =>
  request<ShopRecommendation[]>(`/recommendations${petId ? `?petId=${encodeURIComponent(petId)}` : ""}`);
export const recommendProduct = (petId: string, productId: string, note?: string) =>
  request<ShopRecommendation>("/recommendations", json("POST", { petId, productId, note }));
export const deleteRecommendation = (id: string) => request<void>(`/recommendations/${encodeURIComponent(id)}`, { method: "DELETE" });

/** LKR 1,250 — whole rupees, grouped for the reader's locale. */
export function formatLKR(amount: number, language: string): string {
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-LK";
  return `LKR ${Math.round(amount).toLocaleString(locale)}`;
}

/** The product name in the reader's language when the admin gave one. */
export function productName(p: { name: string; nameSi?: string; nameTa?: string }, language: string): string {
  return (language === "si" && p.nameSi) || (language === "ta" && p.nameTa) || p.name;
}
