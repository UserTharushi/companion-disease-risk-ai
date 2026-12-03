import { useEffect, useState } from "react";
import { BellRing, Loader2, X } from "lucide-react";
import { cn } from "../lib/utils";
import { toast } from "../lib/use-toast";
import { t, useLanguageStore } from "../lib/language";
import { disablePush, enablePush, pushState, type PushState } from "../lib/push";
import { Button } from "./ui/button";

function useTr() {
  const language = useLanguageStore((s) => s.language);
  return (key: string) => t(language, key);
}

function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => { void pushState().then(setState).catch(() => setState("unsupported")); }, []);
  return [state, setState] as const;
}

/** Profile card: push on/off for this device, with the reason when it can't be used. */
export function PushToggle({ className }: { className?: string }) {
  const tr = useTr();
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  // The sign-in card asks once; here (profile, desktop Account → Notifications) the switch is always available,
  // so push can be turned on later too (owner, Dec 3: it couldn't be enabled on desktop after "Not now"). When the
  // browser blocks it or can't do push, the row says why instead of showing a switch.
  if (state === null) return null;
  const on = state === "on";
  const canSwitch = state === "on" || state === "off";
  const desc = state === "on" ? "pushOnDesc" : state === "off" ? "pushOffDesc" : state === "denied" ? "pushDenied" : state === "needs-install" ? "pushNeedsInstall" : "pushUnsupported";

  async function toggle() {
    setBusy(true);
    try {
      const next = on ? await disablePush() : await enablePush();
      setState(next);
      if (next === "on") toast({ title: tr("pushEnabledToast"), variant: "success" });
      else if (on) toast({ title: tr("pushDisabledToast"), variant: "success" });
      // The browser didn't give permission (prompt dismissed or quietly blocked): say how to allow it.
      else toast({ title: tr("h1PushNotAllowed"), variant: "error" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setBusy(false); }
  }

  return (
    <div className={cn("rounded-2xl border border-[#e3efea] p-3.5 dark:border-border", className)}>
      <div className="flex items-center gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", on ? "bg-success-light text-success-fg" : "bg-[#f3f9f7] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>
          <BellRing className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-[#13304a] dark:text-accent">{tr("pushTitle")}</p>
          <p className={cn("text-xs", state === "denied" ? "text-warning-fg" : "text-accent-subtle")}>
            {busy && !on ? tr("h1PushWorking") : tr(desc)}
          </p>
        </div>
        {canSwitch && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={tr("pushTitle")}
            disabled={busy}
            onClick={() => void toggle()}
            className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60", on ? "bg-[#156b55] dark:bg-primary" : "bg-border-strong")}
          >
            <span className={cn("absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all", on ? "left-[1.375rem]" : "left-0.5")}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-subtle" /> : null}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

const ASK_KEY = "sathsuwa_push_ask";

/**
 * Offered once, right after signing in (the sign-in sets a session flag), while push is still off on this
 * device: a card above the tab bar (phones) or at the bottom right (desktop). Shown once per sign-in, never
 * elsewhere in the app.
 */
export function PushLoginPrompt() {
  const tr = useTr();
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  const [asked] = useState(() => { try { return sessionStorage.getItem(ASK_KEY) === "1"; } catch { return false; } });
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    // Whatever happens next, this sign-in has had its one ask.
    if (asked && state !== null) { try { sessionStorage.removeItem(ASK_KEY); } catch { /* private mode */ } }
  }, [asked, state]);
  if (!asked || closed || state !== "off") return null;

  async function turnOn() {
    setBusy(true);
    try {
      const next = await enablePush();
      setState(next);
      if (next === "on") toast({ title: tr("pushEnabledToast"), variant: "success" });
      else toast({ title: tr("h1PushNotAllowed"), variant: "error" });
      setClosed(true);
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setBusy(false); }
  }

  return (
    <section role="dialog" aria-label={tr("pushTitle")} className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+96px)] z-40 mx-auto max-w-[420px] rounded-2xl border border-[#d6ebe2] bg-surface p-4 text-left shadow-[0_12px_32px_rgba(14,59,67,0.18)] animate-in dark:border-border lg:inset-x-auto lg:bottom-6 lg:right-6">
      <button type="button" onClick={() => setClosed(true)} aria-label={tr("pushNotNow")} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary"><X className="h-4 w-4" /></button>
      <div className="flex items-start gap-3 pr-8">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]"><BellRing className="h-5 w-5" /></span>
        <div>
          <p className="text-[14px] font-semibold text-accent">{tr("pushTitle")}</p>
          <p className="mt-0.5 text-[12.5px] text-accent-muted">{tr(busy ? "h1PushWorking" : "pushPromptDesc")}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" className="h-10 rounded-full" onClick={() => setClosed(true)}>{tr("pushNotNow")}</Button>
        <Button size="sm" className="h-10 rounded-full" disabled={busy} onClick={() => void turnOn()}>{busy ? <Loader2 className="animate-spin" /> : <BellRing />}{tr("pushTurnOn")}</Button>
      </div>
    </section>
  );
}
