import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";

/** Browser-tab title: "<page> · SathSuwā", so open tabs and history are distinguishable. */
export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · SathSuwā` : "SathSuwā";
  }, [title]);
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

/**
 * Thin notice while the device has no connection. Without it every request
 * fails with a generic error toast and the user can't tell why.
 */
export function OfflineBanner() {
  const language = useLanguageStore((state) => state.language);
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="flex shrink-0 items-center justify-center gap-2 bg-warning-light px-4 py-2 text-center text-[13px] font-medium text-warning-fg">
      <WifiOff className="h-4 w-4 shrink-0" />
      {t(language, "offlineNotice")}
    </div>
  );
}

/** First focusable element: lets keyboard users jump past the navigation. */
export function SkipLink({ targetId = "main-content" }: { targetId?: string }) {
  const language = useLanguageStore((state) => state.language);
  return (
    <a
      href={`#${targetId}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-fg focus:shadow-lg"
    >
      {t(language, "skipToContent")}
    </a>
  );
}
