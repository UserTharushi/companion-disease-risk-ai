import { CalendarDays, Check, Hospital, Info, Loader2, PawPrint, X } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { VetAvatar } from "./VetAvatar";

export type BookingDetails = { pet: string; clinic: string; vet: string; vetPhoto?: string; when: string };

/**
 * "Confirm your booking": shown whenever an owner picks a time, so an
 * appointment is never created by a single tap. Lists exactly what will be
 * booked; Confirm books it, Cancel books nothing.
 */
export function BookingConfirmDialog({
  open, details, onConfirm, onCancel, busy, error,
}: {
  open: boolean;
  details: BookingDetails | null;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  error?: string;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const row = "flex items-center gap-3 px-4 py-3";
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onCancel(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><CalendarDays className="h-6 w-6" /></div>
          <DialogTitle>{tr("confirmBookingTitle")}</DialogTitle>
          <DialogDescription>{tr("confirmBookingIntro")}</DialogDescription>
        </DialogHeader>

        {details && (
          <div className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface-secondary/50 text-sm">
            <div className={row}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><PawPrint className="h-4 w-4 fill-current" /></span>
              <span className="min-w-0 flex-1"><span className="block text-xs text-accent-subtle">{tr("petSingular")}</span><span className="block truncate font-semibold text-accent">{details.pet}</span></span>
            </div>
            <div className={row}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Hospital className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1"><span className="block text-xs text-accent-subtle">{tr("clinic")}</span><span className="block truncate font-semibold text-accent">{details.clinic}</span></span>
            </div>
            <div className={row}>
              <VetAvatar name={details.vet} photoUrl={details.vetPhoto} className="h-9 w-9 text-xs" />
              <span className="min-w-0 flex-1"><span className="block text-xs text-accent-subtle">{tr("veterinarian")}</span><span className="block truncate font-semibold text-accent">{details.vet}</span></span>
            </div>
            <div className={row}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fde9c8] text-[#c2700c] dark:bg-warning/15 dark:text-warning-fg"><CalendarDays className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1"><span className="block text-xs text-accent-subtle">{tr("dateTime")}</span><span className="block font-semibold text-accent">{details.when}</span></span>
            </div>
          </div>
        )}

        <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-accent-subtle"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />{tr("bookingPendingNote")}</p>
        {error && <p className="mt-2 rounded-xl bg-danger-light px-3 py-2 text-xs text-danger-fg">{error}</p>}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="outline" className="h-11 flex-1 rounded-full border-border-strong" onClick={onCancel} disabled={busy}><X />{tr("cancel")}</Button>
          <Button className="h-11 flex-1 rounded-full" onClick={onConfirm} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Check />}{tr("confirmBooking")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
