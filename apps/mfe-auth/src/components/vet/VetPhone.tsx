import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Activity, AlertTriangle, ArrowRight, Calendar, CalendarCheck, CalendarDays, Cat, Check, ChevronRight, CircleCheck,
  CircleX, ClipboardCheck, Dog, FilePlus2, FileText, HeartPulse, History, Mail, Mars, PawPrint, PhoneCall,
  Send, Weight, ClipboardList, Folder, Bell, Stethoscope, Syringe, User, Venus, type LucideIcon,
} from "lucide-react";
import { PetAvatar } from "../PetAvatar";
import { HeroCard } from "../ui/phone-art-hero";
import { SolidPaw } from "../ui/solid-paw";
import { Skeleton } from "../ui/page";
import { cn } from "../../lib/utils";

/**
 * Vet phone screens from the Dec 1 designs ("SathSuwā Vet Appointment Dashboard.png", "SathSuwā Veterinary Patients
 * Dashboard.png", "Snowy’s Pet Health Profile.png", "Friendly Vet Chat Interface (1).png", "SathSuwā Pet Follow-Up
 * Dashboard.png"). The artwork is each design's own, cut by scratchpad `cut_vet5.py` with its words removed; the
 * words, numbers and photos are set live from real data. Things the designs draw but the app does not have (vets
 * adding pets or booking visits, an online state, read ticks, attachments, a "Healthy" claim) are left out or
 * replaced with the real action named in the comments below.
 */

type Tr = (key: string) => string;
const fill = (text: string, vars: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

const NAVY = "text-[#13304a] dark:text-accent";
const SUB = "text-[#3a5468] dark:text-accent-subtle";
const CARD = "rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border";

function SexMark({ sex, tr, className }: { sex?: string; tr: Tr; className?: string }) {
  if (sex === "female") return <Venus aria-label={tr("female")} className={cn("shrink-0 text-[#e0457b]", className)} strokeWidth={2.4} />;
  if (sex === "male") return <Mars aria-label={tr("male")} className={cn("shrink-0 text-[#2f80c8]", className)} strokeWidth={2.4} />;
  return null;
}

/* ───────────────────────── Appointments ───────────────────────── */

export type VetApptTab = "requests" | "upcoming" | "past" | "cancelled";

export interface VetApptCard {
  id: string;
  petName: string;
  species: string;
  breed?: string;
  photoUrl?: string;
  ownerName?: string;
  datetime: string | null;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  cancelReason?: string;
}

export function VetApptsPhone({ tr, locale, focus, onFocus, lists, loading, emptyArt, emptyTitle, emptySub,
  onAccept, onDecline, onOpen, onComplete, renderMenu }: {
  tr: Tr;
  locale: string;
  /** The chosen tab: only that kind of booking is listed. */
  focus: VetApptTab;
  onFocus: (tab: VetApptTab) => void;
  lists: Record<VetApptTab, VetApptCard[]>;
  loading: boolean;
  emptyArt: string;
  emptyTitle: (tab: VetApptTab) => string;
  emptySub: (tab: VetApptTab) => string;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  /** View Details / View Report: the pet's record (undefined when the pet is not shared with this vet). */
  onOpen: (id: string) => (() => void) | undefined;
  onComplete: (id: string) => void;
  /** The ⋮ menu for actions the design has no button for (call, complete, cancel, delete). */
  renderMenu: (id: string, tab: VetApptTab) => ReactNode;
}) {
  const en = tr("d1Accept") === "Accept";
  const [showAll, setShowAll] = useState(false);
  const TABS: Array<{ key: VetApptTab; icon: LucideIcon }> = [
    { key: "requests", icon: Mail },
    { key: "upcoming", icon: CalendarCheck },
    { key: "past", icon: CircleCheck },
    { key: "cancelled", icon: CircleX },
  ];
  const label: Record<VetApptTab, string> = { requests: tr("tabRequests"), upcoming: tr("tabUpcoming"), past: tr("tabPast"), cancelled: tr("tabCancelled") };
  // Date and time on their own lines ("Mon, 25 Nov 2026" / "10:00 AM"), so neither is cut off.
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : tr("timeNotSet"));
  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true }) : null);
  const when = (iso: string | null) => (time(iso) ? `${day(iso)} · ${time(iso)}` : day(iso));
  const species = (s: string) => tr(s.toLowerCase() === "cat" ? "cat" : "dog");
  const photo = (a: VetApptCard) => (
    <span className="shrink-0 rounded-full bg-[#d8f1e6] p-[3px] dark:bg-primary/20">
      <PetAvatar name={a.petName} species={a.species} photoUrl={a.photoUrl} size="lg" className="h-[58px] w-[58px] rounded-full ring-2 ring-white dark:ring-surface" />
    </span>
  );
  function line(Icon: LucideIcon, text: string, fillIcon = false, wrap = false) {
    return (
    <span className={cn("mt-[3px] flex min-w-0 items-center gap-1.5 text-[12px]", SUB)}>
      <Icon className={cn("h-[14px] w-[14px] shrink-0 text-[#13304a] dark:text-accent-subtle", fillIcon && "fill-current")} strokeWidth={fillIcon ? 1 : 1.9} />
      <span className={wrap ? "line-clamp-2 leading-snug" : "truncate"}>{text}</span>
    </span>
    );
  }
  const pill = (text: string, cls: string, Icon?: LucideIcon, dot?: string) => (
    <span className={cn("inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2 py-[3px] text-[11px] font-semibold", cls)}>
      {dot ? <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", dot)} /> : Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
      <span className="truncate">{text}</span>
    </span>
  );

  const requestCard = (a: VetApptCard) => (
    <li key={a.id} className={cn(CARD, "p-3")}>
      <div className="flex items-center gap-3">
        {photo(a)}
        <div className="min-w-0 flex-1">
          {/* The owner's name in full (no "New request" pill beside it — the Requests tab already says so). */}
          <p className={cn("min-w-0 break-words pt-px text-[15px]/[1.25] font-bold", NAVY)}>{a.ownerName || a.petName}</p>
          {line(PawPrint, a.ownerName ? `${species(a.species)} · ${a.petName}` : [species(a.species), a.breed].filter(Boolean).join(" · "), true)}
          {line(Calendar, when(a.datetime), false, true)}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#edf3f0] pt-3 dark:border-border">
        <button type="button" onClick={() => onDecline(a.id)} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-[#b9e1d0] bg-[#f3fbf7] px-2 py-1 text-[12.5px]/[1.2] font-semibold text-[#156b55] dark:border-border dark:bg-surface-secondary dark:text-primary">
          <CircleX className="h-4 w-4 shrink-0" /><span className="min-w-0">{tr("d1Decline")}</span>
        </button>
        <button type="button" onClick={() => onAccept(a.id)} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 py-1 text-[12.5px]/[1.2] font-semibold text-white shadow-[0_4px_10px_rgba(21,107,85,0.25)] dark:bg-primary">
          <Check className="h-4 w-4 shrink-0" /><span className="min-w-0">{tr("d1Accept")}</span>
        </button>
      </div>
    </li>
  );

  const visitCard = (a: VetApptCard, tab: VetApptTab) => {
    const open = onOpen(a.id);
    const passedConfirmed = tab === "past" && a.status === "confirmed";
    const status = tab === "upcoming" ? pill(tr("d1StUpcoming"), "bg-[#dff4ea] text-[#156b55] dark:bg-success/15 dark:text-success-fg", undefined, "bg-[#156b55]")
      : tab === "cancelled" ? pill(tr("d1StCancelled"), "bg-[#fde4e4] text-[#c62828] dark:bg-danger-light dark:text-danger-fg", CircleX)
        : a.status === "completed" ? pill(tr("d1StCompleted"), "bg-[#e3edfc] text-[#1d4f9c] dark:bg-info/15 dark:text-info-fg", CircleCheck)
          : passedConfirmed ? pill(tr("d1StToComplete"), "bg-[#fdf0d8] text-[#a65c06] dark:bg-warning/15 dark:text-warning-fg", undefined, "bg-[#f59e0b]")
            : pill(tr("d1StExpired"), "bg-[#eef1f5] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle");
    const menu = renderMenu(a.id, tab);
    return (
      <li key={a.id} className={cn(CARD, "relative")}>
        {/* Card = photo | name + status, species, date and time | ›. Tapping opens the pet's record. */}
        <button type="button" disabled={!open} onClick={open} className="flex w-full items-center gap-3 p-3 pr-2 text-left disabled:cursor-default">
          {photo(a)}
          <span className="min-w-0 flex-1">
            <span className={cn("flex min-w-0 items-center gap-2", menu && "pr-6", !en && "flex-wrap gap-y-1")}>
              <span className={cn("min-w-0 truncate text-[15px] font-bold", NAVY)}>{a.petName}</span>
              <span className="shrink-0">{status}</span>
            </span>
            {line(PawPrint, [species(a.species), a.breed].filter(Boolean).join(" · "), true)}
            {line(Calendar, when(a.datetime), false, true)}
            {tab === "cancelled" && a.cancelReason ? <span className="mt-1 line-clamp-2 block text-[12px] text-[#c62828] dark:text-danger-fg">{tr("vvReason").replace("{r}", a.cancelReason)}</span> : null}
          </span>
          {open ? <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" /> : null}
        </button>
        {menu ? <span className="absolute right-1 top-1.5 [&_button]:h-8 [&_button]:w-8 [&_button]:border-0 [&_button]:bg-transparent [&_button]:shadow-none">{menu}</span> : null}
        {passedConfirmed ? (
          <div className="flex justify-end border-t border-[#edf3f0] px-3 py-2 dark:border-border">
            <button type="button" onClick={() => onComplete(a.id)} className="inline-flex h-8 items-center gap-1 rounded-full bg-[#156b55] px-3 text-[12px] font-semibold text-white dark:bg-primary"><Check className="h-4 w-4" />{tr("d1Complete")}</button>
          </div>
        ) : null}
      </li>
    );
  };

  const section = (key: VetApptTab) => {
    const all = lists[key];
    const rows = showAll ? all : all.slice(0, 4);
    const SecIcon = TABS.find((t) => t.key === key)!.icon;
    return (
      <section key={key}>
        <div className="flex items-center gap-2.5 px-0.5">
          <SecIcon className="h-[22px] w-[22px] shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} />
          <h3 className={cn("min-w-0 font-bold", NAVY, en ? "truncate text-[16px]" : "text-[13.5px]/[1.3]")}>{tr(`d1Sec_${key}`)}</h3>
          {key === "requests" && all.length > 0 ? <span className="flex h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#e5383b] px-1 text-[11px] font-bold text-white">{all.length}</span> : null}
          {all.length > 4 ? (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="ml-auto inline-flex min-h-10 shrink-0 items-center gap-1 text-[13px] font-semibold text-[#156b55] dark:text-primary">
              {showAll ? tr("showFewer") : tr("d1ViewAll")}<ArrowRight className={cn("h-4 w-4 transition-transform", showAll && "-rotate-90")} />
            </button>
          ) : null}
        </div>
        {all.length === 0 ? (
          loading ? (
            <div className="mt-2"><Skeleton className="h-[96px] rounded-[22px]" /></div>
          ) : (
            <div className={cn(CARD, "mt-2 flex flex-col items-center px-4 py-5 text-center")}>
              <img src={emptyArt} alt="" aria-hidden="true" className="h-[92px] w-auto select-none dark:opacity-80" />
              <p className={cn("mt-2 text-[14.5px] font-semibold", NAVY)}>{emptyTitle(key)}</p>
              <p className={cn("mt-0.5 text-[12.5px]/[1.4]", SUB)}>{emptySub(key)}</p>
            </div>
          )
        ) : (
          <ul className="mt-2 space-y-2.5">{rows.map((a) => (key === "requests" ? requestCard(a) : visitCard(a, key)))}</ul>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4 animate-in">
      <HeroCard
        title={tr("d1BookingsTitle")}
        subtitle={tr("j1BookingsSub")}
      />

      {/* Four separate tab cards with red counts on Requests and Upcoming (as drawn); each lists only its own kind. */}
      <div role="tablist" aria-label={tr("appointments")} className="grid grid-cols-4 gap-1.5">
        {TABS.map(({ key, icon: Icon }) => {
          const on = focus === key;
          const count = lists[key].length;
          return (
            <button key={key} type="button" role="tab" aria-selected={on} onClick={() => { onFocus(key); setShowAll(false); }}
              className={cn("flex min-h-[50px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[16px] px-0.5 py-1.5 text-center transition-colors",
                on ? "bg-[#156b55] text-white shadow-[0_4px_12px_rgba(21,107,85,0.25)] dark:bg-primary" : cn("bg-surface shadow-[0_3px_12px_rgba(14,59,67,0.07)] dark:border dark:border-border", NAVY))}>
              <span className="relative">
                <Icon className={cn("h-[18px] w-[18px]", !on && "text-[#156b55] dark:text-primary")} strokeWidth={1.9} />
                {count > 0
                  ? <span className={cn("absolute -right-3.5 -top-1.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[10.5px] font-bold tabular-nums ring-2",
                      key === "requests" || key === "upcoming" ? "bg-[#e5383b] text-white ring-white dark:ring-surface" : on ? "bg-white text-[#156b55] ring-[#156b55]" : "bg-[#dff1e8] text-[#156b55] ring-white dark:bg-primary/20 dark:text-primary dark:ring-surface")}>{count}</span>
                  : null}
              </span>
              <span className={cn("w-full font-semibold", en ? "truncate text-[11.5px]" : "line-clamp-2 text-[10.5px]/[1.25] [overflow-wrap:anywhere]")}>{label[key]}</span>
            </button>
          );
        })}
      </div>

      {section(focus)}
    </div>
  );
}

/* ───────────────────────── My Patients ───────────────────────── */

export type VetPatientStat = "all" | "upcoming" | "attention" | "new-records";

export interface VetPatientCard {
  id: string;
  name: string;
  species: string;
  sex?: string;
  photoUrl?: string;
  facts: string;
  owner?: string;
  status: "attention" | "vaccine" | "diagnosis" | "care";
  dateLabel?: string;
}

export function VetPatientsPhone({ tr, query, onQuery, filterMenu, rows, loading, emptyTitle, emptySub, onOpen, renderMenu }: {
  tr: Tr;
  stats: Record<VetPatientStat, number>;
  stat: VetPatientStat;
  onStat: (stat: VetPatientStat) => void;
  query: string;
  onQuery: (q: string) => void;
  filterMenu: ReactNode;
  rows: VetPatientCard[];
  loading: boolean;
  emptyTitle: string;
  emptySub?: string;
  onOpen: (id: string) => void;
  renderMenu: (id: string) => ReactNode;
}) {
  const CHIP: Record<VetPatientCard["status"], { text: string; icon: LucideIcon; cls: string }> = {
    care: { text: tr("d1UnderCare"), icon: Stethoscope, cls: "bg-[#e2f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary" },
    vaccine: { text: tr("d1VaccDue"), icon: Syringe, cls: "bg-[#e6eefc] text-[#2a55b8] dark:bg-info/15 dark:text-info-fg" },
    attention: { text: tr("d1NeedsAttention"), icon: AlertTriangle, cls: "bg-[#fde8e8] text-[#c62828] dark:bg-danger/15 dark:text-danger-fg" },
    diagnosis: { text: tr("d1NeedsDiagnosis"), icon: ClipboardCheck, cls: "bg-[#efe8fd] text-[#6b3fd1] dark:bg-primary/15 dark:text-primary" },
  };
  return (
    <div className="space-y-3 animate-in">
      <HeroCard title={tr("d1MyPatients")} subtitle={tr("d1MyPatientsSub")} />

      <div className="flex items-center gap-2">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-surface px-4 shadow-[0_4px_14px_rgba(14,59,67,0.07)] dark:border dark:border-border">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-subtle" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={tr("d1SearchPet")} aria-label={tr("d1SearchPet")} className="min-w-0 flex-1 bg-transparent text-[14px] text-accent outline-none placeholder:text-[#6b7a8a]" />
        </label>
        {filterMenu}
      </div>

      {rows.length === 0 ? (
        loading
          ? <div className="space-y-2.5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[124px] rounded-[22px]" />)}</div>
          : <div className={cn(CARD, "px-4 py-6 text-center")}><PawPrint className="mx-auto h-8 w-8 text-[#156b55] dark:text-primary" /><p className={cn("mt-2 text-[14.5px] font-semibold", NAVY)}>{emptyTitle}</p>{emptySub ? <p className={cn("mt-0.5 text-[12.5px]", SUB)}>{emptySub}</p> : null}</div>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((p) => {
            const chip = CHIP[p.status];
            return (
              <li key={p.id} className={cn(CARD, "relative")}>
                <button type="button" onClick={() => onOpen(p.id)} className="flex w-full items-center gap-3 p-2.5 pr-8 text-left">
                  <span className="relative h-[72px] w-[72px] shrink-0">
                    <PetAvatar name={p.name} species={p.species} photoUrl={p.photoUrl} size="lg" className="h-full w-full rounded-[18px]" />
                    <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 h-[18px] w-[18px] rounded-full border-[3px] border-white bg-[#156b55] dark:border-surface" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={cn("truncate text-[15.5px] font-bold", NAVY)}>{p.name}</span>
                      <SexMark sex={p.sex} tr={tr} className="h-4 w-4" />
                    </span>
                    <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px]", SUB)}>
                      {p.species.toLowerCase() === "cat" ? <Cat className="h-3.5 w-3.5 shrink-0" /> : <Dog className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">{p.facts}</span>
                    </span>
                    {p.owner ? <span className={cn("mt-0.5 flex min-w-0 items-start gap-1.5 text-[12.5px]/[1.35]", SUB)}><User className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{p.owner}</span></span> : null}
                    {/* The two chips wrap onto a second line when they don't fit — the next-visit date is never cut off. */}
                    <span className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1">
                      <span className={cn("inline-flex max-w-full items-center gap-[3px] rounded-full px-1.5 py-[3px] text-[11px] font-medium", chip.cls)}><chip.icon className="h-3 w-3 shrink-0 max-[379px]:hidden" /><span className="leading-tight">{chip.text}</span></span>
                      {p.dateLabel ? <span className="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-[#e2f5ec] px-1.5 py-[3px] text-[11px] font-medium text-[#13304a] dark:bg-primary/15 dark:text-accent"><Calendar className="h-3 w-3 shrink-0 text-[#156b55] dark:text-primary" /><span>{p.dateLabel}</span></span> : null}
                    </span>
                  </span>
                </button>
                <ChevronRight aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#13304a] dark:text-accent-faint" />
                <span className="absolute right-1 top-1.5 [&_button]:h-8 [&_button]:w-8 [&_button]:border-0 [&_button]:bg-transparent [&_button]:shadow-none">{renderMenu(p.id)}</span>
              </li>
            );
          })}
        </ul>
      )}

      {/* The design's "Need to add a new patient? + Add Pet": vets don't add pets (owners do), so the card says where patients come from. */}
      <div className="flex items-center gap-3 rounded-[20px] bg-gradient-to-r from-[#e6f7ef] to-[#d9f2e6] px-4 py-3.5 dark:from-surface-secondary dark:to-surface-secondary">
        <SolidPaw className="h-9 w-9 shrink-0 text-[#156b55] dark:text-primary" />
        <div className="min-w-0">
          <p className={cn("text-[14px] font-bold", NAVY)}>{tr("d1FindPatientTitle")}</p>
          <p className={cn("text-[12px]/[1.35]", SUB)}>{tr("d1FindPatientSub")}</p>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Patient profile ───────────────────────── */

export type VetPatientTab = "overview" | "history" | "records" | "reminders";

export interface VetHistoryItem {
  key: string;
  date: string;
  title: string;
  sub?: string;
  kind: "visit" | "vaccine" | "check";
  pill: { text: string; tone: "green" | "blue" | "amber" | "red" | "grey" };
}

export interface VetReminder {
  key: string;
  text: string;
  sub?: string;
  kind: "vaccine" | "visit";
  overdue?: boolean;
}

const PILL_TONE: Record<VetHistoryItem["pill"]["tone"], string> = {
  green: "bg-[#ddf4ea] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
  blue: "bg-[#e1edfb] text-[#1d5fb0] dark:bg-info/15 dark:text-info-fg",
  amber: "bg-[#fde9d4] text-[#c2580c] dark:bg-warning/15 dark:text-warning-fg",
  red: "bg-[#fde4e4] text-[#c62828] dark:bg-danger-light dark:text-danger-fg",
  grey: "bg-[#eef1f5] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle",
};

export function VetPatientPhone({ tr, pet, owner, risk, tab, onTab, summary, history, reminders, visits, vaccinations, onReport, onAddRecord, onContact }: {
  tr: Tr;
  pet: { name: string; species: string; sex?: string; photoUrl?: string; facts: string; breed?: string; age?: string; sexText?: string; weight?: string; condition?: string; lastCheck?: string };
  owner?: string;
  risk: { text: string; tone: "green" | "amber" | "red" | "grey" };
  tab: VetPatientTab;
  onTab: (tab: VetPatientTab) => void;
  summary: { vaccine: { text: string; tone: "green" | "amber" | "red" | "grey" }; nextVisit: string; weight: string; lastCheckup: string };
  history: VetHistoryItem[];
  reminders: VetReminder[];
  visits: Array<{ key: string; date: string; place: string; pill: VetHistoryItem["pill"] }>;
  vaccinations: Array<{ key: string; name: string; given: string; due: string }>;
  onReport?: () => void;
  onAddRecord?: () => void;
  onContact?: () => void;
}) {
  const en = tr("d1Accept") === "Accept";
  const TABS: Array<{ key: VetPatientTab; icon: LucideIcon; label: string }> = [
    { key: "overview", icon: Activity, label: tr("d1TabOverview") },
    { key: "history", icon: ClipboardList, label: tr("d1TabHistory") },
    { key: "records", icon: Folder, label: tr("d1TabRecords") },
    { key: "reminders", icon: Bell, label: tr("d1TabReminders") },
  ];
  const head = (Icon: LucideIcon, title: string, action?: ReactNode) => (
    <div className="flex items-center gap-2.5">
      <Icon className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={2} />
      <h3 className={cn("min-w-0 flex-1 font-bold", NAVY, en ? "truncate text-[15px]" : "text-[13.5px]/[1.3]")}>{title}</h3>
      {action}
    </div>
  );
  const viewLink = (onClick: () => void, text = tr("d1ViewAll"), boxed = false) => (
    <button type="button" onClick={onClick} className={cn("inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#156b55] dark:text-primary", boxed ? "h-8 rounded-full bg-[#e6f6ee] px-2.5 dark:bg-primary/15" : "min-h-9")}>
      {text}<ArrowRight className="h-3.5 w-3.5" />
    </button>
  );
  const KIND: Record<VetHistoryItem["kind"], { icon: LucideIcon; disc: string }> = {
    visit: { icon: Check, disc: "bg-[#22a06b] text-white ring-[#d6f1e4]" },
    vaccine: { icon: Syringe, disc: "bg-[#e3eefc] text-[#2563b8] ring-[#eef4fd]" },
    check: { icon: HeartPulse, disc: "bg-[#fde9d8] text-[#e8590c] ring-[#fef3ea]" },
  };
  const timeline = (items: VetHistoryItem[]) => items.length === 0
    ? <p className={cn("mt-3 rounded-2xl bg-[#f4faf7] px-3 py-3 text-center text-[13px] dark:bg-surface-secondary", SUB)}>{tr("d1NoHistory")}</p>
    : (
      <ol className="mt-3">
        {items.map((h, i) => {
          const k = KIND[h.kind];
          return (
            <li key={h.key} className="relative flex gap-2.5 pb-3 last:pb-0">
              {i < items.length - 1 ? <span aria-hidden="true" className="absolute bottom-0 left-[15px] top-8 w-[2px] bg-[#cfe9de] dark:bg-border" /> : null}
              <span className={cn("relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-[3px]", k.disc)}><k.icon className="h-4 w-4" strokeWidth={2.4} /></span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className={cn("text-[12.5px] font-semibold leading-snug", NAVY)}>{h.date} • {h.title}</p>
                {h.sub ? <p className={cn("truncate text-[11.5px]", SUB)}>{h.sub}</p> : null}
              </div>
              <span className={cn("h-fit shrink-0 rounded-full px-2 py-[3px] text-[11px] font-semibold", PILL_TONE[h.pill.tone])}>{h.pill.text}</span>
            </li>
          );
        })}
      </ol>
    );
  const actions: Array<{ icon: LucideIcon; label: string; onClick?: () => void }> = [
    { icon: FileText, label: tr("d1HealthReport"), onClick: onReport },
    { icon: FilePlus2, label: tr("d1AddRecord"), onClick: onAddRecord },
    { icon: PhoneCall, label: tr("d1ContactOwner"), onClick: onContact },
  ];
  const first = reminders[0];
  const TONE_ROW: Record<"green" | "amber" | "red" | "grey" | "blue", { tint: string; ink: string }> = {
    green: { tint: "bg-[#e8f6ef]", ink: "text-[#156b55] dark:text-primary" },
    amber: { tint: "bg-[#fdf1df]", ink: "text-[#b45309] dark:text-warning-fg" },
    red: { tint: "bg-[#fdeaea]", ink: "text-[#c62828] dark:text-danger-fg" },
    grey: { tint: "bg-[#f1f5f4]", ink: "text-[#3a5468] dark:text-accent-subtle" },
    blue: { tint: "bg-[#eaf2fc]", ink: "text-[#2563b8] dark:text-info-fg" },
  };
  const statusRows: Array<{ key: string; icon: LucideIcon; title: string; note?: string; value: string; tint: string; ink: string }> = [
    { key: "check", icon: HeartPulse, title: tr("riskLevel"), note: pet.lastCheck ? [pet.condition, tr("mpLastCheck").replace("{date}", pet.lastCheck)].filter(Boolean).join(" · ") : undefined, value: risk.text, ...TONE_ROW[risk.tone] },
    { key: "vacc", icon: Syringe, title: tr("d1Vaccinations"), note: first?.kind === "vaccine" ? first.text : undefined, value: summary.vaccine.text, ...TONE_ROW[summary.vaccine.tone] },
    { key: "visit", icon: CalendarDays, title: tr("d1NextVisit"), value: summary.nextVisit, ...TONE_ROW.blue },
  ];
  const about: Array<[string, string]> = [
    [tr("breed"), pet.breed || "-"],
    [tr("age"), pet.age || "-"],
    [tr("gender"), pet.sexText || "-"],
    [tr("d1Weight"), summary.weight],
    ...(owner ? [[tr("owner"), owner] as [string, string]] : []),
  ];
  return (
    <div className="space-y-3.5 animate-in">
      {/* Header, as on the owner's pet profile: a mint panel under the floating header holding one white card —
          rounded photo | name + sex, then the pet's facts and owner as icon rows. */}
      <div className="-mx-4 -mt-20 bg-gradient-to-b from-[#e3f5ec] to-[#f2faf6] px-4 pb-3 pt-[76px] dark:from-surface-secondary dark:to-surface-secondary">
        <div className="relative flex items-center gap-3.5 overflow-hidden rounded-[24px] bg-surface p-3 shadow-[0_8px_24px_rgba(14,59,67,0.08)] dark:border dark:border-border">
          <SolidPaw aria-hidden="true" className="pointer-events-none absolute -right-2 -top-2 h-16 w-16 rotate-12 text-[#eaf6f0] dark:text-border" />
          <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="lg" className="h-[min(26vw,104px)] w-[min(26vw,104px)] shrink-0 rounded-[22px]" />
          <div className="relative min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-1.5">
              <span className={cn("min-w-0 break-words font-extrabold tracking-tight", NAVY, en ? "text-[min(5.6vw,22px)]/[1.15]" : "text-[17px]/[1.25]")}>{pet.name}</span>
              <SexMark sex={pet.sex} tr={tr} className="h-5 w-5" />
            </p>
            <p className={cn("mt-1 flex min-w-0 items-start gap-1.5 text-[12.5px]/[1.35]", SUB)}>
              {pet.species.toLowerCase() === "cat" ? <Cat className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /> : <Dog className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />}
              <span className="min-w-0 break-words">{pet.breed || pet.facts}</span>
            </p>
            {pet.age || pet.weight ? (
              <p className={cn("mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px]", SUB)}>
                {pet.age ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><CalendarDays className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{pet.age}</span> : null}
                {pet.weight ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Weight className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{pet.weight}</span> : null}
              </p>
            ) : null}
            {owner ? <p className={cn("mt-0.5 flex min-w-0 items-start gap-1.5 text-[12.5px]/[1.35]", SUB)}><User className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0 break-words">{owner}</span></p> : null}
          </div>
        </div>
      </div>

      {/* Tabs as on the owner's profile: one white bar, icon over label, the chosen one solid green. */}
      <div role="tablist" className="grid grid-cols-4 gap-1 rounded-[22px] bg-surface p-1.5 shadow-[0_4px_14px_rgba(14,59,67,0.07)] dark:border dark:border-border">
        {TABS.map(({ key, icon: Icon, label }) => {
          const on = tab === key;
          return (
            <button key={key} type="button" role="tab" aria-selected={on} onClick={() => onTab(key)}
              className={cn("flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-[3px] rounded-[16px] px-0.5 py-1 text-center",
                on ? "bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.28)] dark:bg-primary" : NAVY)}>
              <Icon className={cn("h-[18px] w-[18px]", !on && "text-[#13304a] dark:text-accent")} strokeWidth={1.9} />
              <span className={cn("w-full leading-tight", en ? "text-[11px] font-medium" : "line-clamp-2 text-[10.5px]")}>{label}</span>
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <>
          {/* Health status, as on the owner's profile: one tinted row per fact (icon, title + note, value). */}
          <section className={cn(CARD, "p-3")}>
            {head(HeartPulse, tr("healthStatus"), viewLink(() => onTab("records"), tr("d1ViewDetails"), true))}
            <ul className="mt-2.5 space-y-2">
              {statusRows.map((r) => (
                <li key={r.key} className={cn("flex items-center gap-3 rounded-[16px] px-3 py-2.5 dark:bg-surface-secondary", r.tint)}>
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white dark:bg-surface", r.ink)}><r.icon className="h-5 w-5" strokeWidth={2} /></span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-[13.5px] font-bold leading-tight", NAVY)}>{r.title}</span>
                    {r.note ? <span className={cn("mt-0.5 block break-words text-[11.5px]/[1.35]", SUB)}>{r.note}</span> : null}
                  </span>
                  <span className={cn("max-w-[45%] shrink-0 rounded-full bg-white px-2.5 py-1 text-center text-[11.5px] font-semibold leading-tight dark:bg-surface", r.ink)}>{r.value}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className={cn(CARD, "p-3")}>
            {head(History, tr("d1TabHistory"), history.length > 0 ? viewLink(() => onTab("history")) : undefined)}
            {timeline(history.slice(0, 3))}
          </section>

          {first ? (
            <section className="flex items-center gap-2.5 rounded-[20px] bg-gradient-to-r from-[#e9f8f1] to-[#d8f2e6] p-3 shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:from-surface-secondary dark:to-surface-secondary">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white text-[#156b55] shadow-xs dark:bg-surface dark:text-primary"><CalendarCheck className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-[13.5px] font-bold", NAVY)}>{tr("d1UpReminder")}</p>
                <p className={cn("line-clamp-2 text-[12px] font-medium", first.overdue ? "text-[#c62828] dark:text-danger-fg" : SUB)}>{first.text}</p>
              </div>
              <button type="button" onClick={() => onTab("reminders")} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#156b55] px-2.5 text-[11.5px] font-semibold text-white dark:bg-primary">
                {tr("d1ViewDetails")}<ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>
          ) : null}

          {/* Quick actions, as on the owner's profile: icon disc + label rows, two to a row (the first across). */}
          <section className={cn(CARD, "p-3")}>
            {head(ClipboardCheck, tr("quickActions"))}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {actions.map((a, i) => (
                <button key={a.label} type="button" disabled={!a.onClick} onClick={a.onClick}
                  className={cn("flex min-h-[48px] items-center gap-2.5 rounded-[16px] border border-[#dcefe5] bg-[#f6fbf8] px-2.5 py-2 text-left disabled:opacity-50 dark:border-border dark:bg-surface-secondary", i === 0 && "col-span-2")}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><a.icon className="h-4 w-4" strokeWidth={1.9} /></span>
                  <span className={cn("min-w-0 text-[12.5px]/[1.25] font-semibold", NAVY)}>{a.label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* About the pet: the record's own facts as label | value rows. */}
          <section className={cn(CARD, "p-3")}>
            {head(PawPrint, tr("aboutPet").replace("{pet}", pet.name))}
            <dl className="mt-2 divide-y divide-[#eef3f1] dark:divide-border">
              {about.map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3 py-2 text-[12.5px]">
                  <dt className={SUB}>{k}</dt><dd className={cn("min-w-0 break-words text-right font-medium", NAVY)}>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}

      {tab === "history" && <section className={cn(CARD, "p-3")}>{head(History, tr("d1TabHistory"))}{timeline(history)}</section>}

      {tab === "records" && (
        <>
          <section className={cn(CARD, "p-3")}>
            {head(Stethoscope, tr("d1VisitsTitle"))}
            {visits.length === 0 ? <p className={cn("mt-3 text-[13px]", SUB)}>{tr("d1NoVisits")}</p> : (
              <ul className="mt-2.5 divide-y divide-[#eef3f1] dark:divide-border">
                {visits.map((v) => (
                  <li key={v.key} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0"><p className={cn("text-[13.5px] font-semibold", NAVY)}>{v.date}</p><p className={cn("truncate text-[12.5px]", SUB)}>{v.place}</p></div>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold", PILL_TONE[v.pill.tone])}>{v.pill.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={cn(CARD, "p-3")}>
            {head(Syringe, tr("d1VaccTitle"))}
            {vaccinations.length === 0 ? <p className={cn("mt-3 text-[13px]", SUB)}>{tr("d1NoVacc")}</p> : (
              <ul className="mt-2.5 divide-y divide-[#eef3f1] dark:divide-border">
                {vaccinations.map((v) => (
                  <li key={v.key} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0"><p className={cn("truncate text-[13.5px] font-semibold", NAVY)}>{v.name}</p><p className={cn("text-[12.5px]", SUB)}>{fill(tr("d1Given"), { date: v.given })}</p></div>
                    <span className="shrink-0 text-right text-[12px] font-semibold text-[#156b55] dark:text-primary">{fill(tr("d1NextDue"), { date: v.due })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {tab === "reminders" && (
        <section className={cn(CARD, "p-3")}>
          {head(CalendarCheck, tr("d1TabReminders"))}
          {reminders.length === 0 ? <p className={cn("mt-3 text-[13px]", SUB)}>{tr("d1NoReminders")}</p> : (
            <ul className="mt-2.5 space-y-2">
              {reminders.map((r) => (
                <li key={r.key} className="flex items-center gap-3 rounded-2xl bg-[#f4faf7] px-3 py-2.5 dark:bg-surface-secondary">
                  <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", r.overdue ? "bg-[#fde4e4] text-[#c62828]" : "bg-[#ddf4ea] text-[#156b55]")}>{r.kind === "vaccine" ? <Syringe className="h-[18px] w-[18px]" /> : <CalendarDays className="h-[18px] w-[18px]" />}</span>
                  <div className="min-w-0"><p className={cn("text-[13.5px] font-semibold", r.overdue ? "text-[#c62828] dark:text-danger-fg" : NAVY)}>{r.text}</p>{r.sub ? <p className={cn("truncate text-[12.5px]", SUB)}>{r.sub}</p> : null}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/* ───────────────────────── Conversation ───────────────────────── */

export interface VetThreadMessage { body: string; createdAt: string; mine: boolean }

export function VetThreadPhone({ tr, locale, threadRef, pet, owner, vetPhoto, vetName, messages, closed, closedNote, remaining, reply, onReply, onSend, sending,
  onViewPet, onClear }: {
  tr: Tr;
  locale: string;
  threadRef: React.Ref<HTMLDivElement>;
  pet: { name: string; species?: string; photoUrl?: string; facts: string };
  owner: string;
  vetPhoto?: string;
  vetName: string;
  messages: VetThreadMessage[];
  closed: boolean;
  closedNote: string;
  remaining: number;
  reply: string;
  onReply: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  onViewPet?: () => void;
  onSuggest: () => void;
  onRecord?: () => void;
  onClear: () => void;
}) {
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return createPortal(
    <div className="fixed inset-0 z-[19] isolate flex flex-col overflow-hidden bg-gradient-to-b from-[#eefaf5] via-[#e6f6ef] to-[#dff3ea] px-4 pb-[calc(env(safe-area-inset-bottom)+86px)] pt-[calc(env(safe-area-inset-top)+70px)] dark:from-surface dark:via-surface dark:to-surface-secondary lg:hidden">
      {/* The design's soft paws on the page. */}
      <SolidPaw aria-hidden="true" className="pointer-events-none absolute right-3 top-[150px] -z-10 h-12 w-12 rotate-12 text-[#bfe8d6] dark:text-border" />
      <SolidPaw aria-hidden="true" className="pointer-events-none absolute right-6 top-[300px] -z-10 h-9 w-9 -rotate-12 text-[#c9ecdc] dark:text-border" />
      <SolidPaw aria-hidden="true" className="pointer-events-none absolute left-2 top-2 -z-10 h-8 w-8 -rotate-12 text-[#d3efe2] dark:text-border" />

      <section className="flex shrink-0 items-center gap-3 rounded-[24px] bg-white/85 p-2.5 shadow-[0_6px_20px_rgba(14,59,67,0.07)] backdrop-blur dark:bg-surface">
        <span className="relative shrink-0 rounded-full bg-[#e3f5ec] p-[4px] dark:bg-primary/15">
          <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="lg" className="h-[54px] w-[54px] rounded-full" />
          <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#156b55] text-white dark:border-surface"><PawPrint className="h-3 w-3 fill-current" strokeWidth={1} /></span>
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn("line-clamp-2 text-[14px]/[1.25] font-bold", NAVY)}>{owner}</p>
          <p className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px]", SUB)}>
            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#2f80c8] text-white"><PawPrint className="h-2.5 w-2.5 fill-current" strokeWidth={1} /></span>
            <span className="truncate">{pet.facts}</span>
          </p>
        </div>
        {onViewPet ? (
          <>
            <span aria-hidden="true" className="h-10 w-px shrink-0 bg-[#dfe9e5] dark:bg-border" />
            <button type="button" onClick={onViewPet} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#e3f5ec] px-2.5 text-[12px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">
              {tr("d1ViewPet")}<ChevronRight className="h-4 w-4" />
            </button>
          </>
        ) : null}
      </section>

      <div ref={threadRef} className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-1 pr-0.5">
        {messages.map((m, i) => {
          const d = new Date(m.createdAt);
          const prev = i > 0 ? messages[i - 1] : undefined;
          const newDay = !prev || new Date(prev.createdAt).toDateString() !== d.toDateString();
          const dayLabel = d >= dayStart ? tr("today") : d >= new Date(dayStart.getTime() - 86_400_000) ? tr("yesterday") : d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
          return (
            <div key={i}>
              {newDay ? (
                <p className={cn("flex justify-center", i > 0 ? "my-3" : "mb-3")}>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d6efe3] px-3 py-[3px] text-[11.5px] font-semibold text-[#13304a] dark:bg-surface-secondary dark:text-accent-subtle"><CalendarDays className="h-3.5 w-3.5" />{dayLabel}</span>
                </p>
              ) : null}
              <div className={cn("mt-2 flex items-end gap-1.5", m.mine ? "justify-end" : "justify-start")}>
                {!m.mine ? <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#dbeafb] text-[11px] font-bold text-[#1d4f9c] ring-2 ring-white dark:bg-info/15 dark:ring-surface">{initials(owner)}</span> : null}
                <div className={cn("max-w-[72%] rounded-[16px] px-3 pb-1 pt-1.5 text-[13px] leading-[1.4] shadow-[0_2px_8px_rgba(14,59,67,0.07)]", m.mine ? "rounded-br-[5px] bg-[#156b55] text-white dark:bg-primary" : cn("rounded-bl-[5px] bg-white dark:bg-surface", NAVY))}>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                  <p className={cn("text-right text-[11px]", m.mine ? "text-white/75" : "text-[#6b7a8a] dark:text-accent-faint")}>
                    <span className="sr-only">{m.mine ? tr("threadYouLabel") : tr("threadOwnerLabel")} · </span>{d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true })}
                  </p>
                </div>
                {m.mine ? (
                  vetPhoto
                    ? <img src={vetPhoto} alt="" aria-hidden="true" className="h-7 w-7 shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-surface" />
                    : <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#d6efe3] text-[12px] font-bold text-[#156b55] ring-2 ring-white dark:ring-surface">{initials(vetName)}</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {closed ? (
        <p className={cn("mt-2.5 shrink-0 rounded-[20px] bg-white/85 px-4 py-3 text-center text-[13px] dark:bg-surface", SUB)}>{closedNote}</p>
      ) : (
        <form className="mt-2.5 flex shrink-0 items-end gap-2" onSubmit={(e) => { e.preventDefault(); onSend(); }}>
          <textarea
            rows={1}
            aria-label={tr("d1TypeMsg")}
            value={reply}
            onChange={(e) => onReply(e.target.value)}
            placeholder={tr("d1TypeMsg")}
            className="max-h-28 min-h-[44px] flex-1 resize-none rounded-[22px] border border-transparent bg-white px-4 py-2.5 text-[13.5px] text-accent shadow-[0_4px_14px_rgba(14,59,67,0.07)] outline-none placeholder:text-[#6b7a8a] focus:border-primary/40 focus:ring-2 focus:ring-primary/20 dark:bg-surface"
          />
          <button type="submit" disabled={!reply.trim() || sending} aria-label={tr("replyAction")} className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.3)] disabled:bg-[#b8c4c0] disabled:shadow-none dark:bg-primary">
            <Send className="h-5 w-5" />
          </button>
        </form>
      )}
      <div className="flex shrink-0 items-center justify-between gap-3 px-1 text-[11.5px]">
        {!closed ? <span className={SUB}>{fill(tr("d1MsgLeft"), { n: remaining })}</span> : <span />}
        <button type="button" onClick={onClear} className="min-h-9 font-semibold text-[#c62828] dark:text-danger-fg">{tr("d1ClearChat")}</button>
      </div>
    </div>,
    document.body,
  );
}

/* ───────────────────────── Follow-ups ───────────────────────── */

export type VetFollowUpTab = "all" | "vaccinations" | "checkups" | "other";

export interface VetFollowUpCard {
  id: string;
  name: string;
  species: string;
  sex?: string;
  photoUrl?: string;
  kind: "vaccine-overdue" | "vaccine-due" | "check" | "diagnosis";
  date?: string;
  detail: string;
  priority: "high" | "medium";
}

export function VetFollowUpsPhone({ tr, tab, onTab, counts, rows, loading, onOpen }: {
  tr: Tr;
  tab: VetFollowUpTab;
  onTab: (tab: VetFollowUpTab) => void;
  counts: Record<VetFollowUpTab, number>;
  rows: VetFollowUpCard[];
  loading: boolean;
  onOpen: (id: string) => (() => void) | undefined;
}) {
  const en = tr("d1Accept") === "Accept";
  const KIND: Record<VetFollowUpCard["kind"], { text: string; icon: LucideIcon; ink: string }> = {
    "vaccine-overdue": { text: tr("d1KindVaccOverdue"), icon: Syringe, ink: "text-[#c62828] dark:text-danger-fg" },
    "vaccine-due": { text: tr("d1KindVaccDue"), icon: Syringe, ink: "text-[#b45309] dark:text-warning-fg" },
    diagnosis: { text: tr("d1KindDiag"), icon: ClipboardCheck, ink: "text-[#6b3fd1] dark:text-primary" },
    check: { text: tr("d1KindCheck"), icon: Stethoscope, ink: "text-[#156b55] dark:text-primary" },
  };
  const TABS: Array<{ key: VetFollowUpTab; label: string }> = [
    { key: "all", label: tr("d1FilterAll") },
    { key: "vaccinations", label: tr("d1FuVacc") },
    { key: "checkups", label: tr("d1FuCheck") },
    { key: "other", label: tr("d1FuOther") },
  ];
  return (
    <div className="space-y-3.5 animate-in">
      <HeroCard title={tr("navFollowUps")} subtitle={tr("d1FuSub")} />

      {/* Pill chips with counts, the chosen one solid green; Sinhala / Tamil wrap rather than scroll. */}
      <div role="tablist" className={cn("flex gap-1.5", en ? "justify-between" : "flex-wrap")}>
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onTab(t.key)}
              className={cn("inline-flex h-9 min-w-0 shrink items-center justify-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium transition-colors",
                on ? "bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.25)] dark:bg-primary" : cn("bg-surface shadow-[0_3px_12px_rgba(14,59,67,0.07)] dark:border dark:border-border", NAVY))}>
              {t.label} ({counts[t.key]})
            </button>
          );
        })}
      </div>

      {rows.length === 0 ? (
        loading
          ? <div className="space-y-2.5">{[0, 1].map((i) => <Skeleton key={i} className="h-[120px] rounded-[22px]" />)}</div>
          : <div className={cn(CARD, "px-4 py-6 text-center")}><CalendarCheck className="mx-auto h-8 w-8 text-[#156b55] dark:text-primary" /><p className={cn("mt-2 text-[14.5px] font-semibold", NAVY)}>{tr("d1NoFollowUps")}</p></div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const k = KIND[r.kind];
            const open = onOpen(r.id);
            const high = r.priority === "high";
            return (
              <li key={r.id} className={cn(CARD, "overflow-hidden")}>
                {/* Card = photo | name, priority, what is due and when | ›. */}
                <button type="button" disabled={!open} onClick={open} className="flex w-full items-center gap-3 p-3 text-left disabled:cursor-default">
                  <PetAvatar name={r.name} species={r.species} photoUrl={r.photoUrl} size="lg" className="h-[60px] w-[60px] shrink-0 rounded-[18px]" />
                  <span className="min-w-0 flex-1">
                    <span className={cn("flex min-w-0 items-center gap-1.5", !en && "flex-wrap gap-y-1")}>
                      <span className={cn("min-w-0 truncate text-[15px] font-bold", NAVY)}>{r.name}</span>
                      <SexMark sex={r.sex} tr={tr} className="h-4 w-4 shrink-0" />
                    <span className={cn("ml-1 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-[2px] text-[11px] font-semibold", high ? "bg-[#fde4e4] text-[#c62828] dark:bg-danger/15 dark:text-danger-fg" : "bg-[#fdeedd] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg")}>
                      <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", high ? "bg-[#dc2626]" : "bg-[#f59e0b]")} />
                      {tr(high ? "d1PrioHigh" : "d1PrioMedium")}
                    </span>
                    </span>
                    <span className={cn("mt-1 flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium", NAVY)}><k.icon className={cn("h-3.5 w-3.5 shrink-0", k.ink)} /><span className="truncate">{k.text}</span></span>
                    {r.date ? <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px]", SUB)}><CalendarDays className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{r.date}</span></span> : null}
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="relative flex items-center gap-3 overflow-hidden rounded-[20px] bg-gradient-to-r from-[#e6f7ef] to-[#d9f2e6] px-4 py-3.5 dark:from-surface-secondary dark:to-surface-secondary">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/70 dark:bg-surface"><SolidPaw className="h-6 w-6 text-[#156b55] dark:text-primary" /></span>
        <div className="min-w-0 flex-1 pr-10">
          <p className="text-[14px] font-bold text-[#156b55] dark:text-primary">{tr("d1StayTrack")}</p>
          <p className={cn("text-[11.5px]/[1.35]", SUB)}>{tr("d1StayTrackSub")}</p>
        </div>
        <span aria-hidden="true" className="absolute right-3 top-1/2 flex -translate-y-1/2 items-end gap-0.5 text-[#156b55] dark:text-primary">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>
          <SolidPaw className="mb-0.5 h-4 w-4" />
        </span>
      </div>
    </div>
  );
}

