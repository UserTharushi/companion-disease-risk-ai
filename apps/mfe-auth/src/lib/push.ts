import { API_BASE_URL } from "./api-base";
import { getAccessToken } from "./session";

/**
 * Web Push on this device: free, through the browser's own push service.
 * The server (notification-service) decides which notices are pushed; every
 * notice still appears in the in-app bell.
 */
export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const BASE = `${API_BASE_URL}/api/notifications/push`;
const headers = (): Record<string, string> => {
  const token = getAccessToken();
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

/** iPhone/iPad Safari only allows web push for apps added to the Home Screen (iOS 16.4+). */
function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    // A worker that is still installing (first visit) can't take a push subscription yet: wait until it is active.
    if (existing?.active) return existing;
    // Never wait forever: no active worker within 15 s means push can't be used here.
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<ServiceWorkerRegistration | null>((resolve) => setTimeout(() => resolve(existing ?? null), 15000)),
    ]);
  } catch {
    return null;
  }
}

export async function pushState(): Promise<PushState> {
  // The dev server (vite, :3001) removes service workers on purpose, so push only works on a production build
  // (:3002, the ngrok link).
  const supported = !import.meta.env.DEV && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Ask permission (if needed), subscribe this device and tell the server. */
export async function enablePush(): Promise<PushState> {
  const keyRes = await fetch(`${BASE}/key`, { headers: headers() });
  const key = (await keyRes.json().catch(() => ({}))) as { data?: { enabled?: boolean; publicKey?: string } };
  if (!key.data?.enabled || !key.data.publicKey) throw new Error("Push notifications are not set up on the server");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await registration();
  if (!reg) throw new Error("This browser has no service worker");
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key.data.publicKey) as BufferSource }));
  const res = await fetch(`${BASE}/subscriptions`, { method: "POST", headers: headers(), body: JSON.stringify({ subscription: sub.toJSON() }) });
  if (!res.ok) throw new Error("Could not save this device");
  return "on";
}

/** Stop push on this device (the bell keeps working). */
export async function disablePush(): Promise<PushState> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  if (sub) {
    await fetch(`${BASE}/subscriptions`, { method: "DELETE", headers: headers(), body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  }
  return "off";
}
