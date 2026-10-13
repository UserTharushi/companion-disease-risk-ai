import { getAccessToken } from "./session";
import { API_BASE_URL } from "./api-base";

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
  thumbnail?: string;
  photoCount: number;
  /** Only from getProduct. */
  photos?: string[];
};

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

export const getShopSettings = () => request<ShopSettings>("/settings");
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
export type ProductInput = Omit<ShopProduct, "id" | "photoCount" | "thumbnail"> & { thumbnail?: string };
export const createProduct = (p: ProductInput) => request<ShopProduct>("/products", json("POST", p));
export const updateProduct = (id: string, p: Partial<ProductInput>) => request<ShopProduct>(`/products/${encodeURIComponent(id)}`, json("PATCH", p));
export const deleteProduct = (id: string) => request<void>(`/products/${encodeURIComponent(id)}`, { method: "DELETE" });

/** Bank transfer (receipt now or later) or a test-mode card: only brand, last four and the gateway token. */
export type OrderPayment =
  | { method: "bank_transfer"; slip?: string; reference?: string }
  | { method: "card"; token: string; brand: string; last4: string };

export const placeOrder = (items: Array<{ productId: string; qty: number }>, delivery: Delivery, payment: OrderPayment) =>
  request<ShopOrder>("/orders", json("POST", { items, delivery, payment }));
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
