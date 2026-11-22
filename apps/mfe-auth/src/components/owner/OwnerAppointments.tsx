import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useMemo, useState } from "react";
import {
  Building2, Calendar, CalendarClock, CalendarDays, CheckCircle2, Clock, Info, MapPin, MessageSquare, MoreVertical, Navigation, Phone, Star, Stethoscope, X, XCircle,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { useIsPhone } from "../../lib/use-phone";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState } from "../ui/page";
import { PhoneTabs } from "../ui/role-phone";
import { SortMenu } from "../ui/sort-menu";
import { PetAvatar } from "../PetAvatar";
import { VetAvatar } from "../VetAvatar";
import { ClinicReviewDialog } from "../ClinicReviews";
import { OwnerAppointmentsDesk } from "./OwnerAppointmentsDesk";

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
  const [order, setOrder] = useState<"soonest" | "latest">("soonest");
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
  const count = (f: Filter) => (f === "all" ? appointments.length : appointments.filter((a) => groupOf(a) === f).length);

  const when = (a: OwnerAppt) => {
    if (!a.datetime) return a.slot;
    const d = new Date(a.datetime);
    return `${d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} • ${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true })}`;
  };
  const petOf = (a: OwnerAppt) => pets.find((p) => p.id === a.petId);
  const clinicOf = (a: OwnerAppt) => clinics.find((c) => c.id === a.clinicId);

  if (isPhone && !appointments.length) {
    return (
      <section className="rounded-2xl border border-border bg-surface shadow-xs">
        <EmptyState icon={Calendar} title={tr("noOwnerAppointments")} description={tr("noOwnerAppointmentsDesc")} action={<Button variant="secondary" onClick={onFindVet}>{tr("tabFindVet")}</Button>} />
      </section>
    );
  }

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
        {...{ petOf, clinicOf, groupOf, threadFor, canReschedule, onReschedule, onCancel, onOpenThread, vetPhotoFor, when, locale, tr }}
      />
    </>
  );

  if (isPhone) {
    const tab: Exclude<Filter, "all"> = filter === "all" ? "upcoming" : filter;
    const groups = [tab] as const;
    const inGroup = (g: Exclude<Filter, "all">) => {
      const list = sorted.filter((a) => groupOf(a) === g);
      return g === "upcoming" && order === "latest" ? [...list].reverse() : list;
    };
    return (
      <div className="space-y-3">
        <div className="flex items-end gap-2">
          <PhoneTabs<Exclude<Filter, "all">>
            fill
            className="min-w-0 flex-1"
            value={tab}
            onChange={setFilter}
            tabs={(["upcoming", "past", "cancelled"] as const).map((f) => ({ key: f, label: tr(`oaF_${f}`), count: count(f) }))}
          />
        </div>
        {tab === "upcoming" && inGroup("upcoming").length > 1 ? (
          <div className="flex justify-end">
            <SortMenu<"soonest" | "latest">
              label={tr("sortBy")}
              value={order}
              onChange={setOrder}
              className="shrink-0 [&>span]:sr-only [&_button]:h-8 [&_button]:min-w-0 [&_button]:rounded-full [&_button]:px-2.5 [&_button]:text-[12.5px]"
              options={[
                { key: "soonest", icon: CalendarClock, label: tr("phSortSoonest") },
                { key: "latest", icon: CalendarDays, label: tr("phSortLatest") },
              ]}
            />
          </div>
        ) : null}

        {groups.every((g) => inGroup(g).length === 0) ? (
          <section className="rounded-2xl border border-border bg-surface shadow-xs"><EmptyState icon={Calendar} title={tr(`oaEmpty_${filter}`)} /></section>
        ) : groups.map((g) => {
          const list = inGroup(g);
          if (!list.length) return null;
          return (
            <section key={g} className="space-y-2.5">
              <ul className="space-y-2.5">
                {list.map((a) => (
                  <PhoneApptCard
                    key={a.id}
                    a={a}
                    pet={petOf(a)}
                    group={g}
                    when={when(a)}
                    locale={locale}
                    tr={tr}
                    canMove={(a.status === "pending" || a.status === "confirmed") && g === "upcoming" && canReschedule(a)}
                    onOpen={() => setDetails(a)}
                    onReschedule={() => onReschedule(a)}
                    onRate={() => setRating(a)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
        <p className="flex items-start gap-2.5 rounded-xl bg-[#eef6f4] px-3.5 py-3 text-xs leading-relaxed text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{tr("phApptHelp")}
        </p>
        {dialogs}
      </div>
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
              active ? { icon: X, label: tr("cancelAppointment"), danger: true, onSelect: () => onCancel(a) } : null,
            ]}
          />
        );
      }}
    />
  );
}

function DetailsDialog({
  appt: details, onClose, petOf, clinicOf, groupOf, threadFor, canReschedule, onReschedule, onCancel, onOpenThread, vetPhotoFor, when, locale, tr,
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
  onOpenThread: (inquiryId: string) => void;
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  when: (a: OwnerAppt) => string;
  locale: string;
  tr: (k: string) => string;
}) {
  return (
    <Dialog open={Boolean(details)} onOpenChange={(o) => { if (!o) onClose(); }}>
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
                {clinic?.phone ? <Button asChild variant="secondary" size="sm"><a href={`tel:${clinic.phone.replace(/\s/g, "")}`}><Phone />{tr("oaCallClinic")}</a></Button> : null}
                {thread && <Button variant="secondary" size="sm" onClick={() => { onClose(); onOpenThread(thread); }}><MessageSquare />{tr("oaMessageVet")}</Button>}
                {active && canReschedule(details) && <Button variant="secondary" size="sm" onClick={() => { onClose(); onReschedule(details); }}><CalendarDays />{tr("reschedule")}</Button>}
                {active && <Button variant="dangerOutline" size="sm" onClick={() => { onClose(); onCancel(details); }}>{tr("cancelAppointment")}</Button>}
              </div>
            </>
          );
        })()}
      </DialogContent>
    </Dialog>
  );
}

/** One visit on a phone (Pet Appointments phone design): photo, pet facts, clinic, when, chips, Reschedule. */
function PhoneApptCard({ a, pet, group, when, locale, tr, canMove, onOpen, onReschedule, onRate }: {
  a: OwnerAppt;
  pet?: Pet;
  group: Exclude<Filter, "all">;
  when: string;
  locale: string;
  tr: (k: string) => string;
  canMove: boolean;
  onOpen: () => void;
  onReschedule: () => void;
  onRate: () => void;
}) {
  const name = pet?.name ?? a.petName;
  const d = a.datetime ? new Date(a.datetime) : null;
  const time = d ? d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }).replace(/[\u00a0\u202f]/g, " ") : "";
  const status = group === "cancelled"
    ? { cls: "bg-danger-light text-danger-fg", label: tr("oaSt_cancelled") }
    : group === "past"
      ? { cls: "bg-surface-secondary text-accent-subtle", label: tr(a.status === "completed" ? "oaSt_completed" : "phSt_past") }
      : a.status === "confirmed"
        ? { cls: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg", label: tr("oaSt_confirmed") }
        : { cls: "bg-[#fdf0dc] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg", label: tr("oaSt_pending") };
  const action = canMove
    ? <Button variant="secondary" onClick={onReschedule} className="h-9 rounded-full px-3.5 text-[13px]"><CalendarDays />{tr("reschedule")}</Button>
    : a.canReview
      ? <Button onClick={onRate} className="h-9 rounded-full px-3.5 text-[13px]"><Star />{tr("crRateVisit")}</Button>
      : a.reviewId
        ? <span className="inline-flex items-center gap-1 text-xs font-medium text-success-fg"><Star className="h-3.5 w-3.5 fill-star text-star" />{tr("crReviewed")}</span>
        : null;
  return (
    // Appointment card: a date block, then pet + status, time and reason, clinic;
    // the one next action (reschedule / rate) sits in a footer under a hairline.
    <li className="rounded-2xl border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border">
      <button type="button" onClick={onOpen} aria-label={`${tr("viewDetails")}: ${name}`} className="flex w-full gap-3 text-left">
        <span className={cn("flex w-[52px] shrink-0 flex-col items-center justify-center rounded-xl py-1.5", group === "upcoming" ? "bg-[#eef8f4] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary" : "bg-surface-secondary text-accent-subtle")}>
          {d ? (
            <>
              <span className="text-xs font-semibold uppercase leading-tight">{d.toLocaleDateString(locale, { month: "short" })}</span>
              <span className="text-[20px] font-bold leading-tight tabular-nums">{d.getDate()}</span>
              <span className="text-xs leading-tight">{d.toLocaleDateString(locale, { weekday: "short" })}</span>
            </>
          ) : <Calendar className="h-5 w-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <PetAvatar name={name} species={pet?.species} photoUrl={pet?.photoDataUrl} size="sm" className="h-7 w-7 rounded-full" />
              <span className={cn("truncate text-[15px] font-bold", group === "upcoming" ? "text-[#0e3b43] dark:text-accent" : "text-accent-muted")}>{name}</span>
            </span>
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", status.cls)}>{status.label}</span>
          </span>
          <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-accent">
            <Clock className="h-3.5 w-3.5 shrink-0 text-accent-faint" />
            <span className="shrink-0 font-medium">{time || when}</span>
            {a.notes ? <><span aria-hidden="true" className="text-accent-faint">·</span><span className="truncate text-accent-subtle">{a.notes}</span></> : null}
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-accent-subtle">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-faint" /><span className="truncate">{a.clinicName}</span>
          </span>
        </span>
      </button>
      {action ? (
        <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-[#eef3f1] pt-2.5 dark:border-border">{action}</div>
      ) : null}
    </li>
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
