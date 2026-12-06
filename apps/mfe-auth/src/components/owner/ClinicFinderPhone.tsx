import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowDownAZ, ArrowRight, Check, ChevronDown, ChevronRight, Info, LocateFixed, MapPin, Navigation, Phone, Search,
  SlidersHorizontal, Star, TriangleAlert,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { townOf } from "./appt-status";
import { ClinicMap, type MapClinic } from "../ClinicMap";
import { PlaceCover } from "../boarding/BoardingUI";
import { PhoneArtHero } from "../ui/phone-art-hero";
import type { DeskClinic } from "./ClinicFinderDesk";
import heroArt from "../../assets/images/clinics-hero-kk.webp";
import { SolidPaw } from "../ui/solid-paw";
import { OpenStatusPill } from "../OpeningHours";

/**
 * Phone clinic finder ("Pet Clinics Map and Care Finder.png"): the design's dog-and-cat hero, the map with zoom and
 * "Use my location", one search box (name or area) beside a Filter menu (service, and distance / order once the
 * location is known), "Nearby clinics" cards with a Call button, and the urgent-help card. Every figure is live:
 * no rating or distance is shown that the clinic or the location doesn't give.
 */

type Tr = (k: string) => string;
const NAVY = "text-[#0f2a4d] dark:text-accent";
const FIRST = 4;



export function ClinicFinderPhone({
  tr, tabs, query, onQuery, onSearchArea, service, onService, services, onLocate, locating, userLocation, notice,
  radius, onRadius, sort, onSort, mapClinics, clinics, emptyText, farNote, onOpenClinic, extra,
}: {
  tr: Tr;
  /** Find / Appointments / Messages switch (not in the design; owners need a way to the other two). */
  tabs: ReactNode;
  query: string; onQuery: (v: string) => void;
  /** Enter on a place no clinic matches: move the search there (true = handled). */
  onSearchArea: (text: string) => boolean;
  service: string; onService: (v: string) => void; services: string[];
  onLocate: () => void; locating: boolean;
  userLocation: { latitude: number; longitude: number } | null; notice: string;
  radius: string; onRadius: (v: string) => void; sort: "nearest" | "name"; onSort: (v: "nearest" | "name") => void;
  mapClinics: MapClinic[]; clinics: DeskClinic[]; emptyText: string | null; farNote: string | null;
  onOpenClinic: (id: string) => void; extra: ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef<HTMLElement>(null);
  const shown = showAll ? clinics : clinics.slice(0, FIRST);
  const filtered = Boolean(service);

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && onSearchArea(query.trim())) e.preventDefault();
  }

  // "Get help": the nearest clinic first — find the location if we don't have it yet, then go to the list.
  function urgent() {
    onSort("nearest");
    onRadius("");
    if (!userLocation) onLocate();
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const item = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-accent outline-none data-[highlighted]:bg-surface-secondary";
  const groupLabel = "px-2.5 pb-1 pt-2 text-xs font-semibold text-accent-faint";

  return (
    <div className="space-y-3.5">
      <PhoneArtHero
        art={heroArt}
        height={42.25}
        clear={46}
        stroke={false}
        icon={null}
        title={tr("kkClinicsTitle")}
        subtitle={tr("kkClinicsSub")}
        titleClass="whitespace-nowrap text-[min(5.4vw,22px)]/[1.15]"
        below={tabs}
      />

      {/* Your Location | Search within — as drawn; tapping the location finds it */}
      <div className="flex items-stretch rounded-[24px] bg-white shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:bg-surface">
        <button type="button" onClick={onLocate} disabled={locating} className="flex min-w-0 flex-1 items-center gap-2.5 py-3 pl-3.5 pr-2 text-left">
          <MapPin aria-hidden="true" className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} />
          <span className="min-w-0">
            <span className="block text-[12px] text-[#3a5468] dark:text-accent-muted">{tr("yourLocation")}</span>
            <span className={cn("block truncate text-[min(3.4vw,14px)] font-semibold", NAVY)}>{locating ? tr("locating") : userLocation ? `${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}` : tr("useMyLocationShort")}</span>
          </span>
        </button>
        <span aria-hidden="true" className="my-3 w-px shrink-0 bg-[#e3ebe8] dark:bg-border" />
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger disabled={!userLocation} className="group flex min-w-0 flex-1 items-center gap-2.5 py-3 pl-3 pr-3 text-left outline-none disabled:opacity-60">
            <Navigation aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-[#3a5468] dark:text-accent-muted">{tr("kkSearchWithin")}</span>
              <span className={cn("block truncate text-[min(3.4vw,14px)] font-semibold", NAVY)}>{radius ? tr("pdKm").replace("{km}", radius) : tr("anyDistance")}</span>
            </span>
            <ChevronDown className="h-5 w-5 shrink-0 text-[#13304a] transition-transform group-data-[state=open]:rotate-180 dark:text-accent" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-52 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
              <DropdownMenu.RadioGroup value={radius} onValueChange={onRadius}>
                {["", "5", "10", "25", "50"].map((km) => (
                  <DropdownMenu.RadioItem key={km || "any"} value={km} className={item}>
                    <span className="flex-1">{km ? tr("pdKm").replace("{km}", km) : tr("anyDistance")}</span>
                    <DropdownMenu.ItemIndicator><Check className="h-4 w-4 text-primary" /></DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      {/* Map, with "Use my location" on it */}
      <div className="relative isolate overflow-hidden rounded-[24px] border-[3px] border-white shadow-[0_6px_20px_rgba(14,59,67,0.08)] dark:border-border">
        {userLocation || mapClinics.length > 0 ? (
          <ClinicMap userLocation={userLocation} clinics={mapClinics} pins className="h-[150px] rounded-[21px] border-0" />
        ) : (
          <div className="flex h-[150px] items-center justify-center bg-[#eef6f3] px-6 text-center text-[13px] text-accent-subtle dark:bg-surface-secondary">{tr("pcMapHint")}</div>
        )}
        <button type="button" onClick={onLocate} disabled={locating} className="absolute right-2.5 top-2.5 z-[500] inline-flex h-9 max-w-[60%] items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#13304a] shadow-md disabled:opacity-60 dark:bg-surface dark:text-accent">
          <LocateFixed className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="truncate">{locating ? tr("locating") : tr("useMyLocationShort")}</span>
        </button>
      </div>
      {notice ? <p className="flex items-start gap-2 rounded-xl bg-warning-light px-3 py-2 text-xs text-warning-fg"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{notice}</p> : null}

      {/* Search + Filter */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#3a5468] dark:text-accent-subtle" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={onKey}
            placeholder={tr("pcSearchPh")}
            aria-label={tr("pcSearchPh")}
            className="h-11 w-full rounded-full border border-[#e3efea] bg-white pl-11 pr-3 text-[13px] text-accent shadow-[0_4px_14px_rgba(14,59,67,0.06)] placeholder:text-[#6b7f8c] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-border dark:bg-surface"
          />
        </div>
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger className={cn("group relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border bg-white px-3.5 text-[13px] font-semibold shadow-[0_4px_14px_rgba(14,59,67,0.06)] outline-none focus-visible:ring-2 focus-visible:ring-primary dark:bg-surface", filtered ? "border-[#156b55]/50 text-[#156b55] dark:border-primary dark:text-primary" : "border-[#e3efea] text-[#13304a] dark:border-border dark:text-accent")}>
            <SlidersHorizontal className="h-[18px] w-[18px]" />{tr("pcFilter")}
            <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
            {filtered ? <span aria-hidden="true" className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-[#156b55] dark:bg-primary" /> : null}
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="z-50 max-h-[60vh] w-64 overflow-y-auto rounded-xl border border-border bg-surface p-1.5 shadow-lg">
              <DropdownMenu.Label className={groupLabel}>{tr("pcService")}</DropdownMenu.Label>
              <DropdownMenu.RadioGroup value={service} onValueChange={onService}>
                {["", ...services].map((sv) => (
                  <DropdownMenu.RadioItem key={sv || "all"} value={sv} className={item}>
                    <span className="flex-1">{sv || tr("allServices")}</span>
                    <DropdownMenu.ItemIndicator><Check className="h-4 w-4 text-primary" /></DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      {farNote ? <p className="flex items-start gap-1.5 rounded-xl bg-info-light px-3 py-2 text-xs leading-snug text-info-fg"><Info className="mt-px h-3.5 w-3.5 shrink-0" />{farNote}</p> : null}

      {/* Nearby clinics */}
      <section ref={listRef} className="scroll-mt-24">
        <div className="flex items-center justify-between gap-2">
          <h3 className={cn("flex min-w-0 items-center gap-2 text-[min(3.9vw,16px)] font-bold", NAVY)}>
            <SolidPaw aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />
            <span className="min-w-0">{userLocation ? tr("nearbyClinics") : tr("clinicsOnSathsuwa")}</span>
            <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#e3f4ec] px-1.5 text-[12px] font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{clinics.length}</span>
          </h3>
          {userLocation ? (
            <DropdownMenu.Root modal={false}>
              <DropdownMenu.Trigger className="group inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#e3efea] bg-white px-3 text-[12.5px] font-medium text-[#13304a] shadow-[0_4px_14px_rgba(14,59,67,0.06)] outline-none dark:border-border dark:bg-surface dark:text-accent">
                {sort === "nearest" ? tr("sortNearest") : tr("sortName")}<ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-48 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
                  <DropdownMenu.RadioGroup value={sort} onValueChange={(v) => onSort(v as "nearest" | "name")}>
                    {([["nearest", Navigation, tr("sortNearest")], ["name", ArrowDownAZ, tr("sortName")]] as const).map(([k, Icon, label]) => (
                      <DropdownMenu.RadioItem key={k} value={k} className={item}>
                        <Icon className="h-4 w-4 shrink-0 text-primary" /><span className="flex-1">{label}</span>
                        <DropdownMenu.ItemIndicator><Check className="h-4 w-4 text-primary" /></DropdownMenu.ItemIndicator>
                      </DropdownMenu.RadioItem>
                    ))}
                  </DropdownMenu.RadioGroup>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : null}
        </div>
        {emptyText ? (
          <p className="mt-2 rounded-[18px] bg-white px-4 py-5 text-center text-[13px] text-accent-subtle shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:bg-surface">{emptyText}</p>
        ) : (
          <ul className="mt-2 space-y-2.5">
            {shown.map((c) => (
              <li key={c.id} className="rounded-[22px] border border-[#edf3f1] bg-white p-2.5 shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border-border dark:bg-surface">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => onOpenClinic(c.id)} aria-label={c.name} className="relative h-[min(25vw,100px)] w-[min(25vw,100px)] shrink-0 overflow-hidden rounded-[18px] bg-surface-tertiary">
                    <PlaceCover src={c.thumbnail} alt="" />
                  </button>
                  <button type="button" onClick={() => onOpenClinic(c.id)} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
                    <span className={cn("text-[min(3.6vw,14.5px)]/[1.25] font-bold [overflow-wrap:anywhere]", NAVY)}>{c.name}</span>
                    {(c.ratingCount && c.ratingAvg !== undefined) || c.distanceKm !== null ? (
                      <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-[12px] text-[#3a5468] dark:text-accent-muted">
                        {c.ratingCount && c.ratingAvg !== undefined ? <>
                          <Star aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-star text-star" />
                          <span className="font-bold text-[#13304a] dark:text-accent">{c.ratingAvg.toFixed(1)}</span>
                          <span>{tr(c.ratingCount === 1 ? "pdReviewCount1" : "pdReviewCountN").replace("{n}", String(c.ratingCount))}</span>
                        </> : null}
                        {c.ratingCount && c.distanceKm !== null ? <span aria-hidden="true">·</span> : null}
                        {c.distanceKm !== null ? <span>{c.distanceKm.toFixed(1)} km</span> : null}
                      </span>
                    ) : null}
                    {c.address ? <span title={c.address} className="flex w-full min-w-0 max-w-full items-center gap-1.5 overflow-hidden text-[12px] text-[#3a5468] dark:text-accent-muted"><MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0 truncate">{townOf(c.address) || c.address}</span></span> : null}
                    <OpenStatusPill short hours={c.openingHours} className="w-fit whitespace-nowrap py-[3px] text-[11.5px]" />
                  </button>
                  <button type="button" onClick={() => onOpenClinic(c.id)} aria-label={c.name} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e3f4ec] text-[#156b55] dark:bg-primary/15 dark:text-primary">
                    <ChevronRight aria-hidden="true" className="h-[18px] w-[18px]" />
                  </button>
                </div>
                {c.phone ? (
                  <a href={`tel:${c.phone}`} aria-label={`${tr("kkCallClinic")}: ${c.name}`} className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#e3f4ec] text-[13px] font-semibold text-[#156b55] active:scale-[0.99] dark:bg-primary/15 dark:text-primary">
                    <Phone className="h-[18px] w-[18px]" />{tr("kkCallClinic")}
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {clinics.length > FIRST && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="mx-auto mt-2 flex min-h-10 items-center gap-1.5 px-3 text-[13px] font-semibold text-[#156b55] dark:text-primary">
            {showAll ? tr("pdShowFewer") : tr("aiSeeAll")}<ArrowRight className="h-4 w-4" />
          </button>
        )}
      </section>

      {extra}

      {/* Urgent help: the nearest clinic first */}
      <div className="flex items-center gap-3 rounded-[20px] border border-danger/15 bg-[#fdf1f1] px-3.5 py-3 dark:bg-danger/10">
        <TriangleAlert aria-hidden="true" className="h-8 w-8 shrink-0 fill-[#e03131] text-white dark:fill-danger dark:text-surface" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold text-[#c92a2a] dark:text-danger-fg">{tr("needUrgentHelp")}</p>
          <p className="text-[11.5px]/[1.35] text-[#3a5468] dark:text-accent-muted">{tr("pcUrgentBody")}</p>
        </div>
        <button type="button" onClick={urgent} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#fcdede] px-3 text-[12px] font-semibold text-[#c92a2a] dark:bg-danger/20 dark:text-danger-fg">
          {tr("pcGetHelp")}<ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
