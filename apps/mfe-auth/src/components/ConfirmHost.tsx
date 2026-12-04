import { useEffect, useState } from "react";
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
  /** An optional text box (e.g. a reason passed on to the person affected). */
  note?: { label: string; placeholder?: string; maxLength?: number };
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void; resolveNote?: (note: string) => void };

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

/** Like confirmAction, with a text box: the typed text ("" when left empty), or null when not confirmed. */
export function confirmWithNote(options: ConfirmOptions & { note: NonNullable<ConfirmOptions["note"]> }): Promise<string | null> {
  return new Promise((resolve) => {
    let note = "";
    useConfirmStore.getState().pending?.resolve(false);
    useConfirmStore.getState().set({ ...options, resolveNote: (value) => { note = value; }, resolve: (ok) => resolve(ok ? note : null) });
  });
}

/** Fill "{name}"-style placeholders in a translated string. */
export function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? vars[key] : m));
}

const TONE: Record<ConfirmTone, { icon: LucideIcon; ring: string; button: "danger" | "success" | "default" }> = {
  danger: { icon: AlertTriangle, ring: "bg-danger-light text-danger-fg", button: "danger" },
  success: { icon: CircleCheck, ring: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg", button: "success" },
  primary: { icon: HelpCircle, ring: "bg-primary/10 text-primary", button: "default" },
};

export function ConfirmHost() {
  const pending = useConfirmStore((s) => s.pending);
  const setPending = useConfirmStore((s) => s.set);
  const language = useLanguageStore((s) => s.language);
  const [note, setNote] = useState("");
  useEffect(() => { setNote(""); }, [pending]);
  const answer = (ok: boolean) => {
    if (!pending) return;
    if (ok) pending.resolveNote?.(note.trim());
    pending.resolve(ok);
    setPending(null);
  };

  const tone = TONE[pending?.tone ?? "primary"];
  const Icon = pending?.icon ?? tone.icon;

  return (
    <Dialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) answer(false); }}>
      <DialogContent className="max-w-sm rounded-[26px] px-5 pb-5 pt-6">
        {pending && (
          <>
            {/* Phones: centred icon, question and details, then two equal buttons side by side. */}
            <DialogHeader className="items-center text-center">
              <div className={cn("mb-1 flex h-12 w-12 items-center justify-center rounded-full", tone.ring)}><Icon className="h-6 w-6" /></div>
              <DialogTitle className="px-4 text-[16.5px]/[1.3] text-[#13304a] dark:text-accent">{pending.title}</DialogTitle>
              {pending.description ? <DialogDescription className="text-[13px]/[1.5] text-[#3a5468] dark:text-accent-muted">{pending.description}</DialogDescription> : null}
            </DialogHeader>
            {pending.note ? (
              <label className="mt-4 block text-left">
                <span className="text-[12.5px] font-semibold text-[#13304a] dark:text-accent">{pending.note.label}</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={pending.note.maxLength ?? 300}
                  rows={3}
                  placeholder={pending.note.placeholder}
                  className="mt-1.5 w-full resize-none rounded-2xl border border-[#dfece7] bg-surface px-3 py-2 text-[13px] text-[#13304a] outline-none focus:border-primary dark:border-border dark:text-accent"
                />
              </label>
            ) : null}
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Button variant="secondary" className="h-auto min-h-11 whitespace-normal rounded-full bg-[#e6f4ee] px-2 py-2 text-[13px] font-semibold leading-tight text-[#156b55] hover:bg-[#d8efe5] dark:bg-primary/15 dark:text-primary" onClick={() => answer(false)}>
                {pending.cancelLabel ?? t(language, "goBack")}
              </Button>
              <Button variant={tone.button} className="h-auto min-h-11 whitespace-normal rounded-full px-2 py-2 text-[13px] font-semibold leading-tight shadow-sm" onClick={() => answer(true)} autoFocus={pending.tone !== "danger"}>
                {pending.confirmLabel}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
