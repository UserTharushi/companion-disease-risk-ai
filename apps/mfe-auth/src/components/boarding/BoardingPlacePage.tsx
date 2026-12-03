import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useUrlState } from "../../lib/use-url-state";
import { OpeningHoursTable } from "../OpeningHours";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, CalendarPlus, Camera, Cat, CheckCircle2, ChevronDown, ChevronRight, Flag, Heart, Home, Image as ImageIcon, Tag,
  Luggage, Mail, MapPin, MessageCircle, Navigation, Pencil, Phone, Star, Syringe, ThumbsDown, ThumbsUp,
  TriangleAlert, Wallet,
} from "lucide-react";
import aboutArt from "../../assets/images/boarding-about-kk.webp";
import { SortMenu } from "../ui/sort-menu";
import { hasOpeningHours, openStatus, summarizeHours } from "../../lib/opening-hours";
import { useIsPhone } from "../../lib/use-phone";
import { useSavedPlaces } from "../../lib/saved-places";
import { SolidPaw } from "../ui/solid-paw";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { EmptyState, Panel, Skeleton } from "../ui/page";
import { ClinicMap } from "../ClinicMap";
import { PetAvatar } from "../PetAvatar";
import {
  FEATURE_ICONS, PhotoViewer, SolidHousePaw, PlaceCover, RatingInline, Stars, TrustBadges, useTr,
} from "./BoardingUI";
import { ChoicePill, ReportDialog, ReviewDialog, StayDialog, type PetOption } from "./StayDialogs";
import {
  directionsLink, formatPrice, getPlace, listMyStays, todayLocal, whatsappLink,
  type BoardingPlaceDetail, type BoardingReview, type PetStay, type ReviewRatings,
} from "../../lib/boarding-api";
import { checkReadiness, requirementsFor } from "../../lib/vaccine-readiness";
import { loadPetVaccinations } from "./pet-vaccinations";
import placeDeskArt from "../../assets/images/boarding-place-desk-art.webp";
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
  placeId, pets, ownerName, onBack, adminView,
}: {
  /** Shown to an admin inside the listing's details page: no owner actions. */
  adminView?: boolean;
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
  const [allReviews, setAllReviews] = useState(false);
  const [tab, setTab] = useUrlState<"overview" | "facilities" | "reviews" | "photos">("pt", "overview", ["overview", "facilities", "reviews", "photos"]);
  const [allHours, setAllHours] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const savedIds = useSavedPlaces((st) => st.ids);
  const toggleSaved = useSavedPlaces((st) => st.toggle);
  // Phone About card: "Read more" only when the description is actually cut off.
  const aboutRef = useRef<HTMLParagraphElement>(null);
  const [aboutCut, setAboutCut] = useState(false);
  useLayoutEffect(() => {
    const el = aboutRef.current;
    if (!el || aboutOpen) return;
    const check = () => setAboutCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [place?.description, aboutOpen, tab, isPhone]);
  const [deskTab, setDeskTab] = useUrlState<"overview" | "facilities" | "reviews" | "location" | "contact">("dt", "overview", ["overview", "facilities", "reviews", "location", "contact"]);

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
  const both = place.species.includes("dog") && place.species.includes("cat");
  const speciesLabel = both ? tr("bdDogCatFriendly") : place.species.includes("cat") ? tr("bdCatFriendly") : tr("bdDogFriendly");
  const message = `${tr("bdWhatsappHello")} ${place.name}`;
  const myStays = stays.filter((s) => s.phase !== "completed");
  const fmtLkr = (n: number) => n.toLocaleString("en-LK");
  const deskPrice = place.priceMin === undefined && place.priceMax === undefined ? null
    : place.priceMin !== undefined && place.priceMax !== undefined && place.priceMin !== place.priceMax ? `LKR ${fmtLkr(place.priceMin)} – ${fmtLkr(place.priceMax)}` : `LKR ${fmtLkr((place.priceMin ?? place.priceMax)!)}`;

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
    // "SathSuwā Pet Boarding Details m.png": one wide photo (Verified, heart, 1 / n), the place card (house tile, name,
    // rating, open status + hours, address | phone, who it takes), Book + Call, pill tabs About / Services / Reviews /
    // Photos, About this Boarding, a map strip with Get Directions and a strip of the place's own facilities. There is
    // no booking system, so "Book" opens WhatsApp with the place (or logs a stay when it has no WhatsApp); the design's
    // "Safe & Secure / Caring Staff" tiles are replaced by the listing's own facilities. Plan a stay and the vaccine
    // check stay below (not in the design; owners use them before a trip).
    const card = "rounded-[22px] bg-surface shadow-[0_4px_18px_rgba(14,59,67,0.07)] dark:border dark:border-border";
    const status = openStatus(place.openingHours);
    const openLabel = status.state === "always" || status.state === "open" ? tr("openNow") : status.state === "closed" ? tr("closedNow") : null;
    const tel = place.phone ? `tel:${place.phone.replace(/\s/g, "")}` : null;
    const directions = directionsLink(place.latitude, place.longitude);
    const rated = place.rating.count > 0 && place.rating.overall !== null;
    const hoursLines = hasOpeningHours(place.openingHours)
      ? place.openingHours?.alwaysOpen ? [tr("open24hEveryDay")] : summarizeHours(place.openingHours!, locale, tr("closedNow")).slice(0, 1).flatMap((line) => [line.days, line.time])
      : [];
    const saved = savedIds.includes(place.id);
    // Review prompt: pet photo | "How was {pet}'s stay?" + the stay's dates and why it helps, then five stars and
    // one full-width Write a review (tapping a star opens the same review form).
    const stayDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" });
    const reviewPrompt = reviewable && (
      <section className={cn(card, "bg-gradient-to-br from-white to-[#eef8f3] p-3.5 dark:from-surface dark:to-surface")}>
        <div className="flex items-center gap-3">
          <PetAvatar name={reviewable.petName} species={reviewable.petSpecies} photoUrl={pets.find((p) => p.id === reviewable.petId)?.photoUrl} size="md" className="h-11 w-11 shrink-0 rounded-full ring-2 ring-white" />
          <div className="min-w-0 flex-1">
            <p className="text-[14px]/[1.3] font-bold text-accent">{tr("bdHowWasStay").replace("{pet}", reviewable.petName)}</p>
            <p className="mt-0.5 text-[12px]/[1.35] text-accent-muted">{stayDay(reviewable.checkIn)} – {stayDay(reviewable.checkOut)} · {tr("bdHelpOthers")}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => <button key={i} type="button" tabIndex={-1} onClick={() => setReviewing({ stay: reviewable })}><Star className="h-6 w-6 text-[#cfd9d5] dark:text-border-strong" /></button>)}
        </div>
        <Button onClick={() => setReviewing({ stay: reviewable })} className="mt-3 h-10 w-full"><Star />{tr("bdWriteReview")}</Button>
      </section>
    );
    // "Pastel Pet Boarding App Listing.png": photo (Verified, heart), the name card with rating, who it takes,
    // address | phone and a strip of the place's own facilities, About this Boarding over the design's dog and cat,
    // Availability, WhatsApp / Call / Directions, then Reviews. No tabs, as drawn: photos and the plan-a-stay
    // card follow the reviews.
    const strip = place.features.slice(0, 4);
    return (
      <div className={cn("animate-in space-y-3.5", !adminView && "-mx-4 -mt-20 bg-gradient-to-b from-[#eef9f4] to-transparent bg-[length:100%_300px] bg-no-repeat px-4 pt-20 dark:from-surface")}>
        <div>
          <div className="relative">
            {photos.length ? (
              <button type="button" onClick={() => setViewer(0)} aria-label={place.name} className="relative block aspect-[16/10] w-full overflow-hidden rounded-[26px] shadow-[0_6px_18px_rgba(14,59,67,0.12)]">
                <img src={photos[0]} alt={place.name} className="h-full w-full object-cover" />
                {photos.length > 1 ? <span className="absolute bottom-8 right-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900/55 px-3 py-1 text-[12.5px] font-semibold text-white backdrop-blur-[2px]"><ImageIcon className="h-4 w-4" />1 / {photos.length}</span> : null}
              </button>
            ) : <div aria-hidden="true" className="aspect-[16/10] w-full overflow-hidden rounded-[26px]"><PlaceCover alt="" /></div>}
            {place.status === "approved" && <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[13px] font-semibold text-[#156b55] shadow-sm"><CheckCircle2 className="h-[18px] w-[18px] fill-[#1d9a63] text-white" />{tr("pbmVerified")}</span>}
            {!adminView && <button type="button" onClick={() => toggleSaved(place.id)} aria-pressed={saved} aria-label={tr(saved ? "pbSaved" : "pbSave")} className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#156b55] shadow-md dark:bg-surface dark:text-primary">
              <Heart className={cn("h-[22px] w-[22px]", saved && "fill-current")} />
            </button>}
          </div>

          {/* The name card overlaps the photo's lower edge */}
          <section className={cn(card, "relative -mt-6 rounded-[24px] p-3.5 shadow-[0_8px_24px_rgba(14,59,67,0.10)]")}>
            <h1 className={cn("font-extrabold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent", language === "en" ? "text-[min(4.3vw,18px)]/[1.25]" : "text-[min(3.9vw,16px)]/[1.35]")}>{place.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              {rated ? (
                <button type="button" onClick={() => document.getElementById("place-reviews")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="inline-flex items-center gap-1.5 text-[13px] text-[#13304a] dark:text-accent">
                  <Star className="h-[18px] w-[18px] fill-star text-star" /><span className="font-bold">{place.rating.overall!.toFixed(1)}</span>
                  <span className="text-[#3a5468] dark:text-accent-muted">{tr(place.rating.count === 1 ? "pdReviewCount1" : "pdReviewCountN").replace("{n}", String(place.rating.count))}</span>
                </button>
              ) : <span className="text-[13px] text-[#3a5468] dark:text-accent-muted">{tr("bdNoReviewsYetShort")}</span>}
              {place.species.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff3ea] px-2.5 py-[3px] text-[12px] font-medium capitalize text-[#13304a] dark:bg-primary/15 dark:text-accent-muted">
                  {place.species.includes("dog") ? <SolidPaw className="h-4 w-4 text-[#156b55] dark:text-primary" /> : <Cat className="h-4 w-4 text-[#156b55] dark:text-primary" />}{speciesLabel}
                </span>
              )}
              {price ? <span className="inline-flex items-center gap-1 rounded-full bg-[#f1f5f4] px-2.5 py-[3px] text-[12px] font-medium text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted"><Tag className="h-3.5 w-3.5 text-[#156b55] dark:text-primary" />{price}</span> : null}
            </div>
            <div className="mt-2 flex min-w-0 items-center text-[12px] text-[#3a5468] dark:text-accent-muted">
              <a href={directions} target="_blank" rel="noreferrer" title={place.address} className="flex min-w-0 flex-1 items-center gap-1.5 pr-2.5"><MapPin className="h-4 w-4 shrink-0" /><span className="truncate">{place.address}</span></a>
              {place.phone ? <a href={tel ?? undefined} className="flex shrink-0 items-center gap-1.5 border-l border-[#d5dde8] pl-2.5 dark:border-border"><Phone className="h-4 w-4 shrink-0" /><span>{place.phone}</span></a> : null}
            </div>
            {place.isVetClinic && place.clinicName && <p className="mt-1.5 text-xs text-info-fg">{tr("bdRunByClinic").replace("{clinic}", place.clinicName)}</p>}
            {strip.length > 0 && (
              <div className="mt-3">
                <ul className={cn("grid divide-x divide-[#dcebe4] rounded-[16px] bg-[#f1f8f5] py-2 dark:divide-border dark:bg-surface-secondary", strip.length === 1 ? "grid-cols-1" : strip.length === 2 ? "grid-cols-2" : strip.length === 3 ? "grid-cols-3" : "grid-cols-4")}>
                  {strip.map((f) => {
                    const Icon = FEATURE_ICONS[f];
                    return (
                      <li key={f} className="flex min-w-0 flex-col items-center gap-1 px-1 text-center">
                        <Icon aria-hidden="true" className="h-5 w-5 text-[#156b55] dark:text-primary" />
                        <span className="line-clamp-2 w-full break-words text-[11px]/[1.2] text-[#3a5468] dark:text-accent-muted">{tr(`bfs_${f}`)}</span>
                      </li>
                    );
                  })}
                </ul>
                {place.features.length > 4 ? (
                  <button type="button" onClick={() => setTab(tab === "facilities" ? "overview" : "facilities")} aria-expanded={tab === "facilities"} className="mt-1.5 inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold text-[#156b55] dark:text-primary">
                    {tr(tab === "facilities" ? "pbmShowLess" : "bdViewMore")}<ChevronDown className={cn("h-4 w-4 transition-transform", tab === "facilities" && "rotate-180")} />
                  </button>
                ) : null}
                {tab === "facilities" ? (
                  <ul className="mt-1 grid grid-cols-2 gap-2">
                    {place.features.slice(4).map((f) => {
                      const Icon = FEATURE_ICONS[f];
                      return <li key={f} className="flex min-w-0 items-center gap-2 rounded-xl bg-[#f4faf8] px-2.5 py-2 text-[12.5px] text-[#13304a] dark:bg-surface-secondary dark:text-accent"><Icon className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0 [overflow-wrap:anywhere]">{tr(`bf_${f}`)}</span></li>;
                    })}
                  </ul>
                ) : null}
              </div>
            )}
          </section>
        </div>

        {/* About this Boarding: the design's dog-and-cat art stays at the top of the card (it never moves when the
            text opens); the title sits beside it and the place's own words follow full width underneath. A
            description written as a list of services (short lines) is shown as pills. */}
        {(() => {
          const items = (place.description ?? "").split(/\r?\n/).map((l) => l.replace(/^[-•*·\s]+/, "").trim()).filter(Boolean);
          const listy = items.length >= 3 && items.every((l) => l.length <= 48);
          const shownItems = listy && !aboutOpen ? items.slice(0, 6) : items;
          return (
            <section className="relative isolate overflow-hidden rounded-[24px] bg-[#f0faf7] shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:bg-surface-tertiary">
              <img src={aboutArt} alt="" aria-hidden="true" className="pointer-events-none absolute right-0 top-0 -z-10 h-auto w-full select-none dark:hidden" />
              <div className="flex flex-col justify-center py-3 pl-3.5 pr-[40%]" style={{ minHeight: "calc((100vw - 32px) * 0.2615)" }}>
                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-[#13304a] dark:text-accent"><SolidPaw className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" />{tr("pbmAboutTitle")}</h2>
                <p className="mt-1 text-[12px]/[1.4] text-[#3a5468] dark:text-accent-muted">{!place.description ? tr("pbmNoAbout") : listy ? tr("pbmServicesN").replace("{n}", String(items.length)) : tr("pbmAboutSub")}</p>
              </div>
              {place.description ? <div className="px-3.5 pb-3.5">
                {listy ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {shownItems.map((item, i) => (
                      <li key={i} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px]/[1.3] font-medium text-[#13304a] shadow-[0_1px_3px_rgba(14,59,67,0.08)] dark:bg-surface dark:text-accent">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" />{item}
                      </li>
                    ))}
                    {items.length > 6 ? (
                      <li><button type="button" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen} className="inline-flex items-center gap-1 rounded-full bg-[#156b55] px-2.5 py-1 text-[12px]/[1.3] font-semibold text-white dark:bg-primary dark:text-[#04211c]">
                        {aboutOpen ? tr("pbmShowLess") : tr("pbmMoreN").replace("{n}", String(items.length - 6))}
                      </button></li>
                    ) : null}
                  </ul>
                ) : (
                  <>
                    <p ref={aboutRef} className={cn("whitespace-pre-line text-[12.5px]/[1.5] text-[#3a5468] dark:text-accent-muted", !aboutOpen && "line-clamp-3")}>{place.description}</p>
                    {(aboutCut || aboutOpen) && (
                      <button type="button" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen} className="mt-0.5 inline-flex min-h-8 items-center gap-1 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">
                        {tr(aboutOpen ? "pbmShowLess" : "pbmReadMore")}<ChevronDown className={cn("h-4 w-4 transition-transform", aboutOpen && "rotate-180")} />
                      </button>
                    )}
                  </>
                )}
              </div> : null}
            </section>
          );
        })()}

        {/* Availability: open status and the days / times; View all opens the week */}
        {hasOpeningHours(place.openingHours) ? (
          <section>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-[#13304a] dark:text-accent"><CalendarDays className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("kkAvailability")}</h2>
              <button type="button" onClick={() => setAllHours((v) => !v)} aria-expanded={allHours} className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">{tr(allHours ? "pbmShowLess" : "aiSeeAll")}<ArrowRight className={cn("h-4 w-4 transition-transform", allHours && "rotate-90")} /></button>
            </div>
            <div className={cn(card, "mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-full px-2 py-2")}>
              {openLabel ? (
                <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", status.state === "closed" ? "bg-danger-light text-danger-fg" : "bg-[#e3f5ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg")}>
                  <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", status.state === "closed" ? "bg-current" : "bg-[#16a34a]")} />{openLabel}
                </span>
              ) : null}
              {hoursLines.length > 0 && <span className="min-w-0 flex-1 pr-2 text-[12px] text-[#3a5468] dark:text-accent-muted">{hoursLines.join(" : ")}</span>}
            </div>
            {allHours && <div className={cn(card, "mt-2 p-3")}><OpeningHoursTable hours={place.openingHours} /></div>}
          </section>
        ) : null}

        {/* WhatsApp (solid) / Call / Directions */}
        <div className={cn("grid gap-2", adminView ? "grid-cols-2" : language === "en" ? "grid-cols-[1.15fr_1fr_1fr]" : "grid-cols-2")}>
          {adminView ? null : place.whatsapp ? (
            <a href={whatsappLink(place.whatsapp, message)} target="_blank" rel="noreferrer" className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 py-1 text-center text-[13px] font-semibold text-white shadow-[0_6px_14px_rgba(17,96,74,0.25)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]", language !== "en" && "col-span-2")}><WhatsAppGlyph className="h-[18px] w-[18px] shrink-0" />{tr("kkWhatsapp")}</a>
          ) : (
            <button type="button" onClick={() => setLogging(true)} className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 py-1 text-center text-[13px] font-semibold text-white shadow-[0_6px_14px_rgba(17,96,74,0.25)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]", language !== "en" && "col-span-2")}><CalendarPlus className="h-5 w-5 shrink-0" />{tr("bdLogStay")}</button>
          )}
          {tel ? <a href={tel} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#156b55] bg-surface px-2 text-[13px] font-semibold text-[#156b55] dark:border-primary dark:text-primary"><Phone className="h-[18px] w-[18px] shrink-0" />{tr("bdCall")}</a> : null}
          <a href={directions} target="_blank" rel="noreferrer" className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#156b55] bg-surface px-2 text-[13px] font-semibold text-[#156b55] dark:border-primary dark:text-primary", !tel && language === "en" && "col-span-2")}><Navigation className="h-[18px] w-[18px] shrink-0" />{tr("directions")}</a>
        </div>

        {/* Reviews (n) + View all, then the reviews as small cards (as drawn) */}
        <section id="place-reviews" className="scroll-mt-20 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14.5px] font-bold text-[#13304a] dark:text-accent">{tr("phTab_reviews")} ({place.rating.count})</h2>
            {reviews.length > 2 ? <button type="button" onClick={() => setAllReviews((v) => !v)} aria-expanded={allReviews} className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">{tr(allReviews ? "pbmShowLess" : "aiSeeAll")}<ArrowRight className={cn("h-4 w-4 transition-transform", allReviews && "-rotate-90")} /></button> : null}
          </div>
          {reviewPrompt}
          {reviews.length === 0 ? (
            <p className={cn(card, "px-3.5 py-3 text-[12px] text-[#3a5468] dark:text-accent-muted")}>{tr(reviewable ? "bdNoReviews" : "bdNoReviewsDesc")}</p>
          ) : (
            <ul className="space-y-2">
              {(allReviews ? reviews : reviews.slice(0, 2)).map((review) => (
                <li key={review.id} className={cn(card, "flex gap-3 p-3")}>
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#dff3ea] text-[14px] font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{review.authorName[0]}</span>
                  <div className="min-w-0 flex-1">
                    <Stars value={review.overall} className="[&_svg]:h-3.5 [&_svg]:w-3.5" />
                    {review.text ? <p className="mt-1 line-clamp-3 whitespace-pre-line text-[12px]/[1.4] text-[#3a5468] dark:text-accent-muted">{review.text}</p> : null}
                    {review.photos.length > 0 && (
                      <div className="mt-1.5 flex gap-1.5 overflow-x-auto">
                        {review.photos.map((photo, i) => (
                          <button key={i} type="button" onClick={() => { setViewerPhotos(review.photos); setViewer(i); }} className="h-12 w-12 shrink-0 overflow-hidden rounded-lg"><img src={photo} alt="" className="h-full w-full object-cover" /></button>
                        ))}
                      </div>
                    )}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-[#3a5468] dark:text-accent-subtle">
                      <span>– {review.authorName} · {review.petName}</span>
                      {review.mine ? (
                        <button type="button" onClick={() => myReviewStay && setReviewing({ stay: myReviewStay, review })} className="inline-flex min-h-7 items-center gap-1 font-semibold text-[#156b55] dark:text-primary"><Pencil className="h-3 w-3" />{tr("bdEditReview")}</button>
                      ) : adminView ? null : review.reportedByMe ? <span>{tr("bdReportedByYou")}</span> : (
                        <button type="button" onClick={() => setReporting(review)} className="inline-flex min-h-7 items-center gap-1"><Flag className="h-3 w-3" />{tr("bdReport")}</button>
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {photos.length > 1 ? (
          <section>
            <h2 className="mb-2 text-[14.5px] font-bold text-[#13304a] dark:text-accent">{tr("phTab_photos")} ({photos.length})</h2>
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((src, i) => (
                <li key={i}><button type="button" onClick={() => setViewer(i)} className="block aspect-square w-full overflow-hidden rounded-2xl"><img src={src} alt={i === 0 ? place.name : ""} className="h-full w-full object-cover" /></button></li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Plan a stay (not in the design; owners use it and the vaccine check before a trip) */}
        {!adminView && <>
        <section id="place-plan" className={cn(card, "scroll-mt-20 p-3.5")}>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Luggage className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-[#13304a] dark:text-accent">{tr("bdPlanStayHere")}</h2>
              <p className="mt-0.5 text-xs leading-snug text-accent-subtle">{tr("bdPlanStayHereDesc")}</p>
            </div>
          </div>
          <Button onClick={() => setLogging(true)} className="mt-3 h-11 w-full rounded-full"><CalendarPlus />{tr("bdLogStay")}</Button>
          {myStays.length > 0 && (
            <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-accent-subtle"><CalendarDays className="h-3.5 w-3.5" />{tr("bdYouHaveStays").replace("{n}", String(myStays.length))}</p>
          )}
        </section>

        <VaccineCheckPanel place={place} pets={pets} onUpdate={(petId) => navigate(`/pets/profile/${petId}`)} />
        </>}
        {dialogs}
      </div>
    );
  }

  // ── Desktop ("SathSuwā Pet Boarding Dashboard (1).png") ──
  const deskCard = "rounded-[20px] bg-surface p-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)]";
  const deskHeading = "flex items-center gap-2.5 text-[18px] font-bold text-[#13304a] dark:text-accent [&>svg]:h-6 [&>svg]:w-6 [&>svg]:text-[#156b55] dark:[&>svg]:text-primary";
  const tabs = [
    { key: "overview", label: tr("tabOverview"), icon: Home },
    { key: "facilities", label: tr("bdFacilitiesTab"), icon: SolidPawIcon },
    { key: "reviews", label: tr("bdReviews"), icon: Star },
    { key: "location", label: tr("bdLocation"), icon: MapPin },
    { key: "contact", label: tr("bdContactTab"), icon: Mail },
  ] as const;
  const facilityTiles = (limit?: number) => (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
      {(limit ? place.features.slice(0, limit) : place.features).map((f) => {
        const Icon = FEATURE_ICONS[f];
        return (
          <li key={f} className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-[16px] bg-[#eef7f3] px-3 py-3 text-center text-[14px] font-medium leading-tight text-[#13304a] dark:bg-surface-secondary dark:text-accent">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-[#156b55] shadow-[0_3px_10px_rgba(14,59,67,0.07)] dark:text-primary"><Icon className="h-6 w-6" /></span>
            {tr(`bf_${f}`)}
          </li>
        );
      })}
      {limit && place.features.length > limit ? (
        <li>
          <button type="button" onClick={() => setDeskTab("facilities")} className="flex h-full min-h-[104px] w-full flex-col items-center justify-center gap-2 rounded-[16px] border border-[#e3ece9] bg-surface text-[14px] font-medium text-[#13304a] hover:bg-[#f3faf6] dark:border-border dark:text-accent dark:hover:bg-surface-secondary">
            <span aria-hidden="true" className="text-[20px] font-bold leading-none tracking-widest text-[#156b55] dark:text-primary">···</span>
            <span className="inline-flex items-center gap-1">{tr("bdViewMore")}<ArrowRight className="h-4 w-4" /></span>
          </button>
        </li>
      ) : null}
    </ul>
  );
  // "Why choose this place?" — built only from what the listing itself records. Its facilities are not repeated
  // here: the Facilities card on the same page lists them.
  const whyItems = [
    ...(place.status === "approved" ? [tr("bdApprovedSathsuwa")] : []),
    speciesLabel,
    ...(place.rating.count ? [tr("bdReviewedByOwners").replace("{n}", String(place.rating.count))] : []),
  ];

  return (
    <div className="animate-in">
      {/* Header: the design's dog and cat on the right, pulled up level with the floating controls */}
      {/* Header: the design's dog and cat fill the right of the banner at its own height (never cropped by the content
          below); the name and address stop where the dog begins and wrap to two lines rather than running under it. */}
      <div className="relative isolate mb-5 min-h-[var(--bp-h)] [--bp-h:clamp(168px,13.4vw,214px)] lg:-mt-[62px]">
        <img src={placeDeskArt} alt="" aria-hidden="true" className="pointer-events-none absolute right-0 top-0 -z-10 h-[var(--bp-h)] w-auto max-w-[72%] select-none object-contain object-right-top dark:opacity-60" />
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 py-1.5 text-[15px] font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent-muted dark:hover:text-primary">
          <ArrowLeft className="h-4 w-4" />{tr("bdBackToBoarding")}
        </button>
        <div className="mt-2 flex items-center gap-4 pb-3 pr-[min(calc(var(--bp-h)*3.1),58%)] xl:gap-5">
          <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#d4f1e2] to-[#b9e8d2] text-[#156b55] shadow-[0_6px_18px_rgba(17,115,95,0.18)] dark:from-primary/20 dark:to-primary/10 dark:text-primary 2xl:h-[92px] 2xl:w-[92px]"><SolidHousePaw className="h-10 w-10 2xl:h-12 2xl:w-12" /></span>
          <div className="min-w-0 flex-1">
            <h2 title={place.name} className="text-[clamp(21px,1.75vw,29px)]/[1.2] font-bold tracking-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">
              {place.name}{place.status === "approved" ? <BadgeCheck aria-label={tr("bdVerified")} className="ml-1.5 inline h-[0.95em] w-[0.95em] -translate-y-0.5 fill-[#1d7fe0] align-middle text-white" /> : null}
            </h2>
            <p className="mt-1 flex items-start gap-1.5 text-[14.5px]/[1.4] text-[#3a5468] dark:text-accent-muted"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="line-clamp-2 min-w-0" title={place.address}>{place.address}</span></p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[14px]">
              {place.rating.count && place.rating.overall !== null ? (
                <span className="inline-flex items-center gap-1 text-[#3a5468] dark:text-accent-muted"><Star className="h-[18px] w-[18px] fill-star text-star" /><span className="font-semibold text-[#13304a] dark:text-accent">{place.rating.overall.toFixed(1)}</span>({tr("bdNReviews").replace("{n}", String(place.rating.count))})</span>
              ) : <RatingInline rating={place.rating} />}
              {place.isVetClinic ? <TrustBadges place={{ isVetClinic: true, status: "pending" }} /> : null}
            </div>
          </div>
        </div>
      </div>

      <div className="relative grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,340px)]">
        {/* ═══ Main column ═══ */}
        <div className="min-w-0 space-y-4">
          {/* Gallery: one large photo and up to four small ones, as many as the place has */}
          <section className="relative overflow-hidden rounded-[20px] bg-surface p-2 shadow-[0_6px_22px_rgba(14,59,67,0.07)]">
            {photos.length <= 1 ? (
              <button type="button" onClick={() => photos.length && setViewer(0)} className="block h-[240px] w-full overflow-hidden rounded-[14px]"><PlaceCover src={photos[0]} alt={place.name} /></button>
            ) : (
              <div className="grid h-[240px] grid-cols-4 grid-rows-2 gap-2">
                {photos.slice(0, 5).map((photo, i) => (
                  <button key={i} type="button" onClick={() => setViewer(i)} className={cn("overflow-hidden rounded-[12px]", galleryCell(photos.length, i))}>
                    <img src={photo} alt="" className="h-full w-full object-cover transition-transform hover:scale-[1.03]" />
                  </button>
                ))}
              </div>
            )}
            {photos.length > 0 ? (
              <button type="button" onClick={() => setViewer(0)} className="absolute bottom-5 left-5 inline-flex items-center gap-2 rounded-full bg-[#1f2a33]/75 px-4 py-2 text-[14px] font-medium text-white ring-1 ring-white/40 hover:bg-[#1f2a33]/90">
                <Camera className="h-4 w-4" />{tr("bdViewAllPhotos").replace("{n}", String(photos.length))}
              </button>
            ) : null}
          </section>

          <div role="tablist" aria-label={place.name} className="flex flex-wrap gap-1 rounded-full bg-surface p-1.5 min-[1400px]:gap-2 shadow-[0_4px_14px_rgba(14,59,67,0.06)]">
            {tabs.map((tb) => (
              <button key={tb.key} type="button" role="tab" aria-selected={deskTab === tb.key} onClick={() => setDeskTab(tb.key)}
                className={cn("inline-flex h-11 items-center gap-2 rounded-full px-3.5 text-[14.5px] min-[1400px]:px-5 font-medium transition-colors [&>svg]:h-[18px] [&>svg]:w-[18px]", deskTab === tb.key ? "bg-[#156b55] text-white shadow-[0_4px_12px_rgba(17,115,95,0.25)] dark:bg-primary dark:text-[#04211c]" : "text-[#13304a] hover:bg-[#f0f8f4] dark:text-accent-muted dark:hover:bg-surface-secondary [&>svg]:text-[#156b55] dark:[&>svg]:text-primary")}>
                <tb.icon />{tb.label}{tb.key === "reviews" && place.rating.count ? <span className="text-[13px] opacity-80">({place.rating.count})</span> : null}
              </button>
            ))}
          </div>

          {reviewable && (
            <div className="flex flex-wrap items-center gap-3 rounded-[20px] bg-[#e8f6ef] p-4 dark:bg-primary/10">
              <PetAvatar name={reviewable.petName} species={reviewable.petSpecies} photoUrl={pets.find((p) => p.id === reviewable.petId)?.photoUrl} />
              <p className="min-w-0 flex-1 text-[14px] text-accent"><span className="font-semibold">{tr("bdHowWasStay").replace("{pet}", reviewable.petName)}</span> {tr("bdHelpOthers")}</p>
              <Button size="sm" onClick={() => setReviewing({ stay: reviewable })}><Star />{tr("bdWriteReview")}</Button>
            </div>
          )}

          {deskTab === "overview" && (
            <>
              <div className="grid grid-cols-1 gap-4 min-[1360px]:grid-cols-[minmax(0,1.6fr)_minmax(250px,1fr)]">
                <section className={deskCard}>
                  <h3 className={deskHeading}><Heart />{tr("pbAboutPlace")}</h3>
                  {(() => {
                    // A description written as short lines (a list of services) shows as pills, as on phones; prose stays prose.
                    const lines = (place.description ?? "").split(/\r?\n/).map((x) => x.replace(/^[\s•*\-–]+/, "").trim()).filter(Boolean);
                    const listy = lines.length >= 3 && lines.every((x) => x.length <= 48);
                    return listy ? (
                      <ul className="mt-3 flex flex-wrap gap-2">
                        {lines.map((x) => <li key={x} className="inline-flex items-center gap-1.5 rounded-full bg-[#eef8f3] px-3 py-1.5 text-[13.5px] font-medium text-[#13304a] dark:bg-primary/10 dark:text-accent"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{x}</li>)}
                      </ul>
                    ) : <p className="mt-2.5 whitespace-pre-line text-[15px] leading-relaxed text-[#3a5468] dark:text-accent-muted">{place.description || tr("bdNoDescription")}</p>;
                  })()}
                </section>
                <section className={cn(deskCard, "flex flex-col items-center justify-center bg-gradient-to-b from-surface to-[#eef8f3] text-center dark:to-surface-secondary")}>
                  <p className="flex items-center gap-2 text-[15px] text-[#3a5468] dark:text-accent-muted"><Wallet className="h-5 w-5 text-[#156b55] dark:text-primary" />{tr("bdPricePerNight")}</p>
                  <p className="mt-1 text-[clamp(20px,1.7vw,26px)] font-bold text-[#156b55] dark:text-primary">{deskPrice ?? tr("bdAskForPrice")}</p>
                  <a href={place.whatsapp ? whatsappLink(place.whatsapp, message) : `tel:${place.phone.replace(/\s/g, "")}`} target={place.whatsapp ? "_blank" : undefined} rel="noreferrer" className="mt-4 inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-5 text-[16px] font-semibold text-white shadow-[0_6px_14px_rgba(17,115,95,0.25)] hover:bg-[#0f5545] dark:bg-primary dark:text-[#04211c]">
                    {place.whatsapp ? <MessageCircle className="h-5 w-5" /> : <Phone className="h-5 w-5" />}{tr(place.whatsapp ? "bdBookWhatsapp" : "bdCallToBook")}
                  </a>
                </section>
              </div>

              {/* Facilities live on their own tab only (owner, Dec 3: not repeated in Overview). */}

              <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
                <section className={deskCard}>
                  <h3 className={deskHeading}><Luggage />{tr("bdPlanStayHere")}</h3>
                  <p className="mt-1.5 text-[14px] text-[#3a5468] dark:text-accent-muted">{tr("bdPlanStayHereDesc")}</p>
                  <Button onClick={() => setLogging(true)} className="mt-3.5 h-11 rounded-full px-6"><CalendarPlus />{tr("bdLogStay")}</Button>
                  {myStays.length > 0 && <p className="mt-3 flex items-center gap-1.5 text-[13px] text-accent-subtle"><CalendarDays className="h-4 w-4" />{tr("bdYouHaveStays").replace("{n}", String(myStays.length))}</p>}
                </section>
                <VaccineCheckPanel place={place} pets={pets} onUpdate={(petId) => navigate(`/pets/profile/${petId}`)} />
              </div>
            </>
          )}

          {deskTab === "facilities" && (
            <>
              <section className={deskCard}>
                <h3 className={deskHeading}><Star />{tr("bdFacilitiesTab")}</h3>
                <div className="mt-3.5">{place.features.length ? facilityTiles() : <p className="text-[14px] text-accent-subtle">{tr("bdNoFacilities")}</p>}</div>
              </section>
              <VaccineCheckPanel place={place} pets={pets} onUpdate={(petId) => navigate(`/pets/profile/${petId}`)} />
            </>
          )}

          {deskTab === "reviews" && (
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

          {deskTab === "location" && (
            <section className="overflow-hidden rounded-[20px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.07)]">
              <div className="isolate"><ClinicMap className="h-[360px] rounded-none border-0" userLocation={null} clinics={[{ id: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude }]} /></div>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <p className="flex min-w-0 items-start gap-2 text-[15px] text-[#13304a] dark:text-accent"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{place.address}</p>
                <Button asChild variant="secondary" className="rounded-full"><a href={directionsLink(place.latitude, place.longitude)} target="_blank" rel="noreferrer"><Navigation />{tr("directions")}</a></Button>
              </div>
            </section>
          )}

          {deskTab === "contact" && (
            <section className={deskCard}>
              <h3 className={deskHeading}><Mail />{tr("bdContactTab")}</h3>
              <ul className="mt-3 divide-y divide-[#eef3f1] text-[15px] dark:divide-border">
                <li className="flex items-center gap-3 py-3"><Phone className="h-5 w-5 text-[#156b55] dark:text-primary" /><a href={`tel:${place.phone.replace(/\s/g, "")}`} className="font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent">{place.phone}</a></li>
                {place.whatsapp ? <li className="flex items-center gap-3 py-3"><MessageCircle className="h-5 w-5 text-[#156b55] dark:text-primary" /><a href={whatsappLink(place.whatsapp, message)} target="_blank" rel="noreferrer" className="font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent">WhatsApp · {place.whatsapp}</a></li> : null}
                {place.email ? <li className="flex items-center gap-3 py-3"><Mail className="h-5 w-5 text-[#156b55] dark:text-primary" /><a href={`mailto:${place.email}`} className="truncate font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent">{place.email}</a></li> : null}
                <li className="flex items-start gap-3 py-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" /><span className="text-[#13304a] dark:text-accent">{place.address}</span></li>
              </ul>
              {place.isVetClinic && place.clinicName ? <p className="mt-2 text-[14px] text-info-fg">{tr("bdRunByClinic").replace("{clinic}", place.clinicName)}</p> : null}
            </section>
          )}
        </div>

        {/* ═══ Right column ═══ */}
        <aside className="space-y-4">
          <section className={deskCard}><OpeningHoursTable hours={place.openingHours} title={tr("dropOffHours")} /></section>

          <section className={deskCard}>
            <h3 className={deskHeading}><CheckCircle2 />{tr("bdWhyThisPlace")}</h3>
            <ul className="mt-3 space-y-2.5">
              {whyItems.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[15px] text-[#13304a] dark:text-accent"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 fill-[#1f9a62] text-white dark:fill-success dark:text-surface" />{item}</li>
              ))}
            </ul>
          </section>

          <section className="relative isolate overflow-hidden rounded-[20px] bg-gradient-to-b from-surface to-[#e8f6ef] p-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:to-surface-secondary">
            <SolidPaw className="absolute right-5 top-5 -z-10 h-9 w-9 rotate-12 text-[#d6efe2] dark:text-primary/10" />
            <SolidPaw className="absolute bottom-4 right-8 -z-10 h-8 w-8 -rotate-12 text-[#d6efe2] dark:text-primary/10" />
            <h3 className="flex items-center gap-3 text-[17px] font-bold text-[#13304a] dark:text-accent"><MessageCircle className="h-6 w-6 text-[#156b55] dark:text-primary" />{tr("bdQuestions")}</h3>
            <p className="mt-1.5 text-[14px] leading-snug text-[#3a5468] dark:text-accent-muted">{tr("bdQuestionsDesc")}</p>
            <button type="button" onClick={() => setDeskTab("contact")} className="mx-auto mt-4 flex h-11 items-center gap-2 rounded-full border border-[#156b55] bg-surface px-6 text-[14.5px] font-semibold text-[#156b55] hover:bg-[#f0f8f4] dark:border-primary dark:text-primary dark:hover:bg-surface-secondary">{tr("bdContactPlace")}<ArrowRight className="h-4 w-4" /></button>
          </section>
        </aside>
      </div>

      {dialogs}
    </div>
  );
}

/** lucide-shaped wrapper so the solid paw can sit in the tab list. */
function SolidPawIcon({ className }: { className?: string }) {
  return <SolidPaw className={className} />;
}

const CARD = "rounded-2xl border border-border bg-surface p-5 shadow-xs max-sm:p-3.5";
const HEADING = "flex items-center gap-2.5 text-[16px] font-bold text-[#13304a] dark:text-accent max-sm:gap-2 max-sm:text-[15px] max-sm:[&>svg]:h-[18px] max-sm:[&>svg]:w-[18px]";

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
