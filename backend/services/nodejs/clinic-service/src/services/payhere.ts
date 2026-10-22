import { createHash } from "crypto";

/**
 * PayHere (https://www.payhere.lk), Sri Lanka's card / wallet gateway.
 *
 * The owner is sent to PayHere's hosted checkout page, so card numbers never
 * reach SathSuwā. PayHere then calls notify_url server-to-server; that call
 * is the only thing that marks an order paid, and it is trusted only when its
 * md5sig matches the merchant secret.
 *
 * Configured with PAYHERE_MERCHANT_ID and PAYHERE_MERCHANT_SECRET (the secret
 * PayHere issues for the domain the app is served from) and PAYHERE_SANDBOX
 * ("true" unless set to "false"). Unconfigured ⇒ PayHere is not offered.
 */

const MERCHANT_ID = process.env.PAYHERE_MERCHANT_ID?.trim() || "";
const MERCHANT_SECRET = process.env.PAYHERE_MERCHANT_SECRET?.trim() || "";
export const PAYHERE_SANDBOX = process.env.PAYHERE_SANDBOX !== "false";
export const payhereConfigured = Boolean(MERCHANT_ID && MERCHANT_SECRET);
/**
 * Public base for PayHere's server-to-server notify call. Needed when the
 * domain registered with PayHere is "localhost": the checkout starts on the
 * laptop, but PayHere can only call back over the internet (e.g. the ngrok URL).
 */
const NOTIFY_BASE = process.env.PAYHERE_NOTIFY_BASE?.trim().replace(/\/+$/, "") || "";
export const PAYHERE_CHECKOUT_URL = PAYHERE_SANDBOX ? "https://sandbox.payhere.lk/pay/checkout" : "https://www.payhere.lk/pay/checkout";

const md5Upper = (value: string) => createHash("md5").update(value).digest("hex").toUpperCase();
const amount2dp = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

/** hash = MD5(merchant_id + order_id + amount + currency + MD5(secret)), upper-case. */
export function checkoutHash(orderId: string, amount: number, currency = "LKR"): string {
  return md5Upper(MERCHANT_ID + orderId + amount2dp(amount) + currency + md5Upper(MERCHANT_SECRET));
}

/** A notify call is genuine only if md5sig matches what PayHere signs with our secret. */
export function verifyNotify(body: Record<string, string | undefined>): boolean {
  if (!payhereConfigured) return false;
  const expected = md5Upper(
    String(body.merchant_id ?? "") + String(body.order_id ?? "") + String(body.payhere_amount ?? "") +
    String(body.payhere_currency ?? "") + String(body.status_code ?? "") + md5Upper(MERCHANT_SECRET),
  );
  return String(body.merchant_id) === MERCHANT_ID && String(body.md5sig ?? "").toUpperCase() === expected;
}

/**
 * Only real web origins may be used for the return / notify addresses: an
 * https site, or http on localhost for development.
 */
export function safeBase(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

export type PayhereCheckout = { action: string; fields: Record<string, string> };

/** The form PayHere's hosted checkout expects, for one order. */
export function checkoutFor(order: {
  id: string;
  orderNumber: string;
  total: number;
  items: Array<{ name: string; qty: number }>;
  delivery: { name: string; phone: string; address: string; city: string };
}, opts: { email: string; appBase: string; apiBase: string }): PayhereCheckout {
  const [first, ...rest] = order.delivery.name.trim().split(/\s+/);
  const items = order.items.map((i) => `${i.qty} x ${i.name}`).join(", ").slice(0, 250);
  return {
    action: PAYHERE_CHECKOUT_URL,
    fields: {
      merchant_id: MERCHANT_ID,
      return_url: `${opts.appBase}/pets/shop/checkout?placed=${encodeURIComponent(order.id)}`,
      cancel_url: `${opts.appBase}/pets/shop/checkout?placed=${encodeURIComponent(order.id)}&cancelled=1`,
      notify_url: `${NOTIFY_BASE || opts.apiBase}/api/shop/payhere/notify`,
      order_id: order.orderNumber,
      items,
      currency: "LKR",
      amount: amount2dp(order.total),
      first_name: first || "Customer",
      last_name: rest.join(" ") || "-",
      email: opts.email,
      phone: order.delivery.phone,
      address: order.delivery.address,
      city: order.delivery.city,
      country: "Sri Lanka",
      hash: checkoutHash(order.orderNumber, order.total),
    },
  };
}
