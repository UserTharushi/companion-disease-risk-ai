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
/**
 * PayHere issues a merchant secret per approved domain (Settings → Domains & Credentials), so an app opened from
 * two addresses (localhost and the ngrok tunnel) needs two secrets. PAYHERE_DOMAIN_SECRETS =
 * "host=secret,host2=secret2"; the checkout is signed with the secret for the host the owner is using, else
 * PAYHERE_MERCHANT_SECRET. A form signed with the wrong domain's secret is refused by PayHere as
 * "Unauthorized payment request".
 */
const DOMAIN_SECRETS = new Map(
  (process.env.PAYHERE_DOMAIN_SECRETS ?? "").split(",").map((p) => p.trim()).filter(Boolean)
    .map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim().toLowerCase(), p.slice(i + 1).trim()] as const; })
    .filter(([h, s]) => h && s),
);
const secretFor = (appBase?: string) => {
  try { return (appBase && DOMAIN_SECRETS.get(new URL(appBase).hostname.toLowerCase())) || MERCHANT_SECRET; } catch { return MERCHANT_SECRET; }
};
/**
 * Addresses PayHere has approved for this merchant (PAYHERE_DOMAINS, default localhost) plus those with their own
 * secret. PayHere refuses a checkout from any other address ("Unauthorized payment request") and won't approve
 * tunnel addresses such as *.ngrok-free.dev, so the app offers PayHere only on these and falls back to its
 * test-card checkout elsewhere.
 */
const APPROVED_HOSTS = new Set([
  ...(process.env.PAYHERE_DOMAINS ?? "localhost,127.0.0.1").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean),
  ...DOMAIN_SECRETS.keys(),
]);
export function payhereAllowedFor(hostOrBase: unknown): boolean {
  if (!payhereConfigured || typeof hostOrBase !== "string" || !hostOrBase) return false;
  let host = hostOrBase.toLowerCase();
  try { if (host.includes("://")) host = new URL(host).hostname.toLowerCase(); } catch { return false; }
  return APPROVED_HOSTS.has(host.replace(/:\d+$/, ""));
}
const ALL_SECRETS = [...new Set([MERCHANT_SECRET, ...DOMAIN_SECRETS.values()].filter(Boolean))];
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
export function checkoutHash(orderId: string, amount: number, currency = "LKR", secret = MERCHANT_SECRET): string {
  return md5Upper(MERCHANT_ID + orderId + amount2dp(amount) + currency + md5Upper(secret));
}

/** A notify call is genuine only if md5sig matches what PayHere signs with our secret. */
export function verifyNotify(body: Record<string, string | undefined>): boolean {
  if (!payhereConfigured) return false;
  const sig = String(body.md5sig ?? "").toUpperCase();
  const signed = (secret: string) => md5Upper(
    String(body.merchant_id ?? "") + String(body.order_id ?? "") + String(body.payhere_amount ?? "") +
    String(body.payhere_currency ?? "") + String(body.status_code ?? "") + md5Upper(secret),
  );
  // The payment may have started from any approved domain, so any of its secrets may have signed it.
  return String(body.merchant_id) === MERCHANT_ID && ALL_SECRETS.some((s) => signed(s) === sig);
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
      hash: checkoutHash(order.orderNumber, order.total, "LKR", secretFor(opts.appBase)),
    },
  };
}
