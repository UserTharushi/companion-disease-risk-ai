import { Schema, model, type Document } from "mongoose";

/**
 * Pet shop — everyday care products owners can order and pay for by bank
 * transfer.
 *
 *   ShopProduct   — added by an admin. Everyday care only (see SHOP_CATEGORIES):
 *                   medicines and supplements are deliberately not a category,
 *                   because health products should come from a vet, and the AI
 *                   risk check must never lead to a purchase.
 *   ShopOrder     — an owner's order. Prices are copied onto the order when it
 *                   is placed (a later price change never alters an order), and
 *                   stock is reserved at that moment and returned if the order
 *                   is cancelled.
 *   ShopSettings  — one document: the bank account owners pay into, and the
 *                   delivery fee.
 *
 * Payment is a bank transfer — the owner attaches a photo of the deposit slip
 * (at checkout or later) and an admin confirms it against the bank statement —
 * or a card. Cards go through a TEST-MODE gateway only (SHOP_CARD_TEST_MODE,
 * on by default): the browser accepts documented test card numbers, and only
 * the brand, last four digits and the gateway token reach this service. A real
 * integration replaces that token with a server-verified gateway callback
 * (e.g. PayHere notify_url + md5sig); card numbers must never reach the app.
 */

export const SHOP_CATEGORIES = ["food", "treats", "accessories", "grooming", "toys", "beds", "travel"] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

export const SHOP_SPECIES = ["dog", "cat", "all"] as const;
export type ShopSpecies = (typeof SHOP_SPECIES)[number];

/**
 *   awaiting_payment  → placed; the owner has not sent a deposit slip yet
 *   payment_submitted → slip uploaded; an admin needs to check it
 *   paid              → admin confirmed the money arrived
 *   packed → shipped → delivered
 *   cancelled         → by the owner (before payment is confirmed), an admin,
 *                       or automatically when no payment arrives in time
 */
export const ORDER_STATUSES = ["awaiting_payment", "payment_submitted", "paid", "packed", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Icons an admin can pick for a product highlight ("20% protein") or benefit
 * ("Healthy skin & coat"). A fixed list, so the front end can map each to an icon.
 */
export const HIGHLIGHT_ICONS = ["protein", "energy", "grain", "paw", "heart", "leaf", "bone", "shield", "sparkle", "drop"] as const;
export type HighlightIcon = (typeof HIGHLIGHT_ICONS)[number];

export interface ProductHighlight { icon: HighlightIcon; title: string; detail?: string }
export interface ProductBenefit { icon: HighlightIcon; label: string }

export interface ShopProductDocument extends Document {
  name: string;
  nameSi?: string;
  nameTa?: string;
  description: string;
  category: ShopCategory;
  species: ShopSpecies;
  /** Optional details the admin fills in; each part of the product page shows only when set. */
  brand?: string;
  /** Pack size, e.g. "3 kg", "500 g", "Medium". */
  size?: string;
  highlights: ProductHighlight[];
  benefits: ProductBenefit[];
  feedingGuide?: string;
  ingredients?: string;
  /** Kept in step with ShopReview (see updateRating in shop.routes.ts). */
  ratingAvg: number;
  ratingCount: number;
  /** LKR, whole rupees. */
  price: number;
  stock: number;
  photos: string[];
  thumbnail?: string;
  active: boolean;
  /** Shown under "Featured products" at the top of the shop (admin's choice). */
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<ShopProductDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    nameSi: { type: String, trim: true, maxlength: 120 },
    nameTa: { type: String, trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 1500 },
    brand: { type: String, trim: true, maxlength: 60 },
    size: { type: String, trim: true, maxlength: 40 },
    highlights: {
      type: [{ _id: false, icon: { type: String, enum: HIGHLIGHT_ICONS }, title: { type: String, maxlength: 40 }, detail: { type: String, maxlength: 60 } }],
      default: [],
    },
    benefits: {
      type: [{ _id: false, icon: { type: String, enum: HIGHLIGHT_ICONS }, label: { type: String, maxlength: 60 } }],
      default: [],
    },
    feedingGuide: { type: String, maxlength: 2000 },
    ingredients: { type: String, maxlength: 2000 },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    category: { type: String, enum: SHOP_CATEGORIES, required: true },
    species: { type: String, enum: SHOP_SPECIES, default: "all" },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    photos: { type: [String], default: [] },
    thumbnail: { type: String },
    active: { type: Boolean, default: true },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true },
);
ProductSchema.index({ active: 1, category: 1 });

export const ShopProductModel = model<ShopProductDocument>("ShopProduct", ProductSchema);

/**
 * A product review. Only an owner whose order containing the product was
 * delivered can write one, once per order line (unique index), so every
 * rating comes from a real purchase. No seeding: ratings are real or absent.
 */
export interface ShopReviewDocument extends Document {
  productId: string;
  orderId: string;
  ownerId: string;
  rating: number;
  comment: string;
  createdAt: Date;
}

const ReviewSchema = new Schema<ShopReviewDocument>(
  {
    productId: { type: String, required: true, index: true },
    orderId: { type: String, required: true },
    ownerId: { type: String, required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", maxlength: 1000 },
  },
  { timestamps: true },
);
ReviewSchema.index({ orderId: 1, productId: 1 }, { unique: true });

export const ShopReviewModel = model<ShopReviewDocument>("ShopReview", ReviewSchema);

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
  thumbnail?: string;
}

export interface OrderEvent {
  status: OrderStatus;
  at: Date;
  by: "owner" | "admin" | "system";
  note?: string;
}

export interface ShopOrderDocument extends Document {
  orderNumber: string;
  ownerId: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  delivery: { name: string; phone: string; address: string; city: string; notes?: string };
  paymentMethod: "bank_transfer" | "card";
  /** Card payments: brand and last four digits only — the card number is never sent here. */
  cardBrand?: string;
  cardLast4?: string;
  /** Card orders: "test" (published test cards) or "payhere" (hosted checkout). */
  gateway?: "test" | "payhere";
  /** PayHere's payment id once the payment is confirmed. */
  gatewayPaymentId?: string;
  paymentSlip?: string;
  paymentReference?: string;
  paymentSubmittedAt?: Date;
  status: OrderStatus;
  history: OrderEvent[];
  /** Latest note from the shop to the owner (e.g. why a slip was not accepted). */
  adminNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrderSchema = new Schema<ShopOrderDocument>(
  {
    orderNumber: { type: String, required: true, unique: true },
    ownerId: { type: String, required: true, index: true },
    items: {
      type: [{ productId: String, name: String, price: Number, qty: Number, thumbnail: String, _id: false }],
      required: true,
    },
    subtotal: { type: Number, required: true },
    deliveryFee: { type: Number, required: true },
    total: { type: Number, required: true },
    delivery: {
      name: { type: String, required: true },
      phone: { type: String, required: true },
      address: { type: String, required: true },
      city: { type: String, required: true },
      notes: { type: String },
    },
    paymentMethod: { type: String, enum: ["bank_transfer", "card"], default: "bank_transfer" },
    cardBrand: { type: String, maxlength: 20 },
    cardLast4: { type: String, maxlength: 4 },
    gateway: { type: String, enum: ["test", "payhere"] },
    gatewayPaymentId: { type: String, maxlength: 64 },
    paymentSlip: { type: String },
    paymentReference: { type: String, maxlength: 80 },
    paymentSubmittedAt: { type: Date },
    status: { type: String, enum: ORDER_STATUSES, default: "awaiting_payment", index: true },
    history: {
      type: [{ status: String, at: Date, by: String, note: String, _id: false }],
      default: [],
    },
    adminNote: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);

export const ShopOrderModel = model<ShopOrderDocument>("ShopOrder", OrderSchema);

export interface ShopSettingsDocument extends Document<string> {
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  /** LKR added to every order... */
  deliveryFee: number;
  /** ...unless the subtotal reaches this (0 = never free). */
  freeDeliveryOver: number;
  /** Days an order waits for payment before it is cancelled and its stock returned. */
  paymentDays: number;
}

const SettingsSchema = new Schema<ShopSettingsDocument>(
  {
    _id: { type: String, default: "shop" },
    bankName: { type: String, default: "" },
    accountName: { type: String, default: "" },
    accountNumber: { type: String, default: "" },
    branch: { type: String, default: "" },
    deliveryFee: { type: Number, default: 350 },
    freeDeliveryOver: { type: Number, default: 0 },
    paymentDays: { type: Number, default: 3 },
  },
  { collection: "shop_settings" },
);

export const ShopSettingsModel = model<ShopSettingsDocument>("ShopSettings", SettingsSchema);

/** Order numbers: SS-000001, SS-000002, … */
const CounterSchema = new Schema<{ _id: string; seq: number }>({ _id: String, seq: Number }, { collection: "shop_counters" });
const CounterModel = model("ShopCounter", CounterSchema);

export async function nextOrderNumber(): Promise<string> {
  const counter = await CounterModel.findOneAndUpdate({ _id: "order" }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return `SS-${String(counter.seq).padStart(6, "0")}`;
}

/**
 * A shop item a vet recommends for one pet ("Recommended by Dr. …" on the
 * pet's profile). Only a vet holding an active access grant for the pet can
 * add one, and ownerId is copied from that grant, so owners only ever see
 * recommendations for their own pets. One per pet and product: recommending
 * again updates the note. This is the only route from health care to the shop —
 * a person decides, never the AI risk check.
 */
export interface ShopRecommendationDocument extends Document {
  petId: string;
  ownerId: string;
  vetUserId: string;
  productId: string;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RecommendationSchema = new Schema<ShopRecommendationDocument>(
  {
    petId: { type: String, required: true, index: true },
    ownerId: { type: String, required: true, index: true },
    vetUserId: { type: String, required: true },
    productId: { type: String, required: true },
    note: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);
RecommendationSchema.index({ petId: 1, productId: 1 }, { unique: true });

export const ShopRecommendationModel = model<ShopRecommendationDocument>("ShopRecommendation", RecommendationSchema);
