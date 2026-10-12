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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-danger-light text-danger-fg"><CalendarX2 className="h-6 w-6" /></div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {withReason && (
          <div className="mt-4 space-y-1.5">
            <label htmlFor="cancel-reason" className="text-[13px] font-medium text-accent">{tr("messageToOwner")} <span className="font-normal text-accent-faint">({tr("bdOptional")})</span></label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={tr("messageToOwnerPh")}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-accent placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <p className="text-xs text-accent-faint">{tr("messageToOwnerHint")}</p>
          </div>
        )}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="outline" className="h-11 flex-1 rounded-full border-border-strong" onClick={onClose} disabled={busy}>{tr("keepIt")}</Button>
          <Button variant="danger" className="h-11 flex-1 rounded-full" onClick={() => onConfirm(reason.trim())} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}{confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
