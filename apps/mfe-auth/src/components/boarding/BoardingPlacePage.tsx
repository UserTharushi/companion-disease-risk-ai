import { useEffect, useMemo, useState } from "react";
import { OpenStatusPill, OpeningHoursTable } from "../OpeningHours";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, BadgeCheck, CalendarDays, CalendarPlus, Camera, Cat, CheckCircle2, ChevronRight, Clock, Dog, Flag, HouseHeart,
  Luggage, Mail, MapPin, MessageCircle, Navigation, PawPrint, Pencil, Phone, Sparkles, Star, Syringe, ThumbsDown, ThumbsUp,
  TriangleAlert, Wallet, type LucideIcon,
} from "lucide-react";
import { SortMenu } from "../ui/sort-menu";
import { todayHours } from "../../lib/opening-hours";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { EmptyState, Panel, Skeleton } from "../ui/page";
import { ClinicMap } from "../ClinicMap";
import { PetAvatar } from "../PetAvatar";
import {
  ContactButtons, FEATURE_ICONS, PhotoViewer, PlaceCover, RatingInline, Stars, TrustBadges, useTr,
} from "./BoardingUI";
import { ChoicePill, ReportDialog, ReviewDialog, StayDialog, type PetOption } from "./StayDialogs";
import {
  directionsLink, formatPrice, getPlace, listMyStays, todayLocal, whatsappLink,
  type BoardingPlaceDetail, type BoardingReview, type PetStay, type ReviewRatings,
} from "../../lib/boarding-api";
import { checkReadiness, requirementsFor } from "../../lib/vaccine-readiness";
import { loadPetVaccinations } from "./pet-vaccinations";
import type { VaccinationRecord } from "../../lib/vaccination-api";

type SortKey = "newest" | "highest" | "lowest";

/** Grid placement so 2–5 photos always fill the gallery without gaps. */
function galleryCell(count: number, index: number): string {
  if (index === 0) return "col-span-2 row-span-2";
  if (count === 2) return "col-span-2 row-span-2";
  if (count === 3) return "col-span-2";
  if (count === 4 && index === 1) return "col-span-2";
  return "";
}
const CATEGORIES: Array<keyof ReviewRatings> = ["care", "cleanliness", "communication", "value"];

export function BoardingPlacePage({
  placeId, pets, ownerName, onBack,
}: {
  placeId: string;
  pets: PetOption[];
  ownerName: string;
  onBack: () => void;
}) {
  const { tr, language } = useTr();
  const navigate = useNavigate();
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [place, setPlace] = useState<BoardingPlaceDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [stays, setStays] = useState<PetStay[]>([]);
  const [viewer, setViewer] = useState<number | null>(null);
  // The viewer shows the place's gallery, or a review's photos when one is tapped.
  const [viewerPhotos, setViewerPhotos] = useState<string[] | null>(null);
  const [logging, setLogging] = useState(false);
  const [reviewing, setReviewing] = useState<{ stay: PetStay; review?: BoardingReview } | null>(null);
  const [reporting, setReporting] = useState<BoardingReview | null>(null);
  const [sort, setSort] = useState<SortKey>("newest");

  const reload = () => {
    getPlace(placeId).then(setPlace).catch(() => setMissing(true));
    listMyStays().then((all) => setStays(all.filter((s) => s.placeId === placeId))).catch(() => undefined);
  };
  useEffect(reload, [placeId]);

  const reviews = useMemo(() => {
    const list = [...(place?.reviews ?? [])];
    if (sort === "highest") list.sort((a, b) => b.overall - a.overall);
    if (sort === "lowest") list.sort((a, b) => a.overall - b.overall);
    return list;
  }, [place?.reviews, sort]);

  if (missing) {
    return (
      <Panel>
        <EmptyState icon={TriangleAlert} title={tr("bdPlaceGone")} description={tr("bdPlaceGoneDesc")} action={<Button variant="secondary" onClick={onBack}>{tr("back")}</Button>} />
      </Panel>
    );
  }
  if (!place) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="aspect-[21/9] w-full rounded-2xl" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  const photos = place.photos ?? [];
  const price = formatPrice(place, tr("bdPerNight"));
  const reviewable = stays.find((s) => s.canReview);
  const myReview = place.reviews.find((r) => r.mine);
  const myReviewStay = myReview ? stays.find((s) => s.id === myReview.stayId) : undefined;
  const today = todayHours(place.openingHours, locale, tr("closedNow"));
  const both = place.species.includes("dog") && place.species.includes("cat");
  const SpeciesIcon = both ? PawPrint : place.species.includes("cat") ? Cat : Dog;
  const speciesLabel = both ? tr("bdDogCatFriendly") : place.species.includes("cat") ? tr("bdCatFriendly") : tr("bdDogFriendly");
  const message = `${tr("bdWhatsappHello")} ${place.name}`;
  const myStays = stays.filter((s) => s.phase !== "completed");

  return (
    <div className="animate-in">
      <button type="button" onClick={onBack} className="mb-4 -my-1.5 inline-flex min-h-[40px] items-center gap-1.5 py-2 pr-3 text-[13px] font-medium text-accent-subtle hover:text-accent">
        <ArrowLeft className="h-4 w-4" />{tr("bdBackToBoarding")}
      </button>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ═══ Main column ═══ */}
        <div className="min-w-0 space-y-5">
          {/* Header card: gallery + name, facts and actions */}
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <div className="relative">
              {photos.length <= 1 ? (
                <button type="button" onClick={() => photos.length && setViewer(0)} className="block aspect-[16/9] w-full sm:aspect-[21/8]">
                  <PlaceCover src={photos[0]} alt={place.name} />
                </button>
              ) : (
                <>
                  <div className="hidden h-[280px] grid-cols-4 grid-rows-2 gap-1.5 sm:grid">
                    {photos.slice(0, 5).map((photo, i) => (
                      <button key={i} type="button" onClick={() => setViewer(i)} className={cn("overflow-hidden", galleryCell(photos.length, i))}>
                        <img src={photo} alt="" className="h-full w-full object-cover transition-transform hover:scale-[1.03]" />
                      </button>
                    ))}
                  </div>
                  <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto sm:hidden">
                    {photos.map((photo, i) => (
                      <button key={i} type="button" onClick={() => setViewer(i)} className="aspect-[4/3] w-[85%] shrink-0 snap-center overflow-hidden">
                        <img src={photo} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </>
              )}
              {place.status === "approved" && (
                <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#17734f]/90 px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
                  <BadgeCheck className="h-3.5 w-3.5" />{tr("bdVerified")}
                </span>
              )}
              {photos.length > 1 && (
                <span className="pointer-events-none absolute bottom-3 right-3 hidden items-center gap-1 rounded-full bg-slate-900/60 px-2.5 py-1 text-xs font-medium text-white sm:inline-flex">
                  <Camera className="h-3.5 w-3.5" />{photos.length} {tr("bdPhotos").toLowerCase()}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[22px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[24px]/[1.2]">{place.name}</h2>
                  {place.isVetClinic && <TrustBadges place={{ isVetClinic: true, status: "pending" }} />}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-accent-subtle">
                  <RatingInline rating={place.rating} />
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-accent-faint" />{place.address}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff4ec] px-3 py-1 text-xs font-semibold text-[#17734f] dark:bg-success/15 dark:text-success-fg"><SpeciesIcon className="h-3.5 w-3.5" />{speciesLabel}</span>
                  <OpenStatusPill hours={place.openingHours} />
                </div>
                {place.isVetClinic && place.clinicName && <p className="mt-2 text-[13px] text-info-fg">{tr("bdRunByClinic").replace("{clinic}", place.clinicName)}</p>}
              </div>
              <div className="shrink-0 lg:text-right">
                <p className="text-[18px] font-bold text-[#0e3b43] dark:text-accent">{price ?? tr("bdAskForPrice")}</p>
                <div className="mt-3 flex flex-wrap gap-2 lg:justify-end">
                  <Button asChild variant="outline" className="h-9 rounded-full border-border-strong px-4 text-[#0e3b43] hover:bg-surface-secondary dark:text-accent">
                    <a href={directionsLink(place.latitude, place.longitude)} target="_blank" rel="noreferrer"><Navigation />{tr("directions")}</a>
                  </Button>
                  <Button asChild className="h-9 rounded-full px-4">
                    {place.whatsapp ? (
                      <a href={whatsappLink(place.whatsapp, message)} target="_blank" rel="noreferrer"><MessageCircle />{tr("bdBookWhatsapp")}</a>
                    ) : (
                      <a href={`tel:${place.phone.replace(/\s/g, "")}`}><Phone />{tr("bdCallToBook")}</a>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </section>

          {reviewable && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/20 bg-primary/[0.06] p-4">
              <PetAvatar name={reviewable.petName} species={reviewable.petSpecies} photoUrl={pets.find((p) => p.id === reviewable.petId)?.photoUrl} />
              <p className="min-w-0 flex-1 text-[13px] text-accent"><span className="font-semibold">{tr("bdHowWasStay").replace("{pet}", reviewable.petName)}</span> {tr("bdHelpOthers")}</p>
              <Button size="sm" onClick={() => setReviewing({ stay: reviewable })}><Star />{tr("bdWriteReview")}</Button>
            </div>
          )}

          {/* At a glance */}
          <section className={CARD}>
            <h3 className={HEADING}><Sparkles className="h-5 w-5 text-primary" />{tr("bdAtAGlance")}</h3>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <GlanceTile tone="mint" icon={Wallet} label={tr("bdPrice")} value={price ?? tr("bdAskForPrice")} />
              <GlanceTile tone="blue" icon={SpeciesIcon} label={tr("bdTakes")} value={place.species.map((s) => tr(s === "dog" ? "bdDogs" : "bdCats")).join(" · ")} />
              <GlanceTile tone="amber" icon={Clock} label={tr("bdTodayLabel")} value={today ?? tr("noneYet")} />
              <GlanceTile tone="violet" icon={Star} label={tr("bdReviews")} value={place.rating.count && place.rating.overall !== null ? `${place.rating.overall.toFixed(1)} · ${place.rating.count}` : tr("noneYet")} />
            </div>
          </section>

          {place.description && (
            <section className={CARD}>
              <h3 className={HEADING}><HouseHeart className="h-5 w-5 text-primary" />{tr("bdAbout")}</h3>
              <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-accent-muted">{place.description}</p>
            </section>
          )}

          {place.features.length > 0 && (
            <section className={CARD}>
              <h3 className={HEADING}><CheckCircle2 className="h-5 w-5 text-primary" />{tr("bdWhatsIncluded")}</h3>
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {place.features.map((f) => {
                  const Icon = FEATURE_ICONS[f];
                  return (
                    <li key={f} className="flex items-center gap-3 rounded-xl bg-surface-secondary px-3 py-2.5 text-[13px] font-medium text-[#0e4c5f] dark:text-accent">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-primary shadow-xs"><Icon className="h-4 w-4" /></span>
                      {tr(`bf_${f}`)}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <ReviewsPanel
            place={place}
            reviews={reviews}
            sort={sort}
            onSort={setSort}
            locale={locale}
            onPhoto={(review, i) => { setViewerPhotos(review.photos); setViewer(i); }}
            onReport={setReporting}
            onEdit={(review) => myReviewStay && setReviewing({ stay: myReviewStay, review })}
          />
        </div>

        {/* ═══ Right column ═══ */}
        <aside className="space-y-5">
          <section className="rounded-2xl border border-border bg-surface-secondary p-4">
            <h3 className="flex items-center gap-2.5 px-1 text-[16px] font-bold text-[#0e3b43] dark:text-accent"><Luggage className="h-5 w-5 text-primary" />{tr("bdPlanStayHere")}</h3>
            <p className="mt-1 px-1 text-xs text-accent-subtle">{tr("bdPlanStayHereDesc")}</p>
            <Button onClick={() => setLogging(true)} className="mt-3 h-10 w-full rounded-full"><CalendarPlus />{tr("bdLogStay")}</Button>
            <div className="mt-2 [&>div]:w-full [&_a]:flex-1 [&_a]:rounded-full"><ContactButtons place={place} size="md" message={message} /></div>
            {myStays.length > 0 && (
              <p className="mt-3 flex items-center gap-1.5 px-1 text-xs text-accent-subtle"><CalendarDays className="h-3.5 w-3.5" />{tr("bdYouHaveStays").replace("{n}", String(myStays.length))}</p>
            )}
          </section>

          <section className={CARD}><OpeningHoursTable hours={place.openingHours} title={tr("dropOffHours")} /></section>

          <VaccineCheckPanel place={place} pets={pets} onUpdate={(petId) => navigate(`/pets/profile/${petId}`)} />

          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <h3 className={cn(HEADING, "px-5 pb-3 pt-5")}><MapPin className="h-5 w-5 text-primary" />{tr("bdLocation")}</h3>
            <ClinicMap userLocation={null} clinics={[{ id: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude }]} />
            <div className="space-y-1.5 px-5 py-3 text-[13px] text-accent-subtle">
              <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-faint" />{place.address}</p>
              <a href={`tel:${place.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 hover:text-primary"><Phone className="h-3.5 w-3.5 text-accent-faint" />{place.phone}</a>
              {place.email && <a href={`mailto:${place.email}`} className="flex items-center gap-2 truncate hover:text-primary"><Mail className="h-3.5 w-3.5 shrink-0 text-accent-faint" />{place.email}</a>}
            </div>
          </section>
        </aside>
      </div>

      <PhotoViewer key={`${viewer}-${viewerPhotos ? "review" : "place"}`} photos={viewerPhotos ?? photos} index={viewer} onClose={() => { setViewer(null); setViewerPhotos(null); }} />
      <StayDialog open={logging} onOpenChange={setLogging} place={place} pets={pets} onSaved={() => reload()} />
      {reviewing && (
        <ReviewDialog open onOpenChange={(o) => !o && setReviewing(null)} stay={reviewing.stay} review={reviewing.review} authorName={ownerName} onSaved={() => reload()} />
      )}
      <ReportDialog review={reporting} onClose={() => setReporting(null)} onReported={() => reload()} />
    </div>
  );
}

const CARD = "rounded-2xl border border-border bg-surface p-5 shadow-xs";
const HEADING = "flex items-center gap-2.5 text-[16px] font-bold text-[#0e3b43] dark:text-accent";

const GLANCE = {
  mint: { box: "bg-[#eef8f4] dark:bg-success/10", icon: "bg-[#d5efe4] text-[#17734f] dark:bg-success/20 dark:text-success-fg" },
  blue: { box: "bg-[#eef5fc] dark:bg-info/10", icon: "bg-[#d6e8fa] text-[#1d4f7a] dark:bg-info/20 dark:text-info-fg" },
  amber: { box: "bg-[#fff6e8] dark:bg-warning/10", icon: "bg-[#fde9c8] text-[#c2700c] dark:bg-warning/20 dark:text-warning-fg" },
  violet: { box: "bg-[#f3f0ff] dark:bg-primary/10", icon: "bg-[#e1dcfe] text-[#4c3fa8] dark:bg-primary/20 dark:text-primary" },
} as const;

/** A tinted fact tile, as in the pet profile's "Health overview". */
function GlanceTile({ tone, icon: Icon, label, value }: { tone: keyof typeof GLANCE; icon: LucideIcon; label: string; value: string }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl p-3", GLANCE[tone].box)}>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", GLANCE[tone].icon)}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0">
        <span className="block text-xs text-accent-subtle">{label}</span>
        <span className="block text-[13px] font-semibold leading-snug text-[#0e3b43] dark:text-accent">{value}</span>
      </span>
    </div>
  );
}

// ── Vaccine readiness ────────────────────────────────────────────────────

function VaccineCheckPanel({ place, pets, onUpdate }: { place: BoardingPlaceDetail; pets: PetOption[]; onUpdate: (petId: string) => void }) {
  const { tr } = useTr();
  const eligible = pets.filter((p) => place.species.includes(p.species));
  const [petId, setPetId] = useState(eligible[0]?.id ?? "");
  const [records, setRecords] = useState<VaccinationRecord[] | null>(null);
  const pet = eligible.find((p) => p.id === petId);

  useEffect(() => {
    if (!pet) return;
    setRecords(null);
    loadPetVaccinations(pet).then(setRecords).catch(() => setRecords([]));
  }, [pet]);

  if (!place.vaccinesRequired.length) {
    return (
      <section className={CARD}>
        <h3 className={HEADING}><Syringe className="h-5 w-5 text-primary" />{tr("bdVaccinesRequired")}</h3>
        <p className="mt-2 text-[13px] text-accent-subtle">{tr("bdNoVaccinesListed")}</p>
      </section>
    );
  }

  const readiness = pet && records ? checkReadiness(place.vaccinesRequired, pet.species, records, todayLocal()) : null;
  const applicable = pet ? requirementsFor(place.vaccinesRequired, pet.species) : place.vaccinesRequired;

  return (
    <section className={CARD}>
      <h3 className={HEADING}><Syringe className="h-5 w-5 text-primary" />{tr("bdVaccinesRequired")}</h3>
      <p className="mb-3 mt-1 text-xs text-accent-subtle">{tr("bdVaccinesRequiredDesc")}</p>
      {eligible.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {eligible.map((p) => (
            <ChoicePill key={p.id} selected={p.id === petId} onClick={() => setPetId(p.id)}>
              <PetAvatar name={p.name} species={p.species} photoUrl={p.photoUrl} size="sm" className="h-6 w-6 rounded-md" />{p.name}
            </ChoicePill>
          ))}
        </div>
      )}
      {!pet ? (
        <ul className="space-y-1.5 text-sm text-accent">{place.vaccinesRequired.map((v) => <li key={v}>• {tr(`bv_${v}`)}</li>)}</ul>
      ) : !readiness ? (
        <Skeleton className="h-20 w-full" />
      ) : applicable.length === 0 ? (
        <p className="text-sm text-accent-subtle">{tr("bdNoneApplyToPet").replace("{pet}", pet.name)}</p>
      ) : (
        <>
          <p className={cn("mb-2 flex items-center gap-2 text-sm font-semibold", readiness.ready ? "text-success-fg" : "text-warning-fg")}>
            {readiness.ready ? <CheckCircle2 className="h-4 w-4" /> : <TriangleAlert className="h-4 w-4" />}
            {readiness.ready ? tr("bdPetReady").replace("{pet}", pet.name) : tr("bdPetNotReady").replace("{pet}", pet.name)}
          </p>
          <ul className="space-y-2">
            {readiness.checks.map((c) => (
              <li key={c.vaccine} className="flex items-start gap-2.5 text-sm">
                <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", c.status === "ok" ? "bg-success" : c.status === "due" ? "bg-warning" : "bg-danger")} />
                <span>
                  <span className="font-medium text-accent">{tr(`bv_${c.vaccine}`)}</span>
                  <span className="block text-xs text-accent-subtle">
                    {c.status === "ok" ? tr("bdVaxOk").replace("{date}", c.dueDate ?? "-") : c.status === "due" ? tr("bdVaxExpired").replace("{date}", c.dueDate ?? "") : tr("bdVaxMissing")}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {!readiness.ready && <Button size="sm" variant="tertiary" className="mt-3 -ml-2" onClick={() => onUpdate(pet.id)}>{tr("bdUpdateVaccines")}<ChevronRight /></Button>}
        </>
      )}
    </section>
  );
}

// ── Reviews ──────────────────────────────────────────────────────────────

function ReviewsPanel({
  place, reviews, sort, onSort, locale, onPhoto, onReport, onEdit,
}: {
  place: BoardingPlaceDetail;
  reviews: BoardingReview[];
  sort: SortKey;
  onSort: (s: SortKey) => void;
  locale: string;
  onPhoto: (review: BoardingReview, index: number) => void;
  onReport: (review: BoardingReview) => void;
  onEdit: (review: BoardingReview) => void;
}) {
  const { tr } = useTr();
  const r = place.rating;

  return (
    <section className={CARD}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className={HEADING}><Star className="h-5 w-5 text-primary" />{tr("bdReviews")}{r.count ? <span className="font-normal text-accent-subtle">({r.count})</span> : null}</h3>
        {r.count > 1 && (
          <SortMenu<SortKey>
            label={tr("sortBy")}
            value={sort}
            onChange={onSort}
            options={[
              { key: "newest", icon: CalendarDays, label: tr("bdSortNewest") },
              { key: "highest", icon: ThumbsUp, label: tr("bdSortHighest") },
              { key: "lowest", icon: ThumbsDown, label: tr("bdSortLowest") },
            ]}
          />
        )}
      </div>
      {!r.count || r.overall === null ? (
        <EmptyState icon={Star} title={tr("bdNoReviews")} description={tr("bdNoReviewsDesc")} className="py-6" />
      ) : (
        <>
          {/* Summary */}
          <div className="grid gap-5 border-b border-border pb-5 sm:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-center justify-center rounded-xl bg-surface-secondary px-6 py-4 text-center">
              <span className="text-4xl font-bold tracking-tight text-accent">{r.overall.toFixed(1)}</span>
              <Stars value={r.overall} className="mt-1" />
              <span className="mt-1 text-xs text-accent-subtle">{r.count} {tr(r.count === 1 ? "bdReview" : "bdReviewsLower")}</span>
              {r.wouldReturnPct !== null && <span className="mt-2 text-xs font-semibold text-success-fg">{r.wouldReturnPct}% {tr("bdWouldReturnShort")}</span>}
            </div>
            <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                {[5, 4, 3, 2, 1].map((stars) => {
                  const n = r.distribution[stars - 1] ?? 0;
                  return (
                    <div key={stars} className="flex items-center gap-2 text-xs">
                      <span className="w-3 text-accent-subtle tabular-nums">{stars}</span>
                      <Star className="h-3 w-3 fill-star text-star" />
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-tertiary"><span className="block h-full rounded-full bg-star" style={{ width: `${(n / r.count) * 100}%` }} /></span>
                      <span className="w-5 text-right text-accent-faint tabular-nums">{n}</span>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2">
                {CATEGORIES.map((c) => (
                  <div key={c} className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-accent-subtle">{tr(`bdCat_${c}`)}</span>
                    <span className="flex items-center gap-1.5 font-semibold text-accent tabular-nums"><Star className="h-3.5 w-3.5 fill-star text-star" />{r[c]?.toFixed(1)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* List */}
          <ul className="divide-y divide-border">
            {reviews.map((review) => (
              <li key={review.id} className="py-5 last:pb-0">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{review.authorName[0]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-accent">{review.authorName}</span>
                      {review.mine && <Badge variant="info">{tr("bdYourReview")}</Badge>}
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-success-fg"><BadgeCheck className="h-3.5 w-3.5" />{tr("bdVerifiedStay")}</span>
                    </div>
                    <p className="text-xs text-accent-subtle">
                      {review.petName} · {review.nights} {tr(review.nights === 1 ? "bdNight" : "bdNights")} · {new Date(`${review.stayedAt}T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" })}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars value={review.overall} />
                  <span className={cn("inline-flex items-center gap-1 text-xs font-medium", review.wouldReturn ? "text-success-fg" : "text-accent-subtle")}>
                    {review.wouldReturn ? <ThumbsUp className="h-3.5 w-3.5" /> : <ThumbsDown className="h-3.5 w-3.5" />}
                    {review.wouldReturn ? tr("bdWouldReturn") : tr("bdWouldNotReturn")}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-accent-muted">{review.text}</p>
                {review.photos.length > 0 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto">
                    {review.photos.map((photo, i) => (
                      <button key={i} type="button" onClick={() => onPhoto(review, i)} className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border">
                        <img src={photo} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex items-center gap-3 text-xs text-accent-faint">
                  <span>{new Date(review.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}{review.edited ? ` · ${tr("bdEdited")}` : ""}</span>
                  {review.mine ? (
                    <button type="button" onClick={() => onEdit(review)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Pencil className="h-3 w-3" />{tr("bdEditReview")}</button>
                  ) : review.reportedByMe ? (
                    <span>{tr("bdReportedByYou")}</span>
                  ) : (
                    <button type="button" onClick={() => onReport(review)} className="inline-flex items-center gap-1 hover:text-danger-fg"><Flag className="h-3 w-3" />{tr("bdReport")}</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
