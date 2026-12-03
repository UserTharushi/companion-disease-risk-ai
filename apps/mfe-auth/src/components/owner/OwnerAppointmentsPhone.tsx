import { useState, type ReactNode } from "react";
import { useUrlState } from "../../lib/use-url-state";
import { ArrowRight, CalendarDays, ChevronRight, CircleX, History, Info, MapPin, Star, Stethoscope, Trash2, X } from "lucide-react";
import { SolidPaw } from "../ui/solid-paw";
import { cn } from "../../lib/utils";
import { PetAvatar } from "../PetAvatar";
import heroArt from "../../assets/images/appts-hero-kk.webp";
import { PhoneArtHero } from "../ui/phone-art-hero";
import { sectionStatus, townOf, type ApptGroup } from "./appt-status";
import type { OwnerAppt } from "./OwnerAppointments";

/**
 * Phone My Appointments ("SathSuwā Veterinary Appointments nn.png"): the design's hero art under the floating
 * header, one Upcoming / Past / Cancelled bar — each tab lists only its own visits, with that section's status —
 * and "Need to book a new appointment?". A tab shows three visits, then View all.
 */

type Tr = (k: string) => string;
type Pet = { name: string; species: string; photoDataUrl?: string; sex?: string; age?: string };
type Clinic = { address: string };

const NAVY = "text-[#13304a] dark:text-accent";
const SUB = "text-[#3a5468] dark:text-accent-subtle";
const GROUPS: ApptGroup[] = ["upcoming", "past", "cancelled"];
const TAB_ICON = { upcoming: CalendarDays, past: History, cancelled: CircleX } as const;

export function OwnerAppointmentsPhone({ tr, locale, sorted, groupOf, petOf, clinicOf, canMove, onOpen, onReschedule, onCancel, onRemove, onRate, onFindVet, dialogs }: {
  tr: Tr;
  locale: string;
  sorted: OwnerAppt[];
  groupOf: (a: OwnerAppt) => ApptGroup;
  petOf: (a: OwnerAppt) => Pet | undefined;
  clinicOf: (a: OwnerAppt) => Clinic | undefined;
  /** A visit still to come that can be moved / cancelled. */
  canMove: (a: OwnerAppt) => { reschedule: boolean; cancel: boolean };
  onOpen: (a: OwnerAppt) => void;
  onReschedule: (a: OwnerAppt) => void;
  onCancel: (a: OwnerAppt) => void;
  /** Remove a past / cancelled visit from the list (asks first). */
  onRemove: (a: OwnerAppt) => void;
  onRate: (a: OwnerAppt) => void;
  onFindVet: () => void;
  dialogs: ReactNode;
}) {
  const en = locale.startsWith("en");
  const [tab, setTab] = useUrlState<ApptGroup>("at", "upcoming");
  const [open, setOpen] = useState<Record<ApptGroup, boolean>>({ upcoming: false, past: false, cancelled: false });
  const list = (g: ApptGroup) => sorted.filter((a) => groupOf(a) === g);
  // Each tab shows only its own visits (Past = past only, Cancelled = cancelled only).
  const jump = (g: ApptGroup) => setTab(g);

  // One visit as drawn ("SathSuwā Pet Appointments Dashboard.png"): the section's status chip with Reschedule (or
  // Rate visit) on the right; the pet's photo beside name + sex, age • sex, the reason, date • time and the clinic;
  // then a tinted foot with the visit's note (or what happens next) and View Details.
  const card = (a: OwnerAppt, g: ApptGroup) => {
    const pet = petOf(a);
    const name = pet?.name ?? a.petName;
    const st = sectionStatus(a, g);
    const d = a.datetime ? new Date(a.datetime) : null;
    const when = d
      ? `${d.toLocaleDateString(locale, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })} • ${d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: true }).replace(/[\u202f\u00a0]/g, " ").replace(/\b(am|pm)\b/g, (m) => m.toUpperCase())}`
      : a.slot;
    const town = townOf(clinicOf(a)?.address);
    const can = canMove(a);
    return (
      <li key={a.id} className="rounded-[22px] bg-surface p-3 shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border">
        {/* Upcoming only: the section chip and Reschedule. Past / cancelled cards carry their status in the foot. */}
        {g === "upcoming" ? (
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3f4ec] px-2.5 py-1 text-[12px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />{st.waiting ? tr("naWaitingShort") : tr("oaF_upcoming")}
            </span>
            {can.reschedule ? (
              <button type="button" onClick={() => onReschedule(a)} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[#eef8f3] px-3 text-[12px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary"><CalendarDays className="h-3.5 w-3.5" />{tr("reschedule")}</button>
            ) : null}
          </div>
        ) : null}
        <button type="button" onClick={() => onOpen(a)} className="flex w-full gap-3 text-left">
          <PetAvatar name={name} species={pet?.species} photoUrl={pet?.photoDataUrl} size="lg" className="h-[72px] w-[72px] shrink-0 rounded-[16px]" />
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={cn("min-w-0 truncate text-[15px] font-bold leading-tight", NAVY)}>{name}</span>
            </span>
            <span className={cn("mt-1.5 block space-y-1 text-[12px]/[1.35]", NAVY)}>
              <span className="flex min-w-0 items-start gap-1.5"><CalendarDays className="mt-px h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0">{when}</span></span>
              <span className="flex min-w-0 items-start gap-1.5"><MapPin className="mt-px h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0 [overflow-wrap:anywhere]">{a.clinicName}{town ? `, ${town}` : ""}</span></span>
              {a.notes?.trim() ? <span className="flex min-w-0 items-start gap-1.5"><Stethoscope className="mt-px h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" /><span className="line-clamp-2 min-w-0">{a.notes.trim()}</span></span> : null}
            </span>
          </span>
        </button>
        {g === "cancelled" && a.cancelReason ? (
          <p className={cn("mt-2 flex items-start gap-1.5 rounded-[12px] bg-[#fdf1f1] px-2.5 py-1.5 text-[11.5px]/[1.35] dark:bg-danger-light", SUB)}><Info className="mt-px h-3.5 w-3.5 shrink-0 text-danger-fg" /><span className="min-w-0">{a.cancelReason}</span></p>
        ) : null}
        {/* Foot. Upcoming: Cancel | View details as two equal pills (same size, shape and weight — tonal red and solid
            green). Past / cancelled: the status (or Rate visit) on the left, View details on the right. */}
        {g === "upcoming" && can.cancel ? (
          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#edf2f0] pt-2.5 dark:border-border">
            <button type="button" onClick={() => onCancel(a)} className="inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#fdecec] px-2 text-[12.5px] font-semibold text-[#c62828] dark:bg-danger-light dark:text-danger-fg"><X className="h-4 w-4 shrink-0" /><span className="truncate">{tr("cancel")}</span></button>
            <button type="button" onClick={() => onOpen(a)} className="inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 text-[12.5px] font-semibold text-white dark:bg-primary dark:text-primary-fg"><span className="truncate">{tr("dkViewDetails")}</span><ChevronRight className="h-4 w-4 shrink-0" /></button>
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-2 border-t border-[#edf2f0] pt-2.5 dark:border-border">
            <div className="flex min-w-0 flex-1 items-center">
              {g === "past" && a.canReview ? (
                <button type="button" onClick={() => onRate(a)} className="inline-flex h-9 min-w-0 items-center gap-1.5 rounded-full bg-[#fff1d6] px-3 text-[12.5px] font-semibold text-[#9a6206] dark:bg-warning/15 dark:text-warning-fg"><Star className="h-3.5 w-3.5 shrink-0 fill-current" /><span className="truncate">{tr("crRateVisit")}</span></button>
              ) : g !== "upcoming" ? (
                <span className={cn("inline-flex min-w-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", st.cls)}><st.icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} /><span className="min-w-0">{tr(st.key)}</span></span>
              ) : null}
            </div>
            <button type="button" onClick={() => onRemove(a)} aria-label={tr("delete")} title={tr("delete")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fdecec] text-[#c62828] dark:bg-danger-light dark:text-danger-fg"><Trash2 className="h-4 w-4" /></button>
            <button type="button" onClick={() => onOpen(a)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#156b55] px-3.5 text-[12.5px] font-semibold text-white dark:bg-primary dark:text-primary-fg">{tr("dkViewDetails")}<ChevronRight className="h-4 w-4" /></button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      {/* Hero: the design's own art (dog and cat whole) under the floating header, title and line set live. */}
      <PhoneArtHero
        art={heroArt}
        height={38.03}
        clear={44}
        stroke={false}
        icon={null}
        title={tr("phApptTitle")}
        subtitle={tr("naSub")}
        titleClass="whitespace-nowrap text-[min(5.3vw,22px)]/[1.15]"
        subtitleClass="!text-[12px]/[1.35]"
      />

      {/* One white bar with three parts, the chosen one solid green (as drawn); each jumps to its section. */}
      <div role="tablist" aria-label={tr("phApptTitle")} className="-mt-1 flex rounded-full bg-surface p-1 shadow-[0_4px_16px_rgba(14,59,67,0.08)] dark:border dark:border-border">
        {GROUPS.map((g, i) => {
          const Icon = TAB_ICON[g];
          const on = tab === g;
          return (
            <button key={g} type="button" role="tab" aria-selected={on} onClick={() => jump(g)}
              className={cn("relative flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-1 text-[min(3.2vw,13px)] font-semibold leading-tight transition-colors",
                on ? "bg-[#156b55] text-white shadow-[0_3px_10px_rgba(21,107,85,0.3)] dark:bg-primary dark:text-primary-fg" : "text-[#13304a] dark:text-accent",
                !on && i > 0 && tab !== GROUPS[i - 1] && "before:absolute before:left-0 before:top-1/2 before:h-5 before:w-px before:-translate-y-1/2 before:bg-[#dbe5e2] dark:before:bg-border")}>
              <Icon className={cn("h-4 w-4 shrink-0", en ? "max-[399px]:hidden" : "hidden")} />
              <span className={cn("min-w-0", en ? "whitespace-nowrap" : "text-center [overflow-wrap:anywhere]")}>{tr(`oaF_${g}`)}&nbsp;<span className={cn("font-medium", on ? "text-white/85" : SUB)}>({list(g).length})</span></span>
            </button>
          );
        })}
      </div>

      {GROUPS.filter((g) => g === tab).map((g) => {
        const items = list(g);
        const shown = open[g] ? items : items.slice(0, 3);
        return (
          <section key={g} role="tabpanel" className="space-y-2.5">
            {items.length === 0 ? (
              <p className={cn("rounded-[18px] bg-surface px-4 py-3.5 text-[12.5px] shadow-[0_3px_14px_rgba(14,59,67,0.06)]", SUB)}>{tr(`naNoneIn_${g}`)}</p>
            ) : (
              <ul className="space-y-3">{shown.map((a) => card(a, g))}</ul>
            )}
            {items.length > 3 ? (
              <button type="button" onClick={() => setOpen((o) => ({ ...o, [g]: !o[g] }))} className="ml-auto flex items-center gap-1 py-1.5 pr-1 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">
                {open[g] ? tr("showLess") : `${tr("viewAll")} (${items.length})`}<ChevronRight className={cn("h-4 w-4 transition-transform", open[g] && "-rotate-90")} />
              </button>
            ) : null}
          </section>
        );
      })}

      <div className="flex items-center gap-3 rounded-[22px] bg-[#eef8f3] px-3.5 py-3 dark:bg-surface-secondary">
        <SolidPaw aria-hidden="true" className="h-8 w-8 shrink-0 text-[#156b55] dark:text-primary" />
        <div className="min-w-0 flex-1">
          <p className={cn("text-[min(3.6vw,14.5px)] font-bold", NAVY)}>{tr("kkNeedNewAppt")}</p>
          <p className={cn("text-[12px]/[1.35]", SUB)}>{tr("kkNeedNewApptSub")}</p>
        </div>
        <button type="button" onClick={onFindVet} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#156b55] bg-surface px-3.5 text-[12.5px] font-semibold text-[#156b55] dark:border-primary dark:text-primary">{tr("kkBookVisit")}<ArrowRight className="h-4 w-4" /></button>
      </div>
      {dialogs}
    </div>
  );
}
