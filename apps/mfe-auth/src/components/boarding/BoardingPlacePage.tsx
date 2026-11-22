import { useEffect, useMemo, useState } from "react";
import { OpenStatusPill, OpeningHoursTable, OpeningHoursSummary } from "../OpeningHours";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, BadgeCheck, CalendarDays, CalendarPlus, Camera, Cat, CheckCircle2, ChevronRight, Clock, Dog, Flag, Home, HouseHeart, Image as ImageIcon, Tag,
  Luggage, Mail, MapPin, MessageCircle, Navigation, PawPrint, Pencil, Phone, Sparkles, Star, Syringe, ThumbsDown, ThumbsUp,
  TriangleAlert, Wallet, type LucideIcon,
} from "lucide-react";
import { SortMenu } from "../ui/sort-menu";
import { formatTime, hasOpeningHours, openStatus, summarizeHours, todayHours } from "../../lib/opening-hours";
import { useIsPhone } from "../../lib/use-phone";
import { Gallery } from "../clinic/PhoneClinicDetails";
import { SolidPaw } from "../ui/solid-paw";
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
  const isPhone = useIsPhone();
  const [tab, setTab] = useState<"overview" | "facilities" | "reviews" | "photos">("overview");
  const [allHours, setAllHours] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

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

  const dialogs = (
    <>
      <PhotoViewer key={`${viewer}-${viewerPhotos ? "review" : "place"}`} photos={viewerPhotos ?? photos} index={viewer} onClose={() => { setViewer(null); setViewerPhotos(null); }} />
      <StayDialog open={logging} onOpenChange={setLogging} place={place} pets={pets} onSaved={() => reload()} />
      {reviewing && (
        <ReviewDialog open onOpenChange={(o) => !o && setReviewing(null)} stay={reviewing.stay} review={reviewing.review} authorName={ownerName} onSaved={() => reload()} />
      )}
      <ReportDialog review={reporting} onClose={() => setReporting(null)} onReported={() => reload()} />
    </>
  );

  if (isPhone) {
    // Same layout as the clinic page on phones: gallery, the place card with
    // contact details and three actions, then Overview / Facilities / Reviews / Photos.
    // "SathSuwā Pet Clinic Listing.png": gallery, the place card (name, open pill, rating + who it takes, address | phone,
    // price, WhatsApp / Call / Directions), a white tab bar with icons, then About this place with the place's own
    // facilities and the drop-off / pick-up hours. Everything shown comes from the listing.
    const card = "rounded-[22px] border border-[#e8f0ed] bg-surface shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border-border";
    const status = openStatus(place.openingHours);
    const openLabel = status.state === "always" || status.state === "open" ? tr("openNow") : status.state === "closed" ? tr("closedNow") : null;
    const tel = place.phone ? `tel:${place.phone.replace(/\s/g, "")}` : null;
    const directions = directionsLink(place.latitude, place.longitude);
    const rated = place.rating.count > 0 && place.rating.overall !== null;
    const outline = "inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-full border border-[#a9d6c4] bg-surface px-2.5 text-[13px] font-medium text-[#1b6f5e] dark:border-border dark:text-primary";
    const solid = "inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#1b6f5e] px-3 text-[13px] font-semibold leading-tight text-white shadow-sm active:scale-[0.98] dark:bg-primary";
    const openPill = (className?: string) => openLabel && (
      <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", status.state === "closed" ? "bg-danger-light text-danger-fg" : "bg-[#e3f5ec] text-[#14532d] dark:bg-success/15 dark:text-success-fg", className)}>
        <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", status.state === "closed" ? "bg-current" : "bg-[#16a34a]")} />{openLabel}
      </span>
    );
    const hoursText = !hasOpeningHours(place.openingHours) ? tr("hoursNotAdded")
      : place.openingHours?.alwaysOpen ? tr("open24hEveryDay")
      : summarizeHours(place.openingHours!, locale, tr("closedNow")).slice(0, 2).map((line) => `${line.days} ${line.time}`).join(" · ");
    const tabs = [
      { key: "overview" as const, label: tr("phTab_overview"), icon: Home },
      { key: "facilities" as const, label: tr("bdTabFacilities"), icon: PawPrint },
      { key: "reviews" as const, label: tr("phTab_reviews"), icon: Star, count: place.rating.count || undefined },
      { key: "photos" as const, label: tr("phTab_photos"), icon: ImageIcon },
    ];
    const shownFeatures = place.features.slice(0, 4);
    return (
      <div className="animate-in -mx-4 -mt-20 space-y-3 bg-gradient-to-b from-[#f3fcf8] to-transparent bg-[length:100%_260px] bg-no-repeat px-4 pt-20 dark:from-surface">
        <Gallery
          photos={photos}
          name={place.name}
          onOpen={setViewer}
          tr={tr}
          pills
          className="h-[124px] min-[400px]:h-[132px]"
          tag={place.status === "approved" ? <><CheckCircle2 className="h-[18px] w-[18px] fill-[#22c55e] text-white" />{tr("bdVerified")}</> : null}
        />

        {/* Name, open pill, rating + who it takes, address | phone, price, actions */}
        <section className={cn(card, "p-3.5")}>
          <div className="flex items-start justify-between gap-2">
            <h1 className="min-w-0 flex-1 text-[15.5px]/[1.3] font-bold text-[#0d2a4a] dark:text-accent">{place.name}</h1>
            {language === "en" && openPill()}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {rated ? (
              <button type="button" onClick={() => setTab("reviews")} className="inline-flex items-center gap-1.5 text-[13.5px]">
                <Star className="h-[18px] w-[18px] fill-star text-star" />
                <span className="font-bold text-[#0d2a4a] dark:text-accent">{place.rating.overall!.toFixed(1)}</span>
                <span className="text-[#5a6678] dark:text-accent-subtle">({place.rating.count})</span>
              </button>
            ) : <span className="rounded-full bg-surface-secondary px-2.5 py-0.5 text-[12.5px] font-medium text-accent-subtle">{tr("bdNew")}</span>}
            {place.species.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff3ea] px-2.5 py-1 text-[12.5px] text-[#1f3d36] dark:bg-primary/15 dark:text-accent-muted">
                {both || place.species.includes("dog") ? <SolidPaw className="h-4 w-4 text-[#1b7a5c] dark:text-primary" /> : <Cat className="h-4 w-4 text-[#1b7a5c] dark:text-primary" />}
                {tr(both ? "pbBoth" : place.species.includes("cat") ? "pbCat" : "pbDog")}
              </span>
            )}
            {place.isVetClinic && <TrustBadges place={{ isVetClinic: true, status: "pending" }} />}
            {/* Sinhala/Tamil "Open now" is long: beside the name it squeezed the name into four lines */}
            {language !== "en" && openPill()}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-y-2 text-[12.5px] text-[#1f2f45] dark:text-accent">
            <p className="flex min-w-0 items-center gap-2 pr-3"><MapPin className="h-[18px] w-[18px] shrink-0 text-[#1f2f45] dark:text-accent-muted" /><span className="leading-snug">{place.address}</span></p>
            {place.phone ? <a href={tel ?? undefined} className="flex min-w-0 items-center gap-2 border-l border-[#d5dde8] pl-3 dark:border-border"><Phone className="h-4 w-4 shrink-0 text-[#1f2f45] dark:text-accent-muted" /><span className="truncate">{place.phone}</span></a> : null}
          </div>
          <p className="mt-2 flex items-center gap-2 text-[12.5px] text-[#1f2f45] dark:text-accent"><Tag className="h-[18px] w-[18px] shrink-0 text-[#1f2f45] dark:text-accent-muted" /><span>{price ?? tr("bdAskForPrice")}</span></p>
          {place.email ? <a href={`mailto:${place.email}`} className="mt-2 flex min-w-0 items-center gap-2 text-[12.5px] text-[#1f2f45] dark:text-accent"><Mail className="h-[18px] w-[18px] shrink-0 text-[#1f2f45] dark:text-accent-muted" /><span className="truncate">{place.email}</span></a> : null}
          {place.isVetClinic && place.clinicName && <p className="mt-1.5 text-xs text-info-fg">{tr("bdRunByClinic").replace("{clinic}", place.clinicName)}</p>}

          {/* Sinhala and Tamil labels are longer: the main action takes its own row there. */}
          <div className={cn("mt-3 gap-1.5", language === "en" ? "flex [&>*]:flex-auto" : "grid grid-cols-2 [&>*:first-child]:col-span-2")}>
            {place.whatsapp ? (
              <a href={whatsappLink(place.whatsapp, message)} target="_blank" rel="noreferrer" className={solid}><WhatsAppGlyph className="h-[18px] w-[18px] shrink-0" /><span className="whitespace-nowrap">WhatsApp</span></a>
            ) : (
              <button type="button" onClick={() => setLogging(true)} className={solid}><CalendarPlus className="h-4 w-4 shrink-0" /><span className="min-w-0 text-center">{tr("bdLogStay")}</span></button>
            )}
            {tel ? <a href={tel} className={outline}><Phone className="h-4 w-4 shrink-0" /><span className="whitespace-nowrap">{tr("bdCall")}</span></a> : <span />}
            <a href={directions} target="_blank" rel="noreferrer" className={outline}><Navigation className="h-4 w-4 shrink-0" /><span className="whitespace-nowrap">{tr("directions")}</span></a>
          </div>
        </section>

        {reviewable && (
          <section className={cn(card, "flex items-center gap-3 bg-[#f4faf8] p-3 dark:bg-surface")}>
            <PetAvatar name={reviewable.petName} species={reviewable.petSpecies} photoUrl={pets.find((p) => p.id === reviewable.petId)?.photoUrl} size="md" className="h-10 w-10 rounded-full" />
            <p className="min-w-0 flex-1 text-[13px] font-semibold leading-snug text-accent">{tr("bdHowWasStay").replace("{pet}", reviewable.petName)}</p>
            <Button size="sm" onClick={() => setReviewing({ stay: reviewable })} className="shrink-0 rounded-full"><Star />{tr("bdWriteReview")}</Button>
          </section>
        )}

        {/* One tab bar: the active tab is a white pill with green text and a green underline (design). */}
        <div role="tablist" className={cn("flex items-stretch rounded-[20px] border border-[#e3efea] bg-[#eef5f2] p-1 dark:border-border dark:bg-surface", language !== "en" && "overflow-x-auto [scrollbar-width:none]")}>
          {tabs.map((t, i) => {
            const on = tab === t.key;
            const Icon = t.icon;
            const prevOn = i > 0 && tabs[i - 1].key === tab;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(t.key)}
                className={cn(
                  "relative flex h-10 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-[16px] text-[13px] transition-colors",
                  language === "en" ? "flex-auto px-1.5" : "flex-none px-3 text-xs",
                  on ? "bg-surface font-semibold text-[#1b6f5e] shadow-[0_2px_8px_rgba(14,59,67,0.08)] dark:text-primary" : "text-[#2d3b55] dark:text-accent-muted",
                  !on && i > 0 && !prevOn && "before:absolute before:left-0 before:top-1/2 before:h-5 before:-translate-y-1/2 before:border-l before:border-[#d5dde8] dark:before:border-border",
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", on ? (t.key === "overview" ? "fill-current" : "") : "text-[#2d3b55] max-[389px]:hidden dark:text-accent-muted")} />
                <span>{t.label}</span>
                {t.count !== undefined && <span className={cn("tabular-nums", on ? "" : "text-[#2d3b55] dark:text-accent-muted")}>{t.count}</span>}
                {on && <span aria-hidden="true" className="absolute bottom-0.5 left-1/2 h-[3px] w-[72%] -translate-x-1/2 rounded-full bg-[#1b6f5e] dark:bg-primary" />}
              </button>
            );
          })}
        </div>

        {tab === "overview" && (
          <div className="space-y-3">
            {(place.description || shownFeatures.length > 0) && (
              <section className={cn(card, "p-3")}>
                <button type="button" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen} disabled={!place.description} className="flex w-full items-start gap-3 text-left">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#dff3ea] dark:bg-primary/15"><SolidPaw className="h-6 w-6 text-[#0f5a3f] dark:text-primary" /></span>
                  <span className={cn("min-w-0 flex-1", place.description ? "pt-0.5" : "self-center")}>
                    <span className="block text-[15px] font-bold text-[#0d2a4a] dark:text-accent">{tr("pbAboutPlace")}</span>
                    {place.description ? <span className={cn("mt-0.5 block whitespace-pre-line text-[13px]/[1.4] text-[#3a4a63] dark:text-accent-muted", !aboutOpen && "line-clamp-2")}>{place.description}</span> : null}
                  </span>
                  {place.description ? <ChevronRight className={cn("mt-3 h-5 w-5 shrink-0 text-[#163a6b] transition-transform dark:text-accent", aboutOpen && "rotate-90")} /> : null}
                </button>
                {shownFeatures.length > 0 && (
                  <ul className="mt-3 grid divide-x divide-[#d6e8df] rounded-[16px] bg-[#eff8f3] py-2.5 dark:divide-border dark:bg-surface-secondary" style={{ gridTemplateColumns: `repeat(${shownFeatures.length}, minmax(0, 1fr))` }}>
                    {shownFeatures.map((f) => {
                      const Icon = FEATURE_ICONS[f] ?? PawPrint;
                      return (
                        <li key={f} className="flex flex-col items-center gap-1 px-1 text-center">
                          <Icon className="h-5 w-5 text-[#1b7a5c] dark:text-primary" />
                          <span className="text-xs leading-tight text-[#1f2f45] dark:text-accent-muted">{tr(`bfs_${f}`)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {/* Drop-off and pick-up hours: one tinted row with the status pill; tap for the whole week */}
            <section className="rounded-[22px] bg-[#e4f4ec] px-3.5 py-3 dark:bg-surface">
              <button type="button" onClick={() => hasOpeningHours(place.openingHours) && setAllHours((v) => !v)} aria-expanded={allHours} className="flex w-full items-center gap-3 text-left">
                <Clock className="h-6 w-6 shrink-0 text-[#163a6b] dark:text-accent" strokeWidth={1.8} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-semibold text-[#0d2a4a] dark:text-accent">{tr("pbHours")}</span>
                  <span className="mt-0.5 block text-xs text-[#2d3b55] dark:text-accent-subtle">{hoursText}</span>
                </span>
                {hasOpeningHours(place.openingHours) && status.state !== "unknown" && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-full bg-surface px-2.5 py-1 text-xs text-[#0d2a4a] shadow-xs dark:text-accent">
                    <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", status.state === "closed" ? "bg-danger" : "bg-[#16a34a]")} />
                    {status.state === "open" ? tr("closesAt").replace("{time}", formatTime(status.closesAt, locale)) : status.state === "always" ? tr("open24h") : tr("closedNow")}
                  </span>
                )}
              </button>
              {allHours && <div className="mt-3 rounded-2xl bg-surface p-3"><OpeningHoursTable hours={place.openingHours} /></div>}
            </section>

            {/* Plan a stay: the boarding counterpart of the clinic's booking card */}
            <section id="place-plan" className={cn(card, "scroll-mt-20 p-3.5")}>
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><Luggage className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdPlanStayHere")}</h2>
                  <p className="mt-0.5 text-xs leading-snug text-accent-subtle">{tr("bdPlanStayHereDesc")}</p>
                </div>
              </div>
              <Button onClick={() => setLogging(true)} className="mt-3 h-11 w-full rounded-full"><CalendarPlus />{tr("bdLogStay")}</Button>
              {myStays.length > 0 && (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-accent-subtle"><CalendarDays className="h-3.5 w-3.5" />{tr("bdYouHaveStays").replace("{n}", String(myStays.length))}</p>
              )}
            </section>

            <VaccineCheckPanel place={place} pets={pets} onUpdate={(petId) => navigate(`/pets/profile/${petId}`)} />
          </div>
        )}

        {tab === "facilities" && (
          <section className={cn(card, "p-4")}>
            <h2 className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdWhatsIncluded")}</h2>
            {place.features.length ? (
              <ul className="mt-3 grid grid-cols-2 gap-2">
                {place.features.map((f) => {
                  const Icon = FEATURE_ICONS[f];
                  return (
                    <li key={f} className="flex min-w-0 items-center gap-2 rounded-xl bg-[#f4faf8] px-2.5 py-2 text-[12.5px] font-medium leading-snug text-[#0e4c5f] dark:bg-surface-secondary dark:text-accent">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-[#1b6f5e] shadow-xs dark:text-primary"><Icon className="h-4 w-4" /></span>
                      <span className="min-w-0 [overflow-wrap:anywhere]">{tr(`bf_${f}`)}</span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-2 text-[13px] text-accent-subtle">{tr("noneYet")}</p>}
            <Button onClick={() => setLogging(true)} className="mt-4 h-11 w-full rounded-full"><CalendarPlus />{tr("bdLogStay")}</Button>
          </section>
        )}

        {tab === "reviews" && (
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
        )}

        {tab === "photos" && (
          photos.length ? (
            <ul className="grid grid-cols-2 gap-2">
              {photos.map((src, i) => (
                <li key={i}><button type="button" onClick={() => setViewer(i)} className="block aspect-[4/3] w-full overflow-hidden rounded-2xl"><img src={src} alt={i === 0 ? place.name : ""} className="h-full w-full object-cover" /></button></li>
              ))}
            </ul>
          ) : (
            <section className={cn(card, "flex flex-col items-center gap-2 px-4 py-8 text-center")}>
              <Camera className="h-8 w-8 text-accent-faint" />
              <p className="text-[13px] text-accent-subtle">{tr("phNoPhotos")}</p>
            </section>
          )
        )}
        {dialogs}
      </div>
    );
  }

  return (
    <div className="animate-in">
      <button type="button" onClick={onBack} className="mb-4 -my-1.5 inline-flex min-h-[40px] max-lg:hidden items-center gap-1.5 py-2 pr-3 text-[13px] font-medium text-accent-subtle hover:text-accent">
        <ArrowLeft className="h-4 w-4" />{tr("bdBackToBoarding")}
      </button>

      <div className="grid grid-cols-1 gap-6 max-sm:gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ═══ Main column ═══ */}
        <div className="min-w-0 space-y-5 max-sm:contents">
          {/* Header card: gallery + name, facts and actions */}
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <div className="relative">
              {photos.length <= 1 ? (
                <button type="button" onClick={() => photos.length && setViewer(0)} className="block aspect-[16/9] w-full max-sm:aspect-auto max-sm:h-44 sm:aspect-[21/8]">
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
                      <button key={i} type="button" onClick={() => setViewer(i)} className="h-44 w-[80%] shrink-0 snap-center overflow-hidden rounded-xl first:rounded-l-none">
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

            <div className="flex flex-col gap-4 p-5 max-sm:gap-2.5 max-sm:p-3.5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[17px]/[1.25] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[24px]/[1.2]">{place.name}</h2>
                  {place.isVetClinic && <TrustBadges place={{ isVetClinic: true, status: "pending" }} />}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-accent-subtle max-sm:text-xs">
                  <RatingInline rating={place.rating} />
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-accent-faint" />{place.address}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 max-sm:mt-2 max-sm:gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff4ec] px-3 py-1 text-xs font-semibold text-[#17734f] dark:bg-success/15 dark:text-success-fg"><SpeciesIcon className="h-3.5 w-3.5" />{speciesLabel}</span>
                  <OpenStatusPill hours={place.openingHours} />
                </div>
                {place.isVetClinic && place.clinicName && <p className="mt-2 text-[13px] text-info-fg">{tr("bdRunByClinic").replace("{clinic}", place.clinicName)}</p>}
              </div>
              <div className="shrink-0 lg:text-right">
                <p className="text-[18px] font-bold text-[#0e3b43] dark:text-accent max-sm:text-[15px]">{price ?? tr("bdAskForPrice")}</p>
                {/* Phones: three equal buttons, each doing one thing */}
                <div className="mt-2 grid grid-cols-3 gap-2 sm:hidden">
                  <a href={`tel:${place.phone.replace(/\s/g, "")}`} className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#cfe2db] bg-surface px-1 py-1.5 text-center text-xs font-semibold leading-tight text-[#0e3b43] dark:border-border dark:text-accent"><Phone className="h-[18px] w-[18px] text-[#1b6f5e] dark:text-primary" />{tr("bdCall")}</a>
                  {place.whatsapp ? (
                    <a href={whatsappLink(place.whatsapp, message)} target="_blank" rel="noreferrer" className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#1b6f5e] px-1 py-1.5 text-center text-xs font-semibold leading-tight text-white dark:bg-primary"><MessageCircle className="h-[18px] w-[18px]" />WhatsApp</a>
                  ) : (
                    <button type="button" onClick={() => setLogging(true)} className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#1b6f5e] px-1 py-1.5 text-center text-xs font-semibold leading-tight text-white dark:bg-primary"><CalendarPlus className="h-[18px] w-[18px]" />{tr("bdLogStay")}</button>
                  )}
                  <a href={directionsLink(place.latitude, place.longitude)} target="_blank" rel="noreferrer" className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#cfe2db] bg-surface px-1 py-1.5 text-center text-xs font-semibold leading-tight text-[#0e3b43] dark:border-border dark:text-accent"><Navigation className="h-[18px] w-[18px] text-[#1b6f5e] dark:text-primary" />{tr("directions")}</a>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 max-sm:hidden lg:justify-end">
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

          {/* At a glance (desktop: on phones the header already shows price, pets, hours and rating) */}
          <section className={cn(CARD, "max-sm:hidden")}>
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
              <ul className="mt-4 grid gap-2.5 max-sm:mt-2.5 max-sm:flex max-sm:flex-wrap max-sm:gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {place.features.map((f) => {
                  const Icon = FEATURE_ICONS[f];
                  return (
                    <li key={f} className="flex items-center gap-3 rounded-xl bg-surface-secondary px-3 py-2.5 text-[13px] font-medium text-[#0e4c5f] dark:text-accent max-sm:gap-1.5 max-sm:rounded-full max-sm:py-1 max-sm:pl-1 max-sm:pr-2.5 max-sm:text-xs">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-primary shadow-xs max-sm:h-6 max-sm:w-6"><Icon className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5" /></span>
                      {tr(`bf_${f}`)}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <div className="max-sm:order-last">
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
        </div>

        {/* ═══ Right column ═══ */}
        <aside className="space-y-5 max-sm:contents">
          <section className="rounded-2xl border border-border bg-surface-secondary p-4 max-sm:p-3.5">
            <h3 className="flex items-center gap-2.5 px-1 text-[16px] font-bold text-[#0e3b43] dark:text-accent"><Luggage className="h-5 w-5 text-primary" />{tr("bdPlanStayHere")}</h3>
            <p className="mt-1 px-1 text-xs text-accent-subtle">{tr("bdPlanStayHereDesc")}</p>
            <Button onClick={() => setLogging(true)} className="mt-3 h-11 w-full rounded-full max-sm:mt-2.5"><CalendarPlus />{tr("bdLogStay")}</Button>
            <div className="mt-2 max-sm:hidden [&>div]:w-full [&_a]:flex-1 [&_a]:rounded-full"><ContactButtons place={place} size="md" message={message} /></div>
            {myStays.length > 0 && (
              <p className="mt-3 flex items-center gap-1.5 px-1 text-xs text-accent-subtle"><CalendarDays className="h-3.5 w-3.5" />{tr("bdYouHaveStays").replace("{n}", String(myStays.length))}</p>
            )}
          </section>

          <section className={cn(CARD, "max-sm:hidden")}><OpeningHoursTable hours={place.openingHours} title={tr("dropOffHours")} /></section>
          {/* Phones: the week in a few lines instead of a seven-row table */}
          <section className={cn(CARD, "sm:hidden")}>
            <h3 className={HEADING}><Clock className="h-5 w-5 text-primary" />{tr("dropOffHours")}</h3>
            {place.openingHours ? <OpeningHoursSummary hours={place.openingHours} className="mt-1 !bg-transparent px-0 py-1" /> : <p className="mt-1 text-xs text-accent-subtle">{tr("hoursNotAdded")}</p>}
          </section>

          <VaccineCheckPanel place={place} pets={pets} onUpdate={(petId) => navigate(`/pets/profile/${petId}`)} />

          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <h3 className={cn(HEADING, "px-5 pb-3 pt-5 max-sm:px-3.5 max-sm:pb-2 max-sm:pt-3.5")}><MapPin className="h-5 w-5 text-primary" />{tr("bdLocation")}</h3>
            <ClinicMap className="h-[180px] sm:h-[320px]" userLocation={null} clinics={[{ id: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude }]} />
            <div className="space-y-1.5 px-5 py-3 text-[13px] text-accent-subtle max-sm:px-3.5 max-sm:py-2.5 max-sm:text-xs">
              <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-faint" />{place.address}</p>
              <a href={`tel:${place.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 hover:text-primary"><Phone className="h-3.5 w-3.5 text-accent-faint" />{place.phone}</a>
              {place.email && <a href={`mailto:${place.email}`} className="flex items-center gap-2 truncate hover:text-primary"><Mail className="h-3.5 w-3.5 shrink-0 text-accent-faint" />{place.email}</a>}
            </div>
          </section>
        </aside>
      </div>

      {dialogs}
    </div>
  );
}

const CARD = "rounded-2xl border border-border bg-surface p-5 shadow-xs max-sm:p-3.5";
const HEADING = "flex items-center gap-2.5 text-[16px] font-bold text-[#0e3b43] dark:text-accent max-sm:gap-2 max-sm:text-[15px] max-sm:[&>svg]:h-[18px] max-sm:[&>svg]:w-[18px]";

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
          <div className="grid gap-5 border-b border-border pb-5 max-sm:gap-3 max-sm:pb-3 sm:grid-cols-[auto_1fr]">
            {/* Phones: the score on one row beside its stars, not a big square */}
            <div className="flex flex-col items-center justify-center rounded-xl bg-surface-secondary px-6 py-4 text-center max-sm:flex-row max-sm:justify-start max-sm:gap-3 max-sm:rounded-2xl max-sm:px-3 max-sm:py-2.5 max-sm:text-left">
              <span className="text-4xl font-bold tracking-tight text-accent max-sm:text-[28px] max-sm:leading-none">{r.overall.toFixed(1)}</span>
              <span className="flex flex-col items-center max-sm:min-w-0 max-sm:items-start">
                <Stars value={r.overall} className="mt-1 max-sm:mt-0" />
                <span className="mt-1 text-xs text-accent-subtle max-sm:mt-0.5">{r.count} {tr(r.count === 1 ? "bdReview" : "bdReviewsLower")}{r.wouldReturnPct !== null ? <span className="font-semibold text-success-fg sm:hidden"> · {r.wouldReturnPct}% {tr("bdWouldReturnShort")}</span> : null}</span>
              </span>
              {r.wouldReturnPct !== null && <span className="mt-2 text-xs font-semibold text-success-fg max-sm:hidden">{r.wouldReturnPct}% {tr("bdWouldReturnShort")}</span>}
            </div>
            <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              <div className="space-y-1 max-sm:hidden">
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
                  <div key={c} className="flex items-center justify-between gap-2 text-sm max-sm:text-[13px]">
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

/** WhatsApp's mark (simple-icons path, CC0), for the WhatsApp contact button. */
function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}
