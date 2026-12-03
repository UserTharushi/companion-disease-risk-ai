import { useEffect, useState } from "react";
import { CalendarX2, Loader2 } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

/**
 * "Are you sure?" before an appointment is declined or cancelled — the slot is
 * released and the booking cannot be restored. Vets can add a short message
 * that is sent to the owner with the cancellation notice.
 */
export function CancelAppointmentDialog({
  open, title, description, confirmLabel, withReason, busy, onConfirm, onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  /** Show the optional "message to the owner" box (vet side). */
  withReason?: boolean;
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const latin = language === "en";
  const [reason, setReason] = useState("");
  useEffect(() => { if (open) setReason(""); }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-sm rounded-[26px] px-5 pb-5 pt-6">
        <DialogHeader className="items-center text-center">
          <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-[#fdecec] text-[#c62828] ring-8 ring-[#fdecec]/45 dark:bg-danger-light dark:text-danger-fg dark:ring-danger-light/30"><CalendarX2 className="h-6 w-6" /></div>
          <DialogTitle className="px-4 text-[16.5px]/[1.3] text-[#13304a] dark:text-accent">{title}</DialogTitle>
          <DialogDescription className="text-[13px]/[1.5] text-[#3a5468] dark:text-accent-muted">{description}</DialogDescription>
        </DialogHeader>
        {withReason && (
          <div className="mt-5 space-y-1.5 rounded-2xl bg-surface-secondary p-3">
            <label htmlFor="cancel-reason" className="block text-[13.5px] font-semibold text-accent">{tr("messageToOwner")} <span className="font-normal text-accent-subtle">({tr("bdOptional")})</span></label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={tr("messageToOwnerPh")}
              className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2.5 text-[14px] text-accent placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <p className="flex justify-between gap-2 text-xs text-accent-subtle"><span>{tr("messageToOwnerHint")}</span><span className="shrink-0 tabular-nums">{reason.length}/300</span></p>
          </div>
        )}
        {/* Two equal pills on one row: keep (tonal green) | cancel (solid red). Labels stay on one line in English. */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" className={cn("h-auto min-h-11 rounded-full bg-[#e6f4ee] px-2 py-2 text-[13px] font-semibold leading-tight text-[#156b55] hover:bg-[#d8efe5] dark:bg-primary/15 dark:text-primary", latin ? "whitespace-nowrap" : "whitespace-normal")} onClick={onClose} disabled={busy}>{tr("keepIt")}</Button>
          <Button variant="danger" className={cn("h-auto min-h-11 rounded-full px-2 py-2 text-[13px] font-semibold leading-tight shadow-sm", latin ? "whitespace-nowrap" : "whitespace-normal")} onClick={() => onConfirm(reason.trim())} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}{confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
