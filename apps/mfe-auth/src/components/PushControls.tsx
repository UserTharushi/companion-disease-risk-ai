import { useEffect, useState } from "react";
import { BellRing, Loader2, X } from "lucide-react";
import { cn } from "../lib/utils";
import { toast } from "../lib/use-toast";
import { t, useLanguageStore } from "../lib/language";
import { disablePush, enablePush, pushState, type PushState } from "../lib/push";
import { Button } from "./ui/button";

const DISMISS_KEY = "sathsuwa_push_prompt_dismissed";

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
  if (state === null) return null;
  const on = state === "on";
  const blocked = state === "denied" || state === "unsupported" || state === "needs-install";

  async function toggle() {
    setBusy(true);
    try {
      const next = on ? await disablePush() : await enablePush();
      setState(next);
      if (next === "on") toast({ title: tr("pushEnabledToast"), variant: "success" });
      else if (on) toast({ title: tr("pushDisabledToast"), variant: "success" });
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
          <p className="text-[13px] font-semibold text-[#0e3b43] dark:text-accent">{tr("pushTitle")}</p>
          <p className="text-xs text-accent-subtle">
            {state === "denied" ? tr("pushDenied") : state === "needs-install" ? tr("pushNeedsInstall") : state === "unsupported" ? tr("pushUnsupported") : on ? tr("pushOnDesc") : tr("pushOffDesc")}
          </p>
        </div>
        {!blocked && (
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

/**
 * Asked at the moment it is useful (after booking a visit or placing an order),
 * not on first load: more people say yes, and browsers penalise early prompts.
 */
export function PushPrompt({ kind, className }: { kind: "booking" | "order"; className?: string }) {
  const tr = useTr();
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; }
  });
  // Asked once per device: as soon as the card has been shown it is never shown again, whatever the
  // answer. Turned on = every notice is pushed; anyone can still switch it on or off on their profile.
  const show = state === "off" && !dismissed;
  useEffect(() => {
    if (show) { try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* private mode */ } }
  }, [show]);
  if (!show) return null;

  function notNow() {
    try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* private mode */ }
    setDismissed(true);
  }
  async function turnOn() {
    setBusy(true);
    try {
      const next = await enablePush();
      setState(next);
      if (next === "on") toast({ title: tr("pushEnabledToast"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setBusy(false); }
  }

  return (
    <section className={cn("relative rounded-2xl border-2 border-primary/25 bg-primary/[0.05] p-4 text-left", className)}>
      <button type="button" onClick={notNow} aria-label={tr("pushNotNow")} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary"><X className="h-4 w-4" /></button>
      <div className="flex items-start gap-3 pr-8">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg"><BellRing className="h-5 w-5" /></span>
        <div>
          <p className="font-semibold text-accent">{tr(kind === "booking" ? "pushPromptBooking" : "pushPromptOrder")}</p>
          <p className="mt-0.5 text-sm text-accent-muted">{tr("pushPromptDesc")}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={notNow}>{tr("pushNotNow")}</Button>
        <Button size="sm" disabled={busy} onClick={() => void turnOn()}>{busy ? <Loader2 className="animate-spin" /> : <BellRing />}{tr("pushTurnOn")}</Button>
      </div>
    </section>
  );
}
