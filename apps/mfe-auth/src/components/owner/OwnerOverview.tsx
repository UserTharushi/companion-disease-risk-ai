import type { ReactNode } from "react";
import {
  ArrowRight, Calendar, CalendarDays, ChartColumn, Check, ChevronRight, CircleCheck, ClipboardCheck, Clock, Heart, Info,
  MessageCircleMore, MoreVertical, PawPrint, Plus, ShieldPlus, Stethoscope, Trash2, TriangleAlert, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { EmptyState, Skeleton } from "../ui/page";
import { PetAvatar } from "../PetAvatar";
import petsCutout from "../../assets/images/pets-cutout.png";
import aiRobot from "../../assets/images/ai-robot.webp";
import { OwnerGreetingBanner } from "./OwnerDesk";
import { SolidPaw } from "../ui/solid-paw";

/**
 * The pet owner's Overview, following the SathSuwā dashboard design: greeting,
 * "something not right?" health-check entry with AI chat beside it, the pets
 * with their latest risk, the latest check, what's coming up, and a summary.
 */

export type OverviewPet = { id: string; name: string; species: string; breed: string; age: string; photoUrl?: string };
export type OverviewCheck = {
  id: string;
  petId: string;
  pet: string;
  title: string;
  risk: "low" | "moderate" | "high";
  createdAt: string;
};
export type OverviewUpcoming = {
  key: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  /** Shown instead of the icon tile, e.g. the vet's photo for an appointment. */
  avatar?: ReactNode;
  when: string;
  actionLabel: string;
  onAction: () => void;
};

type Props = {
  tr: (key: string) => string;
  locale: string;
  firstName: string;
  pets: OverviewPet[];
  petsLoading: boolean;
  checks: OverviewCheck[];
  checksLoading: boolean;
  upcoming: OverviewUpcoming[];
  upcomingAppointments: number;
  showAllChecks: boolean;
  onToggleAllChecks: () => void;
  onCheckPet: (petId: string) => void;
  onOpenPet: (petId: string) => void;
  onAddPet: () => void;
  /** Phones: "Manage pets" opens the Pets section. */
  onManagePets?: () => void;
  onOpenAiChat: () => void;
  onOpenReport: (check: OverviewCheck) => void;
  onDeleteCheck: (check: OverviewCheck) => void;
  deletingId: string | null;
  onViewAllUpcoming: () => void;
  onAddAppointment: () => void;
  /** Notices (announcements, high-risk alert) shown under the greeting. */
  notices?: ReactNode;
};

/** Timestamps without a zone are UTC (that is how the server stores them). */
function parseIso(iso: string): Date {
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`);
}

/** "2 days ago", "yesterday", "today" — in the reader's language. */
export function relativeDay(iso: string, locale: string): string {
  return relativeDayRaw(iso, locale).replace(/[\u00a0\u202f]/g, " ");
}

// Intl separates number and unit with a no-break space, which the dashboard
// typeface draws very narrow ("1week ago"); relativeDay swaps in a normal space.
function relativeDayRaw(iso: string, locale: string): string {
  const date = parseIso(iso);
  if (Number.isNaN(date.getTime())) return "";
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(date)) / 86_400_000);
  if (days < 7) return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-days, "day");
  // "1 week ago" rather than "last week", which reads oddly after "Last checked".
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "always" });
  if (days < 30) return rtf.format(-Math.floor(days / 7), "week");
  return rtf.format(-Math.floor(days / 30), "month");
}

function RiskPill({ risk, tr }: { risk: OverviewCheck["risk"] | null; tr: Props["tr"] }) {
  if (!risk) {
    return <span className="inline-flex max-w-full items-center rounded-full border border-[#bfe7d5] bg-[#dcf4ea] px-3 py-1 text-[13px] font-semibold text-[#14614f] dark:border-transparent dark:bg-primary/15 dark:text-primary">{tr("notCheckedYet")}</span>;
  }
  const style = {
    low: { cls: "bg-[#d9f3e7] text-[#17734f] dark:bg-success-light dark:text-success-fg", icon: CircleCheck, key: "riskLowPill" },
    moderate: { cls: "bg-[#fde3b0] text-[#b4530a] dark:bg-warning-light dark:text-warning-fg", icon: TriangleAlert, key: "riskModeratePill" },
    high: { cls: "bg-[#fcd9d9] text-[#c42b2b] dark:bg-danger-light dark:text-danger-fg", icon: TriangleAlert, key: "riskHighPill" },
  }[risk];
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold leading-tight", style.cls)}>
      <style.icon className="h-4 w-4" strokeWidth={2.4} />{tr(style.key)}
    </span>
  );
}

/** The soft green shape in a card's bottom-right corner (dashboard design). */
function CornerBlob() {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 120" className="pointer-events-none absolute bottom-0 right-0 -z-10 hidden h-28 w-48 text-[#cfe8dd] dark:text-primary/10 md:block">
      <path d="M200 120 L40 120 C55 92 82 70 112 64 C132 60 140 36 162 22 C178 12 190 10 200 10 Z" fill="currentColor" opacity="0.75" />
      <path d="M200 120 L95 120 C108 104 128 96 148 92 C168 88 182 76 200 60 Z" fill="currentColor" />
    </svg>
  );
}

/** Desktop card of the owner dashboard designs: white, 22px corners, a soft shadow. */
const deskCard = "rounded-[22px] border border-[#e3efea] bg-surface p-5 shadow-[0_6px_24px_rgba(14,59,67,0.07)] dark:border-border";

function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl border border-border bg-surface px-4 py-4 shadow-xs sm:px-5 lg:rounded-[22px] lg:border-[#e3efea] lg:shadow-[0_2px_12px_rgba(14,59,67,0.05)] lg:dark:border-border", className)}>{children}</section>;
}

function CardHeader({ title, icon: Icon, action }: { title: string; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-[16px] font-bold text-[#0e3b43] dark:text-accent lg:text-[18px]">
        {Icon && <Icon className="h-5 w-5 text-[#1b6f5e] dark:text-primary" />}{title}
      </h3>
      {action}
    </div>
  );
}

function ViewAll({ label, count, onClick }: { label: string; count?: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="-my-2 inline-flex items-center gap-1 py-2.5 text-[13px] font-medium text-accent-muted hover:text-primary">
      {label}{count !== undefined ? ` (${count})` : ""}<ArrowRight className="h-4 w-4" />
    </button>
  );
}

const petMeta = (pet: OverviewPet, tr: Props["tr"]) => `${pet.age} ${tr("ageShort")} • ${pet.breed || pet.species}`;

export function OwnerOverview(props: Props) {
  const { tr, locale, pets, checks } = props;
  const hour = new Date().getHours();
  const greeting = tr(hour < 12 ? "goodMorning" : hour < 17 ? "goodAfternoon" : "goodEvening");

  // Latest check per pet (history arrives newest first).
  const latestByPet = new Map<string, OverviewCheck>();
  checks.forEach((c) => { if (!latestByPet.has(c.petId)) latestByPet.set(c.petId, c); });
  const lowCount = pets.filter((p) => latestByPet.get(p.id)?.risk === "low").length;
  const attentionCount = pets.filter((p) => { const r = latestByPet.get(p.id)?.risk; return r === "moderate" || r === "high"; }).length;
  const uncheckedCount = pets.length - lowCount - attentionCount;
  const monthAgo = Date.now() - 30 * 86_400_000;
  const recentChecks = checks.filter((c) => parseIso(c.createdAt).getTime() >= monthAgo).length;
  const latest = checks[0];
  const RISK_ORDER = { high: 0, moderate: 1, low: 3 } as const;
  const suggestedOrder = [...pets].sort((a, b) =>
    (RISK_ORDER[latestByPet.get(a.id)?.risk ?? "low"] ?? 2) - (RISK_ORDER[latestByPet.get(b.id)?.risk ?? "low"] ?? 2));
  const petPhoto = (petId: string) => pets.find((p) => p.id === petId);
  // Sinhala / Tamil titles need the AI card's full width, so the robot is English-only there
  const latin = locale.startsWith("en");

  return (
    <div className="space-y-3 animate-in lg:space-y-3.5">
      <div className="max-lg:hidden"><OwnerGreetingBanner greeting={greeting} name={props.firstName} subtitle={tr("ownerDashSubtitle")} /></div>
      {/* Phones (Pastel Pet Health Dashboard): greeting on the left; the full-colour dog-and-cat
          cut-out stands on the right edge of the screen (no box, no fade) */}
      <div className="relative -mx-4 -mt-3 overflow-hidden lg:hidden">
        <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute -right-1 bottom-0 w-[38%] max-w-[170px] select-none drop-shadow-[0_6px_10px_rgba(14,59,67,0.12)]" />
        <div className="relative flex min-h-[88px] flex-col justify-center pb-1.5 pl-4 pr-[38%] pt-0">
          <h2 className="text-[19px]/[1.2] font-bold tracking-tight text-[#0e3b43] [overflow-wrap:anywhere] dark:text-accent">{greeting}, {props.firstName}!</h2>
          <p className="mt-0.5 text-[13px]/[1.4] text-[#3d5868] dark:text-accent-muted">{tr("ownerDashSubtitle")}</p>
          <span aria-hidden="true" className="mt-1.5 block h-[3px] w-10 rounded-full bg-[#1b6f5e] dark:bg-primary" />
        </div>
      </div>

      {props.notices}

      {/* ── Phones: compact layout (health-check card, pets in a swipe row, latest
          check and coming up as single rows, AI chat as one slim row) ── */}
      <div className="space-y-2.5 lg:hidden">
        {/* Something not right? — compact: icon, title, two lines, a slim button */}
        <section className="rounded-2xl border border-[#cfe8de] bg-gradient-to-br from-[#eef8f4] to-[#e1f1ea] p-2.5 dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2f957f] to-[#14614f] text-white shadow-sm"><ShieldPlus className="h-[18px] w-[18px]" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[14px]/[1.25] font-bold text-[#0e3b43] [overflow-wrap:anywhere] dark:text-accent">{tr("snrTitle")}</h3>
              <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-[#3d5868] dark:text-accent-muted">{tr("snrBody")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (suggestedOrder[0] ? props.onCheckPet(suggestedOrder[0].id) : props.onAddPet())}
            className="mt-2 flex min-h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[#1b6f5e] px-4 py-1.5 text-center text-[13px] font-semibold leading-tight text-white shadow-[0_3px_10px_rgba(17,115,101,0.22)] active:scale-[0.98] dark:bg-primary"
          >
            <Stethoscope className="h-4 w-4 shrink-0" />{tr("startHealthCheck")}<ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </section>

        {/* Your pets — small cards: photo, name, risk pill, ⋮ */}
        <section className="pt-1">
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-[#0e3b43] dark:text-accent"><PawPrint className="h-[18px] w-[18px] fill-current text-[#1b6f5e] dark:text-primary" />{tr("yourPets")}</h3>
            <button type="button" onClick={props.onManagePets ?? props.onAddPet} className="-my-2 inline-flex items-center gap-0.5 py-2.5 text-[12.5px] font-semibold text-[#1b6f5e] dark:text-primary">
              {tr("managePets")}<ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {props.petsLoading && pets.length === 0 ? (
            <div className="flex gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[62px] w-[132px] rounded-2xl" />)}</div>
          ) : (
            <div className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {pets.map((pet) => {
                const risk = latestByPet.get(pet.id)?.risk;
                return (
                  <div key={pet.id} className="relative w-[172px] shrink-0 snap-start">
                    <button type="button" onClick={() => props.onOpenPet(pet.id)} className="flex w-full items-center gap-2 rounded-2xl border border-[#e3efea] bg-surface p-2 pr-4 text-left shadow-[0_2px_8px_rgba(14,59,67,0.05)] active:scale-[0.99] dark:border-border">
                      <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="md" className="h-10 w-10 shrink-0 rounded-full" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold text-[#0e3b43] dark:text-accent">{pet.name}</span>
                        <span className={cn("mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-full px-1.5 py-px text-xs font-medium",
                          risk === "high" ? "bg-danger-light text-danger-fg" : risk === "moderate" ? "bg-[#fde9c8] text-[#b45309] dark:bg-warning-light dark:text-warning-fg" : risk === "low" ? "bg-[#dff4ec] text-[#17734f] dark:bg-success-light dark:text-success-fg" : "bg-surface-secondary text-accent-subtle")}>
                          <span className="truncate">{risk ? tr(risk === "high" ? "riskHighPill" : risk === "moderate" ? "riskModeratePill" : "riskLowPill") : tr("notCheckedYet")}</span>
                        </span>
                      </span>
                    </button>
                    <button type="button" onClick={() => props.onOpenPet(pet.id)} aria-label={tr("moreActions")} className="absolute right-0.5 top-1 flex h-7 w-6 items-center justify-center text-accent-subtle"><MoreVertical className="h-4 w-4" /></button>
                  </div>
                );
              })}
              <button type="button" onClick={props.onAddPet} className="flex min-w-[92px] shrink-0 snap-start items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#bcdccf] px-3 text-xs font-semibold leading-tight text-[#1b6f5e] active:bg-primary/5 dark:border-border-strong dark:text-primary">
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.5} />{tr("addPet")}
              </button>
            </div>
          )}
        </section>

        {/* Latest health check — one row, the risk pill on the right */}
        {props.checksLoading || (props.petsLoading && pets.length === 0) ? (
          <Skeleton className="h-[60px] w-full rounded-2xl" />
        ) : (
          <button
            type="button"
            onClick={() => (latest ? props.onOpenReport(latest) : suggestedOrder[0] ? props.onCheckPet(suggestedOrder[0].id) : props.onAddPet())}
            className="flex w-full items-center gap-2.5 rounded-2xl border border-[#e3efea] bg-surface p-2.5 text-left shadow-[0_2px_8px_rgba(14,59,67,0.05)] active:scale-[0.99] dark:border-border"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><ClipboardCheck className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("latestHealthCheck")}</span>
              <span className="block truncate text-xs text-accent-subtle">
                {latest ? <><span className="font-medium text-accent">{latest.pet}</span> · {latest.title} · {relativeDay(latest.createdAt, locale)}</> : tr("noChecksYet")}
              </span>
            </span>
            {latest ? <span className="shrink-0 [&>span]:px-2 [&>span]:py-0.5"><RiskPill risk={latest.risk} tr={tr} /></span> : null}
            <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
          </button>
        )}

        {/* Coming up — one row: what, when, where */}
        {(() => {
          const next = props.upcoming[0];
          return (
            <button
              type="button"
              onClick={next ? (props.upcoming.length > 1 ? props.onViewAllUpcoming : next.onAction) : props.onAddAppointment}
              className="flex w-full items-center gap-2.5 rounded-2xl border border-[#e3efea] bg-surface p-2.5 text-left shadow-[0_2px_8px_rgba(14,59,67,0.05)] active:scale-[0.99] dark:border-border"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f1fb] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg"><CalendarDays className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("comingUp")}</span>
                  {props.upcoming.length > 1 ? <span className="rounded-full bg-surface-secondary px-1.5 text-xs font-semibold tabular-nums text-accent-subtle">{props.upcoming.length}</span> : null}
                </span>
                {next ? (
                  <>
                    <span className="block truncate text-xs font-medium text-accent">{next.title} · {next.when}</span>
                    {next.subtitle ? <span className="block truncate text-xs text-accent-subtle">{next.subtitle}</span> : null}
                  </>
                ) : (
                  <span className="block truncate text-xs text-accent-subtle">{tr("nothingComingUpDesc")}</span>
                )}
              </span>
              {next ? <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" /> : <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[#1b6f5e] dark:text-primary"><Plus className="h-3.5 w-3.5" />{tr("phBook")}</span>}
            </button>
          );
        })()}
      </div>

      {/* Desktop ("SathSuwā Pet Health Dashboard desktop.png"): "Something not right?" with the pets to
          check (the suggested one ticked) beside the "Or try AI chat" card with the robot */}
      <div className="grid gap-4 max-lg:hidden xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.42fr)]">
        <section className={deskCard}>
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#c8f0e0] to-[#a9e4cf] text-[#14614f] shadow-[0_4px_12px_rgba(27,143,108,0.15)] dark:from-primary/15 dark:to-primary/15 dark:text-primary">
              <Stethoscope className="h-7 w-7" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <h3 className="text-[20px]/[1.3] font-bold tracking-tight text-[#0e3b43] dark:text-accent">{tr("snrTitle")}</h3>
                <a href="/auth/info" className="-my-1 inline-flex shrink-0 items-center gap-1.5 py-1 text-[14px] font-semibold text-[#1b6f5e] hover:underline dark:text-primary">
                  {tr("dkLearnMore")}<ArrowRight className="h-4 w-4" />
                </a>
              </div>
              <p className="mt-0.5 max-w-2xl text-[14px]/[1.45] text-[#2f4c5c] dark:text-accent-muted">{tr("snrBody")}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 2xl:grid-cols-3 min-[1400px]:grid-cols-3">
            {props.petsLoading && pets.length === 0
              ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-[76px] w-full rounded-2xl" />)
              : suggestedOrder.slice(0, 3).map((pet, index) => (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => props.onCheckPet(pet.id)}
                  className={cn(
                    "group relative flex min-w-0 items-center gap-3 rounded-2xl border bg-surface p-2 pr-3 text-left transition-all hover:-translate-y-px hover:shadow-[0_6px_16px_rgba(14,59,67,0.08)]",
                    index === 0 ? "border-[#1b8f6c] bg-[#effaf5] shadow-[0_0_0_1.5px_#1b8f6c,0_6px_16px_rgba(27,143,108,0.12)] dark:border-primary dark:bg-primary/5 dark:shadow-none" : "border-[#e1ece8] shadow-[0_2px_10px_rgba(14,59,67,0.04)] hover:border-[#1b6f5e]/50 dark:border-border",
                  )}
                >
                  <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="md" className="h-[52px] w-[52px] rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-[#0e3b43] dark:text-accent">{pet.name}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-[#4b6475] dark:text-accent-subtle">{petMeta(pet, tr)}</span>
                  </span>
                  {index === 0 ? (
                    <span aria-hidden="true" className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#1b8f6c] text-white ring-[3px] ring-white dark:bg-primary dark:ring-surface"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
                  ) : (
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#0e3b43] group-hover:text-[#1b6f5e] dark:text-accent-subtle" />
                  )}
                </button>
              ))}
            <button type="button" onClick={props.onAddPet} className="flex min-w-0 items-center gap-3 rounded-2xl border border-dashed border-[#c9ddd6] p-2 text-left transition-colors hover:border-[#1b6f5e]/60 hover:bg-[#f3fbf7] dark:border-border-strong dark:hover:bg-primary/5">
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl bg-[#dcf4ea] text-[#14614f] dark:bg-surface-tertiary dark:text-primary"><Plus className="h-6 w-6" strokeWidth={2} /></span>
              <span className="min-w-0 text-[14px] font-medium text-[#0e3b43] dark:text-accent">{pets.length ? tr("notListedAddPet") : tr("addPet")}</span>
            </button>
          </div>
        </section>

        <section className="relative isolate flex flex-col overflow-hidden rounded-[24px] border border-[#cdeadc] bg-gradient-to-br from-[#f4fcf8] via-[#e9f8f1] to-[#d8f2e5] shadow-[0_6px_24px_rgba(14,59,67,0.07)] dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <div className="flex-1 p-5 pb-4">
            {latin ? <img src={aiRobot} alt="" aria-hidden="true" className="pointer-events-none absolute right-3 top-2 -z-10 h-[104px] w-auto select-none dark:hidden 2xl:h-[112px]" /> : null}
            <div className={cn("flex items-start gap-3", latin && "pr-[104px] dark:pr-0 2xl:pr-[120px]")}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#22977a] to-[#13705d] text-white shadow-[0_6px_14px_rgba(19,112,93,0.3)] dark:from-primary dark:to-primary"><MessageCircleMore className="h-6 w-6" /></span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[20px]/[1.25] font-bold text-[#0e3b43] dark:text-accent">{tr("orTryAiChat")}</p>
                <p className="mt-1.5 text-[14px]/[1.45] text-[#3d5868] dark:text-accent-muted">{tr("aiChatBlurb")}</p>
              </div>
            </div>
            <button type="button" onClick={props.onOpenAiChat} className="relative mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#1b8f6c] bg-white/90 shadow-[0_4px_12px_rgba(14,59,67,0.06)] text-[15px] font-semibold text-[#14614f] transition-colors hover:bg-white dark:border-primary dark:bg-transparent dark:text-primary dark:hover:bg-primary/10">
              {tr("goToAiChat")}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="relative flex items-start gap-2.5 border-t border-[#c6e8d8] bg-[#d6f1e4]/80 px-5 py-3 pr-14 text-[13px]/[1.45] text-[#2a5a5c] dark:border-border dark:bg-surface-secondary dark:text-accent-muted">
            <Info className="mt-0.5 h-[18px] w-[18px] shrink-0 fill-[#1b8f6c] text-white dark:fill-primary dark:text-surface" />{tr("dkAiNote")}
            <SolidPaw className="absolute bottom-2 right-4 h-8 w-8 rotate-12 text-[#1b6f5e]/15" />
          </p>
        </section>
      </div>

      {/* Your pets: four across, risk pill and last check */}
      <section className={cn(deskCard, "max-lg:hidden")}>
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2.5 text-[19px] font-bold text-[#0e3b43] dark:text-accent">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d6f2e5] text-[#14614f] dark:bg-primary/15 dark:text-primary"><SolidPaw className="h-5 w-5" /></span>{tr("yourPets")}
          </h3>
          <button type="button" onClick={props.onAddPet} className="inline-flex h-10 items-center gap-1.5 rounded-full border-[1.5px] border-[#bfe2d4] bg-surface px-4 text-[14px] font-semibold text-[#14614f] shadow-[0_4px_12px_rgba(14,59,67,0.06)] transition-colors hover:border-[#1b6f5e]/50 hover:bg-[#f3fbf7] dark:border-border dark:text-primary">
            <Plus className="h-4 w-4" strokeWidth={2.5} />{tr("addPet")}
          </button>
        </div>
        {props.petsLoading && pets.length === 0 ? (
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(250px,1fr))]">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[120px] w-full rounded-2xl" />)}</div>
        ) : pets.length === 0 ? (
          <EmptyState icon={PawPrint} title={tr("noPetsYet")} description={tr("noPetsDesc")} action={<Button onClick={props.onAddPet}><Plus />{tr("addPet")}</Button>} />
        ) : (
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(250px,1fr))]">
            {pets.map((pet) => {
              const last = latestByPet.get(pet.id);
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => props.onOpenPet(pet.id)}
                  className="group flex items-start gap-3 rounded-[18px] border border-[#e1ece8] bg-surface p-3 text-left shadow-[0_3px_14px_rgba(14,59,67,0.05)] transition-all hover:-translate-y-px hover:border-[#1b6f5e]/40 hover:shadow-[0_6px_16px_rgba(14,59,67,0.08)] dark:border-border"
                >
                  <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="lg" className="h-[84px] w-[84px] rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[16px] font-bold text-[#0e3b43] dark:text-accent">{pet.name}</span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-[#4b6475] group-hover:text-[#1b6f5e] dark:text-accent-subtle" />
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-[#2f4c5c] dark:text-accent-subtle">{pet.breed || pet.species} • {pet.age} {tr("ageShort")}</span>
                    <span className="mt-1.5 block"><RiskPill risk={last?.risk ?? null} tr={tr} /></span>
                    {last ? <span className="mt-1.5 flex items-start gap-1 text-xs text-[#4b6475] dark:text-accent-faint"><Clock className="mt-px h-3.5 w-3.5 shrink-0" />{tr("lastChecked").replace("{when}", relativeDay(last.createdAt, locale))}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-3.5 max-lg:hidden lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Latest health check */}
        <Card>
          <CardHeader
            title={tr("latestHealthCheck")}
            action={checks.length > 1 ? <ViewAll label={props.showAllChecks ? tr("showLess") : tr("viewAll")} count={props.showAllChecks ? undefined : checks.length} onClick={props.onToggleAllChecks} /> : undefined}
          />
          {props.checksLoading || (props.petsLoading && pets.length === 0) ? (
            <Skeleton className="h-[96px] w-full rounded-xl" />
          ) : !latest ? (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-border-strong p-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-tertiary text-accent-faint"><ClipboardCheck className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-accent">{tr("noChecksYet")}</span>
                <span className="block text-xs text-accent-faint">{tr("noChecksDesc")}</span>
              </span>
            </div>
          ) : (
            <ul className="space-y-3">
              {(props.showAllChecks ? checks : [latest]).map((check) => {
                const pet = petPhoto(check.petId);
                const at = parseIso(check.createdAt);
                const when = `${relativeDay(check.createdAt, locale)} • ${at.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }).replace(/[\u00a0\u202f]/g, " ")}`;
                return (
                  <li key={check.id} className="flex flex-col gap-3 rounded-2xl border border-[#e3efea] bg-surface p-3 dark:border-border sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3 sm:items-start">
                      <PetAvatar name={check.pet} species={pet?.species} photoUrl={pet?.photoUrl} size="lg" className="h-11 w-11 shrink-0 rounded-xl sm:h-[68px] sm:w-[68px]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[14px] font-bold text-accent sm:text-base">{check.pet}</p>
                          <span className="shrink-0 sm:hidden"><RiskPill risk={check.risk} tr={tr} /></span>
                        </div>
                        <p className="truncate text-[12.5px] text-accent-subtle sm:text-[13px]">{tr("possibleCondition")}: <span className="font-semibold text-accent">{check.title}</span></p>
                        <span className="mt-1 hidden sm:block"><RiskPill risk={check.risk} tr={tr} /></span>
                        <p className="mt-1 hidden items-center gap-1.5 text-xs text-accent-faint sm:flex"><Calendar className="h-3.5 w-3.5" />{tr("checkedAt").replace("{when}", when)}</p>
                      </div>
                    </div>
                    <p className="-mt-1 flex items-center gap-1.5 border-t border-[#eef4f1] pt-2.5 text-xs text-accent-faint dark:border-border sm:hidden"><Calendar className="h-3.5 w-3.5" />{tr("checkedAt").replace("{when}", when)}</p>
                    <div className="flex items-center gap-2 sm:gap-1.5 sm:self-center">
                      <Button size="sm" variant="dangerGhost" aria-label={tr("deleteAssessment")} disabled={props.deletingId === check.id} onClick={() => props.onDeleteCheck(check)}><Trash2 /></Button>
                      <Button className="h-10 flex-1 rounded-full px-4 text-[13px] sm:h-9 sm:flex-none" onClick={() => props.onOpenReport(check)}>{tr("viewDetailedReport")}<ArrowRight /></Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Coming up */}
        <Card>
          <CardHeader
            title={tr("comingUp")}
            icon={CalendarDays}
            action={props.upcoming.length > 0
              ? <ViewAll label={tr("viewAll")} count={props.upcoming.length} onClick={props.onViewAllUpcoming} />
              : <button type="button" onClick={props.onAddAppointment} className="-my-2 inline-flex items-center gap-1 py-2.5 text-[13px] font-semibold text-primary lg:hidden"><Plus className="h-4 w-4" />{tr("addAppointment")}</button>}
          />
          {props.upcoming.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl bg-surface-secondary p-3 lg:border lg:border-dashed lg:border-border-strong lg:bg-transparent">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f2ec] text-primary dark:bg-primary/15 lg:h-11 lg:w-11 lg:rounded-xl lg:bg-surface-tertiary lg:text-accent-faint"><Calendar className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-accent">{tr("nothingComingUp")}</span>
                <span className="block text-xs text-accent-faint">{tr("nothingComingUpDesc")}</span>
              </span>
            </div>
          ) : (
            <ul className="space-y-3">
              {props.upcoming.slice(0, 2).map((item) => (
                <li key={item.key} className="flex items-center gap-3 rounded-xl border border-border bg-surface-secondary/60 p-3 max-sm:flex-wrap">
                  {item.avatar ?? <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><item.icon className="h-5 w-5" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-accent">{item.title}</span>
                    <span className="block truncate text-sm text-accent-subtle">{item.subtitle}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-accent-faint"><Calendar className="h-3.5 w-3.5" />{item.when}</span>
                  </span>
                  <Button variant="outline" size="sm" onClick={item.onAction} className="rounded-full border-primary/50 text-primary hover:bg-primary/5">
                    {item.actionLabel}<ArrowRight />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={props.onAddAppointment} className={cn("mt-2.5 w-full items-center justify-center gap-1.5 rounded-xl bg-[#edf7f7] py-2 text-[13px] font-semibold text-primary transition-colors hover:bg-[#e1f2f1] dark:bg-surface-tertiary", props.upcoming.length === 0 ? "hidden lg:flex" : "flex")}>
            <Plus className="h-4 w-4" />{tr("addAppointment")}
          </button>
        </Card>
      </div>

      {/* Health overview */}
      <Card className="relative isolate overflow-hidden max-lg:hidden">
        <CornerBlob />
        <h3 className="flex items-center gap-2 text-[14px] font-bold text-[#0e4c5f] dark:text-accent"><ChartColumn className="h-4 w-4 text-primary" />{tr("healthOverview")}</h3>
        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3 lg:max-w-[560px]">
            {[
              { icon: PawPrint, value: pets.length, label: tr("totalPets") },
              { icon: ClipboardCheck, value: recentChecks, label: tr("recentChecks") },
              { icon: CalendarDays, value: props.upcomingAppointments, label: tr("upcomingAppointments") },
            ].map((stat) => (
              <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><stat.icon className="h-5 w-5" /></span>
                <span>
                  <span className="block text-xl font-bold leading-tight text-accent tabular-nums">{stat.value}</span>
                  <span className="block text-xs text-accent-faint">{stat.label}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="lg:border-l lg:border-border lg:pl-8">
            <p className="text-sm font-semibold text-accent">{tr("healthStatus")}</p>
            <ul className="mt-1.5 space-y-0.5 text-[13px] text-accent-muted">
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#08c283]" />{lowCount} {tr("lowRiskCount")}</li>
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#f5ae43]" />{attentionCount} {tr("needAttention")}</li>
              {uncheckedCount > 0 && <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-border-strong" />{uncheckedCount} {tr("notCheckedYetCount")}</li>}
            </ul>
          </div>
        </div>
        <Heart aria-hidden="true" className="pointer-events-none absolute bottom-3 right-6 hidden h-14 w-14 text-primary/15 lg:block" />
      </Card>
    </div>
  );
}

