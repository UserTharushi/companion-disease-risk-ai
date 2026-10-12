import { create } from "zustand";
import { AlertTriangle, CircleCheck, HelpCircle, type LucideIcon } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

/**
 * "Are you sure?" for decisions that change something for someone else or
 * can't be taken back: approving, rejecting, cancelling, deleting, revoking.
 *
 *   if (!(await confirmAction({ title, description, confirmLabel, tone: "danger" }))) return;
 *
 * One host is mounted in main.tsx, so any handler can ask without wiring its
 * own dialog state. Replaces window.confirm, which looked nothing like the app
 * and can't be translated or styled.
 */
export type ConfirmTone = "danger" | "success" | "primary";

export type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel: string;
  /** Defaults to "Go back". */
  cancelLabel?: string;
  tone?: ConfirmTone;
  icon?: LucideIcon;
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

const useConfirmStore = create<{ pending: Pending | null; set: (p: Pending | null) => void }>((set) => ({
  pending: null,
  set: (pending) => set({ pending }),
}));

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // A second request while one is open answers the first with "no".
    useConfirmStore.getState().pending?.resolve(false);
    useConfirmStore.getState().set({ ...options, resolve });
  });
}

/** Fill "{name}"-style placeholders in a translated string. */
export function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? vars[key] : m));
}

const TONE: Record<ConfirmTone, { icon: LucideIcon; ring: string; button: "danger" | "success" | "default" }> = {
  danger: { icon: AlertTriangle, ring: "bg-danger-light text-danger-fg", button: "danger" },
  success: { icon: CircleCheck, ring: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg", button: "success" },
  primary: { icon: HelpCircle, ring: "bg-primary/10 text-primary", button: "default" },
};

export function ConfirmHost() {
  const pending = useConfirmStore((s) => s.pending);
  const setPending = useConfirmStore((s) => s.set);
  const language = useLanguageStore((s) => s.language);
  const answer = (ok: boolean) => {
    if (!pending) return;
    pending.resolve(ok);
    setPending(null);
  };

  const tone = TONE[pending?.tone ?? "primary"];
  const Icon = pending?.icon ?? tone.icon;

  return (
    <Dialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) answer(false); }}>
      <DialogContent className="max-w-md">
        {pending && (
          <>
            <DialogHeader>
              <div className={cn("mb-2 flex h-12 w-12 items-center justify-center rounded-full", tone.ring)}><Icon className="h-6 w-6" /></div>
              <DialogTitle>{pending.title}</DialogTitle>
              {pending.description ? <DialogDescription>{pending.description}</DialogDescription> : null}
            </DialogHeader>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={() => answer(false)}>
                {pending.cancelLabel ?? t(language, "goBack")}
              </Button>
              <Button variant={tone.button} className="h-11 flex-1 rounded-full" onClick={() => answer(true)} autoFocus={pending.tone !== "danger"}>
                {pending.confirmLabel}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
