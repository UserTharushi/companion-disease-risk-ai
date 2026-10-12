/**
 * Test-mode card gateway for the shop.
 *
 * The shop has no real card processor yet, so card checkout runs against this
 * stand-in, which behaves like a payment provider's test mode: only the
 * published test card numbers below are accepted, and real card numbers are
 * refused. The full number never leaves this module — the order is sent with
 * the brand, the last four digits and the token this "gateway" returns.
 *
 * Going live means replacing this with a hosted gateway (e.g. PayHere), where
 * the card form is the provider's page and the server verifies the result.
 */

export type CardBrand = "visa" | "mastercard" | "amex";

export type GatewayResult =
  | { ok: true; token: string; brand: CardBrand; last4: string }
  | { ok: false; reason: "declined" | "insufficient_funds" | "not_test_card" | "invalid" };

/** Test cards and what the test gateway does with them. */
export const TEST_CARDS: Array<{ number: string; brand: CardBrand; outcome: "approved" | "declined" | "insufficient_funds" }> = [
  { number: "4242424242424242", brand: "visa", outcome: "approved" },
  { number: "5555555555554444", brand: "mastercard", outcome: "approved" },
  { number: "378282246310005", brand: "amex", outcome: "approved" },
  { number: "5105105105105100", brand: "mastercard", outcome: "declined" },
  { number: "4000000000000002", brand: "visa", outcome: "declined" },
  { number: "4000000000009995", brand: "visa", outcome: "insufficient_funds" },
];

export const digitsOnly = (value: string) => value.replace(/\D/g, "");

export function cardBrand(number: string): CardBrand | null {
  const n = digitsOnly(number);
  if (/^4/.test(n)) return "visa";
  if (/^(5[1-5]|2[2-7])/.test(n)) return "mastercard";
  if (/^3[47]/.test(n)) return "amex";
  return null;
}

/** "4242424242424242" → "4242 4242 4242 4242" (Amex 4-6-5). */
export function formatCardNumber(value: string): string {
  const n = digitsOnly(value).slice(0, cardBrand(value) === "amex" ? 15 : 16);
  if (cardBrand(n) === "amex") return [n.slice(0, 4), n.slice(4, 10), n.slice(10)].filter(Boolean).join(" ");
  return n.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function luhnValid(number: string): boolean {
  const n = digitsOnly(number);
  if (n.length < 13) return false;
  let sum = 0;
  for (let i = 0; i < n.length; i += 1) {
    let d = Number(n[n.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

/** "MM/YY" that is a real month and not in the past. */
export function expiryValid(value: string, now = new Date()): boolean {
  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(value.trim());
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const lastDay = new Date(year, month, 0, 23, 59, 59);
  return lastDay >= now;
}

export function cvcValid(value: string, brand: CardBrand | null): boolean {
  return new RegExp(`^\\d{${brand === "amex" ? 4 : 3}}$`).test(value);
}

/** "0526" / "05/26" typing helper → "05/26". */
export function formatExpiry(value: string): string {
  const n = digitsOnly(value).slice(0, 4);
  return n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n;
}

/** Charge a card on the test gateway (a short pause stands in for the network). */
export async function chargeTestCard(number: string): Promise<GatewayResult> {
  const n = digitsOnly(number);
  await new Promise((r) => setTimeout(r, 1200));
  if (!luhnValid(n)) return { ok: false, reason: "invalid" };
  const test = TEST_CARDS.find((c) => c.number === n);
  if (!test) return { ok: false, reason: "not_test_card" };
  if (test.outcome !== "approved") return { ok: false, reason: test.outcome };
  return { ok: true, token: "tok_test_approved", brand: test.brand, last4: n.slice(-4) };
}
