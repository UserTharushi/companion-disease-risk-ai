import { useMemo, useState, type ReactNode } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Activity, ArrowDownAZ, ArrowRight, Check, Filter, BriefcaseMedical, CalendarClock, CalendarDays, Cat, ChevronRight, CircleCheck, Clock, Dog, Heart,
  Lightbulb, MoreHorizontal, Mars, MessageCircleMore, MoreVertical, PawPrint, Pencil, Plus, Search, ShieldCheck, Trash2,
  TriangleAlert, Venus, Zap,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { EmptyState, Skeleton } from "../ui/page";
import { SortMenu } from "../ui/sort-menu";
import { relativeDay, type OverviewCheck } from "./OwnerOverview";
import { useIsPhone } from "../../lib/use-phone";
import mypetsHeroArt from "../../assets/images/mypets-hero-kk.webp";
import { PhoneArtHero } from "../ui/phone-art-hero";
import { SolidPaw } from "../ui/solid-paw";
import { MyPetsBanner } from "./OwnerDesk";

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
  checksLoading: boolean;
  checks: OverviewCheck[];
  deletingPetId: string | null;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
  onCheck: (id: string) => void;
  onOpenReport: (check: OverviewCheck) => void;
  onOpenAiChat: () => void;
  /** Desktop: "Book Checkup" on a pet that has never been checked (opens the clinic finder). */
  onBook: () => void;
};

/** Desktop pill tones from the Nov 20 PNGs (moderate amber, high soft red). */
const DESK_RISK = {
  low: "bg-[#d9f3e7] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
  moderate: "bg-[#fde3b0] text-[#b4530a] dark:bg-warning/15 dark:text-warning-fg",
  high: "bg-[#fcd9d9] text-[#c42b2b] dark:bg-danger/15 dark:text-danger-fg",
} as const;

export const RISK = {
  low: { cls: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg", key: "riskLowPill", icon: CircleCheck, rank: 0 },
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
export function PetsGrid({ tr, locale, pets, loading, checksLoading, checks, deletingPetId, onAdd, onEdit, onDelete, onOpen, onCheck, onOpenAiChat }: Props) {
  const [sort, setSort] = useState<SortKey>("name");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "attention" | "healthy">("all");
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
    const list = pets.filter((p) => {
      if (q && !`${p.name} ${p.breed} ${p.species}`.toLowerCase().includes(q)) return false;
      const r = latestByPet.get(p.id)?.risk;
      if (filter === "healthy") return r === "low";
      if (filter === "attention") return r === "moderate" || r === "high";
      return true;
    });
    return list.sort((a, b) => {
      if (sort === "recent") return (latestByPet.get(b.id)?.createdAt ?? "").localeCompare(latestByPet.get(a.id)?.createdAt ?? "");
      if (sort === "risk") {
        const ra = latestByPet.get(a.id); const rb = latestByPet.get(b.id);
        return (rb ? RISK[rb.risk].rank : -1) - (ra ? RISK[ra.risk].rank : -1);
      }
      return a.name.localeCompare(b.name, locale);
    });
  }, [pets, query, sort, filter, latestByPet, locale]);

  // "Check now" goes to the pet that most needs it.
  const checkTarget = [...pets].sort((a, b) => {
    const ra = latestByPet.get(a.id); const rb = latestByPet.get(b.id);
    return (rb ? RISK[rb.risk].rank : 3) - (ra ? RISK[ra.risk].rank : 3);
  })[0];
  const startCheck = () => (checkTarget ? onCheck(checkTarget.id) : onAdd());

  const sexLabel = (sex?: string) => (sex === "male" ? tr("male") : sex === "female" ? tr("female") : "");
  const isPhone = useIsPhone();
  const latin = locale.startsWith("en");
  const deskAction = "h-auto min-h-10 min-w-0 whitespace-normal rounded-full bg-[#156b55] px-3 py-1.5 text-center text-[15px] font-semibold leading-tight shadow-[0_6px_16px_rgba(19,108,98,0.25)] hover:brightness-105 dark:from-primary dark:to-primary";

  if (isPhone) {
    // Phones: "SathSuwā Pet Health Dashboard (2).png" — the design's art under the floating header with "Add Pet +" in it,
    // search + Filter (sort), All / Need Attention / Healthy pills with counts, then one card per pet: photo, name + sex,
    // breed • age • sex, the real risk pill, when it was last checked, and View Details; ⋮ holds health check / edit / delete.
    const chip = (on: boolean) => cn("inline-flex h-9 min-w-0 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[min(3.2vw,13px)] font-semibold active:scale-[0.98]", on ? "bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.25)] dark:bg-primary dark:text-[#04211c]" : "bg-surface text-[#123a48] shadow-[0_2px_10px_rgba(14,59,67,0.07)] dark:text-accent");
    return (
      <div className="space-y-3.5">
        <PhoneArtHero
          art={mypetsHeroArt} icon={null} height={51.06} clear={52} stroke={false}
          title={tr("petsPageTitle")} subtitle={tr("petsPageSubtitle")}
          titleClass="text-[min(6vw,24px)]/[1.12]"
          footer={<button type="button" onClick={onAdd} className="mt-2.5 inline-flex h-9 items-center gap-2 rounded-full bg-[#156b55] px-4 text-[13px] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.28)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">{tr(latin ? "dkAddPet" : "phAddPet")}<Plus className="h-[18px] w-[18px]" strokeWidth={2.4} /></button>}
        />

        <div className="flex items-center gap-2.5">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#123a48] dark:text-accent-muted" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("mpSearch")} aria-label={tr("searchPets")}
              className="h-11 w-full rounded-full border border-[#e6eeeb] bg-surface pl-11 pr-3 text-[13px] text-accent shadow-[0_4px_14px_rgba(14,59,67,0.06)] placeholder:text-[#7b8b96] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-border" />
          </div>
          <SortMenu<SortKey>
            className="[&>span:first-child]:sr-only [&_button]:h-11 [&_button]:rounded-full [&_button]:border-[#e6eeeb] [&_button]:bg-surface [&_button]:px-3.5 [&_button]:text-[13px] [&_button]:shadow-[0_4px_14px_rgba(14,59,67,0.06)] dark:[&_button]:border-border"
            label={tr("kkFilter")} menuLabel={tr("sortPetsBy")} value={sort} onChange={setSort} triggerIcon={Filter}
            options={[
              { key: "name", icon: ArrowDownAZ, label: tr("sortName"), hint: tr("sortNameHint") },
              { key: "recent", icon: CalendarClock, label: tr("sortRecent"), hint: tr("sortRecentHint") },
              { key: "risk", icon: TriangleAlert, label: tr("sortRisk"), hint: tr("sortRiskHint") },
            ]}
          />
        </div>

        <div role="radiogroup" aria-label={tr("filterAll")} className={cn("flex gap-2", latin ? "overflow-x-auto [scrollbar-width:none]" : "flex-wrap")}>
          <button type="button" role="radio" aria-checked={filter === "all"} onClick={() => setFilter("all")} className={chip(filter === "all")}>{tr("filterAll")} ({pets.length})</button>
          <button type="button" role="radio" aria-checked={filter === "attention"} onClick={() => setFilter("attention")} className={chip(filter === "attention")}>
            <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f5a524] text-[12px] font-extrabold text-white">!</span>{tr("needAttention")} ({attention})
          </button>
          <button type="button" role="radio" aria-checked={filter === "healthy"} onClick={() => setFilter("healthy")} className={chip(filter === "healthy")}>
            <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1d9a63] text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>{tr("healthyLabel")} ({healthy})
          </button>
        </div>

        {loading && pets.length === 0 ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[124px] w-full rounded-[22px]" />)}</div>
        ) : pets.length === 0 ? (
          <div className="rounded-[22px] border border-border bg-surface shadow-xs">
            <EmptyState icon={PawPrint} title={tr("noPetsYet")} description={tr("addPetCardHint")} action={<Button onClick={onAdd}><Plus />{tr("addPet")}</Button>} />
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-[22px] border border-border bg-surface shadow-xs"><EmptyState icon={Search} title={tr("noPetsMatch")} /></div>
        ) : (
          <ul className="space-y-3">
            {visible.map((pet) => {
              const last = latestByPet.get(pet.id);
              const risk = last ? RISK[last.risk] : null;
              const Species = isCat(pet) ? Cat : Dog;
              const facts = [pet.breed || tr(isCat(pet) ? "cat" : "dog"), pet.age ? tr(Number(pet.age) === 1 ? "phAge1" : "phAgeN").replace("{n}", String(pet.age)) : "", sexLabel(pet.sex)].filter(Boolean);
              return (
                <li key={pet.id} className="relative rounded-[22px] border border-[#edf3f1] bg-surface p-3 shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border-border">
                  <div className="flex items-stretch gap-3.5">
                    <button type="button" onClick={() => onOpen(pet.id)} aria-label={pet.name} className="block h-[min(20vw,80px)] w-[min(20vw,80px)] shrink-0 self-center overflow-hidden rounded-[16px]">
                      {pet.photoUrl ? <img src={pet.photoUrl} alt="" className="h-full w-full object-cover" /> : (
                        <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat(pet) ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}><Species className="h-9 w-9" strokeWidth={1.6} /></span>
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => onOpen(pet.id)} className="flex min-w-0 max-w-full items-center gap-1.5 pr-9 text-left">
                        <span className="truncate text-[min(3.7vw,15px)]/[1.25] font-bold text-[#123a48] dark:text-accent">{pet.name}</span>
                        {pet.sex === "female" ? <Venus aria-label={tr("female")} className="h-[18px] w-[18px] shrink-0 text-[#d6457a]" strokeWidth={2.4} /> : pet.sex === "male" ? <Mars aria-label={tr("male")} className="h-[18px] w-[18px] shrink-0 text-[#1d6fb0]" strokeWidth={2.4} /> : null}
                      </button>
                      <p className="mt-0.5 truncate text-[min(3vw,12.5px)] text-[#3d5668] dark:text-accent-muted">{facts.join(" • ")}</p>
                      {/* The risk pill gets the whole text column, so the full label always fits inside it */}
                      <div className="mt-1.5">
                        {risk
                          ? <span className={cn("inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px]/[1.3] font-semibold", DESK_RISK[last!.risk])}><risk.icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} /><span className="min-w-0">{tr(latin ? risk.key : `riskWord_${last!.risk}`)}</span></span>
                          : checksLoading ? <Skeleton className="h-6 w-24 rounded-full" />
                          : <span className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-full bg-[#e8eef5] px-2.5 py-1 text-[11.5px]/[1.3] font-medium text-[#3d5470] dark:bg-surface-secondary dark:text-accent-muted"><CalendarDays className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0">{tr("phNotChecked")}</span></span>}
                      </div>
                    </div>
                  </div>
                  {/* Foot: when it was last checked | View Details */}
                  <div className="mt-2.5 flex items-center gap-2 border-t border-[#edf2f0] pt-2 dark:border-border">
                    <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[11.5px] text-[#3d5668] dark:text-accent-muted"><Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{last ? relativeDay(last.createdAt, locale) : tr("phNotChecked")}</span></p>
                    <button type="button" onClick={() => onOpen(pet.id)} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#e3f4ec] px-3 text-[12px] font-semibold text-[#156b55] active:scale-[0.98] dark:bg-primary/15 dark:text-primary">
                      <span>{tr("dkViewDetails")}</span><ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  </div>
                  <PetPhoneMore tr={tr} icon className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-[#123a48] dark:text-accent" disabled={deletingPetId === pet.id} onCheck={() => onCheck(pet.id)} onEdit={() => onEdit(pet.id)} onDelete={() => onDelete(pet.id)} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  const sortMenu = (
    <SortMenu<SortKey>
      className="[&_button]:h-11 [&_button]:rounded-xl [&_button]:border-[#dfe8e5] [&_button]:bg-surface [&>span:first-child]:text-[14px] [&>span:first-child]:text-[#3d5868] dark:[&_button]:border-border"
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
  );

  // Desktop ("SathSuwā Pet Health Dashboard (1) desktop.png", without its greeting: the Overview already
  // has one): stat tiles that filter the list, "Your Pets" with sort / search / Add Pet, two-column pet
  // cards, and a right column of quick actions, a health tip and "Need to add a new pet?".
  return (
    <div className="space-y-6">
    <MyPetsBanner title={tr("dkMyPets")} subtitle={tr("dkMyPetsSub")} />
    <div className="grid grid-cols-1 gap-5 min-[1400px]:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_370px]">
      <div className="min-w-0 space-y-5">
        <div role="radiogroup" aria-label={tr("filterAll")} className="grid grid-cols-3 gap-3 2xl:grid-cols-4">
          <StatTile on={filter === "all"} onClick={() => setFilter("all")} icon={<SolidPaw className="h-8 w-8" />} tone="bg-[#c9f0de] text-[#156b55] dark:bg-primary/15 dark:text-primary" value={pets.length} label={tr("totalPets")} />
          <StatTile on={filter === "healthy"} onClick={() => setFilter("healthy")} icon={<ShieldCheck className="h-9 w-9 fill-[#1d706a] text-white dark:fill-primary dark:text-surface" strokeWidth={1.8} />} tone="bg-[#c9f0de] dark:bg-primary/15" value={healthy} label={tr("healthyLabel")} />
          <StatTile on={filter === "attention"} onClick={() => setFilter("attention")} icon={<TriangleAlert className="h-8 w-8" strokeWidth={2.2} />} tone="bg-[#fbcb5c] text-[#9a4a05] dark:bg-warning/15 dark:text-warning-fg" value={attention} label={tr("needAttention")} />
          <div aria-hidden="true" className="hidden items-center gap-3 rounded-[20px] bg-gradient-to-br from-[#edf9f3] to-[#dff4ea] px-4 py-2.5 shadow-[0_4px_18px_rgba(14,59,67,0.07)] dark:from-surface-tertiary dark:to-surface-tertiary 2xl:flex">
            <span className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#d3f0e2] dark:bg-primary/15"><Heart className="h-8 w-8 text-[#156b55] dark:text-primary" strokeWidth={2} /></span>
            <span className="whitespace-pre-line text-[15px]/[1.35] font-medium text-[#0e3b43] dark:text-accent">{tr("healthyPetsHappier")}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <h3 className="mr-auto flex items-center gap-2.5 text-[26px] font-bold tracking-tight text-[#0e3b43] dark:text-accent">
            <SolidPaw className="h-8 w-8 text-[#0e3b43] dark:text-primary" />
            <span className="relative">{tr("dkYourPets")}<span aria-hidden="true" className="absolute -bottom-2.5 left-0 flex gap-1.5"><span className="h-[3px] w-6 rounded-full bg-[#1b8f6c] dark:bg-primary" /><span className="h-[3px] w-12 rounded-full bg-[#1b8f6c] dark:bg-primary" /></span></span>
          </h3>
          {sortMenu}
          <div className="relative w-[220px] min-w-0 2xl:w-[250px]">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#3d5868] dark:text-accent-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("searchPets")}
              aria-label={tr("searchPets")}
              className="h-11 w-full rounded-full border border-[#dfe8e5] bg-surface pl-11 pr-4 text-sm text-accent shadow-xs placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-border"
            />
          </div>
          <Button onClick={onAdd} className="h-11 rounded-full bg-[#156b55] px-5 text-[15px] font-semibold shadow-[0_8px_18px_rgba(19,112,93,0.28)] hover:brightness-105 dark:from-primary dark:to-primary"><Plus className="!h-5 !w-5" />{tr("dkAddPet")}</Button>
        </div>

        {loading && pets.length === 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[210px] w-full rounded-[22px]" />)}
          </div>
        ) : pets.length === 0 ? (
          <div className="rounded-[22px] border border-border bg-surface shadow-xs">
            <EmptyState icon={PawPrint} title={tr("noPetsYet")} description={tr("addPetCardHint")} action={<Button onClick={onAdd}><Plus />{tr("addPet")}</Button>} />
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-[22px] border border-border bg-surface shadow-xs">
            <EmptyState icon={Search} title={tr("noPetsMatch")} />
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {visible.map((pet) => {
              const last = latestByPet.get(pet.id);
              const risk = last ? RISK[last.risk] : null;
              const Species = isCat(pet) ? Cat : Dog;
              const facts = [pet.breed || tr(isCat(pet) ? "cat" : "dog"), pet.age ? `${pet.age} ${tr("ageShort")}` : "", sexLabel(pet.sex)].filter(Boolean);
              return (
                <article key={pet.id} className="flex flex-col rounded-[22px] border border-[#e8f1ed] bg-surface p-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] transition-shadow hover:shadow-[0_10px_28px_rgba(14,59,67,0.11)] dark:border-border">
                  <div className="flex items-start gap-4">
                    <div className="relative shrink-0">
                      <button type="button" onClick={() => onOpen(pet.id)} className={cn("block overflow-hidden rounded-2xl", latin ? "h-[122px] w-[146px]" : "h-[104px] w-[104px]")} aria-label={pet.name}>
                        {pet.photoUrl ? (
                          <img src={pet.photoUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
                        ) : (
                          <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat(pet) ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}>
                            <Species className="h-12 w-12" strokeWidth={1.6} />
                          </span>
                        )}
                      </button>
                      <button type="button" onClick={() => onEdit(pet.id)} aria-label={tr("edit")} title={tr("edit")} className="absolute -bottom-1.5 -right-1.5 flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-white bg-[#156b55] text-white shadow-sm transition-colors hover:bg-[#0f5545] dark:border-surface dark:bg-primary">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="min-w-0 flex-1 pt-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => onOpen(pet.id)} className="flex min-w-0 items-center gap-1.5 text-left text-[20px] font-bold text-[#0e3b43] hover:text-[#156b55] dark:text-accent">
                          <span className="truncate">{pet.name}</span>
                          {pet.sex === "female" ? <Venus aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-[#d6457a]" /> : pet.sex === "male" ? <Mars aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-[#1d6fb0]" /> : null}
                        </button>
                        <PetMenu tr={tr} disabled={deletingPetId === pet.id} onEdit={() => onEdit(pet.id)} onDelete={() => onDelete(pet.id)} />
                      </div>
                      <p title={facts.join(" • ")} className="mt-1 truncate text-[14.5px]/[1.4] text-[#4b6475] dark:text-accent-subtle">{facts.join(" • ")}</p>
                      {risk ? (
                        <span className={cn("mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[14px] font-semibold leading-tight", DESK_RISK[last!.risk])}>
                          <risk.icon className="h-4 w-4" strokeWidth={2.4} />{tr(risk.key)}
                        </span>
                      ) : checksLoading ? <Skeleton className="mt-2 h-8 w-36 rounded-full" /> : (
                        <span className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#dcf4ea] px-3.5 py-1.5 text-[14px] font-semibold leading-tight text-[#156b55] dark:bg-surface-tertiary dark:text-accent-muted">
                          <Clock className="h-4 w-4 shrink-0" /><span className="truncate">{tr(latin ? "notCheckedYet" : "phNotChecked")}</span>
                        </span>
                      )}
                      {last ? (
                        <p className="mt-2 flex min-w-0 items-center gap-1.5 text-[13px] text-[#4b6475] dark:text-accent-subtle">
                          <CalendarDays className="h-4 w-4 shrink-0" /><span className="truncate">{tr("lastChecked").replace("{when}", relativeDay(last.createdAt, locale))}</span>
                        </p>
                      ) : (
                        <p className="mt-2 flex min-w-0 items-center gap-1.5 text-[13px] text-[#4b6475] dark:text-accent-subtle">
                          <CalendarDays className="h-4 w-4 shrink-0" /><span className="truncate" title={tr("noHealthDataYet")}>{tr("dkNoChecksYet")}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Every card: View Profile + Health Check (owner asked for the same two buttons on all cards). */}
                  <div className="mt-auto grid grid-cols-2 gap-3 pt-4">
                    <Button variant="outline" onClick={() => onOpen(pet.id)} className="h-auto min-h-10 whitespace-normal rounded-full border-[1.5px] border-[#bfe3d5] !bg-surface px-3 py-1.5 text-center text-[15px] font-semibold leading-tight text-[#0e3b43] hover:!bg-[#f3fbf7] dark:border-border dark:text-accent"><SolidPaw className="h-4 w-4" />{tr("dkViewProfile")}</Button>
                    <Button onClick={() => onCheck(pet.id)} className={deskAction}><Activity />{tr("dkHealthCheck")}</Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right column (below 1400px: a row under the list, so the pet cards keep their width) */}
      <aside className="grid content-start gap-5 md:grid-cols-2 xl:grid-cols-3 min-[1400px]:grid-cols-1">
        <section className="rounded-[22px] bg-surface p-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:border dark:border-border">
          <h3 className="flex items-center gap-2.5 text-[21px] font-bold text-[#0e3b43] dark:text-accent">
            <Zap className="h-7 w-7 fill-[#1b8f6c] text-[#1b8f6c] dark:fill-primary dark:text-primary" />{tr("dkQuickActions")}
          </h3>
          <div className="mt-4 space-y-3">
            <QuickAction solid icon={BriefcaseMedical} title={tr("dkAiHealthCheck")} body={tr("aiHealthCheckDesc")} onClick={startCheck} />
            <QuickAction icon={MessageCircleMore} title={tr("navAiChat")} body={tr("aiChatQuickDesc")} onClick={onOpenAiChat} />
          </div>
          <button type="button" onClick={onOpenAiChat} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#1b8f6c] text-[16px] font-semibold text-[#156b55] transition-colors hover:bg-[#f3fbf7] dark:border-primary dark:text-primary dark:hover:bg-primary/10">
            {tr("goToAiChat")}<ArrowRight className="h-4 w-4" />
          </button>
        </section>

        <section className="relative isolate overflow-hidden rounded-[22px] bg-gradient-to-br from-[#f2fbf7] to-[#e2f5eb] p-5 shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <div className="flex items-center gap-2.5">
            <Lightbulb className="h-7 w-7 text-[#1b8f6c] dark:text-primary" />
            <h3 className="flex-1 text-[21px] font-bold text-[#0e3b43] dark:text-accent">{tr("dkHelpfulTips")}</h3>
            <button type="button" onClick={() => setTip((i) => (i + 1) % TIPS.length)} aria-label={tr("nextTip")} className="rounded-full p-1.5 text-[#3d5868] transition-colors hover:bg-white hover:text-[#156b55] dark:text-accent-subtle dark:hover:bg-surface">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <p className="min-w-0 flex-1 text-[14px]/[1.55] text-[#2a4a58] dark:text-accent-muted" aria-live="polite">{tr(TIPS[tip])}</p>
            <span aria-hidden="true" className="relative shrink-0">
              <SolidPaw className="h-12 w-12 text-[#1b8f6c] dark:text-primary" />
            </span>
          </div>
        </section>

        <button type="button" onClick={onAdd} className="group relative flex w-full items-center gap-3.5 overflow-hidden rounded-[22px] bg-gradient-to-br from-[#eefaf4] to-[#dcf3e7] p-5 text-left shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border transition-shadow hover:shadow-[0_6px_16px_rgba(14,59,67,0.08)] dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <Heart aria-hidden="true" className="absolute right-4 top-2 h-7 w-7 text-[#1b8f6c]/50 dark:text-primary/40" strokeWidth={1.8} />
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1b8f6c] text-white shadow-[0_4px_12px_rgba(27,143,108,0.3)] dark:bg-primary"><Plus className="h-6 w-6" strokeWidth={2.5} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold text-[#0e3b43] dark:text-accent">{tr("needNewPet")}</span>
            <span className="mt-0.5 block text-[13px] text-[#3d5868] dark:text-accent-subtle">{tr("needNewPetDesc")}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-[#0e3b43] transition-transform group-hover:translate-x-0.5 dark:text-accent-subtle" />
        </button>
      </aside>
    </div>
    </div>
  );
}

/** Desktop stat tile (number, label, chevron) that filters the list; the active one gets a green ring. */
function StatTile({ on, onClick, icon, tone, value, label }: { on: boolean; onClick: () => void; icon: ReactNode; tone: string; value: number; label: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "group flex min-w-0 items-center gap-3 rounded-[20px] border bg-surface px-3 py-2.5 pr-2 text-left shadow-[0_4px_18px_rgba(14,59,67,0.07)] transition-all hover:-translate-y-px 2xl:gap-3.5 2xl:px-3.5",
        on ? "border-[#1b8f6c] ring-1 ring-[#1b8f6c] dark:border-primary dark:ring-primary" : "border-transparent hover:border-[#1b8f6c]/40 dark:border-border",
      )}
    >
      <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-full", tone)}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[28px] font-bold leading-none text-[#0e3b43] tabular-nums dark:text-accent">{value}</span>
        <span className="mt-1.5 line-clamp-2 block text-[15px]/[1.25] text-[#2f4c5c] [overflow-wrap:anywhere] dark:text-accent-subtle">{label}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-[#0e3b43] group-hover:text-[#156b55] dark:text-accent-subtle" />
    </button>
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

export function QuickAction({ icon: Icon, title, body, onClick, solid }: { icon: typeof PawPrint; title: string; body: string; onClick: () => void; solid?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center gap-4 rounded-2xl bg-surface p-3.5 text-left shadow-[0_4px_16px_rgba(14,59,67,0.07)] transition-all hover:-translate-y-px hover:shadow-[0_8px_20px_rgba(14,59,67,0.1)] dark:border dark:border-border">
      <span className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-[#d6f1e4] text-[#1b7a62] dark:bg-primary/15 dark:text-primary">
        {solid ? <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#156b55] text-white dark:bg-primary"><Icon className="h-5 w-5" /></span> : <Icon className="h-7 w-7" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold text-[#0e3b43] dark:text-accent">{title}</span>
        <span className="mt-0.5 block text-[13.5px]/[1.45] text-[#4b6475] dark:text-accent-subtle">{body}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-[#0e3b43] group-hover:text-primary dark:text-accent-subtle" />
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

/** Phones: the pet card's "More" button — health check, edit, delete. */
function PetPhoneMore({ tr, className, disabled, onCheck, onEdit, onDelete, icon }: { tr: (k: string) => string; className: string; disabled: boolean; onCheck: () => void; onEdit: () => void; onDelete: () => void; icon?: boolean }) {
  const item = "flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg px-3 text-[13px] outline-none";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={icon ? tr("moreActions") : undefined} className={cn(className, "outline-none focus-visible:ring-2 focus-visible:ring-primary")}>
        {icon ? <MoreVertical aria-hidden="true" className="h-5 w-5" /> : <><MoreHorizontal aria-hidden="true" className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary max-[379px]:hidden" strokeWidth={2.6} />{tr("moreNav")}</>}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-[180px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          <DropdownMenu.Item onSelect={onCheck} className={cn(item, "text-accent data-[highlighted]:bg-surface-secondary")}><Activity className="h-4 w-4 text-primary" />{tr("healthCheckShort")}</DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onEdit} className={cn(item, "text-accent data-[highlighted]:bg-surface-secondary")}><Pencil className="h-4 w-4 text-primary" />{tr("edit")}</DropdownMenu.Item>
          <DropdownMenu.Item disabled={disabled} onSelect={onDelete} className={cn(item, "text-danger-fg data-[disabled]:opacity-50 data-[highlighted]:bg-danger-light")}><Trash2 className="h-4 w-4" />{tr("delete")}</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
