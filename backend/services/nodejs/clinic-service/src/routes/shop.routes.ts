import { Router, type Request, type Response, type NextFunction } from "express";
import {
  ORDER_STATUSES,
  SHOP_CATEGORIES,
  SHOP_SPECIES,
  ShopOrderModel,
  ShopProductModel,
  ShopSettingsModel,
  ShopRecommendationModel,
  ShopReviewModel,
  HIGHLIGHT_ICONS,
  nextOrderNumber,
  type OrderStatus,
  type ShopOrderDocument,
  type ShopProductDocument,
} from "../models/shop.models";
import { notifyCopy, recipientLanguage } from "../services/notify-i18n";
import { resolveOwners } from "./appointment.routes";
import { PetAccessGrantModel } from "../models/clinic.models";
import { petName } from "../services/reminders";
import express from "express";
import { PAYHERE_SANDBOX, checkoutFor, payhereAllowedFor, payhereConfigured, safeBase, verifyNotify } from "../services/payhere";

/**
 * /api/shop — products, orders and bank-transfer payment.
 * See models/shop.models.ts for the rules behind each collection.
 */
export const shopRouter = Router();

const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004";
/** Card payments are simulated (test cards only) unless explicitly turned off. */
const CARD_TEST_MODE = process.env.SHOP_CARD_TEST_MODE !== "false";
/** The only token the test gateway issues for an approved test card. */
const TEST_APPROVED_TOKEN = "tok_test_approved";
const CARD_BRANDS = ["visa", "mastercard", "amex"];

type Identity = { uid: string; role: string };

function identity(req: Request): Identity | null {
  const uid = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  if (typeof uid === "string" && uid) return { uid, role: typeof role === "string" ? role : "owner" };
  return null;
}

function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = identity(req);
    if (!user) return res.status(401).json({ success: false, message: "Sign in required" });
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ success: false, message: "Not allowed for this account" });
    (req as Request & { user: Identity }).user = user;
    next();
  };
}
const userOf = (req: Request) => (req as Request & { user: Identity }).user;

function fail(res: Response, status: number, message: string, code?: string) {
  return res.status(status).json({ success: false, message, ...(code ? { code } : {}) });
}

// ── Input cleaning ─────────────────────────────────────────────────────────
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO_CHARS = 1_500_000;
const MAX_PHOTOS = 4;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const wholeNumber = (v: unknown): number | null => {
  const n = Number(v);
  return v === "" || v === null || v === undefined || !Number.isFinite(n) || n < 0 ? null : Math.round(n);
};
const isPhoto = (v: unknown): v is string => typeof v === "string" && v.length <= MAX_PHOTO_CHARS && PHOTO_RE.test(v);

function productFields(body: any, partial: boolean): { fields: Record<string, unknown> } | { error: string } {
  const f: Record<string, unknown> = {};
  const has = (k: string) => body?.[k] !== undefined;
  if (!partial || has("name")) {
    const name = text(body?.name, 120);
    if (name.length < 2) return { error: "Product name is required" };
    f.name = name;
  }
  if (has("nameSi")) f.nameSi = text(body.nameSi, 120) || undefined;
  if (has("nameTa")) f.nameTa = text(body.nameTa, 120) || undefined;
  if (has("description")) f.description = text(body.description, 1500);
  if (!partial || has("category")) {
    if (!SHOP_CATEGORIES.includes(body?.category)) return { error: "Choose a category" };
    f.category = body.category;
  }
  if (has("species")) {
    if (!SHOP_SPECIES.includes(body.species)) return { error: "Invalid pet type" };
    f.species = body.species;
  }
  if (!partial || has("price")) {
    const price = wholeNumber(body?.price);
    if (price === null || price < 1) return { error: "Enter a price" };
    f.price = price;
  }
  if (!partial || has("stock")) {
    const stock = wholeNumber(body?.stock);
    if (stock === null) return { error: "Enter the stock" };
    f.stock = stock;
  }
  if (has("photos")) {
    if (!Array.isArray(body.photos) || !body.photos.every(isPhoto)) return { error: "Photos must be JPEG, PNG or WebP images" };
    f.photos = body.photos.slice(0, MAX_PHOTOS);
  }
  if (has("thumbnail")) {
    if (body.thumbnail && !isPhoto(body.thumbnail)) return { error: "Invalid thumbnail" };
    f.thumbnail = body.thumbnail || undefined;
  }
  if (has("active")) f.active = Boolean(body.active);
  if (has("featured")) f.featured = Boolean(body.featured);
  if (has("brand")) f.brand = text(body.brand, 60) || undefined;
  if (has("size")) f.size = text(body.size, 40) || undefined;
  if (has("feedingGuide")) f.feedingGuide = text(body.feedingGuide, 2000) || undefined;
  if (has("ingredients")) f.ingredients = text(body.ingredients, 2000) || undefined;
  const icon = (v: unknown) => (HIGHLIGHT_ICONS as readonly string[]).includes(v as string) ? v : "paw";
  if (has("highlights")) {
    if (!Array.isArray(body.highlights)) return { error: "Invalid highlights" };
    f.highlights = body.highlights
      .map((h: any) => ({ icon: icon(h?.icon), title: text(h?.title, 40), detail: text(h?.detail, 60) || undefined }))
      .filter((h: { title: string }) => h.title)
      .slice(0, 4);
  }
  if (has("benefits")) {
    if (!Array.isArray(body.benefits)) return { error: "Invalid benefits" };
    f.benefits = body.benefits
      .map((b: any) => ({ icon: icon(b?.icon), label: text(b?.label, 60) }))
      .filter((b: { label: string }) => b.label)
      .slice(0, 6);
  }
  return { fields: f };
}

// ── Mapping ────────────────────────────────────────────────────────────────
function mapProduct(p: any, withPhotos = false) {
  return {
    id: String(p._id),
    name: p.name,
    nameSi: p.nameSi || undefined,
    nameTa: p.nameTa || undefined,
    description: p.description || "",
    category: p.category,
    species: p.species,
    brand: p.brand || undefined,
    size: p.size || undefined,
    ratingAvg: p.ratingCount ? Math.round(p.ratingAvg * 10) / 10 : undefined,
    ratingCount: p.ratingCount ?? 0,
    // The longer details only travel with a single product, not with lists.
    ...(withPhotos ? {
      highlights: p.highlights ?? [],
      benefits: p.benefits ?? [],
      feedingGuide: p.feedingGuide || undefined,
      ingredients: p.ingredients || undefined,
    } : {}),
    price: p.price,
    stock: p.stock,
    active: p.active,
    featured: Boolean(p.featured),
    createdAt: p.createdAt,
    thumbnail: p.thumbnail || p.photos?.[0] || undefined,
    photoCount: p.photos?.length ?? 0,
    ...(withPhotos ? { photos: p.photos ?? [] } : {}),
    updatedAt: p.updatedAt,
  };
}

function mapOrder(o: any, extra: Record<string, unknown> = {}) {
  return {
    id: String(o._id),
    orderNumber: o.orderNumber,
    ownerId: o.ownerId,
    items: o.items,
    subtotal: o.subtotal,
    deliveryFee: o.deliveryFee,
    total: o.total,
    delivery: o.delivery,
    paymentMethod: o.paymentMethod,
    cardBrand: o.cardBrand || undefined,
    cardLast4: o.cardLast4 || undefined,
    gateway: o.gateway || undefined,
    paymentReference: o.paymentReference || undefined,
    paymentSubmittedAt: o.paymentSubmittedAt || undefined,
    hasPaymentSlip: Boolean(o.paymentSlip) || Boolean(o.hasSlip),
    status: o.status,
    history: o.history ?? [],
    adminNote: o.adminNote || undefined,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    ...extra,
  };
}

async function settings() {
  return (await ShopSettingsModel.findById("shop").lean()) ?? (await ShopSettingsModel.create({ _id: "shop" })).toObject();
}

const bankReady = (s: { bankName?: string; accountName?: string; accountNumber?: string }) =>
  Boolean(s.bankName && s.accountName && s.accountNumber);

// ── Notifications ──────────────────────────────────────────────────────────
type ShopNotice = "shop_order_confirmed" | "shop_order_received_slip" | "shop_order_received_pay" | "shop_payment_confirmed" | "shop_payment_rejected" | "shop_order_shipped" | "shop_order_delivered" | "shop_order_cancelled" | "shop_order_expired";

/** Same line as the admin product cards' "Low stock" badge. */
const LOW_STOCK = 5;
const AUTH_URL = process.env.AUTH_SERVICE_URL || "http://localhost:4001";

/**
 * After an order reserves stock: every active admin is told (in their language) about each item that is now low
 * (≤5) or out. Once per item, level and day (dedupeKey), so a busy item doesn't ring the bell on every sale.
 * Best-effort — the order is already placed.
 */
async function alertLowStock(productIds: string[]) {
  try {
    const products = await ShopProductModel.find({ _id: { $in: productIds }, stock: { $lte: LOW_STOCK } }).select("name stock").lean();
    if (!products.length) return;
    const res = await fetch(`${AUTH_URL}/api/auth/admins`, { headers: { "x-service-key": process.env.SERVICE_KEY || "internal-dev-key" } });
    const admins = res.ok ? (((await res.json()) as { data?: { ids?: string[] } }).data?.ids ?? []) : [];
    const day = new Date().toISOString().slice(0, 10);
    await Promise.all(admins.flatMap((adminId) => products.map(async (p) => {
      const key = p.stock < 1 ? "shop_stock_out" : "shop_stock_low";
      const { title, body } = notifyCopy(key, await recipientLanguage(adminId), p.stock < 1 ? p.name : `${p.name} (${p.stock})`);
      await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: adminId, type: key, title, body, data: { productId: String(p._id), stock: p.stock }, dedupeKey: `${key}:${String(p._id)}:${adminId}:${day}` }),
      }).catch(() => undefined);
    })));
  } catch {
    // ignore: the alert is a convenience
  }
}

async function notifyOwner(order: ShopOrderDocument | any, key: ShopNotice) {
  try {
    const language = await recipientLanguage(order.ownerId);
    const { title, body } = notifyCopy(key, language, order.orderNumber);
    await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: order.ownerId,
        type: key,
        title,
        body,
        data: { orderId: String(order._id), orderNumber: order.orderNumber },
        dedupeKey: `${key}:${String(order._id)}:${order.history?.length ?? 0}`,
      }),
    });
  } catch (err) {
    console.warn("[clinic-service] shop notification failed", err);
  }
}

/** Put reserved stock back (cancelled / expired orders). */
async function restock(order: { items: Array<{ productId: string; qty: number }> }) {
  await Promise.all(order.items.map((item) => ShopProductModel.updateOne({ _id: item.productId }, { $inc: { stock: item.qty } }).catch(() => undefined)));
}

// ── Settings ───────────────────────────────────────────────────────────────
shopRouter.get("/settings", requireRole(), async (req, res, next) => {
  try {
    const s = await settings();
    // PayHere only where PayHere has approved the address the app is opened from (?host=); elsewhere the card
    // option uses the test-card checkout. No host given (older clients) = as configured.
    // The page's address: ?host= from current clients, else the Referer / Origin the browser sent (an older
    // cached app sends neither query nor guarantee, so with nothing to go on PayHere is not offered).
    const host = typeof req.query.host === "string" && req.query.host ? req.query.host : String(req.headers.referer || req.headers.origin || "");
    const payhereEnabled = payhereAllowedFor(host);
    res.json({ success: true, data: { ...s, _id: undefined, bankReady: bankReady(s), cardTestMode: CARD_TEST_MODE, payhereEnabled, payhereSandbox: PAYHERE_SANDBOX } });
  } catch (err) { next(err); }
});

shopRouter.put("/settings", requireRole("admin"), async (req, res, next) => {
  try {
    const b = req.body ?? {};
    const update = {
      bankName: text(b.bankName, 80),
      accountName: text(b.accountName, 80),
      accountNumber: text(b.accountNumber, 40),
      branch: text(b.branch, 80),
      deliveryFee: wholeNumber(b.deliveryFee) ?? 0,
      freeDeliveryOver: wholeNumber(b.freeDeliveryOver) ?? 0,
      paymentDays: Math.min(14, Math.max(1, wholeNumber(b.paymentDays) ?? 3)),
    };
    const s = await ShopSettingsModel.findByIdAndUpdate("shop", { $set: update }, { upsert: true, new: true }).lean();
    res.json({ success: true, data: { ...s, _id: undefined, bankReady: bankReady(s!) } });
  } catch (err) { next(err); }
});

// ── Products ───────────────────────────────────────────────────────────────
shopRouter.get("/products", requireRole(), async (req, res, next) => {
  try {
    const user = userOf(req);
    const filter: Record<string, unknown> = {};
    // Owners see what is on sale; admins can ask for everything (?all=1).
    if (!(user.role === "admin" && req.query.all === "1")) filter.active = true;
    if (SHOP_CATEGORIES.includes(req.query.category as any)) filter.category = req.query.category;
    if (req.query.species === "dog" || req.query.species === "cat") filter.species = { $in: [req.query.species, "all"] };
    const q = text(req.query.q, 60);
    if (q) {
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: re }, { nameSi: re }, { nameTa: re }, { description: re }];
    }
    // The gallery stays out of lists; the thumbnail is enough for cards.
    const products = await ShopProductModel.find(filter).select("-photos").sort({ createdAt: -1 }).lean();
    const counts = await ShopProductModel.aggregate([{ $match: { _id: { $in: products.map((p) => p._id) } } }, { $project: { n: { $size: "$photos" } } }]);
    const photoCount = new Map(counts.map((c) => [String(c._id), c.n as number]));
    res.json({ success: true, data: products.map((p) => ({ ...mapProduct(p), photoCount: photoCount.get(String(p._id)) ?? 0 })) });
  } catch (err) { next(err); }
});

shopRouter.get("/products/:id", requireRole(), async (req, res, next) => {
  try {
    const p = await ShopProductModel.findById(req.params.id).lean().catch(() => null);
    if (!p || (!p.active && userOf(req).role !== "admin")) return fail(res, 404, "Product not found");
    res.json({ success: true, data: mapProduct(p, true) });
  } catch (err) { next(err); }
});

shopRouter.post("/products", requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = productFields(req.body, false);
    if ("error" in parsed) return fail(res, 400, parsed.error);
    const p = await ShopProductModel.create(parsed.fields);
    res.status(201).json({ success: true, data: mapProduct(p.toObject(), true) });
  } catch (err) { next(err); }
});

shopRouter.patch("/products/:id", requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = productFields(req.body, true);
    if ("error" in parsed) return fail(res, 400, parsed.error);
    const p = await ShopProductModel.findByIdAndUpdate(req.params.id, { $set: parsed.fields }, { new: true, runValidators: true }).lean().catch(() => null);
    if (!p) return fail(res, 404, "Product not found");
    res.json({ success: true, data: mapProduct(p, true) });
  } catch (err) { next(err); }
});

// ── Reviews ────────────────────────────────────────────────────────────────
// Only an owner whose order with this product was delivered may review it,
// once per order. That is what makes every rating a real purchase.

/** "Tharushi Ranasinghe" → "Tharushi R." — enough to feel real, not a full name on show. */
function shortName(name: string | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

async function updateRating(productId: string) {
  const [agg] = await ShopReviewModel.aggregate([
    { $match: { productId } },
    { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } },
  ]);
  await ShopProductModel.updateOne({ _id: productId }, { $set: { ratingAvg: agg?.avg ?? 0, ratingCount: agg?.n ?? 0 } }).catch(() => undefined);
}

/** The caller's delivered order with this product that has no review yet, if any. */
async function reviewableOrder(ownerId: string, productId: string) {
  const orders = await ShopOrderModel.find({ ownerId, status: "delivered", "items.productId": productId }).select("_id").sort({ createdAt: -1 }).lean();
  if (!orders.length) return null;
  const done = new Set((await ShopReviewModel.find({ ownerId, productId }).select("orderId").lean()).map((r) => r.orderId));
  return orders.find((o) => !done.has(String(o._id))) ?? null;
}

shopRouter.get("/products/:id/reviews", requireRole(), async (req, res, next) => {
  try {
    const user = userOf(req);
    const rows = await ShopReviewModel.find({ productId: req.params.id }).sort({ createdAt: -1 }).limit(50).lean();
    const names = await resolveOwners([...new Set(rows.map((r) => r.ownerId))]);
    const breakdown = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0 }));
    const all = await ShopReviewModel.aggregate([{ $match: { productId: req.params.id } }, { $group: { _id: "$rating", n: { $sum: 1 } } }]);
    for (const g of all) { const b = breakdown.find((x) => x.stars === g._id); if (b) b.count = g.n; }
    const canReview = user.role === "owner" ? Boolean(await reviewableOrder(user.uid, req.params.id)) : false;
    res.json({
      success: true,
      data: {
        reviews: rows.map((r) => ({
          id: String(r._id),
          rating: r.rating,
          comment: r.comment,
          author: shortName(names.get(r.ownerId)?.name),
          mine: r.ownerId === user.uid,
          createdAt: r.createdAt,
        })),
        breakdown,
        canReview,
      },
    });
  } catch (err) { next(err); }
});

shopRouter.post("/products/:id/reviews", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const rating = Math.round(Number(req.body?.rating));
    if (!(rating >= 1 && rating <= 5)) return fail(res, 400, "Choose 1 to 5 stars", "review_rating");
    const order = await reviewableOrder(user.uid, req.params.id);
    if (!order) return fail(res, 403, "You can review a product once it has been delivered to you", "review_not_allowed");
    try {
      await ShopReviewModel.create({ productId: req.params.id, orderId: String(order._id), ownerId: user.uid, rating, comment: text(req.body?.comment, 1000) });
    } catch (err: any) {
      if (err?.code === 11000) return fail(res, 409, "You have already reviewed this order", "review_exists");
      throw err;
    }
    await updateRating(req.params.id);
    res.status(201).json({ success: true });
  } catch (err) { next(err); }
});

// Orders keep their own copy of name and price, so deleting a product never
// changes an order that was already placed.
shopRouter.delete("/products/:id", requireRole("admin"), async (req, res, next) => {
  try {
    await ShopProductModel.findByIdAndDelete(req.params.id).catch(() => null);
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ── Orders ─────────────────────────────────────────────────────────────────
shopRouter.post("/orders", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const s = await settings();

    // Payment: bank transfer (receipt now or later) or a test-mode card.
    const pay = req.body?.payment ?? { method: "bank_transfer" };
    const viaPayhere = pay?.method === "payhere";
    const method: "bank_transfer" | "card" = pay?.method === "card" || viaPayhere ? "card" : "bank_transfer";
    let slip: string | undefined;
    let card: { brand: string; last4: string } | undefined;
    // PayHere: the order waits for PayHere's signed notify call to be paid.
    let payhere: { email: string; appBase: string; apiBase: string } | undefined;
    if (viaPayhere) {
      if (!payhereConfigured) return fail(res, 409, "Card payments are not available yet", "card_unavailable");
      const appBase = safeBase(pay?.returnBase);
      const apiBase = safeBase(pay?.notifyBase) ?? appBase;
      const email = text(pay?.email, 120);
      if (!appBase || !apiBase) return fail(res, 400, "Payment return address is not valid", "payhere_base");
      if (!payhereAllowedFor(appBase)) return fail(res, 409, "PayHere is not available from this address", "payhere_domain");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, "A valid email is needed for card payment", "payhere_email");
      payhere = { email, appBase, apiBase };
    } else if (method === "bank_transfer") {
      if (!bankReady(s)) return fail(res, 409, "The shop is not taking orders yet", "shop_not_ready");
      if (pay?.slip !== undefined && pay.slip !== null && pay.slip !== "") {
        if (!isPhoto(pay.slip)) return fail(res, 400, "The receipt must be a JPEG, PNG or WebP photo", "slip_invalid");
        slip = pay.slip;
      }
    } else {
      if (!CARD_TEST_MODE) return fail(res, 409, "Card payments are not available yet", "card_unavailable");
      const brand = String(pay?.brand || "").toLowerCase();
      const last4 = String(pay?.last4 || "");
      if (pay?.token !== TEST_APPROVED_TOKEN) return fail(res, 402, "The card payment was not approved", "card_declined");
      if (!CARD_BRANDS.includes(brand) || !/^\d{4}$/.test(last4)) return fail(res, 400, "Card details are incomplete", "card_invalid");
      card = { brand, last4 };
    }

    const d = req.body?.delivery ?? {};
    const delivery = {
      name: text(d.name, 80),
      phone: text(d.phone, 20).replace(/[^\d+]/g, ""),
      address: text(d.address, 200),
      city: text(d.city, 60),
      notes: text(d.notes, 300) || undefined,
    };
    if (delivery.name.length < 2 || !/^\+?\d{9,12}$/.test(delivery.phone) || delivery.address.length < 5 || delivery.city.length < 2) {
      return fail(res, 400, "Delivery details are incomplete", "delivery_incomplete");
    }

    // Merge duplicate lines, cap quantities.
    const wanted = new Map<string, number>();
    for (const line of Array.isArray(req.body?.items) ? req.body.items : []) {
      const qty = Math.min(20, wholeNumber(line?.qty) ?? 0);
      if (typeof line?.productId === "string" && qty > 0) wanted.set(line.productId, (wanted.get(line.productId) ?? 0) + qty);
    }
    if (!wanted.size) return fail(res, 400, "Your cart is empty", "cart_empty");

    const products = await ShopProductModel.find({ _id: { $in: [...wanted.keys()] } }).select("-photos").lean().catch(() => []);
    const byId = new Map(products.map((p) => [String(p._id), p]));

    // Reserve stock one line at a time; undo everything if any line fails, so
    // two owners can never both buy the last item.
    const reserved: Array<{ productId: string; qty: number }> = [];
    const items = [];
    for (const [productId, qty] of wanted) {
      const p = byId.get(productId);
      const ok = p && p.active && (await ShopProductModel.updateOne({ _id: productId, active: true, stock: { $gte: qty } }, { $inc: { stock: -qty } })).modifiedCount === 1;
      if (!ok) {
        await restock({ items: reserved });
        return fail(res, 409, `${p?.name ?? "An item"} is out of stock or no longer available`, "out_of_stock");
      }
      reserved.push({ productId, qty });
      items.push({ productId, name: p!.name, price: p!.price, qty, thumbnail: p!.thumbnail || undefined });
    }

    const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const deliveryFee = s.freeDeliveryOver > 0 && subtotal >= s.freeDeliveryOver ? 0 : s.deliveryFee;
    try {
      const order = await ShopOrderModel.create({
        orderNumber: await nextOrderNumber(),
        ownerId: user.uid,
        items,
        subtotal,
        deliveryFee,
        total: subtotal + deliveryFee,
        delivery,
        paymentMethod: method,
        ...(card ? { cardBrand: card.brand, cardLast4: card.last4, gateway: "test" } : {}),
        ...(payhere ? { gateway: "payhere" } : {}),
        ...(slip ? { paymentSlip: slip, paymentReference: text(pay?.reference, 80) || undefined, paymentSubmittedAt: new Date() } : {}),
        status: card ? "paid" : slip ? "payment_submitted" : "awaiting_payment",
        history: [
          { status: "awaiting_payment", at: new Date(), by: "owner" },
          ...(card ? [{ status: "paid" as const, at: new Date(), by: "system" as const, note: `Card ${card.brand} •••• ${card.last4} (test mode)` }] : []),
          ...(slip ? [{ status: "payment_submitted" as const, at: new Date(), by: "owner" as const }] : []),
        ],
      });
      if (payhere) {
        // Nothing to tell the owner yet: the order is confirmed by PayHere's notify call.
        const checkout = checkoutFor({ ...order.toObject(), id: String(order._id) }, payhere);
        return res.status(201).json({ success: true, data: { ...mapOrder(order.toObject()), payhere: checkout } });
      }
      // Tell the owner straight away — confirmed (card) or received (bank).
      await notifyOwner(order, card ? "shop_order_confirmed" : slip ? "shop_order_received_slip" : "shop_order_received_pay");
      void alertLowStock(reserved.map((r) => r.productId));
      res.status(201).json({ success: true, data: mapOrder(order.toObject()) });
    } catch (err) {
      await restock({ items: reserved });
      throw err;
    }
  } catch (err) { next(err); }
});

// Pay again for a PayHere order that is still waiting (closed tab, cancelled, declined).
shopRouter.post("/orders/:id/payhere", requireRole("owner"), async (req, res, next) => {
  try {
    if (!payhereConfigured) return fail(res, 409, "Card payments are not available yet", "card_unavailable");
    const order = await loadOrder(req, res);
    if (!order) return;
    if (order.gateway !== "payhere" || order.status !== "awaiting_payment") return fail(res, 409, "This order is not waiting for a card payment", "payhere_not_pending");
    const appBase = safeBase(req.body?.returnBase);
    const apiBase = safeBase(req.body?.notifyBase) ?? appBase;
    const email = text(req.body?.email, 120);
    if (!appBase || !apiBase || !email) return fail(res, 400, "Payment details are incomplete", "payhere_base");
    if (!payhereAllowedFor(appBase)) return fail(res, 409, "PayHere is not available from this address", "payhere_domain");
    res.json({ success: true, data: checkoutFor({ ...order.toObject(), id: String(order._id) }, { email, appBase, apiBase }) });
  } catch (err) { next(err); }
});

/**
 * PayHere's server-to-server confirmation (public: the gateway lets it through
 * without a login). Trusted only when md5sig matches our merchant secret; it
 * always answers 200 so PayHere does not retry forever on a rejected call.
 */
shopRouter.post("/payhere/notify", express.urlencoded({ extended: false }), async (req, res) => {
  try {
    const body = req.body as Record<string, string | undefined>;
    if (!verifyNotify(body)) {
      console.warn("[clinic-service] PayHere notify rejected: bad signature for", body?.order_id);
      return res.status(200).send("ignored");
    }
    const order = await ShopOrderModel.findOne({ orderNumber: String(body.order_id) });
    if (!order || order.gateway !== "payhere") return res.status(200).send("unknown order");
    const status = String(body.status_code);
    if (status === "2" && order.status === "awaiting_payment") {
      if (Math.abs(Number(body.payhere_amount) - order.total) > 0.01) {
        console.warn("[clinic-service] PayHere amount mismatch for", order.orderNumber);
        return res.status(200).send("amount mismatch");
      }
      const last4 = String(body.card_no ?? "").replace(/[^\d]/g, "").slice(-4);
      order.status = "paid";
      order.gatewayPaymentId = String(body.payment_id ?? "").slice(0, 64) || undefined;
      order.cardBrand = String(body.method ?? "").toLowerCase().slice(0, 20) || undefined;
      order.cardLast4 = /^\d{4}$/.test(last4) ? last4 : undefined;
      order.history.push({ status: "paid", at: new Date(), by: "system", note: `PayHere ${order.gatewayPaymentId ?? ""} ${body.method ?? ""}`.trim() });
      await order.save();
      await notifyOwner(order, "shop_order_confirmed");
    }
    res.status(200).send("ok");
  } catch (err) {
    console.warn("[clinic-service] PayHere notify failed", err);
    res.status(200).send("error");
  }
});

shopRouter.get("/orders", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const filter: Record<string, unknown> = user.role === "owner" ? { ownerId: user.uid } : {};
    if (ORDER_STATUSES.includes(req.query.status as OrderStatus)) filter.status = req.query.status;
    const orders = await ShopOrderModel.aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      { $limit: 200 },
      { $addFields: { hasSlip: { $gt: [{ $strLenCP: { $ifNull: ["$paymentSlip", ""] } }, 0] } } },
      { $project: { paymentSlip: 0 } },
    ]);
    let names = new Map<string, { name: string; phone: string }>();
    if (user.role === "admin") names = await resolveOwners([...new Set(orders.map((o) => o.ownerId))]);
    res.json({ success: true, data: orders.map((o) => mapOrder(o, user.role === "admin" ? { ownerName: names.get(o.ownerId)?.name } : {})) });
  } catch (err) { next(err); }
});

async function loadOrder(req: Request, res: Response): Promise<ShopOrderDocument | null> {
  const user = userOf(req);
  const order = await ShopOrderModel.findById(req.params.id).catch(() => null);
  if (!order || (user.role === "owner" && order.ownerId !== user.uid)) {
    fail(res, 404, "Order not found");
    return null;
  }
  return order;
}

shopRouter.get("/orders/:id", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const order = await loadOrder(req, res);
    if (!order) return;
    res.json({ success: true, data: mapOrder(order.toObject()) });
  } catch (err) { next(err); }
});

shopRouter.get("/orders/:id/slip", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const order = await loadOrder(req, res);
    if (!order) return;
    if (!order.paymentSlip) return fail(res, 404, "No deposit slip uploaded");
    res.json({ success: true, data: { image: order.paymentSlip } });
  } catch (err) { next(err); }
});

// Owner sends (or re-sends) the deposit slip.
shopRouter.post("/orders/:id/payment", requireRole("owner"), async (req, res, next) => {
  try {
    const order = await loadOrder(req, res);
    if (!order) return;
    if (!["awaiting_payment", "payment_submitted"].includes(order.status)) return fail(res, 409, "This order is not waiting for payment", "not_awaiting_payment");
    if (!isPhoto(req.body?.slip)) return fail(res, 400, "Attach a photo of the deposit slip", "slip_required");
    order.paymentSlip = req.body.slip;
    order.paymentReference = text(req.body?.reference, 80) || undefined;
    order.paymentSubmittedAt = new Date();
    order.status = "payment_submitted";
    order.adminNote = undefined;
    order.history.push({ status: "payment_submitted", at: new Date(), by: "owner" });
    await order.save();
    res.json({ success: true, data: mapOrder(order.toObject()) });
  } catch (err) { next(err); }
});

// Owner confirms the parcel arrived (the admin can also mark it delivered).
shopRouter.post("/orders/:id/received", requireRole("owner"), async (req, res, next) => {
  try {
    const order = await loadOrder(req, res);
    if (!order) return;
    if (order.status !== "shipped") return fail(res, 409, "This order is not on its way yet", "not_shipped");
    order.status = "delivered";
    order.history.push({ status: "delivered", at: new Date(), by: "owner", note: "Received by the owner" });
    await order.save();
    res.json({ success: true, data: mapOrder(order.toObject()) });
  } catch (err) { next(err); }
});

// Owner: only before an admin has confirmed the payment. Admin: until it ships.
shopRouter.post("/orders/:id/cancel", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const order = await loadOrder(req, res);
    if (!order) return;
    const cancellable = user.role === "owner"
      ? ["awaiting_payment", "payment_submitted"].includes(order.status)
      : ["awaiting_payment", "payment_submitted", "paid", "packed"].includes(order.status);
    if (!cancellable) return fail(res, 409, "This order can no longer be cancelled", "not_cancellable");
    const note = text(req.body?.note, 300) || undefined;
    order.status = "cancelled";
    if (user.role === "admin") order.adminNote = note;
    order.history.push({ status: "cancelled", at: new Date(), by: user.role === "admin" ? "admin" : "owner", note });
    await order.save();
    await restock(order);
    if (user.role === "admin") await notifyOwner(order, "shop_order_cancelled");
    res.json({ success: true, data: mapOrder(order.toObject()) });
  } catch (err) { next(err); }
});

/**
 * Admin moves an order on. Allowed steps:
 *   awaiting_payment | payment_submitted → paid      (money seen in the account)
 *   payment_submitted → awaiting_payment              (slip not accepted; note required)
 *   paid → packed → shipped → delivered
 */
const NEXT: Partial<Record<OrderStatus, OrderStatus[]>> = {
  awaiting_payment: ["paid"],
  payment_submitted: ["paid", "awaiting_payment"],
  paid: ["packed"],
  packed: ["shipped"],
  shipped: ["delivered"],
};

shopRouter.post("/orders/:id/status", requireRole("admin"), async (req, res, next) => {
  try {
    const order = await loadOrder(req, res);
    if (!order) return;
    const to = req.body?.status as OrderStatus;
    if (!NEXT[order.status]?.includes(to)) return fail(res, 409, `Cannot move an order from ${order.status} to ${to}`, "bad_transition");
    const note = text(req.body?.note, 300) || undefined;
    const rejecting = order.status === "payment_submitted" && to === "awaiting_payment";
    if (rejecting && !note) return fail(res, 400, "Tell the owner why the slip was not accepted", "note_required");
    order.status = to;
    order.adminNote = rejecting ? note : order.adminNote;
    order.history.push({ status: to, at: new Date(), by: "admin", note });
    await order.save();
    const notice: ShopNotice | null = rejecting ? "shop_payment_rejected" : to === "paid" ? "shop_payment_confirmed" : to === "shipped" ? "shop_order_shipped" : to === "delivered" ? "shop_order_delivered" : null;
    if (notice) await notifyOwner(order, notice);
    res.json({ success: true, data: mapOrder(order.toObject()) });
  } catch (err) { next(err); }
});

// ── Vet recommendations ────────────────────────────────────────────────────
const activeGrant = (vetUserId: string, petId: string) =>
  PetAccessGrantModel.findOne({ vetUserId, petId, revokedAt: { $exists: false } }).lean();

async function mapRecommendations(recs: any[], viewer: Identity) {
  if (!recs.length) return [];
  const products = await ShopProductModel.find({ _id: { $in: recs.map((r) => r.productId) } }).select("-photos").lean().catch(() => []);
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const vets = await resolveOwners([...new Set(recs.map((r) => r.vetUserId))]);
  return recs
    .map((r) => {
      const p = byId.get(r.productId);
      return {
        id: String(r._id),
        petId: r.petId,
        productId: r.productId,
        note: r.note || undefined,
        vetUserId: r.vetUserId,
        vetName: vets.get(r.vetUserId)?.name,
        byMe: r.vetUserId === viewer.uid,
        createdAt: r.createdAt,
        // Current shop details; a removed product drops out of the list.
        product: p ? { ...mapProduct(p), photoCount: undefined } : null,
      };
    })
    .filter((r) => r.product);
}

// Owner: recommendations for their pets (optionally one pet). Vet: for a pet they can see.
shopRouter.get("/recommendations", requireRole("owner", "vet"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const petId = text(req.query.petId, 40);
    let filter: Record<string, unknown>;
    if (user.role === "owner") {
      filter = { ownerId: user.uid, ...(petId ? { petId } : {}) };
    } else {
      if (!petId) return fail(res, 400, "petId is required");
      if (!(await activeGrant(user.uid, petId))) return fail(res, 403, "No active access to this pet", "no_access");
      filter = { petId };
    }
    const recs = await ShopRecommendationModel.find(filter).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: await mapRecommendations(recs, user) });
  } catch (err) { next(err); }
});

shopRouter.post("/recommendations", requireRole("vet"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const petId = text(req.body?.petId, 40);
    const productId = text(req.body?.productId, 40);
    const note = text(req.body?.note, 300) || undefined;
    const grant = petId ? await activeGrant(user.uid, petId) : null;
    if (!grant) return fail(res, 403, "No active access to this pet", "no_access");
    const product = await ShopProductModel.findById(productId).select("name active").lean().catch(() => null);
    if (!product || !product.active) return fail(res, 404, "Product not found", "product_not_found");
    const rec = await ShopRecommendationModel.findOneAndUpdate(
      { petId, productId },
      { $set: { ownerId: grant.ownerId, vetUserId: user.uid, note } },
      { upsert: true, new: true },
    ).lean();
    // Tell the owner (once per item per day, so editing a note doesn't spam).
    try {
      const language = await recipientLanguage(grant.ownerId);
      const { title, body } = notifyCopy("shop_vet_recommendation", language, (await petName(petId)) ?? undefined);
      await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: grant.ownerId,
          type: "shop_vet_recommendation",
          title,
          body,
          data: { petId, productId },
          dedupeKey: `shop_vet_recommendation:${petId}:${productId}:${new Date().toISOString().slice(0, 10)}`,
        }),
      });
    } catch (err) {
      console.warn("[clinic-service] recommendation notification failed", err);
    }
    res.status(201).json({ success: true, data: (await mapRecommendations([rec], user))[0] ?? null });
  } catch (err) { next(err); }
});

// The vet who made it can withdraw it; the owner can remove it from their pet's list.
shopRouter.delete("/recommendations/:id", requireRole("owner", "vet"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const rec = await ShopRecommendationModel.findById(req.params.id).catch(() => null);
    if (!rec) return res.json({ success: true });
    const allowed = user.role === "owner" ? rec.ownerId === user.uid : rec.vetUserId === user.uid;
    if (!allowed) return fail(res, 403, "Not allowed");
    await rec.deleteOne();
    res.json({ success: true });
  } catch (err) { next(err); }
});

/**
 * Cancel orders that never got a payment slip within the shop's payment window
 * and return their stock, so items aren't held forever by abandoned orders.
 * Run hourly from services/jobs.ts.
 */
export async function expireUnpaidOrders(): Promise<number> {
  const s = await settings();
  const cutoff = new Date(Date.now() - (s.paymentDays || 3) * 86_400_000);
  // Last activity, not creation: a slip rejected today restarts the clock.
  const stale = await ShopOrderModel.find({ status: "awaiting_payment", updatedAt: { $lt: cutoff } });
  for (const order of stale) {
    order.status = "cancelled";
    order.history.push({ status: "cancelled", at: new Date(), by: "system", note: "No payment received in time" });
    await order.save();
    await restock(order);
    await notifyOwner(order, "shop_order_expired");
  }
  return stale.length;
}

/**
 * Remind every active admin, at most once a day, while bank-transfer slips have
 * waited more than 24 hours to be checked. Run hourly from services/jobs.ts.
 */
export async function remindWaitingSlips(): Promise<number> {
  const cutoff = new Date(Date.now() - 24 * 3_600_000);
  const count = await ShopOrderModel.countDocuments({ status: "payment_submitted", paymentSubmittedAt: { $lt: cutoff } });
  if (!count) return 0;
  const res = await fetch(`${AUTH_URL}/api/auth/admins`, { headers: { "x-service-key": process.env.SERVICE_KEY || "internal-dev-key" } });
  const admins = res.ok ? (((await res.json()) as { data?: { ids?: string[] } }).data?.ids ?? []) : [];
  const day = new Date().toISOString().slice(0, 10);
  await Promise.all(admins.map(async (adminId) => {
    const { title, body } = notifyCopy("admin_overdue_slips", await recipientLanguage(adminId), String(count));
    await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: adminId, type: "admin_overdue_slips", title, body, data: { count }, dedupeKey: `admin_overdue_slips:${adminId}:${day}` }),
    }).catch(() => undefined);
  }));
  return count;
}

export type { ShopProductDocument };
