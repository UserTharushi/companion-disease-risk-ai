import type { ReactNode } from "react";
import {
  ArrowRight, Calendar, CalendarDays, ChartColumn, ChevronRight, CircleCheck, CirclePlus, ClipboardCheck, Heart,
  MessageCircleMore, PawPrint, Plus, ShieldPlus, Stethoscope, Trash2, TriangleAlert, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { EmptyState, GreetingHeader, Skeleton } from "../ui/page";
import { PetAvatar } from "../PetAvatar";
import petsCutout from "../../assets/images/pets-cutout.png";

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
    return <span className="inline-flex items-center whitespace-nowrap rounded-full bg-surface-tertiary px-2.5 py-1 text-xs font-medium text-accent-subtle">{tr("notCheckedYet")}</span>;
  }
  const style = {
    low: { cls: "bg-[#dff4ec] text-[#17734f] dark:bg-success-light dark:text-success-fg", icon: CircleCheck, key: "riskLowPill" },
    moderate: { cls: "bg-[#fde9c8] text-[#b45309] dark:bg-warning-light dark:text-warning-fg", icon: TriangleAlert, key: "riskModeratePill" },
    high: { cls: "bg-danger-light text-danger-fg", icon: TriangleAlert, key: "riskHighPill" },
  }[risk];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", style.cls)}>
      <style.icon className="h-3.5 w-3.5" />{tr(style.key)}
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

function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl border border-border bg-surface px-4 py-4 shadow-xs sm:px-5", className)}>{children}</section>;
}

function CardHeader({ title, icon: Icon, action }: { title: string; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-[16px] font-bold text-[#0e4c5f] dark:text-accent">
        {Icon && <Icon className="h-5 w-5 text-primary" />}{title}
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

  return (
    <div className="space-y-3.5 animate-in">
      <GreetingHeader greeting={greeting} name={props.firstName} subtitle={tr("ownerDashSubtitle")} />

      {props.notices}

      {/* ── Phones (per "SathSuwā Pet Care Dashboard mobile.png") ── */}
      <div className="space-y-4 lg:hidden">
        <section className="relative isolate overflow-hidden rounded-[22px] border border-[#d6ebe4] bg-gradient-to-br from-[#f1faf7] to-[#e4f3ec] p-4 shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3aa892] to-[#117365] text-white shadow-sm">
              <ShieldPlus className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px]/[1.25] font-bold text-[#0e4c5f] dark:text-accent">{tr("snrTitle")}</h3>
              <p className="mt-1 text-[12px] leading-snug text-accent-subtle">{tr("snrBody")}</p>
            </div>
          </div>
          <div className="-mb-4 -mr-4 mt-1 flex items-end justify-between gap-2">
            <Button
              className="mb-4 h-10 shrink-0 rounded-full px-5 text-[13.5px] shadow-[0_6px_16px_rgba(17,115,101,0.22)] transition-transform active:scale-[0.98]"
              onClick={() => (suggestedOrder[0] ? props.onCheckPet(suggestedOrder[0].id) : props.onAddPet())}
            >
              {tr("startHealthCheck")}<ArrowRight />
            </Button>
            <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none w-[42%] max-w-[180px] shrink-0" />
          </div>
        </section>

        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-[#0e4c5f] dark:text-accent">{tr("yourPets")}</h3>
            <button type="button" onClick={props.onManagePets ?? props.onAddPet} className="-my-2 inline-flex items-center gap-1 py-2.5 text-[13px] font-semibold text-primary">
              {tr("managePets")}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
          {props.petsLoading && pets.length === 0 ? (
            <div className="space-y-2.5">{[0, 1].map((i) => <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />)}</div>
          ) : (
            <div className="space-y-2.5">
              {pets.map((pet) => (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => props.onOpenPet(pet.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#e3efea] bg-surface p-2 pr-3 text-left shadow-[0_2px_10px_rgba(14,59,67,0.04)] transition-transform active:scale-[0.99] dark:border-border"
                >
                  <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="lg" className="h-11 w-11 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold text-[#0e3b43] dark:text-accent">{pet.name}</span>
                    <span className="block truncate text-[12px] text-accent-subtle">{petMeta(pet, tr)}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-accent-faint" />
                </button>
              ))}
              <button
                type="button"
                onClick={props.onAddPet}
                className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#bcdccf] bg-transparent p-2 pr-3 text-left transition-colors active:bg-primary/5 dark:border-border-strong"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f2ec] text-primary dark:bg-primary/15"><Plus className="h-6 w-6" strokeWidth={2.5} /></span>
                <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-primary">{pets.length ? tr("notListedAddPet") : tr("addPet")}</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-primary/60" />
              </button>
            </div>
          )}
        </section>

        <section className="relative isolate overflow-hidden rounded-[22px] border border-[#d6ebe4] bg-[#f3faf7] p-4 dark:border-border dark:bg-surface-tertiary">
          <PawPrint aria-hidden="true" className="absolute right-4 top-4 -z-10 h-7 w-7 rotate-12 fill-current text-primary/15" />
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#d7efe7] text-primary dark:bg-primary/15"><MessageCircleMore className="h-6 w-6" /></span>
            <div className="min-w-0">
              <p className="text-[14.5px] font-bold text-[#0e4c5f] dark:text-accent">{tr("orTryAiChat")}</p>
              <p className="mt-0.5 text-[12px] text-accent-subtle">{tr("aiChatBlurb")}</p>
            </div>
          </div>
          <Button variant="outline" onClick={props.onOpenAiChat} className="mt-3 h-10 w-full rounded-full border-[1.5px] border-primary bg-transparent text-[13.5px] font-semibold text-primary hover:bg-primary/5">
            {tr("goToAiChat")}<ArrowRight />
          </Button>
        </section>
      </div>

      {/* Something not right? + AI chat */}
      <section className="relative isolate overflow-hidden rounded-2xl border border-[#d6ebe4] max-lg:hidden bg-gradient-to-br from-[#f1faf7] to-[#e7f5f0] px-4 py-4 dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary sm:px-5">
        <CornerBlob />
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <div className="flex items-start gap-4">
              <span className="flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3aa892] to-[#1d8a76] text-white shadow-sm">
                <Stethoscope className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-[#0e4c5f] dark:text-accent sm:text-[19px]">{tr("snrTitle")}</h3>
                <p className="mt-0.5 max-w-xl text-[13px] leading-relaxed text-accent-subtle">{tr("snrBody")}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))]">
              {props.petsLoading && pets.length === 0
                ? [0, 1].map((i) => <Skeleton key={i} className="h-[68px] w-full rounded-xl" />)
                : suggestedOrder.slice(0, 4).map((pet, index) => (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => props.onCheckPet(pet.id)}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl border bg-surface p-2 text-left shadow-xs transition-colors hover:border-primary",
                      index === 0 ? "border-primary/70 ring-1 ring-primary/30" : "border-border",
                    )}
                  >
                    <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="md" className="h-11 w-11 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-accent">{pet.name}</span>
                      <span className="block truncate text-xs text-accent-faint">{petMeta(pet, tr)}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint group-hover:text-primary" />
                  </button>
                ))}
            </div>
            <button type="button" onClick={props.onAddPet} className="mt-1 inline-flex items-center gap-2 py-2.5 text-sm font-medium text-[#0e4c5f] hover:text-primary dark:text-accent">
              <CirclePlus className="h-5 w-5 text-primary" />{pets.length ? tr("notListedAddPet") : tr("addPet")}
            </button>
          </div>

          <div className="relative border-t border-[#d6ebe4] pt-5 dark:border-border xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#d7efe7] text-primary dark:bg-primary/15"><MessageCircleMore className="h-6 w-6" /></span>
              <div>
                <p className="text-[16px] font-bold text-[#0e4c5f] dark:text-accent">{tr("orTryAiChat")}</p>
                <p className="mt-1 text-[13px] text-accent-subtle">{tr("aiChatBlurb")}</p>
              </div>
            </div>
            <Button variant="outline" onClick={props.onOpenAiChat} className="mt-4 h-9 w-full rounded-full border-[1.5px] border-primary bg-transparent font-semibold text-primary hover:bg-primary/5 sm:w-auto sm:px-8">
              {tr("goToAiChat")}<ArrowRight />
            </Button>
            <Heart aria-hidden="true" className="pointer-events-none absolute -bottom-1 right-2 hidden h-10 w-10 text-primary/25 xl:block" />
          </div>
        </div>
      </section>

      {/* Your pets */}
      <Card className="max-lg:hidden">
        <CardHeader
          title={tr("yourPets")}
          action={<button type="button" onClick={props.onAddPet} className="-my-2 inline-flex items-center gap-1.5 py-2.5 text-sm font-semibold text-[#0e4c5f] hover:text-primary dark:text-accent"><Plus className="h-4 w-4" />{tr("addPet")}</button>}
        />
        {props.petsLoading && pets.length === 0 ? (
          <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[96px] w-full rounded-xl" />)}</div>
        ) : pets.length === 0 ? (
          <EmptyState icon={PawPrint} title={tr("noPetsYet")} description={tr("noPetsDesc")} action={<Button onClick={props.onAddPet}><Plus />{tr("addPet")}</Button>} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
            {pets.map((pet) => {
              const last = latestByPet.get(pet.id);
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => props.onOpenPet(pet.id)}
                  className="group flex items-start gap-3 rounded-xl border border-border bg-surface p-2.5 text-left transition-colors hover:border-border-strong hover:shadow-sm"
                >
                  <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoUrl} size="lg" className="h-[68px] w-[68px] rounded-xl" />
                  <span className="min-w-0 flex-1 pt-0.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-accent">{pet.name}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint group-hover:text-primary" />
                    </span>
                    <span className="block truncate text-xs text-accent-faint">{pet.breed || pet.species} • {pet.age} {tr("ageShort")}</span>
                    <span className="mt-1.5 block"><RiskPill risk={last?.risk ?? null} tr={tr} /></span>
                    {last && <span className="mt-1 block truncate text-xs text-accent-faint">{tr("lastChecked").replace("{when}", relativeDay(last.createdAt, locale))}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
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

