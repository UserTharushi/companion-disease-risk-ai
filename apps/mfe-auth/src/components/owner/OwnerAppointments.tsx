import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useMemo, useState } from "react";
import {
  Building2, Calendar, CalendarDays, CheckCircle2, Clock, Info, MapPin, MessageSquare, MoreVertical, Navigation, Phone, Stethoscope, Trash2, X, XCircle,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { useIsPhone } from "../../lib/use-phone";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { PetAvatar } from "../PetAvatar";
import { VetAvatar } from "../VetAvatar";
import { ClinicReviewDialog } from "../ClinicReviews";
import { OwnerAppointmentsDesk } from "./OwnerAppointmentsDesk";
import { OwnerAppointmentsPhone } from "./OwnerAppointmentsPhone";

export type OwnerAppt = {
  id: string; petId: string; petName: string; clinicId: string; clinicName: string; surgeonId: string; surgeonName: string;
  slot: string; datetime?: string | null; status: "pending" | "confirmed" | "completed" | "cancelled"; notes?: string; cancelReason?: string; createdAt?: string;
  /** The visit happened and can be reviewed (from the server). */
  canReview?: boolean;
  reviewId?: string;
};
type Pet = { id: string; name: string; species: string; breed: string; sex?: string; age?: string; weightKg?: string; photoDataUrl?: string };
type Clinic = { id: string; name: string; address: string; phone: string; latitude?: number; longitude?: number; thumbnail?: string };
type Filter = "all" | "upcoming" | "past" | "cancelled";

const HOUR = 3_600_000;

/**
 * The owner's appointments (SathSuwā "Pet Appointments" design): filter pills,
 * one card per visit — pet, clinic, when, reason, status — with View details
 * and a ⋮ menu for reschedule / call / directions / cancel.
 */
export function OwnerAppointments({
  appointments, pets, clinics, vetPhotoFor, canReschedule, threadFor, onReschedule, onCancel, onRemove, onOpenThread, onFindVet, onReviewed,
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
  /** Remove a past / cancelled visit from the owner's list (asks first). */
  onRemove: (a: OwnerAppt) => void;
  onOpenThread: (inquiryId: string) => void;
  onFindVet: () => void;
  /** A visit review was posted. */
  onReviewed: (appointmentId: string) => void;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [details, setDetails] = useState<OwnerAppt | null>(null);
  const [rating, setRating] = useState<OwnerAppt | null>(null);
  const isPhone = useIsPhone();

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

  const when = (a: OwnerAppt) => {
    if (!a.datetime) return a.slot;
    const d = new Date(a.datetime);
    return `${d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} • ${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true })}`;
  };
  const petOf = (a: OwnerAppt) => pets.find((p) => p.id === a.petId);
  const clinicOf = (a: OwnerAppt) => clinics.find((c) => c.id === a.clinicId);

  const dialogs = (
    <>
      <ClinicReviewDialog
        open={Boolean(rating)}
        clinicName={rating?.clinicName ?? ""}
        clinicAddress={rating ? clinicOf(rating)?.address : undefined}
        clinicPhoto={rating ? clinicOf(rating)?.thumbnail : undefined}
        visit={rating ? { appointmentId: rating.id, petName: petOf(rating)?.name ?? rating.petName, visitedAt: rating.datetime ?? "" } : undefined}
        onClose={() => setRating(null)}
        onSaved={() => { if (rating) onReviewed(rating.id); setRating(null); }}
      />
      <DetailsDialog
        appt={details}
        onClose={() => setDetails(null)}
        {...{ petOf, clinicOf, groupOf, threadFor, canReschedule, onReschedule, onCancel, onRemove, onOpenThread, vetPhotoFor, when, locale, tr }}
      />
    </>
  );

  if (isPhone) {
    // Only a visit still to come can be moved or cancelled.
    const active = (a: OwnerAppt) => (a.status === "pending" || a.status === "confirmed") && groupOf(a) === "upcoming";
    return (
      <OwnerAppointmentsPhone
        tr={tr}
        locale={locale}
        sorted={sorted}
        groupOf={groupOf}
        petOf={petOf}
        clinicOf={clinicOf}
        canMove={(a) => ({ reschedule: active(a) && canReschedule(a), cancel: active(a) })}
        onOpen={setDetails}
        onReschedule={onReschedule}
        onCancel={onCancel}
        onRemove={onRemove}
        onRate={setRating}
        onFindVet={onFindVet}
        dialogs={dialogs}
      />
    );
  }

  return (
    <OwnerAppointmentsDesk
      tr={tr}
      locale={locale}
      appointments={appointments}
      sorted={sorted}
      groupOf={groupOf}
      petOf={petOf}
      clinicOf={clinicOf}
      when={when}
      onOpen={setDetails}
      onRate={setRating}
      onBook={onFindVet}
      dialogs={dialogs}
      menu={(a) => {
        const clinic = clinicOf(a);
        // Only a visit still to come can be moved or cancelled.
        const active = (a.status === "pending" || a.status === "confirmed") && groupOf(a) === "upcoming";
        const thread = threadFor(a);
        return (
          <RowMenu
            tr={tr}
            items={[
              active && canReschedule(a) ? { icon: CalendarDays, label: tr("reschedule"), onSelect: () => onReschedule(a) } : null,
              thread ? { icon: MessageSquare, label: tr("oaMessageVet"), onSelect: () => onOpenThread(thread) } : null,
              clinic?.phone ? { icon: Phone, label: tr("oaCallClinic"), href: `tel:${clinic.phone.replace(/\s/g, "")}` } : null,
              clinic && typeof clinic.latitude === "number" ? { icon: Navigation, label: tr("directions"), href: `https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`, external: true } : null,
              active ? { icon: X, label: tr("cancel"), danger: true, onSelect: () => onCancel(a) } : null,
              groupOf(a) !== "upcoming" ? { icon: Trash2, label: tr("delete"), danger: true, onSelect: () => onRemove(a) } : null,
            ]}
          />
        );
      }}
    />
  );
}

function DetailsDialog({
  appt: details, onClose, petOf, clinicOf, groupOf, threadFor, canReschedule, onReschedule, onCancel, onRemove, onOpenThread, vetPhotoFor, when, locale, tr,
}: {
  appt: OwnerAppt | null;
  onClose: () => void;
  petOf: (a: OwnerAppt) => Pet | undefined;
  clinicOf: (a: OwnerAppt) => Clinic | undefined;
  groupOf: (a: OwnerAppt) => Exclude<Filter, "all">;
  threadFor: (a: OwnerAppt) => string | null;
  canReschedule: (a: OwnerAppt) => boolean;
  onReschedule: (a: OwnerAppt) => void;
  onCancel: (a: OwnerAppt) => void;
  onRemove: (a: OwnerAppt) => void;
  onOpenThread: (inquiryId: string) => void;
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  when: (a: OwnerAppt) => string;
  locale: string;
  tr: (k: string) => string;
}) {
  return (
    <Dialog open={Boolean(details)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[88dvh] max-w-lg overflow-y-auto p-0">
        {details && (() => {
          const pet = petOf(details);
          const clinic = clinicOf(details);
          const active = (details.status === "pending" || details.status === "confirmed") && groupOf(details) === "upcoming";
          const thread = threadFor(details);
          const d = details.datetime ? new Date(details.datetime) : null;
          const pill = "inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-semibold";
          return (
            <>
              {/* Header: tinted band with the pet, the visit title and its status (as the order and stay details) */}
              <DialogHeader className="rounded-t-[inherit] bg-gradient-to-br from-[#eef9f4] to-[#dff2e9] px-4 pb-3.5 pt-4 text-left dark:from-surface-tertiary dark:to-surface-tertiary">
                <div className="flex items-center gap-3 pr-8">
                  <PetAvatar name={pet?.name ?? details.petName} species={pet?.species} photoUrl={pet?.photoDataUrl} size="lg" className="h-14 w-14 shrink-0 rounded-full ring-2 ring-white dark:ring-surface" />
                  <div className="min-w-0">
                    <DialogTitle className="break-words text-[16px]">{pet?.name ?? details.petName}</DialogTitle>
                    <DialogDescription className="text-[12.5px]">{tr("oaDetailsTitle")}</DialogDescription>
                    <div className="mt-1"><StatusPill status={details.status} tr={tr} /></div>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-3 px-4 pb-4 pt-3.5">
                {/* When: date block + time */}
                <div className="flex items-center gap-3 rounded-2xl border border-[#e3efea] p-2.5 dark:border-border">
                  {d ? (
                    <span className="flex w-14 shrink-0 flex-col items-center justify-center rounded-[12px] bg-[#eaf6f0] py-1.5 text-[#156b55] dark:bg-primary/15 dark:text-primary">
                      <span className="text-[10.5px] font-semibold uppercase leading-none">{d.toLocaleDateString(locale, { month: "short" })}</span>
                      <span className="mt-0.5 text-[20px] font-extrabold leading-none text-[#13304a] dark:text-accent">{d.getDate()}</span>
                      <span className="mt-0.5 text-[10.5px] font-medium leading-none">{d.toLocaleDateString(locale, { weekday: "short" })}</span>
                    </span>
                  ) : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] bg-[#eaf6f0] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Calendar className="h-6 w-6" /></span>}
                  <div className="min-w-0">
                    <p className="text-[11.5px] text-[#3a5468] dark:text-accent-subtle">{tr("oaWhen")}</p>
                    <p className="text-[13.5px] font-semibold text-[#13304a] dark:text-accent">{when(details)}</p>
                  </div>
                </div>

                {/* The visit, then the clinic: label | value rows */}
                <dl className="divide-y divide-[#edf3f1] rounded-2xl border border-[#e3efea] text-[12.5px] dark:divide-border dark:border-border">
                  <Row icon={Stethoscope} label={tr("oaVet")}>
                    <span className="inline-flex min-w-0 items-center gap-2"><VetAvatar name={details.surgeonName} photoUrl={vetPhotoFor(details.clinicId, details.surgeonId)} className="h-6 w-6 shrink-0 ring-1" /><span className="min-w-0 break-words">{details.surgeonName}</span></span>
                  </Row>
                  {details.notes ? <Row icon={Info} label={tr("reasonLabel")}>{details.notes}</Row> : null}
                  {details.createdAt ? <Row icon={Clock} label={tr("oaBooked")}>{new Date(details.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</Row> : null}
                </dl>
                <dl className="divide-y divide-[#edf3f1] rounded-2xl border border-[#e3efea] text-[12.5px] dark:divide-border dark:border-border">
                  <Row icon={Building2} label={tr("oaClinic")}>{details.clinicName}</Row>
                  {clinic?.address ? <Row icon={MapPin} label={tr("oaAddress")}>{clinic.address}</Row> : null}
                  {clinic?.phone ? <Row icon={Phone} label={tr("oaPhone")}><a className="font-semibold text-[#156b55] dark:text-primary" href={`tel:${clinic.phone.replace(/\s/g, "")}`}>{clinic.phone}</a></Row> : null}
                </dl>
                {details.status === "cancelled" && details.cancelReason ? (
                  <p className="flex items-start gap-2 rounded-2xl bg-danger-light px-3 py-2.5 text-[12.5px] text-danger-fg"><XCircle className="mt-px h-4 w-4 shrink-0" /><span><span className="font-semibold">{tr("oaCancelNote")}:</span> “{details.cancelReason}”</span></p>
                ) : null}

                {/* Actions as equal pairs: Directions | Call, Message vet, then Reschedule | Cancel */}
                {(clinic && typeof clinic.latitude === "number") || clinic?.phone ? (
                  <div className="grid grid-cols-2 gap-2">
                    {clinic && typeof clinic.latitude === "number" ? <a href={`https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`} target="_blank" rel="noreferrer" className={cn(pill, "border border-[#cfe6dc] text-[#156b55] dark:border-border dark:text-primary", !clinic.phone && "col-span-2")}><Navigation className="h-4 w-4 shrink-0" /><span className="truncate">{tr("directions")}</span></a> : null}
                    {clinic?.phone ? <a href={`tel:${clinic.phone.replace(/\s/g, "")}`} className={cn(pill, "border border-[#cfe6dc] text-[#156b55] dark:border-border dark:text-primary", !(typeof clinic.latitude === "number") && "col-span-2")}><Phone className="h-4 w-4 shrink-0" /><span className="truncate">{tr("oaCallClinic")}</span></a> : null}
                  </div>
                ) : null}
                {thread ? <button type="button" onClick={() => { onClose(); onOpenThread(thread); }} className={cn(pill, "w-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary")}><MessageSquare className="h-4 w-4 shrink-0" />{tr("oaMessageVet")}</button> : null}
                {active ? (
                  <div className="grid grid-cols-2 gap-2">
                    {canReschedule(details) ? <button type="button" onClick={() => { onClose(); onReschedule(details); }} className={cn(pill, "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg")}><CalendarDays className="h-4 w-4 shrink-0" /><span className="truncate">{tr("reschedule")}</span></button> : null}
                    <button type="button" onClick={() => { onClose(); onCancel(details); }} className={cn(pill, "bg-[#fdecec] text-[#c62828] dark:bg-danger-light dark:text-danger-fg", !canReschedule(details) && "col-span-2")}><X className="h-4 w-4 shrink-0" /><span className="truncate">{tr("cancel")}</span></button>
                  </div>
                ) : null}
                {groupOf(details) !== "upcoming" ? (
                  <button type="button" onClick={() => { onClose(); onRemove(details); }} className={cn(pill, "w-full bg-[#fdecec] text-[#c62828] dark:bg-danger-light dark:text-danger-fg")}><Trash2 className="h-4 w-4 shrink-0" />{tr("delete")}</button>
                ) : null}
              </div>
            </>
          );
        })()}
      </DialogContent>
    </Dialog>
  );
}

function Row({ icon: Icon, label, children }: { icon: typeof Calendar; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 px-3 py-2.5">
      <Icon className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />
      <dt className="w-[30%] shrink-0 text-[#3a5468] dark:text-accent-subtle">{label}</dt>
      <dd className="min-w-0 flex-1 text-right font-medium text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{children}</dd>
    </div>
  );
}

const PILL: Record<OwnerAppt["status"], { cls: string; icon: typeof CheckCircle2; key: string }> = {
  confirmed: { cls: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg", icon: CheckCircle2, key: "oaSt_confirmed" },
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
      <DropdownMenu.Trigger aria-label={tr("moreActions")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#123a6b] outline-none hover:bg-surface-secondary focus-visible:ring-2 focus-visible:ring-primary dark:text-accent">
        <MoreVertical className="h-6 w-6" strokeWidth={2.6} />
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
