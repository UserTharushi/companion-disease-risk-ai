import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight, BadgeCheck, CalendarDays, Cat, CheckCircle2, ChevronRight, ClipboardCheck, Dog, FileText, Heart, HeartPulse, HouseHeart, Loader2, LocateFixed, Luggage, MapPin, Navigation, PawPrint, Pencil, Phone, Plus, Search, ShieldCheck, Sparkles, Star, Trash2, TriangleAlert, Wallet,
} from "lucide-react";
import { ShoppingBag } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Panel, SegmentedTabs, Skeleton } from "../ui/page";
import { PetAvatar } from "../PetAvatar";
import { ClinicMap } from "../ClinicMap";
import { PlaceRow, useTr } from "./BoardingUI";
import { SortMenu } from "../ui/sort-menu";
import { SelectField } from "../ui/select-field";
import { DateField } from "../ui/date-field";
import greetingPets from "../../assets/images/greeting-pets.png";
import { ReviewDialog, StayDialog, loadTripDates, saveTripDates, type PetOption } from "./StayDialogs";
import {
  daysUntil, deleteStay, directionsLink, geocodeTown, getPlace, listMyStays, searchExternal, searchPlaces, updateStay,
  type BoardingFeature, type BoardingPlace, type BoardingPlaceDetail, type BoardingReview, type ExternalBoardingPlace, type PetStay,
} from "../../lib/boarding-api";
import { checkReadiness } from "../../lib/vaccine-readiness";
import { loadPetVaccinations } from "./pet-vaccinations";

type View = "find" | "mine";
type Position = { latitude: number; longitude: number; label: string };

const LOCATION_KEY = "companion_ai_boarding_location";
const QUICK_FEATURES: BoardingFeature[] = ["staff_24h", "vet_on_call", "ac_rooms"];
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
  pets, ownerName, onOpenPlace, onAddPet,
}: {
  pets: PetOption[];
  ownerName: string;
  onOpenPlace: (placeId: string) => void;
  onAddPet: () => void;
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

  return (
    <div className="animate-in">
      {/* Banner, as in the Pet Boarding design */}
      <section className="relative isolate mb-5 overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-[#f2faf7] via-[#e9f6f1] to-[#dcefe7] px-5 py-6 shadow-xs lg:min-h-[176px] dark:from-surface dark:via-surface dark:to-surface-secondary sm:px-7">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[52%] lg:block">
          <span className="absolute bottom-0 right-[-6%] h-[160%] w-[70%] rounded-full bg-[#cfe8dd]/70 dark:bg-primary/10" />
          <Heart className="absolute left-[18%] top-[42%] h-8 w-8 text-primary/30" strokeWidth={1.5} />
          <PawPrint className="absolute right-6 top-5 h-7 w-7 rotate-12 fill-current text-primary/15" />
          <PawPrint className="absolute bottom-5 right-10 h-6 w-6 -rotate-12 fill-current text-primary/15" />
        </div>
        <div className="flex items-center gap-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3aa892] to-[#117365] text-white shadow-md sm:h-20 sm:w-20">
            <HouseHeart className="h-9 w-9 sm:h-10 sm:w-10" />
          </span>
          <div className="min-w-0 lg:max-w-[46%]">
            <h2 className="text-[22px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[22px]/[1.2]">{tr("navStays")}</h2>
            <p className="mt-1 max-w-sm text-[14px] text-accent-subtle">{tr("bdSubtitle")}</p>
            <SegmentedTabs<View>
              value={view}
              onChange={setView}
              className="mt-3"
              options={[
                { value: "find", label: tr("bdFind") },
                { value: "mine", label: tr("bdMyStays"), count: upcoming.length + toReview || undefined },
              ]}
            />
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-4 -z-10 hidden items-end gap-2 xl:flex">
            <img src={greetingPets} alt="" className="h-32 w-auto object-contain [mask-image:linear-gradient(to_right,transparent,#000_14%,#000_86%,transparent)] dark:opacity-80 2xl:h-40" />
            <p className="mb-10 hidden w-48 shrink-0 whitespace-pre-line font-brand text-xl font-medium italic leading-snug text-[#0e4c5f] -rotate-6 dark:text-accent 2xl:block">
              {tr("bdHeroNote")} <Heart className="inline h-5 w-5 align-[-2px] text-primary" />
            </p>
          </div>
        </div>
      </section>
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
  const [position, setPosition] = useState<Position | null>(loadPosition);
  const [radius, setRadius] = useState<(typeof RADII)[number]>(25);
  const [species, setSpecies] = useState<"" | "dog" | "cat">("");
  const [features, setFeatures] = useState<BoardingFeature[]>([]);
  const [sort, setSort] = useState<SortKey>("recommended");
  const [layout, setLayout] = useState<"list" | "map">("list");
  const [places, setPlaces] = useState<BoardingPlace[] | null>(null);
  const [external, setExternal] = useState<ExternalBoardingPlace[]>([]);
  const [failed, setFailed] = useState(false);

  // Search bar: where, when, which pet.
  const savedDates = loadTripDates();
  const [town, setTown] = useState(position && position.label !== tr("bdNearYou") ? position.label : "");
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
  }, [position?.latitude, position?.longitude, radius, species]);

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

  const shown = useMemo(() => {
    const list = (places ?? []).filter((p) => features.every((f) => p.features.includes(f)));
    const byRating = (a: BoardingPlace, b: BoardingPlace) => (b.rating.overall ?? 0) - (a.rating.overall ?? 0) || b.rating.count - a.rating.count;
    if (sort === "nearest" && position) return [...list].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    if (sort === "price") return [...list].sort((a, b) => (a.priceMin ?? a.priceMax ?? Infinity) - (b.priceMin ?? b.priceMax ?? Infinity));
    if (sort === "rating") return [...list].sort(byRating);
    // Recommended: reviewed places first (by rating), then the rest by distance when known.
    return [...list].sort((a, b) => (b.rating.count > 0 ? 1 : 0) - (a.rating.count > 0 ? 1 : 0) || byRating(a, b) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  }, [places, features, sort, position]);

  const toggleFeature = (f: BoardingFeature) => setFeatures((list) => (list.includes(f) ? list.filter((x) => x !== f) : [...list, f]));
  const chip = (active: boolean) => cn(
    "shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-colors",
    active ? "border-primary bg-primary text-primary-fg shadow-sm" : "border-border bg-surface text-[#0e3b43] hover:border-primary/40 dark:text-accent",
  );
  const field = "flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20";
  const fieldLabel = "block text-xs font-medium text-accent-subtle";
  const fieldInput = "w-full bg-transparent text-sm font-medium text-accent outline-none placeholder:font-normal placeholder:text-accent-faint";

  return (
    <div className="space-y-5">
      {/* Search bar */}
      <form
        onSubmit={(e) => { e.preventDefault(); void search(); }}
        className="grid gap-3 rounded-2xl border border-border bg-surface p-3 shadow-xs md:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,0.9fr)_auto]"
      >
        <div className={field}>
          <MapPin className="h-5 w-5 shrink-0 text-accent-subtle" />
          <label className="min-w-0 flex-1">
            <span className={fieldLabel}>{tr("bdYourLocation")}</span>
            <input value={town} onChange={(e) => setTown(e.target.value)} placeholder={position?.label === tr("bdNearYou") ? tr("bdNearYou") : tr("bdAnyArea")} className={fieldInput} />
          </label>
          <button type="button" onClick={useMyLocation} disabled={locating} aria-label={tr("bdUseMyLocation")} title={tr("bdUseMyLocation")} className="rounded-full p-1.5 text-accent-subtle transition-colors hover:bg-surface-secondary hover:text-primary">
            {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
          </button>
        </div>
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-surface focus-within:border-primary">
          <label className="flex items-center gap-3 px-4 py-2">
            <CalendarDays className="h-5 w-5 shrink-0 text-accent-subtle" />
            <span className="min-w-0 flex-1">
              <span className={fieldLabel}>{tr("bdCheckIn")}</span>
              <DateField bare value={checkIn} min={new Date().toISOString().slice(0, 10)} onChange={(v) => { setCheckIn(v); if (checkOut && v && checkOut <= v) setCheckOut(""); }} placeholder={tr("addDate")} aria-label={tr("bdCheckIn")} />
            </span>
          </label>
          <label className="flex items-center gap-3 border-l border-border px-4 py-2">
            <CalendarDays className="h-5 w-5 shrink-0 text-accent-subtle" />
            <span className="min-w-0 flex-1">
              <span className={fieldLabel}>{tr("bdCheckOut")}</span>
              <DateField bare value={checkOut} min={checkIn || new Date().toISOString().slice(0, 10)} onChange={setCheckOut} placeholder={tr("addDate")} aria-label={tr("bdCheckOut")} />
            </span>
          </label>
        </div>
        <div className={cn(field, "relative")}>
          <PawPrint className="h-5 w-5 shrink-0 text-accent-subtle" />
          <label className="min-w-0 flex-1">
            <span className={fieldLabel}>{tr("bdPetType")}</span>
            <SelectField
              bare
              value={species}
              onValueChange={(v) => setSpecies(v as "" | "dog" | "cat")}
              aria-label={tr("bdPetType")}
              options={[{ value: "", label: tr("bdAllPets") }, { value: "dog", label: tr("bdDogs"), icon: Dog }, { value: "cat", label: tr("bdCats"), icon: Cat }]}
            />
          </label>
          
        </div>
        <Button type="submit" disabled={searchingTown} className="h-full min-h-10 rounded-full px-8 text-[13px] md:col-span-2 xl:col-span-1">
          {searchingTown ? <Loader2 className="animate-spin" /> : <Search />}{tr("bdSearch")}
        </Button>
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
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0">
          <button type="button" aria-pressed={!species && !features.length} onClick={() => { setSpecies(""); setFeatures([]); }} className={chip(!species && !features.length)}>{tr("bdAllFacilities")}</button>
          <button type="button" aria-pressed={species === "dog"} onClick={() => setSpecies(species === "dog" ? "" : "dog")} className={chip(species === "dog")}>{tr("bdDogFriendly")}</button>
          <button type="button" aria-pressed={species === "cat"} onClick={() => setSpecies(species === "cat" ? "" : "cat")} className={chip(species === "cat")}>{tr("bdCatFriendly")}</button>
          {QUICK_FEATURES.map((f) => (
            <button key={f} type="button" aria-pressed={features.includes(f)} onClick={() => toggleFeature(f)} className={chip(features.includes(f))}>
              {f === "staff_24h" ? tr("bd247Care") : tr(`bf_${f}`)}
            </button>
          ))}
        </div>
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

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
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
                title={failed ? tr("bdLoadFailed") : features.length ? tr("bdNoMatchFilters") : tr("bdNoPlacesHere")}
                description={failed ? tr("bdLoadFailedDesc") : features.length ? tr("bdNoMatchFiltersDesc") : tr("bdNoPlacesHereDesc")}
                action={
                  features.length ? <Button variant="secondary" onClick={() => setFeatures([])}>{tr("bdClearFilters")}</Button>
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

        {/* Right column */}
        <aside className="space-y-5">
          <section className="rounded-2xl border border-border bg-surface-secondary p-5">
            <h3 className="text-[16px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdWhyChoose")}</h3>
            <ul className="mt-4 space-y-4">
              {([
                [ShieldCheck, "bdWhy1", "bdWhy1Desc"],
                [Star, "bdWhy2", "bdWhy2Desc"],
                [HeartPulse, "bdWhy3", "bdWhy3Desc"],
                [ClipboardCheck, "bdWhy4", "bdWhy4Desc"],
              ] as const).map(([Icon, title, desc]) => (
                <li key={title} className="flex gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary shadow-xs"><Icon className="h-5 w-5" /></span>
                  <span>
                    <span className="block text-sm font-semibold text-[#0e3b43] dark:text-accent">{tr(title)}</span>
                    <span className="block text-xs leading-relaxed text-accent-subtle">{tr(desc)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="relative isolate overflow-hidden rounded-2xl bg-primary/[0.09] p-5">
            <PawPrint aria-hidden="true" className="absolute -bottom-2 right-6 -z-10 h-12 w-12 -rotate-12 fill-current text-primary/10" />
            <PawPrint aria-hidden="true" className="absolute right-16 top-4 -z-10 h-6 w-6 rotate-12 fill-current text-primary/10" />
            <div className="flex gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary shadow-xs"><Luggage className="h-5 w-5" /></span>
              <div>
                <h3 className="text-[14px] font-bold text-primary">{tr("bdGoingOnTrip")}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-accent-subtle">{tr("bdGoingOnTripDesc")}</p>
              </div>
            </div>
            <Button variant="outline" onClick={onPlanTrip} className="mt-4 h-9 rounded-full border-primary/50 bg-surface px-5 text-primary hover:bg-primary/5">{tr("bdPlanTrip")}<ArrowRight /></Button>
          </section>

          <p className="flex items-start gap-2 rounded-xl bg-surface-tertiary px-4 py-3 text-xs leading-relaxed text-accent-subtle">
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
  const { tr } = useTr();
  const [editing, setEditing] = useState<PetStay | null>(null);
  const [deleting, setDeleting] = useState<PetStay | null>(null);
  const [reviewing, setReviewing] = useState<{ stay: PetStay; review?: BoardingReview } | null>(null);
  const [busy, setBusy] = useState(false);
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

  return (
    <div className="space-y-6">
      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-accent-faint">{tr("bdUpcoming")}</h3>
          {upcoming.map((stay) => (
            <UpcomingStayCard
              key={stay.id}
              stay={stay}
              pet={pets.find((p) => p.id === stay.petId)}
              locale={locale}
              onOpenPlace={() => onOpenPlace(stay.placeId)}
              onEdit={() => setEditing(stay)}
              onDelete={() => setDeleting(stay)}
            />
          ))}
        </section>
      )}

      {past.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-accent-faint">{tr("bdPastStays")}</h3>
          <Panel bodyClassName="p-0">
            <ul className="divide-y divide-border">
              {past.map((stay) => {
                const pet = pets.find((p) => p.id === stay.petId);
                return (
                  <li key={stay.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <PetAvatar name={stay.petName} species={stay.petSpecies} photoUrl={pet?.photoUrl} />
                    <button type="button" onClick={() => onOpenPlace(stay.placeId)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate font-medium text-accent hover:underline">{stay.placeName}</span>
                      <span className="block truncate text-sm text-accent-subtle">{stay.petName} · {formatRange(stay, locale)} · {stay.nights} {tr(stay.nights === 1 ? "bdNight" : "bdNights")}</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      {stay.reviewId ? (
                        <Button size="sm" variant="secondary" onClick={() => void openReview(stay)}><CheckCircle2 />{tr("bdReviewed")}</Button>
                      ) : stay.canReview ? (
                        <Button size="sm" onClick={() => void openReview(stay)}><Star />{tr("bdWriteReview")}</Button>
                      ) : null}
                      <Button size="sm" variant="dangerGhost" aria-label={tr("bdRemoveStay")} onClick={() => setDeleting(stay)}><Trash2 /></Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </section>
      )}

      <StayDialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} pets={pets} stay={editing ?? undefined} onSaved={() => onChanged()} />
      {reviewing && (
        <ReviewDialog
          open
          onOpenChange={(o) => !o && setReviewing(null)}
          stay={reviewing.stay}
          review={reviewing.review}
          authorName={ownerName}
          onSaved={() => onChanged()}
        />
      )}
      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("bdRemoveStayQ")}</DialogTitle>
            <DialogDescription>{deleting?.reviewId ? tr("bdRemoveStayReviewed") : tr("bdRemoveStayDesc")}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>{tr("cancel")}</Button>
            <Button variant="danger" disabled={busy} onClick={() => void confirmDelete()}>{busy && <Loader2 className="animate-spin" />}{tr("bdRemove")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function formatRange(stay: Pick<PetStay, "checkIn" | "checkOut">, locale: string): string {
  const fmt = (d: string, withYear: boolean) =>
    new Date(`${d}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
  return `${fmt(stay.checkIn, false)} – ${fmt(stay.checkOut, true)}`;
}

function UpcomingStayCard({
  stay, pet, locale, onOpenPlace, onEdit, onDelete,
}: {
  stay: PetStay;
  pet?: PetOption;
  locale: string;
  onOpenPlace: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { tr } = useTr();
  const navigate = useNavigate();
  const [open, setOpen] = useState(stay.phase === "upcoming" && daysUntil(stay.checkIn) <= 14);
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
                    <span className="font-medium text-accent">{tr(`bv_${c.vaccine}`)}</span>{" — "}
                    {c.status === "ok" ? tr("bdVaxOk").replace("{date}", c.dueDate ?? "—")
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
        </div>
      )}
    </article>
  );
}

