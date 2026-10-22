import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useMemo, useState } from "react";
import {
  Building2, Calendar, CalendarDays, CheckCircle2, Clock, Eye, Info, MapPin, MessageSquare, MoreVertical, Navigation, PawPrint, Phone, Star, Stethoscope, X, XCircle,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState } from "../ui/page";
import { PetAvatar } from "../PetAvatar";
import { VetAvatar } from "../VetAvatar";
import { ClinicReviewDialog } from "../ClinicReviews";

export type OwnerAppt = {
  id: string; petId: string; petName: string; clinicId: string; clinicName: string; surgeonId: string; surgeonName: string;
  slot: string; datetime?: string | null; status: "pending" | "confirmed" | "completed" | "cancelled"; notes?: string; cancelReason?: string; createdAt?: string;
  /** The visit happened and can be reviewed (from the server). */
  canReview?: boolean;
  reviewId?: string;
};
type Pet = { id: string; name: string; species: string; breed: string; photoDataUrl?: string };
type Clinic = { id: string; name: string; address: string; phone: string; latitude?: number; longitude?: number };
type Filter = "all" | "upcoming" | "past" | "cancelled";

const HOUR = 3_600_000;

/**
 * The owner's appointments (SathSuwā "Pet Appointments" design): filter pills,
 * one card per visit — pet, clinic, when, reason, status — with View details
 * and a ⋮ menu for reschedule / call / directions / cancel.
 */
export function OwnerAppointments({
  appointments, pets, clinics, vetPhotoFor, canReschedule, threadFor, onReschedule, onCancel, onOpenThread, onFindVet, onReviewed,
}: {
  appointments: OwnerAppt[];
  pets: Pet[];
  clinics: Clinic[];
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  canReschedule: (a: OwnerAppt) => boolean;
  /** The conversation with this vet about this pet, if there is one. */
  threadFor: (a: OwnerAppt) => string | null;
  onReschedule: (a: OwnerAppt) => void;
  onCancel: (a: OwnerAppt) => void;
  onOpenThread: (inquiryId: string) => void;
  onFindVet: () => void;
  /** A visit review was posted. */
  onReviewed: (appointmentId: string) => void;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [filter, setFilter] = useState<Filter>("all");
  const [details, setDetails] = useState<OwnerAppt | null>(null);
  const [rating, setRating] = useState<OwnerAppt | null>(null);

  const now = Date.now();
  const at = (a: OwnerAppt) => (a.datetime ? new Date(a.datetime).getTime() : NaN);
  // Upcoming means a known time still ahead (an hour's grace while the visit
  // is on). A visit whose slot no longer exists has no time and is not upcoming.
  const groupOf = (a: OwnerAppt): Exclude<Filter, "all"> =>
    a.status === "cancelled" ? "cancelled"
    : a.status === "completed" || !Number.isFinite(at(a)) || at(a) < now - HOUR ? "past"
    : "upcoming";

  const sorted = useMemo(() => {
    const rank = { upcoming: 0, past: 1, cancelled: 2 } as const;
    return [...appointments].sort((a, b) => {
      const ga = groupOf(a); const gb = groupOf(b);
      if (ga !== gb) return rank[ga] - rank[gb];
      const ta = at(a) || 0; const tb = at(b) || 0;
      return ga === "upcoming" ? ta - tb : tb - ta;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments]);
  const count = (f: Filter) => (f === "all" ? appointments.length : appointments.filter((a) => groupOf(a) === f).length);
  const shown = sorted.filter((a) => filter === "all" || groupOf(a) === filter);

  const when = (a: OwnerAppt) => {
    if (!a.datetime) return a.slot;
    const d = new Date(a.datetime);
    return `${d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} • ${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true })}`;
  };
  const petOf = (a: OwnerAppt) => pets.find((p) => p.id === a.petId);
  const clinicOf = (a: OwnerAppt) => clinics.find((c) => c.id === a.clinicId);
  const speciesWord = (s?: string) => tr((s ?? "").toLowerCase() === "cat" ? "cat" : "dog");

  if (!appointments.length) {
    return (
      <section className="rounded-2xl border border-border bg-surface shadow-xs">
        <EmptyState icon={Calendar} title={tr("noOwnerAppointments")} description={tr("noOwnerAppointmentsDesc")} action={<Button variant="secondary" onClick={onFindVet}>{tr("tabFindVet")}</Button>} />
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {(["all", "upcoming", "past", "cancelled"] as const).map((f) => {
          const active = filter === f;
          return (
            <button key={f} type="button" aria-pressed={active} onClick={() => setFilter(f)}
              className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors", active ? "border-primary bg-primary text-primary-fg shadow-sm" : "border-border bg-surface text-[#0e3b43] hover:border-primary/40 dark:text-accent")}>
              {tr(`oaF_${f}`)}
              <span className={cn("min-w-[22px] rounded-full px-1.5 text-center text-xs tabular-nums", active ? "bg-white/25" : "bg-surface-secondary text-accent-subtle")}>{count(f)}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface shadow-xs"><EmptyState icon={Calendar} title={tr(`oaEmpty_${filter}`)} /></section>
      ) : (
        <ul className="space-y-3">
          {shown.map((a) => {
            const pet = petOf(a);
            const clinic = clinicOf(a);
            // Only a visit still to come can be moved or cancelled.
            const active = (a.status === "pending" || a.status === "confirmed") && groupOf(a) === "upcoming";
            const thread = threadFor(a);
            return (
              <li key={a.id} className="grid gap-4 rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto_auto] lg:items-center lg:gap-6">
                {/* Pet */}
                <div className="flex min-w-0 items-center gap-4 lg:border-r lg:border-border lg:pr-6">
                  <PetAvatar name={pet?.name ?? a.petName} species={pet?.species} photoUrl={pet?.photoDataUrl} size="lg" className="h-16 w-16 rounded-full sm:h-20 sm:w-20" />
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold text-[#0e3b43] dark:text-accent">{pet?.name ?? a.petName}</p>
                    <p className="flex items-center gap-1.5 truncate text-[13px] text-accent-subtle"><PawPrint className="h-3.5 w-3.5 shrink-0 text-primary" />{speciesWord(pet?.species)}{pet?.breed ? ` · ${pet.breed}` : ""}</p>
                    <p className="mt-1 flex items-center gap-1.5 truncate text-[13px] text-accent-subtle">
                      <VetAvatar name={a.surgeonName} photoUrl={vetPhotoFor(a.clinicId, a.surgeonId)} className="h-5 w-5 ring-1" />
                      <span className="truncate">{a.surgeonName}</span>
                    </p>
                  </div>
                </div>
                {/* Clinic and time */}
                <dl className="min-w-0 space-y-1.5 text-[13px]">
                  <div className="flex items-center gap-2.5"><Building2 className="h-4 w-4 shrink-0 text-primary" /><dd className="truncate font-semibold text-[#0e3b43] dark:text-accent">{a.clinicName}</dd></div>
                  {clinic?.address ? <div className="flex items-center gap-2.5"><MapPin className="h-4 w-4 shrink-0 text-primary" /><dd className="truncate text-accent-subtle">{clinic.address}</dd></div> : null}
                  <div className="flex items-center gap-2.5"><Calendar className="h-4 w-4 shrink-0 text-primary" /><dd className="font-semibold text-accent">{when(a)}</dd></div>
                  {a.notes ? <div className="flex items-center gap-2.5"><Stethoscope className="h-4 w-4 shrink-0 text-primary" /><dd className="truncate text-accent-subtle">{tr("reasonLabel")}: <span className="text-accent">{a.notes}</span></dd></div> : null}
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-col lg:justify-center">
                  <StatusPill status={a.status} tr={tr} />
                  {a.reviewId ? <span className="inline-flex items-center gap-1 text-xs font-medium text-success-fg"><Star className="h-3.5 w-3.5 fill-star text-star" />{tr("crReviewed")}</span> : null}
                </div>
                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {a.canReview && <Button className="h-10 flex-1 rounded-full px-5 lg:flex-none" onClick={() => setRating(a)}><Star />{tr("crRateVisit")}</Button>}
                  <Button variant="outline" className="h-10 flex-1 rounded-full border-border-strong px-5 lg:flex-none" onClick={() => setDetails(a)}><Eye />{tr("viewDetails")}</Button>
                  <RowMenu
                    tr={tr}
                    items={[
                      active && canReschedule(a) ? { icon: CalendarDays, label: tr("reschedule"), onSelect: () => onReschedule(a) } : null,
                      thread ? { icon: MessageSquare, label: tr("oaMessageVet"), onSelect: () => onOpenThread(thread) } : null,
                      clinic?.phone ? { icon: Phone, label: tr("oaCallClinic"), href: `tel:${clinic.phone.replace(/\s/g, "")}` } : null,
                      clinic && typeof clinic.latitude === "number" ? { icon: Navigation, label: tr("directions"), href: `https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`, external: true } : null,
                      active ? { icon: X, label: tr("cancelAppointment"), danger: true, onSelect: () => onCancel(a) } : null,
                    ]}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-start gap-2.5 rounded-xl bg-[#eef6f4] px-4 py-3 text-xs leading-relaxed text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{tr("oaHelpNote")}
      </p>

      <ClinicReviewDialog
        open={Boolean(rating)}
        clinicName={rating?.clinicName ?? ""}
        visit={rating ? { appointmentId: rating.id, petName: petOf(rating)?.name ?? rating.petName, visitedAt: rating.datetime ?? "" } : undefined}
        onClose={() => setRating(null)}
        onSaved={() => { if (rating) onReviewed(rating.id); setRating(null); }}
      />

      {/* Details */}
      <Dialog open={Boolean(details)} onOpenChange={(o) => { if (!o) setDetails(null); }}>
        <DialogContent className="max-w-lg">
          {details && (() => {
            const pet = petOf(details);
            const clinic = clinicOf(details);
            const active = (details.status === "pending" || details.status === "confirmed") && groupOf(details) === "upcoming";
            const thread = threadFor(details);
            return (
              <>
                <DialogHeader>
                  <div className="flex items-center gap-4">
                    <PetAvatar name={pet?.name ?? details.petName} species={pet?.species} photoUrl={pet?.photoDataUrl} size="lg" className="h-16 w-16 rounded-full" />
                    <div className="min-w-0">
                      <DialogTitle>{pet?.name ?? details.petName}</DialogTitle>
                      <DialogDescription>{tr("oaDetailsTitle")}</DialogDescription>
                      <div className="mt-1.5"><StatusPill status={details.status} tr={tr} /></div>
                    </div>
                  </div>
                </DialogHeader>
                <dl className="mt-4 divide-y divide-border rounded-xl border border-border text-sm">
                  <Row icon={Calendar} label={tr("oaWhen")}>{when(details)}</Row>
                  <Row icon={Stethoscope} label={tr("oaVet")}>
                    <span className="inline-flex items-center gap-2"><VetAvatar name={details.surgeonName} photoUrl={vetPhotoFor(details.clinicId, details.surgeonId)} className="h-6 w-6 ring-1" />{details.surgeonName}</span>
                  </Row>
                  <Row icon={Building2} label={tr("oaClinic")}>{details.clinicName}</Row>
                  {clinic?.address ? <Row icon={MapPin} label={tr("oaAddress")}>{clinic.address}</Row> : null}
                  {clinic?.phone ? <Row icon={Phone} label={tr("oaPhone")}><a className="text-primary hover:underline" href={`tel:${clinic.phone.replace(/\s/g, "")}`}>{clinic.phone}</a></Row> : null}
                  {details.notes ? <Row icon={Info} label={tr("reasonLabel")}>{details.notes}</Row> : null}
                  {details.createdAt ? <Row icon={Clock} label={tr("oaBooked")}>{new Date(details.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</Row> : null}
                  {details.status === "cancelled" && details.cancelReason ? <Row icon={XCircle} label={tr("oaCancelNote")}>“{details.cancelReason}”</Row> : null}
                </dl>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                  {clinic && typeof clinic.latitude === "number" && (
                    <Button asChild variant="secondary" size="sm"><a href={`https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`} target="_blank" rel="noreferrer"><Navigation />{tr("directions")}</a></Button>
                  )}
                  {thread && <Button variant="secondary" size="sm" onClick={() => { setDetails(null); onOpenThread(thread); }}><MessageSquare />{tr("oaMessageVet")}</Button>}
                  {active && canReschedule(details) && <Button variant="secondary" size="sm" onClick={() => { setDetails(null); onReschedule(details); }}><CalendarDays />{tr("reschedule")}</Button>}
                  {active && <Button variant="dangerOutline" size="sm" onClick={() => { setDetails(null); onCancel(details); }}>{tr("cancelAppointment")}</Button>}
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ icon: Icon, label, children }: { icon: typeof Calendar; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <dt className="w-24 shrink-0 text-accent-subtle">{label}</dt>
      <dd className="min-w-0 flex-1 text-accent">{children}</dd>
    </div>
  );
}

const PILL: Record<OwnerAppt["status"], { cls: string; icon: typeof CheckCircle2; key: string }> = {
  confirmed: { cls: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg", icon: CheckCircle2, key: "oaSt_confirmed" },
  pending: { cls: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg", icon: Clock, key: "oaSt_pending" },
  completed: { cls: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary", icon: CheckCircle2, key: "oaSt_completed" },
  cancelled: { cls: "bg-danger-light text-danger-fg", icon: XCircle, key: "oaSt_cancelled" },
};

function StatusPill({ status, tr }: { status: OwnerAppt["status"]; tr: (k: string) => string }) {
  const p = PILL[status] ?? PILL.pending;
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold", p.cls)}><p.icon className="h-4 w-4" />{tr(p.key)}</span>;
}

type MenuItem = { icon: typeof Calendar; label: string; onSelect?: () => void; href?: string; external?: boolean; danger?: boolean };

function RowMenu({ tr, items }: { tr: (k: string) => string; items: Array<MenuItem | null | false> }) {
  const shown = items.filter(Boolean) as MenuItem[];
  if (!shown.length) return null;
  const base = "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] outline-none data-[highlighted]:bg-surface-secondary";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={tr("moreActions")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-accent-subtle outline-none hover:bg-surface-secondary focus-visible:ring-2 focus-visible:ring-primary">
        <MoreVertical className="h-5 w-5" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[200px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          {shown.map((it) => {
            const cls = cn(base, it.danger ? "text-danger-fg data-[highlighted]:bg-danger-light" : "text-accent");
            const icon = <it.icon className={cn("h-4 w-4", !it.danger && "text-primary")} />;
            return it.href
              ? <DropdownMenu.Item key={it.label} asChild className={cls}><a href={it.href} {...(it.external ? { target: "_blank", rel: "noreferrer" } : {})}>{icon}{it.label}</a></DropdownMenu.Item>
              : <DropdownMenu.Item key={it.label} onSelect={it.onSelect} className={cls}>{icon}{it.label}</DropdownMenu.Item>;
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
