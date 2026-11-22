import { registerSW } from "virtual:pwa-register";
import { getAppLanguage, t } from "./language";
import { toast } from "./use-toast";

/**
 * Keeps installed copies of the app (phones, the home-screen PWA) on the latest
 * version.
 *
 * The service worker stores the app on the device so it opens instantly. On its
 * own it only swaps in a new version after the app has been closed and reopened
 * (sometimes twice), so testers' phones kept showing an old design long after a
 * deploy. Here the app asks for updates on start-up, whenever it comes back to
 * the foreground and every 30 minutes, and applies one:
 *  - at once while the app has only just opened or is in the background, where
 *    a reload loses nothing;
 *  - otherwise after asking ("Reload"), so a half-filled health check or
 *    checkout is never reloaded away. If the owner ignores the notice, the
 *    update is applied the next time the app goes to the background.
 */
// How long after opening an update may reload without asking.
const JUST_OPENED_MS = 15_000;
const CHECK_EVERY_MS = 30 * 60 * 1000;

export function installAppUpdates() {
  if (!("serviceWorker" in navigator)) return;
  let pending = false;

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (pending) return;
      pending = true;
      if (performance.now() < JUST_OPENED_MS || document.visibilityState === "hidden") {
        void updateSW(true);
        return;
      }
      const lang = getAppLanguage();
      toast({
        title: t(lang, "appUpdateReady"),
        duration: 10 * 60 * 1000,
        action: { label: t(lang, "appUpdateReload"), onClick: () => void updateSW(true) },
      });
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => { if (navigator.onLine) void registration.update().catch(() => undefined); };
      window.setInterval(check, CHECK_EVERY_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
        else if (pending) void updateSW(true);
      });
    },
  });
}
