import type { ReactNode } from "react";
import {
  ArrowRight, Calendar, CalendarDays, ChartColumn, ChevronRight, CircleCheck, ClipboardCheck, Clock, Heart, Info,
  MapPin, MessageCircleMore, PawPrint, Plus, Shield, Stethoscope, Trash2, TriangleAlert, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { EmptyState, Skeleton } from "../ui/page";
import { PetAvatar } from "../PetAvatar";
import petsCutout from "../../assets/images/pets-cutout.png";
import ownerHeroArt from "../../assets/images/overview-hero-kk.webp";
import aiRobot from "../../assets/images/ai-robot.webp";
import { OwnerGreetingBanner } from "./OwnerDesk";
import { SolidPaw } from "../ui/solid-paw";
import { useLanguageStore } from "../../lib/language";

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
  /** For the phone date-block row ("SathSuwā Pet Health Dashboard.png"): the day, the time, the place, the status. */
  date?: string;
  time?: string;
  place?: string;
  status?: "confirmed" | "pending";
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
  /** Until the appointments arrive, an empty list means "not known yet", not "nothing". */
  upcomingLoading: boolean;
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
    return <span className="inline-flex max-w-full items-center rounded-full border border-[#bfe7d5] bg-[#dcf4ea] px-3 py-1 text-[13px] font-semibold text-[#156b55] dark:border-transparent dark:bg-primary/15 dark:text-primary">{tr("notCheckedYet")}</span>;
  }
  const style = {
    low: { cls: "bg-[#d9f3e7] text-[#156b55] dark:bg-success-light dark:text-success-fg", icon: CircleCheck, key: "riskLowPill" },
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
      <h3 className="flex items-center gap-2 text-[16px] font-bold text-[#13304a] dark:text-accent lg:text-[18px]">
        {Icon && <Icon className="h-5 w-5 text-[#156b55] dark:text-primary" />}{title}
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

/**
 * Phones: the greeting over the design's own artwork (owner Overview and the pet profile). It pulls itself up under
 * the transparent header (`-mt-20`, the content's top padding) so the art starts at the top of the screen; text is
 * held to the left 49%, where the art is plain sky. Dark mode shows the pets cut-out instead.
 */
export function OwnerPhoneHero({ greeting, name, subtitle, art = ownerHeroArt }: { greeting: string; name: string; subtitle: string; art?: string }) {
  const en = useLanguageStore((st) => st.language) === "en";
  // "SathSuwā Pet Health Dashboard.png": the art (dog and cat on the right, cut whole from the PNG) runs up behind the
  // floating header; the greeting, the line with its paws and the short stroke sit on its left.
  return (
    <div className="relative isolate -mx-4 -mt-20 px-4 pb-2 pt-[calc(19vw)]" style={{ minHeight: "46.13vw" }}>
      <img src={art} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover object-[100%_100%] dark:hidden" />
      <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[44%] max-w-[210px] select-none dark:block" />
      <div className={en ? "pr-[46%]" : "pr-[44%]"}>
        <h2 className={cn("font-extrabold tracking-[-0.015em] text-[#13304a] [overflow-wrap:anywhere] dark:text-accent", en ? "text-[min(5vw,21px)]/[1.15]" : "text-[max(14px,min(4vw,19px))]/[1.3]")}>{greeting}, {name}!</h2>
        <p className={cn("mt-2 font-medium text-[#3a5468] dark:text-accent-muted", en ? "text-[max(12px,min(3.25vw,15px))]/[1.3]" : "line-clamp-3 text-[11.5px]/[1.4]")}>
          {subtitle} <PawPrint aria-hidden="true" className="inline h-3.5 w-3.5 -translate-y-px fill-[#2f9a76] text-[#156b55]" />
        </p>
        <span aria-hidden="true" className="mt-2 block h-[3px] w-[30px] rounded-full bg-[#156b55] dark:bg-primary" />
      </div>
    </div>
  );
}

/**
 * Phone pet profile header: the pet's health as the title (the Overview already greets the owner).
 * The design's dog-and-cat art is drawn without its empty sky, smaller and on the right, so the
 * pet card and Health status come further up the screen.
 */
export function PetHealthHero({ title, subtitle, art }: { title: string; subtitle: string; art: string }) {
  const en = useLanguageStore((st) => st.language) === "en";
  return (
    <div className="relative isolate -mx-4 -mt-20 min-h-[calc(30vw+36px)] px-4 pb-1 pt-[76px]">
      <div aria-hidden="true" className="pointer-events-none absolute right-0 top-10 -z-10 aspect-[1221/470] w-[78%] overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_28%)] dark:hidden">
        <img src={art} alt="" className="absolute bottom-0 left-0 w-full select-none" />
      </div>
      <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[38%] max-w-[180px] select-none dark:block" />
      <div className="pr-[42%]">
        <h2 className={cn("font-extrabold tracking-[-0.01em]", en ? "text-[clamp(18px,5.38vw,26px)]/[1.12]" : "text-[clamp(15px,4.3vw,22px)]/[1.3]", "text-[#13304a] [overflow-wrap:anywhere] dark:text-accent")}>{title}</h2>
        <p className={cn("mt-1.5 font-medium", en ? "text-[clamp(12px,3.23vw,15px)]/[1.25]" : "text-[12px]/[1.4]", "text-[#3a5468] dark:text-accent-muted")}>{subtitle}</p>
        <span aria-hidden="true" className="mt-[7px] block h-[3px] w-[53px] rounded-full bg-[#156b55] dark:bg-primary" />
      </div>
    </div>
  );
}

/** "1 year" / "3 years" (never "1 yrs"). */
const petAge = (pet: OverviewPet, tr: Props["tr"]) => tr(Number(pet.age) === 1 ? "phAge1" : "phAgeN").replace("{n}", String(pet.age));
const petMeta = (pet: OverviewPet, tr: Props["tr"]) => `${petAge(pet, tr)} • ${pet.breed || pet.species}`;

export function OwnerOverview(props: Props) {
  const { tr, locale, pets, checks } = props;
  const language = useLanguageStore((st) => st.language);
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
      {/* Phones ("SathSuwā Pet Health Dashboard M1.png"): the design's dog-and-cat art runs up behind the floating
          header (AppShell tintHeader); the greeting sits left of the pets. */}
      <div className="lg:hidden"><OwnerPhoneHero greeting={greeting} name={props.firstName} subtitle={tr("kkGreetSub")} /></div>

      {props.notices}

      {/* ── Phones ("SathSuwā Pet Health Dashboard.png"): Something not right? · Your Pets · Health Updates · Upcoming ── */}
      <div className="space-y-4 lg:hidden">
        {/* Something not right with your pet? — stethoscope disc, title, one line, the wide button */}
        <section className="relative isolate overflow-hidden rounded-[22px] border border-[#d6eee2] bg-gradient-to-br from-[#f1faf5] via-[#e8f6ee] to-[#dcf1e5] px-3.5 pb-3.5 pt-3.5 shadow-[0_6px_18px_rgba(14,59,67,0.06)] dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-[min(11.5vw,48px)] w-[min(11.5vw,48px)] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3fb98f] to-[#156b55] text-white shadow-[0_8px_16px_rgba(29,138,102,0.28)] dark:from-primary dark:to-primary dark:text-[#04211c]">
              <Stethoscope className="h-[52%] w-[52%]" strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[min(3.6vw,15px)]/[1.25] font-bold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{tr("snrTitle")}</h3>
              <p className="mt-0.5 text-[min(3.05vw,13px)]/[1.35] text-[#3a5468] dark:text-accent-muted">{tr("kkSnrBody")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (suggestedOrder[0] ? props.onCheckPet(suggestedOrder[0].id) : props.onAddPet())}
            className="ml-auto mt-3 flex min-h-[40px] w-[calc(100%-min(11.5vw,48px)-12px)] items-center justify-center gap-2 rounded-full bg-[#156b55] px-4 py-2 text-center text-[min(3.4vw,14px)] font-bold leading-tight text-white shadow-[0_8px_16px_rgba(21,107,85,0.28)] active:scale-[0.98] max-[359px]:w-full dark:bg-primary dark:text-[#04211c]"
          >
            <PawPrint className="h-[18px] w-[18px] shrink-0" />{tr("startHealthCheck")}<ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </section>

        {/* Your Pets — two cards across: photo, name, risk pill, › */}
        <section>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3">
            <h3 className="flex items-center gap-2.5 text-[min(3.8vw,15.5px)] font-bold text-[#13304a] dark:text-accent"><SolidPaw className="h-[22px] w-[22px] text-[#156b55] dark:text-primary" />{tr("yourPets")}</h3>
            <button type="button" onClick={props.onManagePets ?? props.onAddPet} className="-my-2 inline-flex items-center gap-1 py-2.5 text-[13px] font-semibold text-[#156b55] dark:text-primary">
              {tr("managePets")}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
          {props.petsLoading && pets.length === 0 ? (
            <div className="grid grid-cols-2 gap-2.5">{[0, 1].map((i) => <Skeleton key={i} className="h-[72px] rounded-[18px]" />)}</div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {pets.map((pet) => {
                const risk = latestByPet.get(pet.id)?.risk;
                return (
                  <button key={pet.id} type="button" onClick={() => props.onOpenPet(pet.id)} className="flex min-w-0 flex-col gap-2 rounded-[18px] bg-surface p-2.5 text-left shadow-[0_4px_16px_rgba(14,59,67,0.07)] active:scale-[0.99]">
                    {/* Photo, name and age on top; the risk pill on its own row across the card, so it always fits */}
                    <span className="flex w-full min-w-0 items-center gap-2">
                      <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="lg" className="h-11 w-11 shrink-0 rounded-full" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px]/[1.25] font-bold text-[#13304a] dark:text-accent">{pet.name}</span>
                        {pet.age ? <span className="block truncate text-[11px]/[1.3] text-[#3a5468] dark:text-accent-subtle">{tr(Number(pet.age) === 1 ? "phAge1" : "phAgeN").replace("{n}", String(pet.age))}</span> : null}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#13304a] dark:text-accent-subtle" />
                    </span>
                    {!risk && props.checksLoading ? <Skeleton className="h-6 w-24 rounded-full" /> : (
                      <span className={cn("inline-flex w-fit max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-[11px]/[1.3] font-semibold",
                        risk === "high" ? "bg-[#fcdcdc] text-[#c42b2b] dark:bg-danger-light dark:text-danger-fg" : risk === "moderate" ? "bg-[#fde3c4] text-[#b4530a] dark:bg-warning-light dark:text-warning-fg" : risk === "low" ? "bg-[#dcf3e7] text-[#156b55] dark:bg-success-light dark:text-success-fg" : "bg-[#e8eef5] font-medium text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted")}>
                        {risk === "low" ? <CircleCheck className="h-3.5 w-3.5 shrink-0" /> : risk ? <TriangleAlert className="h-3.5 w-3.5 shrink-0" /> : <Clock className="h-3.5 w-3.5 shrink-0" />}
                        <span className="min-w-0">{risk ? tr(language === "en" ? (risk === "high" ? "riskHighPill" : risk === "moderate" ? "riskModeratePill" : "riskLowPill") : `riskWord_${risk}`) : tr("phNotChecked")}</span>
                      </span>
                    )}
                  </button>
                );
              })}
              {pets.length === 0 ? <button type="button" onClick={props.onAddPet} className="col-span-2 flex w-full items-center justify-center gap-1.5 rounded-[18px] border border-dashed border-[#bcdccf] px-3 py-5 text-[13px] font-semibold leading-tight text-[#156b55] active:bg-primary/5 dark:border-border-strong dark:text-primary">
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.5} />{tr("addPet")}
              </button> : null}
            </div>
          )}
        </section>

        {/* Health Updates — each pet's latest check as one row: clipboard disc, "Latest health check", pet · condition, risk pill, › */}
        {(props.checksLoading && checks.length === 0) ? <Skeleton className="h-[72px] w-full rounded-[18px]" /> : checks.length > 0 ? (() => {
          const rows = props.showAllChecks ? checks : [...latestByPet.values()].sort((x, y) => parseIso(y.createdAt).getTime() - parseIso(x.createdAt).getTime());
          return (
            <section>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="flex min-w-0 items-center gap-2.5 text-[min(3.8vw,15.5px)] font-bold text-[#13304a] dark:text-accent">
                  <span aria-hidden="true" className="relative flex h-[22px] w-[22px] shrink-0 items-center justify-center"><Shield className="h-[22px] w-[22px] fill-[#156b55] text-[#156b55] dark:fill-primary dark:text-primary" /><CircleCheck className="absolute h-3 w-3 text-white" strokeWidth={3} /></span>
                  {tr("kkHealthUpdates")}
                </h3>
                {checks.length > rows.length || props.showAllChecks ? (
                  <button type="button" onClick={props.onToggleAllChecks} className="-my-2 inline-flex shrink-0 items-center gap-1 py-2 text-[13px] font-semibold text-[#156b55] dark:text-primary">{props.showAllChecks ? tr("showLess") : tr("viewAll")}<ArrowRight className="h-4 w-4" /></button>
                ) : null}
              </div>
              <ul className="space-y-2">
                {rows.map((check) => {
                  const pet = petPhoto(check.petId);
                  return (
                  <li key={check.id}>
                    {/* One compact row (owner: the stacked card left the right half empty): photo | name over the
                        condition | risk pill over when it was checked | ›. */}
                    <button type="button" onClick={() => props.onOpenReport(check)} className="flex w-full items-center gap-2.5 rounded-[16px] bg-surface px-2.5 py-2 text-left shadow-[0_4px_16px_rgba(14,59,67,0.07)] active:scale-[0.99]">
                      {pet
                        ? <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="md" className="h-10 w-10 shrink-0 rounded-full" />
                        : <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f4ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><ClipboardCheck className="h-5 w-5" /></span>}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px]/[1.3] font-bold text-[#13304a] dark:text-accent">{check.pet}</span>
                        <span className="block line-clamp-2 break-words text-[12px]/[1.3] text-[#3a5468] dark:text-accent-muted">{check.title}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px]/[1.3] font-semibold",
                          check.risk === "high" ? "bg-[#fcdcdc] text-[#c42b2b] dark:bg-danger-light dark:text-danger-fg" : check.risk === "moderate" ? "bg-[#fde3c4] text-[#b4530a] dark:bg-warning-light dark:text-warning-fg" : "bg-[#dcf3e7] text-[#156b55] dark:bg-success-light dark:text-success-fg")}>
                          {check.risk === "low" ? <CircleCheck className="h-3 w-3" /> : <TriangleAlert className="h-3 w-3" />}
                          {tr(`riskWord_${check.risk}`)}
                        </span>
                        <span className="whitespace-nowrap text-[11px] text-[#3a5468] dark:text-accent-subtle">{relativeDay(check.createdAt, locale)}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#13304a] dark:text-accent-subtle" />
                    </button>
                  </li>
                  );
                })}
              </ul>
            </section>
          );
        })() : null}

        {/* Upcoming — a date block | title, time, place | status pill */}
        {props.upcomingLoading && props.upcoming.length === 0 ? <Skeleton className="h-[96px] w-full rounded-[20px]" /> : (
          <section>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="flex min-w-0 items-center gap-2.5 text-[min(3.8vw,15.5px)] font-bold text-[#13304a] dark:text-accent"><CalendarDays className="h-[22px] w-[22px] shrink-0 text-[#156b55] dark:text-primary" />{tr("kkUpcoming")}</h3>
              {props.upcoming.length > 0 ? <button type="button" onClick={props.onViewAllUpcoming} className="-my-2 inline-flex shrink-0 items-center gap-1 py-2 text-[13px] font-semibold text-[#156b55] dark:text-primary">{tr("viewAll")}<ArrowRight className="h-4 w-4" /></button> : null}
            </div>
            {props.upcoming.length > 0 ? (
              <ul className="space-y-2.5">
                {props.upcoming.slice(0, 2).map((item) => {
                  const d = item.date ? parseIso(item.date) : null;
                  return (
                    <li key={item.key}>
                      <button type="button" onClick={item.onAction} className="flex w-full items-stretch gap-3 rounded-[20px] bg-surface p-2.5 text-left shadow-[0_4px_16px_rgba(14,59,67,0.07)] active:scale-[0.99]">
                        {d ? (
                          <span className="flex w-[min(15vw,62px)] shrink-0 flex-col items-center justify-center rounded-[14px] bg-[#eaf6f0] py-2 text-[#156b55] dark:bg-primary/15 dark:text-primary">
                            <span className="text-[11px] font-semibold uppercase leading-none">{d.toLocaleDateString(locale, { month: "short" })}</span>
                            <span className="mt-1 text-[min(5.2vw,21px)] font-extrabold leading-none text-[#13304a] dark:text-accent">{d.getDate()}</span>
                            <span className="mt-1 text-[11px] font-medium leading-none">{d.toLocaleDateString(locale, { weekday: "short" })}</span>
                          </span>
                        ) : <span className="flex w-[min(15vw,62px)] shrink-0 items-center justify-center rounded-[14px] bg-[#eaf6f0] text-[#156b55] dark:bg-primary/15 dark:text-primary"><item.icon className="h-6 w-6" /></span>}
                        <span aria-hidden="true" className="my-1 w-px shrink-0 bg-[#e1ebe7] dark:bg-border" />
                        <span className="min-w-0 flex-1 py-0.5">
                          <span className="flex items-start justify-between gap-2">
                            <span className="min-w-0 text-[min(3.4vw,14px)]/[1.3] font-bold text-[#13304a] dark:text-accent">{item.title}</span>
                            {item.status ? (
                              <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold", item.status === "confirmed" ? "bg-[#dcf3e7] text-[#156b55] dark:bg-success-light dark:text-success-fg" : "bg-[#fdeccf] text-[#a8540a] dark:bg-warning-light dark:text-warning-fg")}>
                                {item.status === "confirmed" ? <CircleCheck className="h-3.5 w-3.5 fill-[#156b55] text-white dark:fill-success dark:text-surface" /> : <Clock className="h-3.5 w-3.5" />}
                                {tr(item.status === "confirmed" ? "kkConfirmed" : "kkAwaiting")}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1 flex items-center gap-1.5 text-[12px] text-[#3a5468] dark:text-accent-muted"><Clock className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{item.time ?? item.when}</span></span>
                          {item.place ? <span className="mt-0.5 flex items-start gap-1.5 text-[12px]/[1.35] text-[#3a5468] dark:text-accent-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="min-w-0 line-clamp-2 [overflow-wrap:anywhere]">{item.place}</span></span> : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-[20px] bg-surface p-3.5 shadow-[0_4px_16px_rgba(14,59,67,0.07)]">
                <p className="text-[12.5px] text-[#3a5468] dark:text-accent-subtle">{tr("kkNothingUpcoming")}</p>
                <button type="button" onClick={props.onAddAppointment} className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#e6f4ee] text-[13px] font-semibold text-[#156b55] active:scale-[0.99] dark:bg-primary/15 dark:text-primary">
                  <Plus className="h-4 w-4" />{tr("addAppointment")}
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Desktop ("SathSuwā Pet Health Dashboard desktop.png"): "Something not right?" with the pets to
          check (riskiest first, none pre-ticked — a tick read as a choice already made, Nov 27) beside the "Or try AI chat" card with the robot */}
      <div className="grid gap-4 max-lg:hidden xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.42fr)]">
        <section className={deskCard}>
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#c8f0e0] to-[#a9e4cf] text-[#156b55] shadow-[0_4px_12px_rgba(27,143,108,0.15)] dark:from-primary/15 dark:to-primary/15 dark:text-primary">
              <Stethoscope className="h-7 w-7" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <h3 className="text-[20px]/[1.3] font-bold tracking-tight text-[#13304a] dark:text-accent">{tr("snrTitle")}</h3>
                <a href="/auth/info" className="-my-1 inline-flex shrink-0 items-center gap-1.5 py-1 text-[14px] font-semibold text-[#156b55] hover:underline dark:text-primary">
                  {tr("dkLearnMore")}<ArrowRight className="h-4 w-4" />
                </a>
              </div>
              <p className="mt-0.5 max-w-2xl text-[14px]/[1.45] text-[#3a5468] dark:text-accent-muted">{tr("snrBody")}</p>
            </div>
          </div>
          {(props.petsLoading || pets.length > 0) && <div className="mt-4 grid grid-cols-2 gap-3 2xl:grid-cols-3 min-[1400px]:grid-cols-3">
            {props.petsLoading && pets.length === 0
              ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-[76px] w-full rounded-2xl" />)
              : suggestedOrder.map((pet) => (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => props.onCheckPet(pet.id)}
                  className="group relative flex min-w-0 items-center gap-3 rounded-2xl border border-[#e1ece8] bg-surface p-2 pr-3 text-left shadow-[0_2px_10px_rgba(14,59,67,0.04)] transition-all hover:-translate-y-px hover:border-[#0f5545]/50 hover:shadow-[0_6px_16px_rgba(14,59,67,0.08)] dark:border-border"
                >
                  <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="md" className="h-[52px] w-[52px] rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-[#13304a] dark:text-accent">{pet.name}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-[#3a5468] dark:text-accent-subtle">{petMeta(pet, tr)}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] group-hover:text-[#156b55] dark:text-accent-subtle" />
                </button>
              ))}
          </div>}
        </section>

        <section className="relative isolate flex flex-col overflow-hidden rounded-[24px] border border-[#cdeadc] bg-gradient-to-br from-[#f4fcf8] via-[#e9f8f1] to-[#d8f2e5] shadow-[0_6px_24px_rgba(14,59,67,0.07)] dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <div className="flex-1 p-5 pb-4">
            {latin ? <img src={aiRobot} alt="" aria-hidden="true" className="pointer-events-none absolute right-3 top-2 -z-10 h-[104px] w-auto select-none dark:hidden 2xl:h-[112px]" /> : null}
            <div className={cn("flex items-start gap-3", latin && "pr-[104px] dark:pr-0 2xl:pr-[120px]")}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#22977a] to-[#156b55] text-white shadow-[0_6px_14px_rgba(19,112,93,0.3)] dark:from-primary dark:to-primary"><MessageCircleMore className="h-6 w-6" /></span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[20px]/[1.25] font-bold text-[#13304a] dark:text-accent">{tr("orTryAiChat")}</p>
                <p className="mt-1.5 text-[14px]/[1.45] text-[#3a5468] dark:text-accent-muted">{tr("aiChatBlurb")}</p>
              </div>
            </div>
            <button type="button" onClick={props.onOpenAiChat} className="relative mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#156b55] bg-white/90 shadow-[0_4px_12px_rgba(14,59,67,0.06)] text-[15px] font-semibold text-[#156b55] transition-colors hover:bg-white dark:border-primary dark:bg-transparent dark:text-primary dark:hover:bg-primary/10">
              {tr("goToAiChat")}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="relative flex items-start gap-2.5 border-t border-[#c6e8d8] bg-[#d6f1e4]/80 px-5 py-3 pr-14 text-[13px]/[1.45] text-[#3a5468] dark:border-border dark:bg-surface-secondary dark:text-accent-muted">
            <Info className="mt-0.5 h-[18px] w-[18px] shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" />{tr("dkAiNote")}
            <SolidPaw className="absolute bottom-2 right-4 h-8 w-8 rotate-12 text-[#156b55]/15" />
          </p>
        </section>
      </div>

      {/* Your pets: four across, risk pill and last check */}
      <section className={cn(deskCard, "max-lg:hidden")}>
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2.5 text-[19px] font-bold text-[#13304a] dark:text-accent">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d6f2e5] text-[#156b55] dark:bg-primary/15 dark:text-primary"><SolidPaw className="h-5 w-5" /></span>{tr("yourPets")}
          </h3>
          <button type="button" onClick={props.onAddPet} className="inline-flex h-10 items-center gap-1.5 rounded-full border-[1.5px] border-[#bfe2d4] bg-surface px-4 text-[14px] font-semibold text-[#156b55] shadow-[0_4px_12px_rgba(14,59,67,0.06)] transition-colors hover:border-[#0f5545]/50 hover:bg-[#f3fbf7] dark:border-border dark:text-primary">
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
                  className="group flex items-start gap-3 rounded-[18px] border border-[#e1ece8] bg-surface p-3 text-left shadow-[0_3px_14px_rgba(14,59,67,0.05)] transition-all hover:-translate-y-px hover:border-[#0f5545]/40 hover:shadow-[0_6px_16px_rgba(14,59,67,0.08)] dark:border-border"
                >
                  <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="lg" className="h-[84px] w-[84px] rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[16px] font-bold text-[#13304a] dark:text-accent">{pet.name}</span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-[#3a5468] group-hover:text-[#156b55] dark:text-accent-subtle" />
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-[#3a5468] dark:text-accent-subtle">{pet.breed || pet.species} • {petAge(pet, tr)}</span>
                    <span className="mt-1.5 block">{!last && props.checksLoading ? <Skeleton className="h-[26px] w-28 rounded-full" /> : <RiskPill risk={last?.risk ?? null} tr={tr} />}</span>
                    {last ? <span className="mt-1.5 flex items-start gap-1 text-xs text-[#3a5468] dark:text-accent-faint"><Clock className="mt-px h-3.5 w-3.5 shrink-0" />{tr("lastChecked").replace("{when}", relativeDay(last.createdAt, locale))}</span> : null}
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
          {props.upcoming.length === 0 && props.upcomingLoading ? (
            <Skeleton className="h-[72px] w-full rounded-xl" />
          ) : props.upcoming.length === 0 ? (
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
            {props.checksLoading ? <Skeleton className="mt-1.5 h-12 w-36 rounded-lg" /> : (
            <ul className="mt-1.5 space-y-0.5 text-[13px] text-accent-muted">
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#08c283]" />{lowCount} {tr("lowRiskCount")}</li>
              <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#f5ae43]" />{attentionCount} {tr("needAttention")}</li>
              {uncheckedCount > 0 && <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-border-strong" />{uncheckedCount} {tr("notCheckedYetCount")}</li>}
            </ul>
            )}
          </div>
        </div>
        <Heart aria-hidden="true" className="pointer-events-none absolute bottom-3 right-6 hidden h-14 w-14 text-primary/15 lg:block" />
      </Card>
    </div>
  );
}

