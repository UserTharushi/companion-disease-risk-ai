import webpush from "web-push";
import { PushSubscriptionModel } from "../models/push.model";

/**
 * Web Push: the browser's own push service (Google for Chrome/Android, Apple
 * for Safari/iOS 16.4+ home-screen apps, Mozilla for Firefox) delivers the
 * message even when SathSuwā is closed. Free, no third-party account: we sign
 * each message with our VAPID key pair (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).
 *
 * Every notification lands in the in-app bell and, once the user has turned push
 * on for a device, is also pushed to it.
 */

const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY?.trim() || "";
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY?.trim() || "";
const SUBJECT = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@sathsuwa.lk";

export const pushEnabled = Boolean(PUBLIC_KEY && PRIVATE_KEY);
export const vapidPublicKey = PUBLIC_KEY;
if (pushEnabled) webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);

/** Type → the page the push opens. Other types open /pets, which sends vets and admins to their own dashboard. */
const PUSH_TARGETS: Record<string, (n: PushInput) => string> = {
  // Owners: visits
  appointment_confirmed: () => "/pets?tab=clinics",
  appointment_cancelled: () => "/pets?tab=clinics",
  appointment_rescheduled: () => "/pets?tab=clinics",
  appointment_reminder: () => "/pets?tab=clinics",
  appointment_schedule_conflict: () => "/pets?tab=clinics",
  inquiry_replied: () => "/pets?tab=clinics",
  // Owners: health
  risk_alert: (n) => (n.petId ? `/pets/profile/${n.petId}` : "/pets?tab=pets"),
  vaccination_due: (n) => (n.petId ? `/pets/profile/${n.petId}` : "/pets?tab=pets"),
  // Owners: shop
  shop_order_confirmed: () => "/pets?tab=shop&view=orders",
  ticket_reply: () => "/pets?tab=help",
  ticket_in_progress: () => "/pets?tab=help",
  ticket_resolved: () => "/pets?tab=help",
  shop_stock_low: () => "/admin-dashboard?tab=shop",
  vet_time_off_alert: () => "/admin-dashboard?tab=clinics",
  admin_overdue_slips: () => "/admin-dashboard?tab=shop",
  admin_overdue_approvals: () => "/admin-dashboard?tab=approvals",
  admin_overdue_tickets: () => "/admin-dashboard?tab=support",
  shop_stock_out: () => "/admin-dashboard?tab=shop",
  shop_payment_confirmed: () => "/pets?tab=shop&view=orders",
  shop_payment_rejected: () => "/pets?tab=shop&view=orders",
  shop_order_shipped: () => "/pets?tab=shop&view=orders",
  shop_order_delivered: () => "/pets?tab=shop&view=orders",
  shop_order_cancelled: () => "/pets?tab=shop&view=orders",
  // Veterinarians
  appointment_requested: () => "/vet-dashboard?tab=appointments",
  appointment_cancelled_by_owner: () => "/vet-dashboard?tab=appointments",
  inquiry_message: () => "/vet-dashboard?tab=messages",
};

export type PushInput = { id: string; userId: string; type: string; title: string; body: string; petId?: string; data?: Record<string, string> };

const pushUrl = (n: PushInput) => n.data?.url || (PUSH_TARGETS[n.type]?.(n) ?? "/pets");

/** Send one notification to every device the user turned push on for. Never throws. */
export async function pushNotification(n: PushInput): Promise<number> {
  if (!pushEnabled) return 0;
  const subs = await PushSubscriptionModel.find({ userId: n.userId }).lean().catch(() => []);
  if (!subs.length) return 0;
  const payload = JSON.stringify({
    title: n.title,
    body: n.body,
    url: pushUrl(n),
    tag: n.id,
  });
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 24 * 3600, urgency: n.type === "risk_alert" ? "high" : "normal" });
      sent += 1;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      // 404/410: the browser dropped this subscription (app uninstalled, permission revoked).
      if (status === 404 || status === 410) await PushSubscriptionModel.deleteOne({ _id: s._id }).catch(() => undefined);
      else console.warn("[notification-service] push failed", status ?? err);
    }
  }));
  return sent;
}
