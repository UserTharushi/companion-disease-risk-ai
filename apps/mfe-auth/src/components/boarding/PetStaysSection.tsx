import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useUrlState } from "../../lib/use-url-state";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight, BadgeCheck, CalendarDays, Cat, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Clock, Dog, FileText, HeartPulse, HouseHeart, Info, Loader2, LocateFixed, Luggage, MapPin, Navigation, PawPrint, Pencil, Phone, Plus, Search, ShieldCheck, SlidersHorizontal,  Sparkles, Star, Trash2, TriangleAlert, Wallet,
} from "lucide-react";
import { SolidPaw } from "../ui/solid-paw";
import { useSavedPlaces } from "../../lib/saved-places";
import { whatsappLink } from "../../lib/boarding-api";
import { useIsPhone } from "../../lib/use-phone";
import { ArrowUpDown, Circle, MoreVertical, ShoppingBag } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Panel, SegmentedTabs, Skeleton } from "../ui/page";
import { PetAvatar } from "../PetAvatar";
import { ClinicMap } from "../ClinicMap";
import { FEATURE_ICONS, HousePaw, PlaceCover, PlaceRow, SolidHousePaw, useTr } from "./BoardingUI";
import { SortMenu } from "../ui/sort-menu";
import { SelectField } from "../ui/select-field";
import { ReviewDialog, StayDialog, loadTripDates, saveTripDates, type PetOption } from "./StayDialogs";
import {
  daysUntil, deleteStay, directionsLink, geocodeTown, getPlace, listMyStays, searchExternal, searchPlaces, updateStay,
  type BoardingFeature, type BoardingPlace, type BoardingPlaceDetail, type BoardingReview, type ExternalBoardingPlace, type PetStay,
} from "../../lib/boarding-api";
import { checkReadiness } from "../../lib/vaccine-readiness";
import { LeafBanner } from "../owner/OwnerDesk";
import staysHeroArt from "../../assets/images/stays-hero-kk.webp";
import { DateField } from "../ui/date-field";
import { formatTime, openStatus } from "../../lib/opening-hours";
import { PhoneArtHero } from "../ui/phone-art-hero";
import staysDeskArt from "../../assets/images/stays-desk-art.webp";
import { loadPetVaccinations } from "./pet-vaccinations";
import { PhoneStaySummary } from "./PhoneStaySummary";

type View = "find" | "mine";
type Position = { latitude: number; longitude: number; label: string };

const LOCATION_KEY = "companion_ai_boarding_location";
/** Desktop chips (design): 24/7 care, vet on call, outdoor play — facilities the listings record. */
const DESK_FEATURES: BoardingFeature[] = ["staff_24h", "vet_on_call", "outdoor_play"];
type SortKey = "recommended" | "nearest" | "price" | "rating";
const RADII = [10, 25, 50, 100] as const;

/** Trip-checklist items the owner ticks off; vaccine readiness is checked separately from records. */
export const CHECKLIST_ITEMS = [
  "confirm_booking", "share_summary", "pack_food", "pack_meds", "pack_comfort", "pack_travel", "flea_tick", "emergency_contact",
] as const;

/** Checklist items the shop can help with, and the shop category to open. */
const CHECKLIST_SHOP: Partial<Record<string, "food" | "toys" | "travel">> = {
  pack_food: "food",
  pack_comfort: "toys",
  pack_travel: "travel",
};

function loadPosition(): Position | null {
  try {
    const raw = sessionStorage.getItem(LOCATION_KEY);
    return raw ? (JSON.parse(raw) as Position) : null;
  } catch {
    return null;
  }
}

export function PetStaysSection({
  pets, ownerName, onOpenPlace, onAddPet, onHome,
}: {
  pets: PetOption[];
  ownerName: string;
  onOpenPlace: (placeId: string) => void;
  onAddPet: () => void;
  /** Desktop banner's "Back to Home". */
  onHome?: () => void;
}) {
  const { tr, language } = useTr();
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "mine" ? "mine" : "find";
  const setView = (next: View) => {
    const updated = new URLSearchParams(params);
    if (next === "mine") updated.set("view", "mine"); else updated.delete("view");
    setParams(updated, { replace: true });
  };
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";

  // ── Stays ──
  const [stays, setStays] = useState<PetStay[] | null>(null);
  const reloadStays = () => listMyStays().then(setStays).catch(() => setStays([]));
  useEffect(() => { void reloadStays(); }, []);
  const upcoming = (stays ?? []).filter((s) => s.phase !== "completed").sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const past = (stays ?? []).filter((s) => s.phase === "completed");
  const toReview = past.filter((s) => s.canReview).length;
  const isPhone = useIsPhone();

  if (isPhone) {
    return (
      <div className="animate-in space-y-3">
        {view === "mine" ? (
          // "My Stays_ Pet Boarding Dashboard.png": the dog on its bed by the kennel, Book a Stay under the words.
          <PhoneArtHero
            art={staysHeroArt}
            icon={null}
            height={50.47}
            clear={54}
            clearAlways
            natural
            stroke={false}
            title={tr("bdMyStays")}
            subtitle={tr("kkStaysSub")}
            titleClass="text-[min(6vw,24px)]/[1.12]"
            footer={<button type="button" onClick={() => setView("find")} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-[#156b55] px-5 text-[14px] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.28)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">{tr("kkBookStay")}<ArrowRight className="h-4 w-4" /></button>}
          />
        ) : (
          // Find view: the same hero as My Stays (the dog on its bed by the kennel), with Find a Boarding under the words.
          <PhoneArtHero
            art={staysHeroArt}
            icon={null}
            height={50.47}
            clear={54}
            clearAlways
            natural
            stroke={false}
            title={tr("navStays")}
            subtitle={tr("pbmSub")}
            titleClass="text-[min(6vw,24px)]/[1.12]"
            footer={<button type="button" onClick={() => document.getElementById("boarding-search")?.focus()} className="mt-3 inline-flex min-h-10 max-w-full items-center gap-2 rounded-full bg-[#156b55] px-4 py-1.5 text-left text-[13.5px]/[1.25] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.28)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]"><Search className="h-4 w-4 shrink-0" />{tr("kkFindBoarding")}</button>}
          />
        )}
        {/* Find Boarding / My Stays: one switch under the banner (Find only; My Stays has its own tabs) */}
        <div hidden={view === "mine"} role="tablist" aria-label={tr("navStays")} className="grid grid-cols-2 gap-2">
          {([
            { key: "find" as const, label: tr("pbmFindBoarding"), icon: Search, count: 0 },
            { key: "mine" as const, label: tr("pbmMyStays"), icon: Clock, count: upcoming.length + toReview },
          ]).map((t) => {
            const on = view === t.key;
            return (
              <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => setView(t.key)}
                className={cn("flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 py-1 text-center text-[13px] font-semibold leading-tight transition-colors",
                  on ? "bg-[#156b55] text-white shadow-[0_4px_10px_rgba(17,96,74,0.25)] dark:bg-primary dark:text-[#04211c]" : "bg-white text-[#13304a] shadow-[0_3px_12px_rgba(14,59,67,0.09)] ring-1 ring-[#e3ece9] dark:bg-surface dark:text-accent-muted dark:ring-border")}>
                <t.icon className={cn("h-4 w-4 shrink-0", !on && "text-[#156b55] dark:text-primary")} />
                <span className="min-w-0">{t.label}</span>
                {t.count > 0 && <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", on ? "bg-white/25 text-white dark:text-[#04211c]" : "bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]")}>{t.count}</span>}
              </button>
            );
          })}
        </div>
        {view === "find" ? (
          <FindBoarding onOpenPlace={onOpenPlace} onPlanTrip={() => setView("mine")} />
        ) : (
          <MyStays stays={stays} upcoming={upcoming} past={past} pets={pets} ownerName={ownerName} locale={locale} onChanged={() => void reloadStays()} onOpenPlace={onOpenPlace} onFind={() => setView("find")} onAddPet={onAddPet} />
        )}
      </div>
    );
  }

  return (
    <div className="animate-in">
      {/* Banner, as in the Pet Boarding design. The shared FeatureBanner keeps
          the text and the photo in separate columns, so the pets can't cover
          the subtitle at any width. */}
      {/* Desktop ("SathSuwā Pet Boarding Dashboard.png"): the design's dog and cat on the right of the banner, pulled
          up level with the floating controls; the text and the Find / My stays switch on the left. */}
      {view === "mine" ? <MyStaysBanner onBack={() => setView("find")} /> : (
      <div className="mb-4">
        {/* Desktop ("SathSuwā Pet Boarding Dashboard.png"): the design's whole top band — sky, soft green hills,
            heart, paws, dog and cat — from the top of the page, under the floating controls; back link, house
            disc, title and line set live on its left. */}
        {/* Desktop: the Overview's own leafy picture (owner asked for that look), house disc, title and line. */}
        {onHome ? <button type="button" onClick={onHome} className="flex w-fit items-center gap-1.5 py-1.5 text-[15px] font-medium text-[#13304a] hover:text-[#156b55] lg:-mt-[44px] dark:text-accent-muted dark:hover:text-primary"><ChevronLeft className="h-4 w-4" />{tr("backToHome")}</button> : null}
        <LeafBanner icon={<SolidHousePaw className="h-10 w-10" />} title={tr("navStays")} subtitle={tr("bdSubtitle")} />
        <div role="tablist" aria-label={tr("navStays")} className="mt-3 inline-flex gap-1 rounded-full bg-surface p-1 shadow-[0_4px_14px_rgba(14,59,67,0.07)]">
          {([["find", tr("bdFind"), undefined], ["mine", tr("bdMyStays"), upcoming.length + toReview || undefined]] as const).map(([k, label, n]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className={cn("inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14.5px] font-medium transition-colors", view === k ? "bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "text-[#13304a] hover:bg-[#f0f8f4] dark:text-accent-muted dark:hover:bg-surface-secondary")}>
              {label}{n ? <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold", (view as string) === k ? "bg-white/25" : "bg-[#dff3e9] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>{n}</span> : null}
            </button>
          ))}
        </div>
      </div>
      )}
      {view === "find" ? (
        <FindBoarding onOpenPlace={onOpenPlace} onPlanTrip={() => setView("mine")} />
      ) : (
        <MyStays
          stays={stays}
          upcoming={upcoming}
          past={past}
          pets={pets}
          ownerName={ownerName}
          locale={locale}
          onChanged={() => void reloadStays()}
          onOpenPlace={onOpenPlace}
          onFind={() => setView("find")}
          onAddPet={onAddPet}
        />
      )}
    </div>
  );
}

// ═══ Find boarding ═══════════════════════════════════════════════════════

function FindBoarding({ onOpenPlace, onPlanTrip }: { onOpenPlace: (id: string) => void; onPlanTrip: () => void }) {
  const { tr } = useTr();
  const isPhone = useIsPhone();
  const [position, setPosition] = useState<Position | null>(loadPosition);
  const [radius, setRadius] = useState<(typeof RADII)[number]>(25);
  const [species, setSpecies] = useState<"" | "dog" | "cat">("");
  const [features, setFeatures] = useState<BoardingFeature[]>([]);
  const [sort, setSort] = useState<SortKey>("recommended");
  const [layout, setLayout] = useState<"list" | "map">("list");
  const [places, setPlaces] = useState<BoardingPlace[] | null>(null);
  const [external, setExternal] = useState<ExternalBoardingPlace[]>([]);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);

  // Search bar: where, when, which pet.
  const savedDates = loadTripDates();
  const [town, setTown] = useState(position && position.label !== tr("bdNearYou") ? position.label : "");
  // Desktop: filters the listings by name, area or description as you type.
  const [query, setQuery] = useState("");
  // Dates typed earlier (a phone search used to ask for them) still prefill "Log a stay".
  const [checkIn, setCheckIn] = useState(savedDates?.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(savedDates?.checkOut ?? "");
  const [searchingTown, setSearchingTown] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");

  function choosePosition(next: Position | null) {
    setPosition(next);
    try {
      if (next) sessionStorage.setItem(LOCATION_KEY, JSON.stringify(next));
      else sessionStorage.removeItem(LOCATION_KEY);
    } catch { /* storage unavailable: keep it for this view only */ }
  }

  useEffect(() => {
    let active = true;
    setPlaces(null);
    setFailed(false);
    searchPlaces({ lat: position?.latitude, lng: position?.longitude, maxKm: radius, species })
      .then((data) => { if (active) setPlaces(data.places); })
      .catch(() => { if (active) { setPlaces([]); setFailed(true); } });
    return () => { active = false; };
  }, [position?.latitude, position?.longitude, radius, species, reloadKey]);

  // Map listings come from a slow public service: load them on their own so
  // they never hold up the platform's places.
  const [externalLoading, setExternalLoading] = useState(false);
  useEffect(() => {
    let active = true;
    setExternal([]);
    if (!position) return;
    setExternalLoading(true);
    searchExternal({ lat: position.latitude, lng: position.longitude, maxKm: radius })
      .then((data) => { if (active) setExternal(data); })
      .catch(() => undefined)
      .finally(() => { if (active) setExternalLoading(false); });
    return () => { active = false; };
  }, [position?.latitude, position?.longitude, radius]);

  function useMyLocation() {
    setLocationError("");
    if (!navigator.geolocation) return setLocationError(tr("locNotSupported"));
    if (window.isSecureContext === false) return setLocationError(tr("bdLocInsecure"));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        choosePosition({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, label: tr("bdNearYou") });
        setTown("");
        setSort("nearest");
      },
      (err) => {
        setLocating(false);
        setLocationError(err.code === err.PERMISSION_DENIED ? tr("locDenied") : err.code === err.POSITION_UNAVAILABLE ? tr("locUnavailable") : tr("locTimeout"));
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  }

  async function search() {
    setLocationError("");
    if (checkIn && checkOut && checkOut <= checkIn) return setLocationError(tr("bdErrDates"));
    // Remembered so "Log a stay" on the place page starts with these dates.
    saveTripDates(checkIn && checkOut ? { checkIn, checkOut } : null);
    const q = town.trim();
    if (!q) { if (position && position.label !== tr("bdNearYou")) choosePosition(null); return; }
    if (position && q === position.label) return;
    setSearchingTown(true);
    try {
      const matches = await geocodeTown(q);
      if (!matches.length) return setLocationError(tr("bdTownNotFound"));
      const best = matches[0];
      const label = best.label.split(",")[0];
      choosePosition({ latitude: best.latitude, longitude: best.longitude, label });
      setTown(label);
      setSort("nearest");
    } catch {
      setLocationError(tr("bdTownNotFound"));
    } finally {
      setSearchingTown(false);
    }
  }

  const savedIds = useSavedPlaces((st) => st.ids);
  const reloadSaved = useSavedPlaces((st) => st.reload);
  useEffect(() => { reloadSaved(); }, [reloadSaved]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (places ?? []).filter((p) => features.every((f) => p.features.includes(f)) && (!q || [p.name, p.address, p.description].some((x) => (x || "").toLowerCase().includes(q))));
    const byRating = (a: BoardingPlace, b: BoardingPlace) => (b.rating.overall ?? 0) - (a.rating.overall ?? 0) || b.rating.count - a.rating.count;
    if (sort === "nearest" && position) return [...list].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    if (sort === "price") return [...list].sort((a, b) => (a.priceMin ?? a.priceMax ?? Infinity) - (b.priceMin ?? b.priceMax ?? Infinity));
    if (sort === "rating") return [...list].sort(byRating);
    // Recommended: places the owner saved, then reviewed places (by rating), then the rest by distance when known.
    const saved = (p: BoardingPlace) => (savedIds.includes(p.id) ? 1 : 0);
    return [...list].sort((a, b) => saved(b) - saved(a) || (b.rating.count > 0 ? 1 : 0) - (a.rating.count > 0 ? 1 : 0) || byRating(a, b) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  }, [places, features, sort, position, savedIds, query]);

  const toggleFeature = (f: BoardingFeature) => setFeatures((list) => (list.includes(f) ? list.filter((x) => x !== f) : [...list, f]));
  const chip = (active: boolean) => cn(
    "inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-5 text-[14.5px] font-medium transition-colors [&>svg]:shrink-0",
    active ? "border-transparent bg-[#156b55] text-white shadow-[0_4px_12px_rgba(17,115,95,0.25)] dark:bg-primary dark:text-[#04211c]" : "border-[#dfe8e5] bg-surface text-[#13304a] hover:border-primary/40 dark:border-border dark:text-accent [&>svg]:text-[#156b55] dark:[&>svg]:text-primary",
  );

  if (isPhone) {
    // Phones ("SathSuwā Pet Boarding Options m.png"): search + Filter, All / Dog / Cat chips, then one card per place.
    // The design has no map and no date fields; where you are, how far, the sort and the facility filters live in
    // the Filter sheet. Its "Need special care? Contact Us" strip is replaced by how reviews work (boarding has no
    // help desk), and its "Recommended" photo badge is left out (the app doesn't rate places itself).
    const chipCls = (active: boolean) => cn(
      "inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-colors",
      active ? "bg-[#156b55] text-white shadow-[0_4px_12px_rgba(17,96,74,0.25)] dark:bg-primary dark:text-[#04211c]" : "bg-surface text-[#13304a] shadow-[0_2px_10px_rgba(14,59,67,0.07)] dark:text-accent",
    );
    const all = !species;
    const filterCount = features.length;
    const sheetChip = (active: boolean) => cn(
      "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
      active ? "border-transparent bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "border-[#dfe8e5] bg-surface text-[#13304a] dark:border-border dark:text-accent",
    );
    return (
      <div className="space-y-3.5">
        {/* Where: an address or area (moves the search there), the round green button searches */}
        <form onSubmit={(e) => { e.preventDefault(); void search(); }} className="relative">
          <label htmlFor="boarding-search" className="sr-only">{tr("kkAddressPh")}</label>
          <MapPin aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#13304a] dark:text-accent-subtle" />
          <input id="boarding-search" value={town} onChange={(e) => setTown(e.target.value)} placeholder={tr("kkAddressPh")} className="h-[46px] w-full rounded-full border border-[#e3ece9] bg-surface pl-11 pr-14 text-[13px] text-accent shadow-[0_4px_14px_rgba(14,59,67,0.06)] outline-none placeholder:text-[#6b7a88] focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-border" />
          <button type="submit" disabled={searchingTown} aria-label={tr("search")} className="absolute right-1 top-1/2 flex h-[38px] w-[38px] -translate-y-1/2 items-center justify-center rounded-full bg-[#156b55] text-white disabled:opacity-60 dark:bg-primary dark:text-[#04211c]">
            {searchingTown ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
          </button>
        </form>

        {/* Check-in / Check-out: remembered to prefill "Log a stay" (there is no booking system) */}
        <div className="grid grid-cols-2 gap-2.5">
          {([["in", checkIn, (v: string) => { setCheckIn(v); const out = checkOut && checkOut > v ? checkOut : ""; setCheckOut(out); saveTripDates(v && out ? { checkIn: v, checkOut: out } : null); }, tr("bdCheckIn"), undefined],
             ["out", checkOut, (v: string) => { setCheckOut(v); saveTripDates(checkIn && v > checkIn ? { checkIn, checkOut: v } : null); }, tr("bdCheckOut"), checkIn || undefined]] as const).map(([k, v, set, label, min]) => (
            <DateField key={k} value={v} onChange={set} min={min} placeholder={label} aria-label={label}
              triggerClassName="h-10 rounded-full border-[#e3ece9] bg-surface px-3.5 text-[12.5px] shadow-[0_2px_10px_rgba(14,59,67,0.06)] dark:border-border" />
          ))}
        </div>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&>*]:shrink-0">
          <button type="button" aria-pressed={all && !features.length} onClick={() => { setSpecies(""); setFeatures([]); }} className={chipCls(all && !features.length)}><SolidPaw className="h-4 w-4 shrink-0" /><span className="whitespace-nowrap">{tr("filterAll")}</span></button>
          <button type="button" aria-pressed={species === "dog"} onClick={() => setSpecies(species === "dog" ? "" : "dog")} className={chipCls(species === "dog")}><SolidPaw className={cn("h-4 w-4 shrink-0", species !== "dog" && "text-[#156b55] dark:text-primary")} /><span className="whitespace-nowrap capitalize">{tr("bdDogFriendly")}</span></button>
          <button type="button" aria-pressed={species === "cat"} onClick={() => setSpecies(species === "cat" ? "" : "cat")} className={chipCls(species === "cat")}><Cat className={cn("h-4 w-4 shrink-0", species !== "cat" && "text-[#156b55] dark:text-primary")} /><span className="whitespace-nowrap capitalize">{tr("bdCatFriendly")}</span></button>
          {DESK_FEATURES.map((f) => {
            const Icon = FEATURE_ICONS[f];
            const on = features.includes(f);
            return (
              <button key={f} type="button" aria-pressed={on} onClick={() => toggleFeature(f)} className={chipCls(on)}>
                <Icon className={cn("h-4 w-4 shrink-0", !on && "text-[#156b55] dark:text-primary")} /><span className="whitespace-nowrap">{f === "staff_24h" ? tr("bd247Care") : tr(`bf_${f}`)}</span>
              </button>
            );
          })}
        </div>

        {locationError && <p className="flex items-start gap-2 rounded-xl bg-[#fff6e8] px-3 py-2 text-xs text-[#b45309] dark:bg-warning/10 dark:text-warning-fg"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{locationError}</p>}
        {position && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#3a5468] dark:text-accent-muted">
            <MapPin className="h-4 w-4 text-[#156b55] dark:text-primary" />{position.label} · {tr("bdWithin")} {radius} km
            <button type="button" onClick={() => { choosePosition(null); setTown(""); if (sort === "nearest") setSort("recommended"); }} className="min-h-8 font-semibold text-primary">{tr("bdShowAllAreas")}</button>
          </p>
        )}

        <div className="flex items-center justify-between gap-2">
          <h3 className="flex min-w-0 items-center gap-1.5 text-[min(3.6vw,15px)] font-bold text-[#13304a] dark:text-accent">
            <SolidPaw aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary max-[369px]:hidden" />
            <span className="min-w-0 break-words">{tr("bdPlacesOnApp")}</span>
            <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#e3f4ec] px-1.5 text-[12px] font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{shown.length}</span>
          </h3>
          <div className="flex shrink-0 items-center gap-1.5">
            <SortMenu<SortKey>
              className="[&>span:first-child]:sr-only [&_button>span]:sr-only [&_button>svg:last-child]:hidden [&_button]:h-9 [&_button]:w-9 [&_button]:min-w-0 [&_button]:justify-center [&_button]:rounded-full [&_button]:border-[#e3ece9] [&_button]:bg-surface [&_button]:px-0 [&_button]:text-[#156b55] [&_button]:shadow-[0_2px_10px_rgba(14,59,67,0.06)] dark:[&_button]:border-border dark:[&_button]:text-primary"
              triggerIcon={ArrowUpDown}
              label={tr("sortBy")}
              value={sort}
              onChange={setSort}
              options={[
                { key: "recommended", icon: Sparkles, label: tr("bdSortRecommended"), hint: tr("bdSortRecommendedHint") },
                ...(position ? [{ key: "nearest" as const, icon: Navigation, label: tr("bdSortNearest"), hint: tr("sortNearestHint") }] : []),
                { key: "price", icon: Wallet, label: tr("bdSortPrice"), hint: tr("bdSortPriceHint") },
                { key: "rating", icon: Star, label: tr("bdSortRating"), hint: tr("bdSortRatingHint") },
              ]}
            />
            <button type="button" onClick={() => setFilterOpen(true)} aria-haspopup="dialog" aria-label={tr("pbmFilter")} className="relative flex h-9 w-9 items-center justify-center rounded-full bg-surface text-[#156b55] shadow-[0_2px_10px_rgba(14,59,67,0.06)] dark:text-primary">
              <SlidersHorizontal className="h-5 w-5" />
              {filterCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#156b55] px-1 text-[11px] font-bold text-white dark:bg-primary dark:text-[#04211c]">{filterCount}</span>}
            </button>
          </div>
        </div>

        {places === null ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[112px] w-full rounded-[20px]" />)}</div>
        ) : shown.length === 0 ? (
          <Panel>
            <EmptyState
              icon={failed ? TriangleAlert : Luggage}
              tone={failed ? "error" : "default"}
              title={failed ? tr("bdLoadFailed") : features.length || query ? tr("bdNoMatchFilters") : tr("bdNoPlacesHere")}
              description={failed ? tr("bdLoadFailedDesc") : features.length || query ? tr("bdNoMatchFiltersDesc") : tr("bdNoPlacesHereDesc")}
              action={
                failed ? <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>{tr("tryAgain")}</Button>
                : features.length || query ? <Button variant="secondary" onClick={() => { setFeatures([]); setQuery(""); }}>{tr("bdClearFilters")}</Button>
                : position && radius < 100 ? <Button variant="secondary" onClick={() => setRadius(100)}>{tr("bdWiderArea")}</Button>
                : undefined
              }
            />
          </Panel>
        ) : (
          <ul className="space-y-3">{shown.map((place) => <PhonePlaceCard key={place.id} place={place} onOpen={() => onOpenPlace(place.id)} />)}</ul>
        )}

        {external.length > 0 && (
          <Panel title={tr("bdAlsoOnMap")} description={tr("bdAlsoOnMapDesc")} bodyClassName="p-0">
            <ul className="divide-y divide-border">
              {external.map((p) => (
                <li key={p.id} className="space-y-2 px-4 py-3">
                  <p className="font-medium text-accent">{p.name}</p>
                  <p className="text-xs text-accent-subtle">{p.distanceKm.toFixed(1)} {tr("kmAway")}{p.address ? ` · ${p.address}` : ""}</p>
                  <div className="flex flex-wrap gap-2">
                    {p.phone && <Button asChild size="sm" variant="secondary"><a href={`tel:${p.phone.replace(/\s/g, "")}`}><Phone />{tr("bdCall")}</a></Button>}
                    <Button asChild size="sm" variant="secondary"><a href={directionsLink(p.latitude, p.longitude)} target="_blank" rel="noreferrer"><Navigation />{tr("directions")}</a></Button>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {externalLoading && places !== null && (
          <p className="flex items-center gap-2 text-sm text-accent-faint"><Loader2 className="h-4 w-4 animate-spin" />{tr("bdCheckingMap")}</p>
        )}
        <p title={tr("bdHowReviewsWork")} className="flex items-center gap-2.5 rounded-[18px] bg-[#e6f4ee] px-4 py-2.5 text-[12.5px]/[1.35] text-[#13304a] dark:bg-surface-secondary dark:text-accent-muted">
          <Info className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" />{tr("pbmReviewsNote")}
        </p>

        {/* Filter sheet: where you are, how far, sort, facilities. */}
        <Dialog open={filterOpen} onOpenChange={setFilterOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{tr("pbmFilterTitle")}</DialogTitle>
              <DialogDescription className="sr-only">{tr("pbmFilterTitle")}</DialogDescription>
            </DialogHeader>
            <div className="mt-2 space-y-5">
              <section className="space-y-2">
                <p className="text-sm font-semibold text-accent">{tr("pbmLocation")}</p>
                <form onSubmit={(e) => { e.preventDefault(); void search(); }} className="relative">
                  <MapPin aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#156b55] dark:text-primary" />
                  <input value={town} onChange={(e) => setTown(e.target.value)} aria-label={tr("bdYourLocation")} placeholder={tr("enterAddressArea")} className="h-11 w-full rounded-full border border-[#e3ece9] bg-surface pl-11 pr-12 text-[14px] text-accent outline-none placeholder:text-[#7a8696] focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-border" />
                  <button type="submit" disabled={searchingTown} aria-label={tr("bdSearch")} className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#156b55] text-white disabled:opacity-40 dark:bg-primary">
                    {searchingTown ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Search className="h-[18px] w-[18px]" />}
                  </button>
                </form>
                <button type="button" onClick={useMyLocation} disabled={locating} className="inline-flex min-h-10 items-center gap-2 text-[14px] font-semibold text-[#156b55] disabled:opacity-60 dark:text-primary">
                  {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}{tr("bdUseMyLocation")}
                </button>
              </section>
              {position && (
                <section className="space-y-2">
                  <p className="text-sm font-semibold text-accent">{tr("pbmDistance")}</p>
                  <div className="flex flex-wrap gap-2">
                    {RADII.map((r) => <button key={r} type="button" aria-pressed={radius === r} onClick={() => setRadius(r)} className={sheetChip(radius === r)}>{r} km</button>)}
                  </div>
                </section>
              )}
              <section className="space-y-2">
                <p className="text-sm font-semibold text-accent">{tr("sortBy")}</p>
                <div className="flex flex-wrap gap-2">
                  {([["recommended", Sparkles, "bdSortRecommended"], ...(position ? [["nearest", Navigation, "bdSortNearest"]] : []), ["price", Wallet, "bdSortPrice"], ["rating", Star, "bdSortRating"]] as Array<[SortKey, typeof Star, string]>).map(([k, Icon, key]) => (
                    <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)} className={sheetChip(sort === k)}><Icon className="h-4 w-4" />{tr(key)}</button>
                  ))}
                </div>
              </section>
              <section className="space-y-2">
                <p className="text-sm font-semibold text-accent">{tr("pbmFacilities")}</p>
                <div className="flex flex-wrap gap-2">
                  {DESK_FEATURES.map((f) => {
                    const Icon = FEATURE_ICONS[f];
                    return <button key={f} type="button" aria-pressed={features.includes(f)} onClick={() => toggleFeature(f)} className={sheetChip(features.includes(f))}><Icon className="h-4 w-4" />{f === "staff_24h" ? tr("bd247Care") : tr(`bf_${f}`)}</button>;
                  })}
                </div>
              </section>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-11 rounded-full" onClick={() => { setFeatures([]); setSort("recommended"); }}>{tr("pbmReset")}</Button>
              <Button className="h-11 rounded-full" onClick={() => setFilterOpen(false)}>{tr("pbmShow").replace("{n}", String(shown.length))}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Search row (design): find a place by name or area, where you are, Search */}
      <form onSubmit={(e) => { e.preventDefault(); void search(); }} className="flex items-center gap-3">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{tr("bdSearchPlacesPh")}</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#13304a] dark:text-accent-subtle" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("bdSearchPlacesPh")} className="h-14 w-full rounded-full border border-[#dfe8e5] bg-surface pl-14 pr-5 text-[15px] text-accent shadow-[0_4px_14px_rgba(14,59,67,0.05)] outline-none placeholder:text-[#3a5468] focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-border" />
        </label>
        <div className="flex h-14 w-[clamp(190px,17vw,250px)] shrink-0 items-center gap-2.5 rounded-full border border-[#dfe8e5] bg-surface pl-4 pr-1.5 shadow-[0_4px_14px_rgba(14,59,67,0.05)] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 dark:border-border">
          <MapPin className="h-5 w-5 shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" />
          <label className="min-w-0 flex-1">
            <span className="block text-[12px] leading-tight text-[#13304a] dark:text-accent-muted">{tr("bdYourLocation")}</span>
            <input value={town} onChange={(e) => setTown(e.target.value)} placeholder={position?.label === tr("bdNearYou") ? tr("bdNearYou") : tr("bdAnyArea")} className="w-full bg-transparent text-[14px] font-medium leading-tight text-accent outline-none placeholder:font-normal placeholder:text-[#13304a] dark:placeholder:text-accent-muted" />
          </label>
          <button type="button" onClick={useMyLocation} disabled={locating} aria-label={tr("bdUseMyLocation")} title={tr("bdUseMyLocation")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#13304a] hover:bg-surface-secondary hover:text-primary dark:text-accent-subtle">
            {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
          </button>
        </div>
        <button type="submit" disabled={searchingTown} className="inline-flex h-14 shrink-0 items-center gap-2 rounded-full bg-[#156b55] px-7 text-[15px] font-semibold text-white shadow-[0_6px_14px_rgba(17,115,95,0.25)] hover:bg-[#0f5545] disabled:opacity-70 dark:bg-primary dark:text-[#04211c]">
          {searchingTown ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}{tr("bdSearch")}
        </button>
      </form>

      {locationError && <p className="-mt-2 text-sm text-warning-fg">{locationError}</p>}
      {position && (
        <div className="-mt-1 flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 font-medium text-primary"><MapPin className="h-3.5 w-3.5" />{position.label}</span>
          <label className="inline-flex items-center gap-1.5 text-accent-subtle">
            {tr("bdWithin")}
            <SelectField
              size="sm"
              className="w-[6.5rem]"
              triggerClassName="h-8 rounded-full"
              aria-label={tr("bdWithin")}
              value={String(radius)}
              onValueChange={(v) => setRadius(Number(v) as (typeof RADII)[number])}
              options={RADII.map((r) => ({ value: String(r), label: `${r} km` }))}
            />
          </label>
          <button type="button" onClick={() => { choosePosition(null); setTown(""); }} className="text-sm font-medium text-primary hover:underline">{tr("bdShowAllAreas")}</button>
        </div>
      )}

      {/* Filters + sort */}
      <div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" aria-pressed={!species && !features.length} onClick={() => { setSpecies(""); setFeatures([]); }} className={chip(!species && !features.length)}><SolidPaw className="h-[18px] w-[18px]" />{tr("bdAllFacilities")}</button>
          <button type="button" aria-pressed={species === "dog"} onClick={() => setSpecies(species === "dog" ? "" : "dog")} className={chip(species === "dog")}><Dog className="h-[18px] w-[18px]" />{tr("bdDogFriendly")}</button>
          <button type="button" aria-pressed={species === "cat"} onClick={() => setSpecies(species === "cat" ? "" : "cat")} className={chip(species === "cat")}><Cat className="h-[18px] w-[18px]" />{tr("bdCatFriendly")}</button>
          {DESK_FEATURES.map((f) => {
            const Icon = FEATURE_ICONS[f];
            return (
              <button key={f} type="button" aria-pressed={features.includes(f)} onClick={() => toggleFeature(f)} className={chip(features.includes(f))}>
                <Icon className="h-[18px] w-[18px]" />{f === "staff_24h" ? tr("bd247Care") : tr(`bf_${f}`)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,300px)]">
        <div className="min-w-0 space-y-4">
          {/* Result count, sort and list / map above the cards */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-[17px] font-bold text-[#13304a] dark:text-accent">{tr("bdPlacesOnApp")}{places ? <span className="rounded-full bg-[#dff3e9] px-2.5 py-0.5 text-[13px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">{shown.length}</span> : null}</h3>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <SortMenu<SortKey>
                label={tr("sortBy")}
                value={sort}
                onChange={setSort}
                options={[
                  { key: "recommended", icon: Sparkles, label: tr("bdSortRecommended"), hint: tr("bdSortRecommendedHint") },
                  ...(position ? [{ key: "nearest" as const, icon: Navigation, label: tr("bdSortNearest"), hint: tr("sortNearestHint") }] : []),
                  { key: "price", icon: Wallet, label: tr("bdSortPrice"), hint: tr("bdSortPriceHint") },
                  { key: "rating", icon: Star, label: tr("bdSortRating"), hint: tr("bdSortRatingHint") },
                ]}
              />
              <SegmentedTabs<"list" | "map">
                value={layout}
                onChange={setLayout}
                options={[{ value: "list", label: tr("bdList") }, { value: "map", label: tr("bdMap") }]}
              />
            </div>
          </div>
          {places === null ? (
            [0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)
          ) : layout === "map" ? (
            <ClinicMap
              userLocation={position ? { latitude: position.latitude, longitude: position.longitude } : null}
              clinics={[
                ...shown.map((p) => ({ id: p.id, name: p.name, latitude: p.latitude, longitude: p.longitude, distanceKm: p.distanceKm })),
                ...external.map((p) => ({ id: p.id, name: p.name, latitude: p.latitude, longitude: p.longitude, distanceKm: p.distanceKm, external: true })),
              ]}
            />
          ) : shown.length === 0 ? (
            <Panel>
              <EmptyState
                icon={failed ? TriangleAlert : Luggage}
                tone={failed ? "error" : "default"}
                title={failed ? tr("bdLoadFailed") : features.length ? tr("bdNoMatchFilters") : tr("bdNoPlacesHere")}
                description={failed ? tr("bdLoadFailedDesc") : features.length ? tr("bdNoMatchFiltersDesc") : tr("bdNoPlacesHereDesc")}
                action={
                  failed ? <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>{tr("tryAgain")}</Button>
                  : features.length ? <Button variant="secondary" onClick={() => setFeatures([])}>{tr("bdClearFilters")}</Button>
                  : position && radius < 100 ? <Button variant="secondary" onClick={() => setRadius(100)}>{tr("bdWiderArea")}</Button>
                  : undefined
                }
              />
            </Panel>
          ) : (
            shown.map((place) => <PlaceRow key={place.id} place={place} onOpen={() => onOpenPlace(place.id)} />)
          )}

          {/* Map listings that aren't on the platform */}
          {layout === "list" && external.length > 0 && (
            <Panel title={tr("bdAlsoOnMap")} description={tr("bdAlsoOnMapDesc")} bodyClassName="p-0">
              <ul className="divide-y divide-border">
                {external.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-tertiary text-accent-subtle"><MapPin className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-accent">{p.name}</span>
                      <span className="block truncate text-sm text-accent-subtle">{p.distanceKm.toFixed(1)} {tr("kmAway")}{p.address ? ` · ${p.address}` : ""}</span>
                    </span>
                    <Badge variant="outline">{tr("notOnPlatform")}</Badge>
                    <div className="flex gap-2">
                      {p.phone && <Button asChild size="sm" variant="secondary"><a href={`tel:${p.phone.replace(/\s/g, "")}`}><Phone />{tr("bdCall")}</a></Button>}
                      <Button asChild size="sm" variant="secondary"><a href={directionsLink(p.latitude, p.longitude)} target="_blank" rel="noreferrer"><Navigation />{tr("directions")}</a></Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {layout === "list" && externalLoading && places !== null && (
            <p className="flex items-center gap-2 text-sm text-accent-faint"><Loader2 className="h-4 w-4 animate-spin" />{tr("bdCheckingMap")}</p>
          )}
        </div>

        {/* Right column (design): why owners use it — claims the app can back — and help planning a trip */}
        <aside className="space-y-4">
          <section className="rounded-[20px] bg-surface p-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)]">
            <h3 className="flex items-start gap-3 text-[17px]/[1.3] font-bold text-[#13304a] dark:text-accent"><Info className="mt-0.5 h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" />{tr("bdWhyChoose")}</h3>
            <ul className="mt-4 space-y-4">
              {([
                [ShieldCheck, "bdWhy1", "bdWhy1Desc"],
                [Star, "bdWhy2", "bdWhy2Desc"],
                [HeartPulse, "bdWhy3", "bdWhy3Desc"],
                [ClipboardCheck, "bdWhy4", "bdWhy4Desc"],
              ] as const).map(([Icon, title, desc]) => (
                <li key={title} className="flex gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-[22px] w-[22px]" /></span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr(title)}</span>
                    <span className="block text-[13px] leading-snug text-[#3a5468] dark:text-accent-muted">{tr(desc)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="relative isolate overflow-hidden rounded-[20px] bg-gradient-to-b from-surface to-[#e8f6ef] p-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:to-surface-secondary">
            <SolidPaw className="absolute right-5 top-5 -z-10 h-9 w-9 rotate-12 text-[#d6efe2] dark:text-primary/10" />
            <SolidPaw className="absolute bottom-4 right-8 -z-10 h-8 w-8 -rotate-12 text-[#d6efe2] dark:text-primary/10" />
            <h3 className="flex items-center gap-3 text-[17px] font-bold text-[#13304a] dark:text-accent"><Luggage className="h-6 w-6 text-[#156b55] dark:text-primary" />{tr("bdGoingOnTrip")}</h3>
            <p className="mt-2 text-[14px] leading-snug text-[#3a5468] dark:text-accent-muted">{tr("bdGoingOnTripDesc")}</p>
            <button type="button" onClick={onPlanTrip} className="mx-auto mt-4 flex h-11 items-center gap-2 rounded-full border border-[#156b55] bg-surface px-6 text-[14.5px] font-semibold text-[#156b55] hover:bg-[#f0f8f4] dark:border-primary dark:text-primary dark:hover:bg-surface-secondary">{tr("bdPlanTrip")}<ArrowRight className="h-4 w-4" /></button>
          </section>

          <p className="flex items-start gap-2 rounded-[14px] bg-[#eef7f3] px-4 py-3 text-[13px] leading-relaxed text-[#3a5468] dark:bg-surface-tertiary dark:text-accent-muted">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />{tr("bdHowReviewsWork")}
          </p>
        </aside>
      </div>
    </div>
  );
}

// ═══ My stays ════════════════════════════════════════════════════════════

function MyStays({
  stays, upcoming, past, pets, ownerName, locale, onChanged, onOpenPlace, onFind, onAddPet,
}: {
  stays: PetStay[] | null;
  upcoming: PetStay[];
  past: PetStay[];
  pets: PetOption[];
  ownerName: string;
  locale: string;
  onChanged: () => void;
  onOpenPlace: (id: string) => void;
  onFind: () => void;
  onAddPet: () => void;
}) {
  const { tr, language } = useTr();
  const isPhone = useIsPhone();
  const [editing, setEditing] = useState<PetStay | null>(null);
  const [deleting, setDeleting] = useState<PetStay | null>(null);
  const [details, setDetails] = useState<PetStay | null>(null);
  const [reviewing, setReviewing] = useState<{ stay: PetStay; review?: BoardingReview } | null>(null);
  const [busy, setBusy] = useState(false);
  const [deskTab, setDeskTab] = useUrlState<"past" | "upcoming" | null>("st", null, ["past", "upcoming"]);
  const [params, setParams] = useSearchParams();

  // ?edit=<stayId> (from the health summary's "Add care notes") opens that stay.
  const editId = params.get("edit");
  useEffect(() => {
    if (!editId || !stays) return;
    const target = stays.find((s) => s.id === editId);
    if (target) setEditing(target);
    const next = new URLSearchParams(params);
    next.delete("edit");
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, stays]);

  if (stays === null) {
    return <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-36 w-full rounded-2xl" />)}</div>;
  }
  if (stays.length === 0) {
    return (
      <Panel>
        <EmptyState
          icon={Luggage}
          title={tr("bdNoStays")}
          description={pets.length ? tr("bdNoStaysDesc") : tr("bdNoStaysNoPets")}
          action={pets.length ? <Button onClick={onFind}><Search />{tr("bdFindBoarding")}</Button> : <Button onClick={onAddPet}><Plus />{tr("addPet")}</Button>}
        />
      </Panel>
    );
  }

  async function openReview(stay: PetStay) {
    if (!stay.reviewId) return setReviewing({ stay });
    try {
      const place = await getPlace(stay.placeId);
      setReviewing({ stay, review: place.reviews.find((r) => r.id === stay.reviewId) });
    } catch {
      toast({ title: tr("bdLoadFailed"), variant: "error" });
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteStay(deleting.id);
      toast({ title: tr("bdStayRemoved"), variant: "success" });
      setDeleting(null);
      onChanged();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : tr("bdSaveFailed"), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const dialogs = (
    <>
      <StayDialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} pets={pets} stay={editing ?? undefined} onSaved={() => onChanged()} />
      {isPhone ? (
        // Phones: "SathSuwā Pet Stay Summary mn.png", a full-screen page.
        <PhoneStaySummary
          stay={details}
          pet={details ? pets.find((p) => p.id === details.petId) : undefined}
          locale={locale}
          checklistTotal={CHECKLIST_ITEMS.length}
          onClose={() => setDetails(null)}
          onOpenPlace={(id) => { setDetails(null); onOpenPlace(id); }}
          onReview={(st) => { setDetails(null); void openReview(st); }}
        />
      ) : <StayDetailsDialog
        stay={details}
        pet={details ? pets.find((p) => p.id === details.petId) : undefined}
        locale={locale}
        onClose={() => setDetails(null)}
        onOpenPlace={(id) => { setDetails(null); onOpenPlace(id); }}
        onReview={(st) => { setDetails(null); void openReview(st); }}
      />}
      {reviewing && (
        <ReviewDialog open onOpenChange={(o) => !o && setReviewing(null)} stay={reviewing.stay} review={reviewing.review} authorName={ownerName} onSaved={() => onChanged()} />
      )}
      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="max-w-sm rounded-[26px] px-5 pb-5 pt-6">
          {/* Same look as the cancel-appointment question: red icon, centred text, two equal pills. */}
          <DialogHeader className="items-center text-center">
            <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-[#fdecec] text-[#c62828] ring-8 ring-[#fdecec]/45 dark:bg-danger-light dark:text-danger-fg dark:ring-danger-light/30"><Trash2 className="h-6 w-6" /></div>
            <DialogTitle className="px-4 text-[16.5px]/[1.3] text-[#13304a] dark:text-accent">{tr("bdRemoveStayQ")}</DialogTitle>
            <DialogDescription className="text-[13px]/[1.5] text-[#3a5468] dark:text-accent-muted">{deleting?.reviewId ? tr("bdRemoveStayReviewed") : tr("bdRemoveStayDesc")}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button variant="secondary" className="h-auto min-h-11 whitespace-normal rounded-full bg-[#e6f4ee] px-2 py-2 text-[13px] leading-tight text-[#156b55] hover:bg-[#d8efe5] dark:bg-primary/15 dark:text-primary" onClick={() => setDeleting(null)}>{tr("keepIt")}</Button>
            <Button variant="danger" className="h-auto min-h-11 whitespace-normal rounded-full px-2 py-2 text-[13px] leading-tight shadow-sm" disabled={busy} onClick={() => void confirmDelete()}>{busy && <Loader2 className="animate-spin" />}{tr("bdRemove")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );

  if (isPhone) {
    const phoneTab = deskTab ?? (upcoming.length ? "upcoming" : "past");
    return (
      <div className="space-y-3.5">
        {/* Upcoming / Past Stays as one white bar (stays are never cancelled, so the design's third tab isn't drawn). */}
        <div role="tablist" aria-label={tr("bdMyStays")} className="grid grid-cols-2 gap-1 rounded-full bg-surface p-1 shadow-[0_3px_12px_rgba(14,59,67,0.07)] dark:border dark:border-border">
          {([["upcoming", Clock, tr("phUpcomingStays"), upcoming.length], ["past", CheckCircle2, tr("phPastStays"), past.length]] as const).map(([k, Icon, label, n]) => (
            <button key={k} type="button" role="tab" aria-selected={phoneTab === k} onClick={() => setDeskTab(k)} className={cn("flex min-h-8 min-w-0 items-center justify-center gap-1 rounded-full px-1.5 py-1 transition-colors", phoneTab === k ? "bg-[#156b55] text-white shadow-[0_3px_8px_rgba(21,107,85,0.22)] dark:bg-primary dark:text-primary-fg" : "text-[#13304a] dark:text-accent-muted")}>
              <Icon className={cn("h-3.5 w-3.5 shrink-0 max-[379px]:hidden", phoneTab !== k && "text-[#156b55] dark:text-primary")} />
              <span className={cn("min-w-0 text-[min(3.2vw,12.5px)] font-semibold leading-tight", language === "en" ? "whitespace-nowrap" : "text-center")}>{label}&nbsp;<span className={cn("font-medium tabular-nums", phoneTab === k ? "text-white/85" : "text-accent-subtle")}>({n})</span></span>
            </button>
          ))}
        </div>
        {phoneTab === "upcoming" ? (
          upcoming.length ? (
            <div className="space-y-3">
            {upcoming.map((stay) => (
              <UpcomingStayCard key={stay.id} phone stay={stay} pet={pets.find((p) => p.id === stay.petId)} locale={locale} onOpenPlace={() => onOpenPlace(stay.placeId)} onEdit={() => setEditing(stay)} onDelete={() => setDeleting(stay)} />
            ))}
            </div>
          ) : <p className="rounded-[18px] bg-surface px-4 py-6 text-center text-[13px] text-accent-subtle shadow-[0_3px_12px_rgba(14,59,67,0.05)]">{tr("bdNoUpcomingStays")}</p>
        ) : past.length ? (
            <ul className="space-y-3">
              {past.map((stay) => (
                <li key={stay.id} className="overflow-hidden rounded-[20px] border border-[#edf3f1] bg-surface shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border-border">
                  <PhoneStayHead
                    stay={stay}
                    pet={pets.find((p) => p.id === stay.petId)}
                    locale={locale}
                    onOpenPlace={() => onOpenPlace(stay.placeId)}
                    chip={<span className="inline-flex items-center gap-1 rounded-full bg-[#e6f4ee] px-2 py-0.5 text-[11px] font-semibold text-[#156b55] dark:bg-success/15 dark:text-success-fg"><CheckCircle2 className="h-3.5 w-3.5" />{tr("phCompleted")}</span>}
                    action={
                      // Words, no icons (owner): Delete, View details, and Write a review while one is due.
                      <span className={cn("grid w-full gap-1.5", stay.canReview && !stay.reviewId ? "grid-cols-3" : "grid-cols-2")}>
                        <button type="button" onClick={() => setDeleting(stay)} className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-full bg-[#fdecec] px-1.5 py-1 text-center text-[12px]/[1.2] font-semibold text-[#c62828] dark:bg-danger-light dark:text-danger-fg"><Trash2 className="h-3.5 w-3.5 shrink-0 max-[379px]:hidden" />{tr("bdDeleteWord")}</button>
                        <button type="button" onClick={() => setDetails(stay)} className="inline-flex min-h-9 min-w-0 items-center justify-center rounded-full border-[1.5px] border-[#156b55] px-1.5 py-1 text-center text-[12px]/[1.2] font-semibold text-[#156b55] dark:border-primary dark:text-primary">{tr("viewDetails")}</button>
                        {stay.canReview && !stay.reviewId ? (
                          <button type="button" onClick={() => void openReview(stay)} className="inline-flex min-h-9 min-w-0 items-center justify-center rounded-full bg-[#156b55] px-1.5 py-1 text-center text-[12px]/[1.2] font-semibold text-white dark:bg-primary dark:text-primary-fg">{tr("bdWriteReview")}</button>
                        ) : null}
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
        ) : <p className="rounded-[18px] bg-surface px-4 py-6 text-center text-[13px] text-accent-subtle shadow-[0_3px_12px_rgba(14,59,67,0.05)]">{tr("bdNoPastStays")}</p>}

        {/* (Owner, Dec 3: no Stay Summary card on phones.) */}
        <div className="flex items-center gap-3 rounded-[22px] bg-[#e6f5ee] px-3.5 py-3 dark:bg-surface-secondary">
          <HousePaw aria-hidden="true" className="h-11 w-11 shrink-0 text-[#156b55] dark:text-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-[min(3.7vw,15px)] font-bold text-[#13304a] dark:text-accent">{tr("kkAnotherStay")}</p>
            <p className="text-[12px]/[1.35] text-[#3a5468] dark:text-accent-muted">{tr("kkAnotherStaySub")}</p>
          </div>
          <button type="button" onClick={onFind} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#156b55] px-4 text-[13px] font-semibold text-white dark:bg-primary dark:text-primary-fg">{tr("pbmBookNow")}<ArrowRight className="h-4 w-4" /></button>
        </div>
        {dialogs}
      </div>
    );
  }

  // Desktop ("SathSuwā Pet Boarding Stays.png"): Past Stays / Upcoming pills over wide stay cards. Stays have no
  // cancelled state, so the design's third tab isn't drawn; the upcoming card keeps its checklist and vaccine check.
  const tab = deskTab ?? (past.length ? "past" : "upcoming");
  const pill = (k: "past" | "upcoming", Icon: typeof Clock, label: string, n: number) => (
    <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setDeskTab(k)} className={cn("inline-flex h-11 items-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-colors", tab === k ? "bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "bg-surface text-[#13304a] shadow-[0_4px_14px_rgba(14,59,67,0.07)] hover:bg-[#f0f8f4] dark:text-accent-muted dark:hover:bg-surface-secondary")}>
      <Icon className="h-[18px] w-[18px]" />{label} <span className={cn("font-medium", tab === k ? "text-white/85" : "text-accent-subtle")}>({n})</span>
    </button>
  );
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={tr("bdMyStays")} className="flex flex-wrap gap-3">
        {pill("past", CalendarDays, tr("msPast"), past.length)}
        {pill("upcoming", Clock, tr("bdUpcoming"), upcoming.length)}
      </div>

      {tab === "upcoming" ? (
        upcoming.length ? upcoming.map((stay) => (
          <UpcomingStayCard
            key={stay.id}
            stay={stay}
            pet={pets.find((p) => p.id === stay.petId)}
            locale={locale}
            onOpenPlace={() => onOpenPlace(stay.placeId)}
            onEdit={() => setEditing(stay)}
            onDelete={() => setDeleting(stay)}
          />
        )) : <Panel><EmptyState icon={Luggage} title={tr("msNoUpcoming")} action={<Button onClick={onFind}><Search />{tr("bdFindBoarding")}</Button>} /></Panel>
      ) : past.length ? (
        <ul className="space-y-3.5">
          {past.map((stay) => (
            <PastStayRow
              key={stay.id}
              stay={stay}
              locale={locale}
              onOpenPlace={() => onOpenPlace(stay.placeId)}
              onDetails={() => setDetails(stay)}
              onReview={() => void openReview(stay)}
              onDelete={() => setDeleting(stay)}
            />
          ))}
        </ul>
      ) : <Panel><EmptyState icon={Luggage} title={tr("msNoPast")} /></Panel>}

      {/* Boarding has no help desk: questions go to the place itself. */}
      <p className="flex items-center gap-3 rounded-[18px] bg-[#eaf6f1] px-5 py-3.5 text-[14.5px] text-[#13304a] dark:bg-surface-secondary dark:text-accent-muted">
        <Info className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("msHelp")}
      </p>

      {dialogs}
    </div>
  );
}

/** "My Stays" banner: back link beside the floating controls, then the card with the design's dog and cat — the
 *  dog's head rises over its top edge (a masked second copy; 27.6% of the art sits above the card). */
function MyStaysBanner({ onBack }: { onBack: () => void }) {
  const { tr } = useTr();
  const art = "pointer-events-none absolute bottom-0 right-0 h-auto w-[min(860px,64%)] max-w-none select-none";
  return (
    <div className="mb-4 lg:-mt-[60px]">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 py-1.5 text-[15px] font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent-muted dark:hover:text-primary"><ChevronLeft className="h-4 w-4" />{tr("msBack")}</button>
      {/* The card is exactly as tall as the art below the dog's head (72.6% of it) and the gap above it exactly the
          head (27.4%), worked out from the art's width so the head is never cut or floating: art = min(860px, 64%)
          wide at 1031 × 240. Both paddings / margins in % resolve against the width. */}
      <section className="relative isolate" style={{ marginTop: "min(54.9px, 4.08%)" }}>
        <div className="desk-banner-bg relative isolate flex overflow-hidden rounded-[26px] bg-gradient-to-r from-[#eef8f3] via-[#e6f5ee] to-[#dff2e9] shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:from-surface dark:via-surface dark:to-surface-secondary">
          <img src={staysDeskArt} alt="" aria-hidden="true" className={cn(art, "-z-10 dark:opacity-55")} />
          <span aria-hidden="true" className="w-0 shrink-0" style={{ paddingTop: "min(145.3px, 10.82%)" }} />
          <div className="flex max-w-[50%] items-center gap-6 py-3 pl-6 pr-2">
            <span aria-hidden="true" className="flex h-[78px] w-[78px] shrink-0 items-center justify-center rounded-[22px] bg-[#d6efe4] text-[#156b55] dark:bg-primary/15 dark:text-primary"><SolidHousePaw className="h-11 w-11" /></span>
            <div className="min-w-0">
              <h2 className="text-[clamp(26px,2.2vw,34px)]/[1.15] font-bold tracking-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{tr("msTitle")}</h2>
              <p className="mt-1.5 text-[15px]/[1.4] text-[#3a5468] dark:text-accent-muted">{tr("msSub")}</p>
            </div>
          </div>
        </div>
        <img src={staysDeskArt} alt="" aria-hidden="true" className={cn(art, "[mask-image:linear-gradient(to_bottom,#000_27.4%,transparent_27.6%)] dark:opacity-55")} />
      </section>
    </div>
  );
}

/** The stay itself (not the place): pet, dates, the care notes the owner left and the checklist, with the
 *  place one tap away. Only what the owner recorded — the app keeps no invoice or payment for a stay. */
function StayDetailsDialog({ stay, pet, locale, onClose, onOpenPlace, onReview }: {
  stay: PetStay | null; pet?: PetOption; locale: string; onClose: () => void; onOpenPlace: (id: string) => void; onReview: (stay: PetStay) => void;
}) {
  const { tr } = useTr();
  const fmt = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const notes = stay ? ([
    ["feeding", "bdFeeding"], ["medication", "bdMedication"], ["allergies", "bdAllergies"], ["behaviour", "bdBehaviour"], ["emergencyContact", "bdEmergencyContact"],
  ] as const).filter(([k]) => stay.careNotes?.[k]?.trim()) : [];
  const row = (label: string, value: ReactNode) => (
    <div className="flex items-center justify-between gap-4 py-2.5 text-[14.5px]">
      <dt className="text-accent-subtle">{label}</dt>
      <dd className="min-w-0 text-right font-semibold text-accent">{value}</dd>
    </div>
  );
  return (
    <Dialog open={Boolean(stay)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        {stay && (
          <>
            <DialogHeader>
              <DialogTitle>{tr("msStayDetails")}</DialogTitle>
              <DialogDescription>{stay.placeName}</DialogDescription>
            </DialogHeader>
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface-secondary p-3">
              <PetAvatar name={stay.petName} species={stay.petSpecies} photoUrl={pet?.photoUrl} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-accent">{stay.petName}</p>
                <p className="text-sm text-accent-subtle">{formatRange(stay, locale)}</p>
              </div>
              {stay.phase === "completed" && <Badge variant="success">{tr("phCompleted")}</Badge>}
            </div>
            <dl className="mt-2 divide-y divide-border">
              {row(tr("bdCheckIn"), fmt(stay.checkIn))}
              {row(tr("bdCheckOut"), fmt(stay.checkOut))}
              {row(tr("msNightsLabel"), stay.nights)}
              {row(tr("bdTripChecklist"), tr("msChecklistDone").replace("{n}", String(stay.checklist.length)).replace("{t}", String(CHECKLIST_ITEMS.length)))}
            </dl>
            <div className="mt-3">
              <p className="text-sm font-semibold text-accent">{tr("bdCareNotes")}</p>
              {notes.length ? (
                <dl className="mt-2 space-y-2">
                  {notes.map(([k, label]) => (
                    <div key={k} className="rounded-xl bg-surface-secondary px-3.5 py-2.5">
                      <dt className="text-xs font-semibold text-accent-subtle">{tr(label)}</dt>
                      <dd className="mt-0.5 whitespace-pre-line text-sm text-accent [overflow-wrap:anywhere]">{stay.careNotes[k]}</dd>
                    </div>
                  ))}
                </dl>
              ) : <p className="mt-1 text-sm text-accent-subtle">{tr("msNoNotes")}</p>}
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {stay.reviewId ? (
                <Button variant="tertiary" onClick={() => onReview(stay)}><CheckCircle2 />{tr("bdReviewed")}</Button>
              ) : stay.canReview ? (
                <Button variant="tertiary" onClick={() => onReview(stay)}><Star />{tr("bdWriteReview")}</Button>
              ) : null}
              <Button variant="secondary" onClick={() => onOpenPlace(stay.placeId)}><HouseHeart />{tr("msViewPlace")}</Button>
              <Button onClick={onClose}>{tr("close")}</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A finished stay as a wide card: photo with "Completed", the place's own rating, address and facilities, the
 *  dates, then the listing's nightly price (the app records no payment, so never a "Total Paid"). */
function PastStayRow({ stay, locale, onOpenPlace, onDetails, onReview, onDelete }: {
  stay: PetStay; locale: string; onOpenPlace: () => void; onDetails: () => void; onReview: () => void; onDelete: () => void;
}) {
  const { tr } = useTr();
  const place = stay.place;
  const fmt = (n: number) => n.toLocaleString("en-LK");
  const min = place?.priceMin, max = place?.priceMax;
  const price = min === undefined && max === undefined ? null : min !== undefined && max !== undefined && min !== max ? `LKR ${fmt(min)} – ${fmt(max)}` : `LKR ${fmt((min ?? max)!)}`;
  return (
    <li className="flex items-stretch gap-5 rounded-[22px] bg-surface p-3.5 shadow-[0_6px_22px_rgba(14,59,67,0.07)]">
      <button type="button" onClick={onOpenPlace} aria-label={stay.placeName} className="relative h-[130px] w-[clamp(170px,15vw,240px)] shrink-0 overflow-hidden rounded-[16px] bg-surface-tertiary">
        <PlaceCover src={place?.thumbnail} alt="" />
        <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#156b55] px-2.5 py-1 text-xs font-semibold text-white dark:bg-primary dark:text-[#04211c]"><CheckCircle2 className="h-4 w-4" />{tr("phCompleted")}</span>
      </button>
      <div className="min-w-0 flex-1 py-1">
        <button type="button" onClick={onOpenPlace} className="block max-w-full text-left text-[19px]/[1.3] font-bold text-[#13304a] hover:underline dark:text-accent">{stay.placeName}</button>
        <p className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[14.5px] text-[#3a5468] dark:text-accent-muted">
          {place && place.reviewCount > 0 && place.rating !== null ? (
            <span className="inline-flex items-center gap-1.5"><Star className="h-[18px] w-[18px] fill-star text-star" /><span className="font-semibold text-[#13304a] dark:text-accent">{place.rating.toFixed(1)}</span>{tr(place.reviewCount === 1 ? "pdReviewCount1" : "pdReviewCountN").replace("{n}", String(place.reviewCount))}</span>
          ) : null}
          {place?.address ? <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" /><span className="truncate">{place.address}</span></span> : null}
        </p>
        <p className="mt-1.5 flex items-center gap-2 text-[14.5px] text-[#3a5468] dark:text-accent-muted">
          <CalendarDays className="h-4 w-4 shrink-0" />{formatRange(stay, locale)} · {stay.nights} {tr(stay.nights === 1 ? "bdNight" : "bdNights")} · {stay.petName}
        </p>
        {place && place.features.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2 overflow-hidden [max-height:34px]">
            {place.features.slice(0, 3).map((f) => {
              const Icon = FEATURE_ICONS[f as BoardingFeature] ?? PawPrint;
              return <span key={f} className="inline-flex items-center gap-1.5 rounded-full bg-[#eef7f3] px-3 py-1.5 text-[13px] text-[#13304a] dark:bg-surface-tertiary dark:text-accent-muted"><Icon className="h-4 w-4 text-[#156b55] dark:text-primary" />{tr(`bf_${f}`)}</span>;
            })}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-5 border-l border-border pl-6 pr-2 max-xl:flex-col max-xl:items-stretch max-xl:justify-center max-xl:gap-3 max-xl:pl-4">
        <div className="min-w-[8.5rem]">
          {price ? (
            <>
              <p className="text-[13px] text-[#3a5468] dark:text-accent-subtle">{tr("bdPerNightWord")}</p>
              <p className="text-[19px] font-bold text-[#13304a] dark:text-accent">{price}</p>
            </>
          ) : (
            <p className="text-[15px] font-semibold text-[#13304a] dark:text-accent">{stay.nights} {tr(stay.nights === 1 ? "bdNight" : "bdNights")}</p>
          )}
        </div>
        <div className="flex flex-col items-stretch gap-1.5">
          <button type="button" onClick={onDetails} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-surface px-5 text-[15px] font-semibold text-[#13304a] shadow-[0_4px_14px_rgba(14,59,67,0.1)] hover:bg-[#f0f8f4] dark:bg-surface-secondary dark:text-accent">{tr("dkViewDetails")}<ArrowRight className="h-4 w-4" /></button>
          <span className="flex items-center justify-center gap-1">
            {stay.reviewId ? (
              <Button size="sm" variant="tertiary" onClick={onReview}><CheckCircle2 />{tr("bdReviewed")}</Button>
            ) : stay.canReview ? (
              <Button size="sm" variant="tertiary" onClick={onReview}><Star />{tr("bdWriteReview")}</Button>
            ) : null}
            <Button size="sm" variant="dangerGhost" aria-label={tr("bdRemoveStay")} onClick={onDelete}><Trash2 /></Button>
          </span>
        </div>
      </div>
    </li>
  );
}

/** A boarding place on a phone: square photo, name, rating · verified, area, price — one compact row. */
function PhonePlaceCard({ place, onOpen }: { place: BoardingPlace; onOpen: () => void }) {
  const { tr, language } = useTr();
  const rated = place.rating.count > 0 && place.rating.overall !== null;
  const town = place.address.split(",").map((x) => x.trim()).filter(Boolean).pop() ?? place.address;
  // "SathSuwā Pet Boarding Options m.png": photo | name, km · town, rating (reviews), two of the place's own
  // facilities | heart, > and Book Now. Book Now opens WhatsApp (else a call) — there is no booking system.
  const book = place.whatsapp
    ? whatsappLink(place.whatsapp, `${tr("bdWhatsappHello")} ${place.name}`)
    : place.phone ? `tel:${place.phone}` : null;
  const st = openStatus(place.openingHours);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const open = st.state === "open" || st.state === "always";
  const hoursLine = st.state === "open" ? `${tr("openNow")} · ${tr("closesAt").replace("{time}", formatTime(st.closesAt, locale))}` : st.state === "always" ? tr("open24h") : st.state === "closed" ? tr("closedNow") : null;
  return (
    <li className="rounded-[22px] border border-[#edf3f1] bg-surface p-2.5 shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border-border">
      <div className="flex items-stretch gap-3">
        <button type="button" onClick={onOpen} aria-label={place.name} className="relative min-h-[104px] w-[min(29vw,112px)] shrink-0 self-stretch overflow-hidden rounded-[16px] bg-surface-tertiary">
          <PlaceCover src={place.thumbnail} alt="" className="absolute inset-0" />
          {open ? <span className="absolute bottom-2 left-1.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[#156b55] shadow-sm"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#1d9a63]" />{tr("openNow")}</span> : null}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start gap-1">
            <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left" title={place.name}>
              {/* The verified shield is glued to the name's last word, so it never takes a line of its own */}
              <span className="text-[min(3.5vw,14px)]/[1.25] font-bold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">
                {place.name.trim().split(/\s+/).slice(0, -1).join(" ")}{place.name.trim().includes(" ") ? " " : ""}
                <span className="whitespace-nowrap">{place.name.trim().split(/\s+/).pop()}{place.status === "approved" && <ShieldCheck aria-label={tr("bdVerified")} className="ml-1 inline h-4 w-4 -translate-y-px fill-[#156b55] text-white dark:fill-primary" />}</span>
              </span>
            </button>
          </div>
          <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-[12px] text-[#3a5468] dark:text-accent-muted">
            <Star className={cn("h-3.5 w-3.5 shrink-0", rated ? "fill-star text-star" : "text-[#b7c3c0]")} />
            {rated
              ? <><span className="font-bold text-[#13304a] dark:text-accent">{place.rating.overall!.toFixed(1)}</span><span>{tr(place.rating.count === 1 ? "pdReviewCount1" : "pdReviewCountN").replace("{n}", String(place.rating.count))}</span></>
              : <span>{tr("bdNoReviewsYetShort")}</span>}
            {typeof place.distanceKm === "number" ? <><span aria-hidden="true">•</span><span>{place.distanceKm.toFixed(1)} km</span></> : null}
          </span>
          <span className="flex min-w-0 items-start gap-1.5 text-[12px]/[1.35] text-[#3a5468] dark:text-accent-muted">
            <MapPin className="mt-px h-3.5 w-3.5 shrink-0" /><span className="line-clamp-2 min-w-0">{place.address || town}</span>
          </span>
          {hoursLine ? <span className={cn("flex min-w-0 items-center gap-1 text-[11.5px] font-medium", st.state === "closed" ? "text-danger-fg" : "text-[#156b55] dark:text-success-fg")}><Clock className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0">{hoursLine}</span></span> : null}
        </div>
      </div>
      {/* Foot across the whole card: View details | Book Now (WhatsApp, else a call) */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button type="button" onClick={onOpen} className={cn("inline-flex h-9 min-w-0 items-center justify-center gap-1 rounded-full bg-[#e3f4ec] px-2 text-[12.5px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary", !book && "col-span-2")}><span className="truncate">{tr("viewDetails")}</span><ChevronRight className="h-4 w-4 shrink-0" /></button>
        {book ? (
          <a href={book} target={place.whatsapp ? "_blank" : undefined} rel="noreferrer" aria-label={tr(place.whatsapp ? "bdBookWhatsapp" : "bdCallToBook")} className="inline-flex h-9 min-w-0 items-center justify-center gap-1 rounded-full bg-[#156b55] px-2 text-[12.5px] font-semibold text-white shadow-[0_4px_10px_rgba(21,107,85,0.25)] dark:bg-primary dark:text-[#04211c]">
            <span className="truncate">{tr("pbmBookNow")}</span><ArrowRight className="h-4 w-4 shrink-0" />
          </a>
        ) : null}
      </div>
    </li>
  );
}

/** A stay on a phone (My stays phone design): pet photo, place, dates and nights, status, View details. */
function PhoneStayHead({ stay, pet, locale, chip, action, onOpenPlace, menu }: {
  stay: PetStay;
  pet?: PetOption;
  locale: string;
  chip: ReactNode;
  action?: ReactNode;
  onOpenPlace: () => void;
  /** The ⋮ menu, top right (upcoming stays). */
  menu?: ReactNode;
}) {
  const { tr } = useTr();
  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" });
  const year = new Date(`${stay.checkOut}T00:00:00`).getFullYear();
  // One tidy card: the place's photo with the pet's photo on its corner | place, pet + status, dates · nights | the ⋮
  // menu on top and the › (opens the place) at the right edge; actions, when given, under a hairline.
  return (
    <>
      <div className="flex w-full items-stretch">
        <button type="button" onClick={onOpenPlace} className="flex min-w-0 flex-1 items-center gap-3 p-2.5 pr-1 text-left">
          <span className="relative h-[76px] w-[84px] shrink-0">
            <span className="block h-full w-full overflow-hidden rounded-[14px] bg-surface-tertiary"><PlaceCover src={stay.place?.thumbnail} alt="" /></span>
            <PetAvatar name={stay.petName} species={stay.petSpecies} photoUrl={pet?.photoUrl} className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full ring-2 ring-white dark:ring-surface" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <span className="text-[14.5px]/[1.25] font-bold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{stay.placeName}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#3a5468] dark:text-accent-muted"><span className="flex min-w-0 items-center gap-1"><PawPrint className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" /><span className="truncate">{stay.petName}</span></span>{chip}</span>
            <span className="flex min-w-0 items-center gap-1 text-[12px] text-[#3a5468] dark:text-accent-muted">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" />
              <span className="truncate">{fmt(stay.checkIn)} – {fmt(stay.checkOut)} {year} · {stay.nights} {tr(stay.nights === 1 ? "bdNight" : "bdNights")}</span>
            </span>
          </span>
        </button>
        <span className={cn("flex w-10 shrink-0 flex-col items-center py-1.5 pr-1", menu ? "justify-between" : "justify-center")}>
          {menu}
          <button type="button" onClick={onOpenPlace} aria-label={stay.placeName} className="flex h-8 w-8 items-center justify-center rounded-full text-[#3a5468] dark:text-accent-subtle"><ChevronRight className="h-5 w-5" /></button>
        </span>
      </div>
      {action ? <div className="flex items-center justify-end gap-1.5 border-t border-[#edf3f1] px-2.5 py-2 dark:border-border">{action}</div> : null}
    </>
  );
}

export function formatRange(stay: Pick<PetStay, "checkIn" | "checkOut">, locale: string): string {
  const fmt = (d: string, withYear: boolean) =>
    new Date(`${d}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
  return `${fmt(stay.checkIn, false)} – ${fmt(stay.checkOut, true)}`;
}

function UpcomingStayCard({
  stay, pet, locale, onOpenPlace, onEdit, onDelete, phone,
}: {
  /** Phone design: photo card with "View details", which opens the checklist and actions. */
  phone?: boolean;
  stay: PetStay;
  pet?: PetOption;
  locale: string;
  onOpenPlace: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { tr } = useTr();
  const navigate = useNavigate();
  const [open, setOpen] = useState(!phone && stay.phase === "upcoming" && daysUntil(stay.checkIn) <= 14);
  const [place, setPlace] = useState<BoardingPlaceDetail | null>(null);
  const [vaccines, setVaccines] = useState<Awaited<ReturnType<typeof loadPetVaccinations>> | null>(null);
  const [checked, setChecked] = useState<string[]>(stay.checklist);

  useEffect(() => {
    if (!open || place) return;
    getPlace(stay.placeId).then(setPlace).catch(() => undefined);
    if (pet) loadPetVaccinations(pet).then(setVaccines).catch(() => setVaccines([]));
  }, [open, place, pet, stay.placeId]);

  const days = daysUntil(stay.checkIn);
  const when = stay.phase === "current" ? tr("bdStayingNow") : days === 0 ? tr("today") : days === 1 ? tr("bdTomorrow") : tr("bdInDays").replace("{n}", String(days));
  const readiness = place && vaccines ? checkReadiness(place.vaccinesRequired, stay.petSpecies, vaccines, stay.checkOut) : null;
  const done = checked.length + (readiness?.ready ? 1 : 0);
  const total = CHECKLIST_ITEMS.length + (readiness && readiness.checks.length ? 1 : 0);

  async function toggle(item: string) {
    const next = checked.includes(item) ? checked.filter((x) => x !== item) : [...checked, item];
    setChecked(next);
    try {
      await updateStay(stay.id, { checklist: next });
    } catch {
      setChecked(checked);
      toast({ title: tr("bdSaveFailed"), variant: "error" });
    }
  }

  const checklistBody = (
    <>
        {/* Vaccines the place requires, checked against the pet's records */}
        {!place || !vaccines ? (
          <Skeleton className="h-16 w-full" />
        ) : readiness && readiness.checks.length > 0 ? (
          <div className={cn("rounded-xl p-3.5", readiness.ready ? "bg-success-light" : "bg-warning-light")}>
            <p className={cn("flex items-center gap-2 text-sm font-semibold", readiness.ready ? "text-success-fg" : "text-warning-fg")}>
              {readiness.ready ? <CheckCircle2 className="h-4 w-4" /> : <TriangleAlert className="h-4 w-4" />}
              {readiness.ready ? tr("bdVaccinesReady").replace("{pet}", stay.petName) : tr("bdVaccinesNotReady").replace("{pet}", stay.petName)}
            </p>
            <ul className="mt-2 space-y-1 pl-6 text-sm">
              {readiness.checks.map((c) => (
                <li key={c.vaccine} className="text-accent-muted">
                  <span className="font-medium text-accent">{tr(`bv_${c.vaccine}`)}</span>{": "}
                  {c.status === "ok" ? tr("bdVaxOk").replace("{date}", c.dueDate ?? "-")
                    : c.status === "due" ? tr("bdVaxDue").replace("{date}", c.dueDate ?? "")
                    : tr("bdVaxMissing")}
                </li>
              ))}
            </ul>
            {!readiness.ready && (
              <Button size="sm" variant="tertiary" className="mt-2" onClick={() => navigate(`/pets/profile/${stay.petId}`)}>{tr("bdUpdateVaccines")}<ChevronRight /></Button>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-surface-tertiary px-3.5 py-2.5 text-sm text-accent-subtle">{tr("bdNoVaccinesRequired")}</p>
        )}

        <ul className="space-y-1">
          {CHECKLIST_ITEMS.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-surface-secondary">
                <input type="checkbox" checked={checked.includes(item)} onChange={() => void toggle(item)} className="h-4 w-4 accent-[rgb(var(--color-primary))]" />
                <span className={cn(checked.includes(item) ? "text-accent-faint line-through" : "text-accent")}>{tr(`bdCheck_${item}`)}</span>
              </label>
              {/* Only for things the shop sells — never medicines or flea treatment. */}
              {CHECKLIST_SHOP[item] && !checked.includes(item) && (
                <Button
                  size="sm"
                  variant="tertiary"
                  className="shrink-0"
                  onClick={() => navigate(`/pets?tab=shop&category=${CHECKLIST_SHOP[item]}&species=${stay.petSpecies}`)}
                >
                  <ShoppingBag />{tr("bdShopFor")}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {place && (
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="secondary"><a href={`tel:${place.phone.replace(/\s/g, "")}`}><Phone />{tr("bdCall")} {place.name}</a></Button>
            <Button asChild size="sm" variant="secondary"><a href={directionsLink(place.latitude, place.longitude)} target="_blank" rel="noreferrer"><Navigation />{tr("directions")}</a></Button>
          </div>
        )}
    </>
  );

  if (phone) {
    const item = "flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg px-3 text-[13px] outline-none";
    const groups: Array<[string, readonly string[]]> = [
      ["bdGroupBefore", ["confirm_booking", "share_summary", "emergency_contact"]],
      ["bdGroupPack", ["pack_food", "pack_meds", "pack_comfort", "pack_travel"]],
      ["bdGroupCare", ["flea_tick"]],
    ];
    const ticked = checked.length;
    return (
      <article className="overflow-hidden rounded-[20px] border border-[#edf3f1] bg-surface shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border-border">
        <PhoneStayHead
          stay={stay}
          pet={pet}
          locale={locale}
          onOpenPlace={onOpenPlace}
          chip={
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", stay.phase === "current" ? "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg" : "bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>
              <Clock className="h-3.5 w-3.5" />{stay.phase === "current" ? when : `${tr("phUpcoming")} · ${when}`}
            </span>
          }
          menu={
            // Owner (Dec 3): the stay's actions live in one ⋮ menu instead of a View details row.
            <DropdownMenu.Root modal={false}>
              <DropdownMenu.Trigger aria-label={tr("moreActions")} className="flex h-8 w-8 items-center justify-center rounded-full text-[#3a5468] outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-accent-subtle">
                <MoreVertical className="h-5 w-5" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[200px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
                  <DropdownMenu.Item onSelect={() => setOpen(true)} className={cn(item, "text-accent data-[highlighted]:bg-surface-secondary")}>
                    <ClipboardCheck className="h-4 w-4 text-primary" /><span className="flex-1">{tr("bdTripChecklist")}</span><span className="text-[11.5px] tabular-nums text-accent-subtle">{ticked}/{CHECKLIST_ITEMS.length}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item onSelect={() => navigate(`/pets/stays/summary/${stay.id}`)} className={cn(item, "text-accent data-[highlighted]:bg-surface-secondary")}><FileText className="h-4 w-4 text-primary" />{tr("bdHealthSummary")}</DropdownMenu.Item>
                  <DropdownMenu.Item onSelect={() => navigate(`/pets?tab=shop&category=travel&species=${stay.petSpecies}`)} className={cn(item, "text-accent data-[highlighted]:bg-surface-secondary")}><ShoppingBag className="h-4 w-4 text-primary" />{tr("bdShopTrip")}</DropdownMenu.Item>
                  <DropdownMenu.Item onSelect={onEdit} className={cn(item, "text-accent data-[highlighted]:bg-surface-secondary")}><Pencil className="h-4 w-4 text-primary" />{tr("bdEditStay")}</DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-border" />
                  <DropdownMenu.Item onSelect={onDelete} className={cn(item, "text-danger-fg data-[highlighted]:bg-danger-light")}><Trash2 className="h-4 w-4" />{tr("bdRemoveStay")}</DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          }
        />
        {/* Trip checklist: progress, the place's vaccine check, then the items grouped Before you go / Pack / Health,
            each a round tick with a Shop link where the shop sells it (never medicines or flea treatment). */}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[88dvh] overflow-y-auto p-4 sm:p-5">
            <DialogHeader className="text-left">
              <DialogTitle className="flex items-center gap-2 text-[16px]"><ClipboardCheck className="h-5 w-5 text-[#156b55] dark:text-primary" />{tr("bdTripChecklist")}</DialogTitle>
              <DialogDescription className="text-[12.5px]">{stay.petName} · {stay.placeName} · {formatRange(stay, locale)}</DialogDescription>
            </DialogHeader>
            <div className="mt-3 rounded-2xl bg-[#eef8f3] px-3.5 py-2.5 dark:bg-surface-secondary">
              <p className="flex items-center justify-between text-[12.5px] font-semibold text-[#13304a] dark:text-accent">
                <span>{tr("msChecklistDone").replace("{n}", String(ticked)).replace("{t}", String(CHECKLIST_ITEMS.length))}</span>
                <span className="tabular-nums text-[#156b55] dark:text-primary">{Math.round((ticked / CHECKLIST_ITEMS.length) * 100)}%</span>
              </p>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white dark:bg-surface"><span className="block h-full rounded-full bg-[#156b55] transition-all dark:bg-primary" style={{ width: `${(ticked / CHECKLIST_ITEMS.length) * 100}%` }} /></span>
            </div>

            <p className="mb-1.5 mt-3.5 text-[11.5px] font-semibold uppercase tracking-wide text-[#3a5468] dark:text-accent-subtle">{tr("bdTripVaccines")}</p>
            {!place || !vaccines ? <Skeleton className="h-12 w-full rounded-xl" /> : readiness && readiness.checks.length > 0 ? (
              <div className={cn("rounded-xl px-3 py-2.5", readiness.ready ? "bg-success-light" : "bg-warning-light")}>
                <p className={cn("flex items-start gap-2 text-[12.5px] font-semibold", readiness.ready ? "text-success-fg" : "text-warning-fg")}>
                  {readiness.ready ? <CheckCircle2 className="mt-px h-4 w-4 shrink-0" /> : <TriangleAlert className="mt-px h-4 w-4 shrink-0" />}
                  {readiness.ready ? tr("bdVaccinesReady").replace("{pet}", stay.petName) : tr("bdVaccinesNotReady").replace("{pet}", stay.petName)}
                </p>
                <ul className="mt-1.5 space-y-0.5 pl-6 text-[12px]">
                  {readiness.checks.map((c) => (
                    <li key={c.vaccine} className="text-accent-muted">
                      <span className="font-medium text-accent">{tr(`bv_${c.vaccine}`)}</span>{": "}
                      {c.status === "ok" ? tr("bdVaxOk").replace("{date}", c.dueDate ?? "-") : c.status === "due" ? tr("bdVaxDue").replace("{date}", c.dueDate ?? "") : tr("bdVaxMissing")}
                    </li>
                  ))}
                </ul>
                {!readiness.ready && <button type="button" onClick={() => navigate(`/pets/profile/${stay.petId}`)} className="mt-1.5 inline-flex items-center gap-1 pl-6 text-[12px] font-semibold text-[#156b55] dark:text-primary">{tr("bdUpdateVaccines")}<ChevronRight className="h-3.5 w-3.5" /></button>}
              </div>
            ) : <p className="rounded-xl bg-surface-tertiary px-3 py-2.5 text-[12.5px] text-accent-subtle">{tr("bdNoVaccinesRequired")}</p>}

            {groups.map(([title, items]) => (
              <div key={title}>
                <p className="mb-1.5 mt-3.5 text-[11.5px] font-semibold uppercase tracking-wide text-[#3a5468] dark:text-accent-subtle">{tr(title)}</p>
                <ul className="divide-y divide-[#edf3f1] rounded-xl border border-[#e3efea] dark:divide-border dark:border-border">
                  {items.map((it) => {
                    const on = checked.includes(it);
                    return (
                      <li key={it} className="flex items-center gap-2 px-2.5">
                        <button type="button" role="checkbox" aria-checked={on} onClick={() => void toggle(it)} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 py-2 text-left">
                          {on ? <CheckCircle2 className="h-5 w-5 shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" /> : <Circle className="h-5 w-5 shrink-0 text-[#b9cfc7] dark:text-border-strong" />}
                          <span className={cn("min-w-0 text-[12.5px]/[1.35]", on ? "text-accent-faint line-through" : "text-[#13304a] dark:text-accent")}>{tr(`bdCheck_${it}`)}</span>
                        </button>
                        {CHECKLIST_SHOP[it] && !on ? (
                          <button type="button" onClick={() => navigate(`/pets?tab=shop&category=${CHECKLIST_SHOP[it]}&species=${stay.petSpecies}`)} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#e6f4ee] px-2.5 text-[11.5px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary"><ShoppingBag className="h-3.5 w-3.5" />{tr("bdShopFor")}</button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            {place ? (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href={`tel:${place.phone.replace(/\s/g, "")}`} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#cfe6dc] text-[13px] font-semibold text-[#156b55] dark:border-border dark:text-primary"><Phone className="h-4 w-4" />{tr("bdCall")}</a>
                <a href={directionsLink(place.latitude, place.longitude)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#cfe6dc] text-[13px] font-semibold text-[#156b55] dark:border-border dark:text-primary"><Navigation className="h-4 w-4" />{tr("directions")}</a>
              </div>
            ) : null}
            <button type="button" onClick={() => setOpen(false)} className="mt-2.5 flex h-10 w-full items-center justify-center rounded-full bg-[#156b55] text-[13px] font-semibold text-white dark:bg-primary dark:text-primary-fg">{tr("psDone")}</button>
          </DialogContent>
        </Dialog>
      </article>
    );
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
      <div className="flex flex-wrap items-start gap-4 p-5">
        <PetAvatar name={stay.petName} species={stay.petSpecies} photoUrl={pet?.photoUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={stay.phase === "current" ? "success" : "info"}>{when}</Badge>
            <span className="text-sm text-accent-subtle">{stay.nights} {tr(stay.nights === 1 ? "bdNight" : "bdNights")}</span>
          </div>
          <button type="button" onClick={onOpenPlace} className="mt-1.5 block max-w-full truncate text-left text-base font-semibold text-accent hover:underline">
            {stay.placeName}
          </button>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-accent-subtle"><CalendarDays className="h-3.5 w-3.5" />{stay.petName} · {formatRange(stay, locale)}</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Button size="sm" className="flex-1 sm:flex-none" onClick={() => navigate(`/pets/stays/summary/${stay.id}`)}><FileText />{tr("bdHealthSummary")}</Button>
          <Button size="sm" variant="ghost" aria-label={tr("bdEditStay")} onClick={onEdit}><Pencil /></Button>
          <Button size="sm" variant="dangerGhost" aria-label={tr("bdRemoveStay")} onClick={onDelete}><Trash2 /></Button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 border-t border-border bg-surface-secondary px-5 py-3 text-left text-sm font-medium text-accent hover:bg-surface-tertiary"
      >
        <ClipboardCheck className="h-4 w-4 text-primary" />
        <span className="flex-1">{tr("bdTripChecklist")}</span>
        {open && readiness !== null && <span className="text-xs font-semibold tabular-nums text-accent-subtle">{done}/{total}</span>}
        <ChevronRight className={cn("h-4 w-4 text-accent-faint transition-transform", open && "rotate-90")} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-border px-5 py-4">
          {checklistBody}
        </div>
      )}
    </article>
  );
}

