import { useMemo, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Activity, ArrowDownAZ, ArrowRight, Bot, CalendarClock, CalendarDays, Cat, ChevronRight, CircleCheck, Clock, Dog, Heart,
  Lightbulb, MessageCircleMore, MoreVertical, PawPrint, Pencil, Plus, Search, ShieldCheck, Stethoscope, Trash2,
  TriangleAlert,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { EmptyState, Skeleton } from "../ui/page";
import { SortMenu } from "../ui/sort-menu";
import { relativeDay, type OverviewCheck } from "./OwnerOverview";

export type GridPet = {
  id: string;
  name: string;
  species: string;
  breed: string;
  age: string;
  sex?: string;
  weightKg: string;
  photoUrl?: string;
  nextVaccinationDate?: string;
};

type Props = {
  tr: (key: string) => string;
  locale: string;
  pets: GridPet[];
  loading: boolean;
  checks: OverviewCheck[];
  deletingPetId: string | null;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
  onCheck: (id: string) => void;
  onOpenReport: (check: OverviewCheck) => void;
  onOpenAiChat: () => void;
};

export const RISK = {
  low: { cls: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg", key: "riskLowPill", icon: CircleCheck, rank: 0 },
  moderate: { cls: "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg", key: "riskModeratePill", icon: TriangleAlert, rank: 1 },
  high: { cls: "bg-danger-light text-danger-fg", key: "riskHighPill", icon: TriangleAlert, rank: 2 },
} as const;

type SortKey = "name" | "recent" | "risk";
export const TIPS = ["petTip1", "petTip2", "petTip3", "petTip4"];

/**
 * The owner's Pets page, built to "SathSuwā Pet Health Dashboard.png":
 * header, a stats strip, two-column pet cards (photo, risk, last check, latest
 * condition, actions) with sort and search, a "Not sure what's wrong?" banner,
 * and a right column of quick actions, a health tip and "add a new pet".
 */
export function PetsGrid({ tr, locale, pets, loading, checks, deletingPetId, onAdd, onEdit, onDelete, onOpen, onCheck, onOpenReport, onOpenAiChat }: Props) {
  const [sort, setSort] = useState<SortKey>("name");
  const [query, setQuery] = useState("");
  const [tip, setTip] = useState(0);

  const latestByPet = useMemo(() => {
    const map = new Map<string, OverviewCheck>();
    // newest first, so the first seen per pet is its latest check
    [...checks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).forEach((c) => { if (!map.has(c.petId)) map.set(c.petId, c); });
    return map;
  }, [checks]);

  const isCat = (p: GridPet) => p.species.toLowerCase() === "cat";
  const healthy = pets.filter((p) => latestByPet.get(p.id)?.risk === "low").length;
  const attention = pets.filter((p) => { const r = latestByPet.get(p.id)?.risk; return r === "moderate" || r === "high"; }).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pets.filter((p) => !q || `${p.name} ${p.breed} ${p.species}`.toLowerCase().includes(q));
    return list.sort((a, b) => {
      if (sort === "recent") return (latestByPet.get(b.id)?.createdAt ?? "").localeCompare(latestByPet.get(a.id)?.createdAt ?? "");
      if (sort === "risk") {
        const ra = latestByPet.get(a.id); const rb = latestByPet.get(b.id);
        return (rb ? RISK[rb.risk].rank : -1) - (ra ? RISK[ra.risk].rank : -1);
      }
      return a.name.localeCompare(b.name, locale);
    });
  }, [pets, query, sort, latestByPet, locale]);

  // "Check now" goes to the pet that most needs it.
  const checkTarget = [...pets].sort((a, b) => {
    const ra = latestByPet.get(a.id); const rb = latestByPet.get(b.id);
    return (rb ? RISK[rb.risk].rank : 3) - (ra ? RISK[ra.risk].rank : 3);
  })[0];
  const startCheck = () => (checkTarget ? onCheck(checkTarget.id) : onAdd());

  const sexLabel = (sex?: string) => (sex === "male" ? tr("male") : sex === "female" ? tr("female") : "");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <PawPrint aria-hidden="true" className="mt-1 h-10 w-10 shrink-0 fill-primary text-primary sm:h-12 sm:w-12" strokeWidth={1.5} />
          <div>
            <h2 className="text-[22px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[22px]/[1.2]">{tr("petsPageTitle")}</h2>
            <p className="mt-1 text-[14px] text-accent-subtle">{tr("petsPageSubtitle")}</p>
          </div>
        </div>
        <Button onClick={onAdd} className="h-10 rounded-full px-6 text-[13px] shadow-sm"><Plus className="!h-5 !w-5" />{tr("addPet")}</Button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── Left: stats + pets ── */}
        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-3 items-center gap-2 rounded-2xl border border-border bg-surface p-3 shadow-xs sm:gap-4 sm:p-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr] 2xl:grid-cols-[1fr_auto_1fr_auto_1fr_auto]">
            <Stat icon={PawPrint} tone="bg-primary/10 text-primary" value={pets.length} label={tr("totalPets")} />
            <span aria-hidden="true" className="hidden h-12 w-px bg-border lg:block" />
            <Stat icon={ShieldCheck} tone="bg-primary/10 text-primary" value={healthy} label={tr("healthyLabel")} />
            <span aria-hidden="true" className="hidden h-12 w-px bg-border lg:block" />
            <Stat icon={TriangleAlert} tone="bg-[#fde9c8] text-[#c2700c] dark:bg-warning/15 dark:text-warning-fg" value={attention} label={tr("needAttention")} />
            <div className="relative hidden items-center gap-3 overflow-hidden rounded-xl bg-primary/[0.07] px-4 py-3 2xl:ml-2 2xl:flex">
              <Heart className="h-7 w-7 shrink-0 text-primary" strokeWidth={1.75} />
              <span className="whitespace-pre-line text-[13px] font-medium leading-snug text-[#0e4c5f] dark:text-accent">{tr("healthyPetsHappier")}</span>
              <PawPrint aria-hidden="true" className="ml-1 h-5 w-5 shrink-0 fill-current text-primary/25" />
            </div>
          </div>

          <div className="grid grid-cols-[1fr_auto] items-center gap-3 sm:grid-cols-[1fr_auto_15rem]">
            <h3 className="text-xl font-bold text-[#0e3b43] dark:text-accent">{tr("yourPets")}</h3>
              <SortMenu<SortKey>
                label={tr("sortBy")}
                menuLabel={tr("sortPetsBy")}
                value={sort}
                onChange={setSort}
                options={[
                  { key: "name", icon: ArrowDownAZ, label: tr("sortName"), hint: tr("sortNameHint") },
                  { key: "recent", icon: CalendarClock, label: tr("sortRecent"), hint: tr("sortRecentHint") },
                  { key: "risk", icon: TriangleAlert, label: tr("sortRisk"), hint: tr("sortRiskHint") },
                ]}
              />
              <div className="relative col-span-2 sm:col-span-1">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("searchPets")}
                  aria-label={tr("searchPets")}
                  className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-sm text-accent shadow-xs placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
          </div>

          {loading && pets.length === 0 ? (
            <div className="grid gap-5 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[230px] w-full rounded-2xl" />)}
            </div>
          ) : pets.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface shadow-xs">
              <EmptyState icon={PawPrint} title={tr("noPetsYet")} description={tr("addPetCardHint")} action={<Button onClick={onAdd}><Plus />{tr("addPet")}</Button>} />
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface shadow-xs">
              <EmptyState icon={Search} title={tr("noPetsMatch")} />
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {visible.map((pet) => {
                const last = latestByPet.get(pet.id);
                const risk = last ? RISK[last.risk] : null;
                const Species = isCat(pet) ? Cat : Dog;
                const attentionCard = last && last.risk !== "low";
                const facts = [pet.breed || tr(isCat(pet) ? "cat" : "dog"), pet.age ? `${pet.age} ${tr("ageShort")}` : "", sexLabel(pet.sex)].filter(Boolean);
                return (
                  <article
                    key={pet.id}
                    className={cn(
                      "flex flex-col rounded-2xl border bg-surface p-4 shadow-xs transition-shadow hover:shadow-md",
                      attentionCard ? "border-[#f3d9a9] bg-[#fffbf4] dark:border-warning/40 dark:bg-surface" : "border-border",
                    )}
                  >
                    <div className="flex gap-4">
                      <button type="button" onClick={() => onOpen(pet.id)} className="h-[116px] w-[112px] shrink-0 overflow-hidden rounded-xl" aria-label={pet.name}>
                        {pet.photoUrl ? (
                          <img src={pet.photoUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat(pet) ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}>
                            <Species className="h-12 w-12" strokeWidth={1.6} />
                          </span>
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <button type="button" onClick={() => onOpen(pet.id)} className="truncate text-left text-lg font-bold text-[#0e3b43] hover:text-primary dark:text-accent">{pet.name}</button>
                          <PetMenu tr={tr} disabled={deletingPetId === pet.id} onEdit={() => onEdit(pet.id)} onDelete={() => onDelete(pet.id)} />
                        </div>
                        <p className="truncate text-[13px] text-accent-subtle">{facts.join("  •  ")}</p>

                        {risk ? (
                          <span className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", risk.cls)}>
                            <risk.icon className="h-3.5 w-3.5" />{tr(risk.key)}
                          </span>
                        ) : (
                          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-surface-tertiary px-2.5 py-1 text-xs font-semibold text-accent-muted">
                            <Clock className="h-3.5 w-3.5" />{tr("notCheckedYet")}
                          </span>
                        )}

                        {last ? (
                          <>
                            <p className="mt-2 flex items-center gap-1.5 text-xs text-accent-subtle">
                              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-accent-faint" />
                              {tr("lastChecked").replace("{when}", relativeDay(last.createdAt, locale))}
                            </p>
                            <button
                              type="button"
                              onClick={() => onOpenReport(last)}
                              className="mt-2 flex w-full items-center gap-2 rounded-lg bg-surface-secondary px-3 py-1.5 text-left text-[13px] font-medium text-[#0e4c5f] transition-colors hover:bg-surface-tertiary dark:text-accent"
                            >
                              <PawPrint className="h-4 w-4 shrink-0 fill-current text-primary" />
                              <span className="min-w-0 flex-1 truncate">{last.title}</span>
                              <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
                            </button>
                          </>
                        ) : (
                          <p className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs text-accent-faint">{tr("noHealthDataYet")}</p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <Button variant="outline" onClick={() => onOpen(pet.id)} className="h-9 rounded-full border-border-strong text-[#0e3b43] hover:bg-surface-secondary dark:text-accent">{tr("viewProfile")}</Button>
                      <Button onClick={() => onCheck(pet.id)} className="h-9 rounded-full"><Activity />{last ? tr("healthCheckShort") : tr("startHealthCheck")}</Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Not sure what's wrong? */}
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-primary/25 text-primary"><Heart className="h-6 w-6" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("notSureWrong")}</p>
              <p className="text-[13px] text-accent-subtle">{tr("notSureWrongDesc")}</p>
            </div>
            <Button variant="outline" onClick={startCheck} className="h-10 w-full rounded-full border-primary/50 px-6 text-primary hover:bg-primary/5 sm:w-auto">{tr("checkNow")}<ArrowRight /></Button>
          </div>
        </div>

        {/* ── Right column ── */}
        <aside className="space-y-5">
          <section className="rounded-2xl border border-border bg-surface-secondary p-4">
            <h3 className="flex items-center gap-3 px-1 py-1 text-lg font-bold text-[#0e3b43] dark:text-accent">
              <Stethoscope className="h-6 w-6 text-primary" />{tr("quickActions")}
            </h3>
            <div className="mt-3 space-y-3">
              <QuickAction icon={Bot} title={tr("aiHealthCheck")} body={tr("aiHealthCheckDesc")} onClick={startCheck} />
              <QuickAction icon={MessageCircleMore} title={tr("navAiChat")} body={tr("aiChatQuickDesc")} onClick={onOpenAiChat} />
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
            <div className="flex items-center gap-3">
              <Lightbulb className="h-6 w-6 text-primary" />
              <h3 className="flex-1 text-[16px] font-bold text-[#0e3b43] dark:text-accent">{tr("petHealthTips")}</h3>
              <button type="button" onClick={() => setTip((i) => (i + 1) % TIPS.length)} aria-label={tr("nextTip")} className="rounded-full p-1.5 text-accent-subtle transition-colors hover:bg-surface-secondary hover:text-primary">
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex items-center gap-4">
              <span aria-hidden="true" className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <PawPrint className="h-8 w-8 fill-current text-primary" />
                <Heart className="absolute bottom-2 right-1.5 h-4 w-4 fill-surface text-primary" />
              </span>
              <p className="text-sm leading-relaxed text-accent-muted" aria-live="polite">{tr(TIPS[tip])}</p>
            </div>
          </section>

          <button type="button" onClick={onAdd} className="flex w-full items-center gap-3 rounded-2xl bg-primary/[0.09] p-4 text-left transition-colors hover:bg-primary/[0.13]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><PawPrint className="h-5 w-5 fill-current" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[#0e3b43] dark:text-accent">{tr("needNewPet")}</span>
              <span className="block text-xs text-accent-subtle">{tr("needNewPetDesc")}</span>
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg shadow-sm"><Plus className="h-5 w-5" /></span>
          </button>
        </aside>
      </div>
    </div>
  );
}

export function Stat({ icon: Icon, tone, value, label }: { icon: typeof PawPrint; tone: string; value: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:gap-4 sm:px-2 sm:text-left">
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full sm:h-14 sm:w-14", tone)}><Icon className="h-5 w-5 sm:h-7 sm:w-7" /></span>
      <span className="min-w-0">
        <span className="block text-xl font-bold leading-tight text-[#0e3b43] tabular-nums dark:text-accent sm:text-2xl">{value}</span>
        <span className="block text-xs text-accent-subtle sm:whitespace-nowrap sm:text-sm">{label}</span>
      </span>
    </div>
  );
}

export function QuickAction({ icon: Icon, title, body, onClick }: { icon: typeof PawPrint; title: string; body: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center gap-4 rounded-xl bg-surface p-4 text-left shadow-xs transition-shadow hover:shadow-md">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-bold text-[#0e3b43] dark:text-accent">{title}</span>
        <span className="block text-[13px] text-accent-subtle">{body}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-accent-faint group-hover:text-primary" />
    </button>
  );
}

function PetMenu({ tr, disabled, onEdit, onDelete }: { tr: (k: string) => string; disabled: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={tr("moreActions")} className="-mr-1 rounded-full p-1.5 text-accent-subtle outline-none transition-colors hover:bg-surface-secondary hover:text-accent focus-visible:ring-2 focus-visible:ring-primary">
        <MoreVertical className="h-5 w-5" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[160px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          <DropdownMenu.Item onSelect={onEdit} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-accent outline-none data-[highlighted]:bg-surface-secondary">
            <Pencil className="h-4 w-4 text-primary" />{tr("edit")}
          </DropdownMenu.Item>
          <DropdownMenu.Item disabled={disabled} onSelect={onDelete} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-danger-fg outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-danger-light">
            <Trash2 className="h-4 w-4" />{tr("delete")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
