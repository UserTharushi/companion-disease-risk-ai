/**
 * SMS through Notify.lk (https://notify.lk), a Sri Lankan SMS gateway.
 *
 * Configured with NOTIFY_LK_USER_ID, NOTIFY_LK_API_KEY and NOTIFY_LK_SENDER_ID
 * ("NotifyDEMO" is the trial sender). Without them the message is only
 * written to the server log ("log-only"), so development and demos work with
 * no account and no cost. Sending never throws: a text that fails must not
 * fail the booking it belongs to.
 */

const USER_ID = process.env.NOTIFY_LK_USER_ID?.trim() || "";
const API_KEY = process.env.NOTIFY_LK_API_KEY?.trim() || "";
const SENDER_ID = process.env.NOTIFY_LK_SENDER_ID?.trim() || "NotifyDEMO";
const API_URL = "https://app.notify.lk/api/v1/send";

export const smsConfigured = Boolean(USER_ID && API_KEY);

/**
 * Notify.lk wants Sri Lankan numbers as 94XXXXXXXXX. Accepts +94…, 94… and the
 * local 07… form; anything else (a foreign number) returns null and is skipped.
 */
export function toSriLankanNumber(phone: string | undefined | null): string | null {
  const digits = String(phone ?? "").replace(/[^\d]/g, "");
  if (/^94\d{9}$/.test(digits)) return digits;
  if (/^0\d{9}$/.test(digits)) return `94${digits.slice(1)}`;
  if (/^\d{9}$/.test(digits)) return `94${digits}`;
  return null;
}

export async function sendSms(phone: string | undefined | null, message: string): Promise<"sent" | "logged" | "skipped" | "failed"> {
  const to = toSriLankanNumber(phone);
  if (!to) return "skipped";
  if (!smsConfigured) {
    console.log(`[clinic-service] SMS (log-only, Notify.lk not configured) to ${to}: ${message}`);
    return "logged";
  }
  try {
    const params = new URLSearchParams({ user_id: USER_ID, api_key: API_KEY, sender_id: SENDER_ID, to, message });
    // Sinhala and Tamil need Unicode SMS.
    if (/[^\x00-\x7F]/.test(message)) params.set("type", "unicode");
    const res = await fetch(`${API_URL}?${params.toString()}`, { method: "GET" });
    const body = (await res.json().catch(() => ({}))) as { status?: string; message?: string };
    if (res.ok && body.status === "success") return "sent";
    console.warn("[clinic-service] SMS not sent:", body.message || res.status);
    return "failed";
  } catch (err) {
    console.warn("[clinic-service] SMS failed", err);
    return "failed";
  }
}
