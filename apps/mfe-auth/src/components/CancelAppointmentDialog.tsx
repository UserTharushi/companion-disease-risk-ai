import { useEffect, useState } from "react";
import { CalendarX2, Loader2 } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";
import { Button } from "./ui/button";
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
  const [reason, setReason] = useState("");
  useEffect(() => { if (open) setReason(""); }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md rounded-3xl max-sm:px-5 max-sm:pb-5 max-sm:pt-6">
        <DialogHeader className="max-sm:items-center max-sm:text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-danger-light text-danger-fg max-sm:mx-auto"><CalendarX2 className="h-7 w-7" /></div>
          <DialogTitle className="text-[18px]/[1.3] max-sm:px-4">{title}</DialogTitle>
          <DialogDescription className="text-[14px]/[1.5]">{description}</DialogDescription>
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
        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" className="h-auto min-h-12 whitespace-normal rounded-full px-3 py-2 text-[14.5px] font-semibold leading-tight" onClick={onClose} disabled={busy}>{tr("keepIt")}</Button>
          <Button variant="danger" className="h-auto min-h-12 whitespace-normal rounded-full px-3 py-2 text-[14.5px] font-semibold leading-tight shadow-sm" onClick={() => onConfirm(reason.trim())} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}{confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
