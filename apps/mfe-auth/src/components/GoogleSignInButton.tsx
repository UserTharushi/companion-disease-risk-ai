import { useEffect, useRef, useState, type ReactNode } from "react";
import { googleClientId, renderGoogleButton } from "../lib/google-signin";
import { cn } from "../lib/utils";

/** Google's four-colour "G". */
function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/**
 * "Continue with Google" as the design's full-width pill, shown only when
 * auth-service has a Google OAuth client ID configured. Google's own button
 * (which can't be restyled or wider than 400px) lies transparent over the pill,
 * stretched to its size, so the click and the keyboard focus are still Google's.
 */
export function GoogleSignInButton({ language, label, onToken, onFail, className, divider }: { language: string; label: string; onToken: (idToken: string) => void; onFail: () => void; className?: string; /** Drawn above the button, only when the button is. */ divider?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const handler = useRef(onToken);
  handler.current = onToken;
  const [clientId, setClientId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  // Asked again when the person comes back to a page opened before Google was available.
  useEffect(() => {
    const ask = () => void googleClientId().then(setClientId);
    ask();
    window.addEventListener("focus", ask);
    return () => window.removeEventListener("focus", ask);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!clientId || !el) return;
    const fit = () => {
      const w = Math.max(200, Math.min(400, Math.round(el.clientWidth)));
      el.style.setProperty("--gx", String(el.clientWidth / w));
      el.style.setProperty("--gy", String(el.clientHeight / 40));
    };
    const sizes = new ResizeObserver(fit);
    sizes.observe(el);
    renderGoogleButton(el, clientId, language, (token) => handler.current(token)).then(() => setReady(true)).catch(() => setReady(false));
    return () => sizes.disconnect();
  }, [clientId, language]);
  if (!clientId) return null;
  // Google only accepts listed addresses, and an IP address can't be listed.
  const onIp = window.location.hostname === "127.0.0.1";
  const usable = ready && !onIp;
  const withoutGoogle = () => {
    if (onIp) window.location.hostname = "localhost";
    else onFail();
  };
  return (
    <>
    {divider}
    <div className={cn("group relative h-11 w-full rounded-full", className)}>
      <button
        type="button"
        onClick={withoutGoogle}
        tabIndex={usable ? -1 : undefined}
        aria-hidden={usable || undefined}
        className="flex h-full w-full items-center justify-center gap-3 rounded-full bg-white px-4 text-[14.5px] font-medium text-[#163a44] ring-1 ring-inset ring-[#2b8f6f] transition-colors group-focus-within:ring-2 group-hover:bg-[#f2faf6] dark:bg-surface dark:text-accent dark:ring-primary dark:group-hover:bg-surface-secondary lg:text-[16px]"
      >
        <GoogleMark className="h-[21px] w-[21px] shrink-0 lg:h-6 lg:w-6" />{label}
      </button>
      <div
        ref={ref}
        className={cn("absolute inset-0 flex items-center justify-center overflow-hidden rounded-full opacity-[0.001] [&>*]:shrink-0 [&>*]:[transform:scale(var(--gx),var(--gy))]", !usable && "pointer-events-none")}
      />
    </div>
    </>
  );
}
