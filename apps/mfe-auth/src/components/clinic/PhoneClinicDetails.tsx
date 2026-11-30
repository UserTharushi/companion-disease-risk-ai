import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Bone, BriefcaseMedical, Check, Hospital, CalendarDays, ChevronDown, ChevronRight, Clock, Image as ImageIcon, MapPin, Microscope, Navigation, PawPrint, Phone,
  Mail, ScanLine, Scissors, Siren, Smile, Star, Stethoscope, Syringe, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { formatTime, hasOpeningHours, openStatus, summarizeHours } from "../../lib/opening-hours";
import type { OpeningHours } from "../../lib/opening-hours";
import { OpeningHoursTable } from "../OpeningHours";
import { PlaceCover } from "../boarding/BoardingUI";
import { VetAvatar } from "../VetAvatar";
import aboutArt from "../../assets/images/clinic-about-kk.webp";

type Surgeon = { id: string; userId?: string; name: string; specialization: string; qualifications: string[] };
export type PhoneClinic = {
  id: string; name: string; address: string; phone: string; email?: string; specializations: string[];
  latitude?: number; longitude?: number; openingHours?: OpeningHours | null; ratingAvg?: number; ratingCount?: number; surgeons: Surgeon[];
};
type Tab = "overview" | "services" | "reviews" | "photos";

/**
 * The clinic page on a phone (Veterinary Clinic Details phone design): photo
 * gallery with three thumbnails, the clinic card with contact details and Book /
 * Call / Directions, then Overview / Services / Reviews / Photos. Every fact is
 * the clinic's own data: no invented descriptions, ratings or claims.
 */
export function PhoneClinicDetails({ clinic, photos, onOpenPhoto, vetPhoto, booking, reviews, initialTab = "overview" }: {
  clinic: PhoneClinic;
  photos: string[] | null;
  onOpenPhoto: (index: number) => void;
  vetPhoto: (userId?: string) => string | undefined;
  /** The vet / pet / time picker and Book button. */
  booking: ReactNode;
  reviews: ReactNode;
  initialTab?: Tab;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [allHours, setAllHours] = useState(false);
  const status = openStatus(clinic.openingHours);
  const hasMap = typeof clinic.latitude === "number" && typeof clinic.longitude === "number";
  const directions = hasMap ? `https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.address)}`;
  const tel = clinic.phone ? `tel:${clinic.phone.replace(/\s/g, "")}` : null;
  const openLabel = status.state === "always" || status.state === "open" ? tr("openNow") : status.state === "closed" ? tr("closedNow") : null;
  const toBooking = () => {
    setTab("overview");
    requestAnimationFrame(() => document.getElementById("clinic-book")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const card = "rounded-[18px] border border-[#e3efea] bg-surface shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border";
  const vets = clinic.surgeons.length;
  const services = clinic.specializations;

  // The owner's location from the clinic finder (this session only), for the distance on the clinic card.
  const here = (() => { try { const raw = sessionStorage.getItem("companion_ai_clinic_location"); return raw ? JSON.parse(raw) as { latitude: number; longitude: number } : null; } catch { return null; } })();
  const distance = here && hasMap ? haversineKm(here.latitude, here.longitude, clinic.latitude!, clinic.longitude!) : null;
  const en = language === "en";
  const tile = "flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-[16px] border border-[#e6efec] bg-surface px-1 py-2.5 text-center shadow-[0_2px_8px_rgba(14,59,67,0.04)] dark:border-border";

  return (
    <div className="-mx-4 -mt-20 space-y-3.5 bg-gradient-to-b from-[#f3fcf8] to-transparent bg-[length:100%_240px] bg-no-repeat px-4 pt-20 dark:from-surface">
      {/* "Pastel Green Veterinary Clinic App UI.png": photo on the left, name / open status / rating on the right */}
      <section className="flex items-center gap-3.5">
        <div className="relative w-[44%] shrink-0">
          <HeroPhoto photos={photos} name={clinic.name} onOpen={onOpenPhoto} compact />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#1d9a63] text-white ring-2 ring-white"><Check className="h-4 w-4" strokeWidth={3} /></span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 py-1">
          <h1 className={cn("font-extrabold text-[#123a48] [overflow-wrap:anywhere] dark:text-accent", en ? "text-[min(4.4vw,18.5px)]/[1.22]" : "text-[min(3.9vw,16px)]/[1.3]")}>{clinic.name}</h1>
          {openLabel ? (
            <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[12px] font-semibold", status.state === "closed" ? "bg-danger-light text-danger-fg" : "bg-[#e3f4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg")}>
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current" />{openLabel}
            </span>
          ) : null}
          {clinic.ratingCount && clinic.ratingAvg !== undefined ? (
            <button type="button" onClick={() => setTab("reviews")} className="inline-flex flex-wrap items-center gap-x-1 text-left text-[12.5px]">
              <Star className="h-4 w-4 fill-star text-star" />
              <span className="font-bold text-[#123a48] dark:text-accent">{clinic.ratingAvg.toFixed(1)}</span>
              <span className="text-[#4b6475] dark:text-accent-muted">{tr(clinic.ratingCount === 1 ? "pdReviewCount1" : "pdReviewCountN").replace("{n}", String(clinic.ratingCount))}</span>
            </button>
          ) : <p className="text-[12px] text-[#4b6475] dark:text-accent-muted">{tr("phNoRatingYet")}</p>}
          {distance !== null ? <span className="inline-flex items-center gap-1 text-[12px] text-[#3a5468] dark:text-accent-muted"><MapPin className="h-3.5 w-3.5 text-[#156b55] dark:text-primary" />{distance.toFixed(1)} km</span> : null}
        </div>
      </section>

      {/* Address, then phone | email on one row (as drawn), each with a mint icon disc */}
      <section className={cn(card, "rounded-[22px] px-3 py-1.5")}>
        <a href={directions} target="_blank" rel="noreferrer" className="flex min-h-[44px] items-center gap-2.5 py-1.5 text-[12.5px]/[1.35] text-[#24394d] dark:text-accent-muted">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eef8f3] text-[#156b55] dark:bg-primary/15 dark:text-primary"><MapPin className="h-4 w-4" /></span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{clinic.address}</span>
        </a>
        {clinic.phone || clinic.email ? (
          <div className="flex min-w-0 flex-wrap items-center border-t border-[#e8f0ed] dark:border-border">
            {clinic.phone ? (
              <a href={tel ?? undefined} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 py-1.5 pr-2 text-[12.5px] text-[#24394d] dark:text-accent-muted">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eef8f3] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Phone className="h-4 w-4" /></span><span className="truncate">{clinic.phone}</span>
              </a>
            ) : null}
            {clinic.email ? (
              <a href={`mailto:${clinic.email}`} className={cn("flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 py-1.5 text-[12.5px] text-[#24394d] dark:text-accent-muted", clinic.phone && "border-l border-[#e8f0ed] pl-2.5 dark:border-border")}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eef8f3] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Mail className="h-4 w-4" /></span><span className="truncate">{clinic.email}</span>
              </a>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Book Appointment full width; Call / Get Directions under it */}
      <div className="space-y-2.5">
        <button type="button" onClick={toBooking} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#156b55] px-4 text-[15px] font-semibold text-white shadow-[0_8px_18px_rgba(21,107,85,0.28)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]">
          <CalendarDays className="h-5 w-5 shrink-0" />{tr("pdBookAppt")}
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          {tel ? (
            <a href={tel} className="inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-full border border-[#cfe6dc] bg-surface px-2 text-[13.5px] font-semibold text-[#156b55] dark:border-border dark:text-primary">
              <Phone className="h-[18px] w-[18px] shrink-0" /><span className="min-w-0 truncate">{tr("phCall")}</span>
            </a>
          ) : null}
          <a href={directions} target="_blank" rel="noreferrer" className={cn("inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-full border border-[#cfe6dc] bg-surface px-2 text-[13.5px] font-semibold text-[#156b55] dark:border-border dark:text-primary", !tel && "col-span-2")}>
            <Navigation className="h-[18px] w-[18px] shrink-0" /><span className="min-w-0 truncate">{tr("pdGetDirections")}</span>
          </a>
        </div>
      </div>

      {/* Tabs: one white bar, the active tab solid green */}
      <div role="tablist" className={cn("-mx-4 flex gap-1.5 px-4 py-0.5", en ? "[&>*]:flex-1" : "overflow-x-auto [scrollbar-width:none]")}>
        {([["overview", PawPrint, "pcTabAbout"], ["services", Stethoscope, "phTab_services"], ["reviews", Star, "phTab_reviews"], ["photos", ImageIcon, "phTab_photos"]] as const).map(([k, Icon, label]) => {
          const on = tab === k;
          return (
            <button key={k} type="button" role="tab" aria-selected={on} onClick={() => setTab(k)}
              className={cn("relative inline-flex h-9 min-w-0 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2 text-[min(3vw,12.5px)] font-medium transition-colors",
                on ? "border-transparent bg-[#156b55] text-white shadow-sm dark:bg-primary dark:text-[#04211c]" : "border-[#e1ebe7] bg-surface text-[#123a48] shadow-[0_2px_8px_rgba(14,59,67,0.05)] dark:border-border dark:text-accent")}>
              <Icon className={cn("h-3.5 w-3.5 shrink-0", "max-[369px]:hidden")} />{tr(label)}
              {on ? <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-[2px] w-[44%] -translate-x-1/2 rounded-full bg-white/90" /> : null}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          <section className="relative isolate bg-[#f0faf7] dark:bg-surface-tertiary overflow-hidden rounded-[24px] shadow-[0_6px_20px_rgba(14,59,67,0.06)]" style={{ minHeight: "calc((100vw - 32px) * 0.3266)" }}>
            <img src={aboutArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-auto w-full select-none dark:hidden" />
            <div className="absolute inset-0 -z-20 hidden bg-surface-tertiary dark:block" />
            <div className="flex gap-2.5 py-3.5 pl-3.5 pr-[40%]">
              <Hospital aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
              <div className="min-w-0">
              <h2 className="text-[14.5px] font-bold text-[#123a48] dark:text-accent">{tr("pdAboutClinic")}</h2>
              <ExpandableText
                text={tr(vets === 1 ? "phAboutOneVet" : "phAboutVets").replace("{clinic}", clinic.name).replace("{n}", String(vets))}
                more={tr("pdReadMore")}
                less={tr("pdShowLess")}
                lines={3}
                left
              />
              </div>
            </div>
          </section>
          {services.length ? (
            <section className={cn(card, "rounded-[22px] px-3 pb-3 pt-2.5")}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-[#123a48] dark:text-accent"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#eef8f3] dark:bg-primary/15"><PawPrint className="h-4 w-4 fill-current text-[#156b55] dark:text-primary" /></span>{tr("phServicesTitle")}</h2>
                {services.length > 4 ? <button type="button" onClick={() => setTab("services")} className="inline-flex min-h-8 items-center gap-0.5 text-[12.5px] font-semibold text-[#123a48] dark:text-accent">{tr("aiSeeAll")}<ChevronRight className="h-4 w-4" /></button> : null}
              </div>
              <ul className="mt-2 grid grid-cols-4 gap-1.5">
                {services.slice(0, 4).map((sv) => {
                  const Icon = serviceIcon(sv);
                  return (
                    <li key={sv} className="flex min-w-0 flex-col items-center gap-1 text-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#eef8f3] dark:bg-surface-secondary"><Icon aria-hidden="true" className="h-5 w-5 text-[#156b55] dark:text-primary" strokeWidth={1.8} /></span>
                      <span className="line-clamp-2 w-full break-words text-[11px]/[1.25] text-[#123a48] dark:text-accent">{sv}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}


          {/* Map strip with "View on Map" (opens directions) */}
          <a href={directions} target="_blank" rel="noreferrer" className="relative block h-[110px] overflow-hidden rounded-[20px] border border-[#e3efea] bg-[#eef6f3] dark:border-border dark:bg-surface-secondary">
            {hasMap ? <MapStrip lat={clinic.latitude!} lng={clinic.longitude!} /> : <span className="absolute inset-y-0 left-4 flex max-w-[55%] items-center text-xs text-accent-subtle"><span className="line-clamp-2">{clinic.address}</span></span>}
            <span className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-semibold text-[#0e3b43] shadow-md dark:bg-surface dark:text-accent"><Navigation className="h-4 w-4" />{tr("pcViewOnMap")}</span>
            {hasMap ? <span className="absolute bottom-1 left-2 text-[10px] text-[#4b6475]">© OpenStreetMap</span> : null}
          </a>

          {/* Opening hours: one row, the week on demand (not in the design; owners need it before they go) */}
          <section className={cn(card, "px-3")}>
            <div className="flex items-start gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Clock className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-[13.5px] font-bold text-[#0e3b43] dark:text-accent">{tr("openingHours")}</p>
                  {hasOpeningHours(clinic.openingHours) && status.state !== "unknown" && (
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", status.state === "closed" ? "bg-danger-light text-danger-fg" : "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg")}>
                      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                      {status.state === "open" ? tr("closesAt").replace("{time}", formatTime(status.closesAt, locale)) : status.state === "always" ? tr("open24h") : tr("closedNow")}
                    </span>
                  )}
                </div>
                {!hasOpeningHours(clinic.openingHours) ? (
                  <p className="mt-0.5 text-xs text-accent-subtle">{tr("hoursNotAdded")}</p>
                ) : clinic.openingHours?.alwaysOpen ? (
                  <p className="mt-0.5 text-xs text-accent-subtle">{tr("open24hEveryDay")}</p>
                ) : (
                  <p className="mt-0.5 text-xs text-accent-subtle">
                    {summarizeHours(clinic.openingHours!, locale, tr("closedNow")).slice(0, 2).map((line) => `${line.days} ${line.time}`).join(" · ")}
                  </p>
                )}
              </div>
              {hasOpeningHours(clinic.openingHours) && (
                <button type="button" onClick={() => setAllHours((v) => !v)} aria-expanded={allHours} aria-label={tr(allHours ? "phHideHours" : "phAllHours")} className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#156b55] dark:text-primary">
                  <ChevronRight className={cn("h-5 w-5 transition-transform", allHours && "rotate-90")} />
                </button>
              )}
            </div>
            {allHours && <div className="border-t border-border py-3"><OpeningHoursTable hours={clinic.openingHours} /></div>}
          </section>

          <div id="clinic-book" className="scroll-mt-20">{booking}</div>
        </div>
      )}

      {tab === "services" && (
        <div className="space-y-3.5">
          <section className={cn(card, "p-4")}>
            <h2 className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("phServicesTitle")}</h2>
            {services.length ? (
              <ul className="mt-3 grid grid-cols-3 gap-2 min-[400px]:grid-cols-4">
                {services.map((s) => {
                  const Icon = serviceIcon(s);
                  return (
                    <li key={s} className={tile}>
                      <Icon aria-hidden="true" className="h-6 w-6 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
                      <span className="line-clamp-2 w-full break-words text-[11.5px]/[1.25] text-[#0e3b43] dark:text-accent">{s}</span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-2 text-[13px] text-accent-subtle">{tr("phNoServicesListed")}</p>}
          </section>
          <section className={cn(card, "p-4")}>
            <h2 className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("phVetsTitle")}</h2>
            {clinic.surgeons.length ? (
              <ul className="mt-3 divide-y divide-border">
                {clinic.surgeons.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <VetAvatar name={s.name} photoUrl={vetPhoto(s.userId)} className="h-12 w-12 shrink-0" />
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold text-accent">{s.name}</span>
                      <span className="block truncate text-xs text-accent-subtle">{[s.specialization, ...s.qualifications].filter(Boolean).join(" · ")}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[13px] text-accent-subtle">{tr("phNoVetsYet")}</p>}
            <button type="button" onClick={toBooking} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#156b55] text-[14px] font-semibold text-white dark:bg-primary"><CalendarDays className="h-4 w-4" />{tr("phBook")}</button>
          </section>
        </div>
      )}

      {tab === "reviews" && reviews}

      {tab === "photos" && (
        photos && photos.length ? (
          <ul className="grid grid-cols-2 gap-2">
            {photos.map((src, i) => (
              <li key={i}><button type="button" onClick={() => onOpenPhoto(i)} className="block aspect-[4/3] w-full overflow-hidden rounded-2xl"><img src={src} alt={i === 0 ? clinic.name : ""} className="h-full w-full object-cover" /></button></li>
            ))}
          </ul>
        ) : (
          <section className={cn(card, "flex flex-col items-center gap-2 px-4 py-8 text-center")}>
            <ImageIcon className="h-8 w-8 text-accent-faint" />
            <p className="text-[13px] text-accent-subtle">{tr("phNoPhotos")}</p>
          </section>
        )
      )}
    </div>
  );
}

/** Two (or `lines`) lines of text with "Read More" / "Show less" in place — the toggle only appears when the text is cut off. */
function ExpandableText({ text, more, less, lines = 2, left }: { text: string; more: string; less: string; lines?: 2 | 3; left?: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [clamped, setClamped] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [text, open]);
  return (
    <>
      <p ref={ref} className={cn("mt-1 text-[12.5px]/[1.45] text-[#24485a] dark:text-accent-muted", !open && (lines === 3 ? "line-clamp-3" : "line-clamp-2"))}>{text}</p>
      {(clamped || open) && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={cn("mt-0.5 flex items-center gap-1 py-1.5 text-[12.5px] font-semibold", "text-[#156b55] dark:text-primary", left ? "mr-auto" : "ml-auto")}>
          {open ? less : more}<ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
      )}
    </>
  );
}

export function Fact({ icon: Icon, title, detail, onClick }: { icon: typeof Star; title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 flex-col items-center gap-0.5 px-1.5 text-center">
      <Icon className="h-5 w-5 fill-[#156b55]/15 text-[#156b55] dark:text-primary" />
      <span className="mt-0.5 w-full truncate text-[14px] font-bold text-[#0e3b43] dark:text-accent">{title}</span>
      <span className="w-full truncate text-[12.5px] text-[#4b6475] dark:text-accent-muted">{detail}</span>
    </button>
  );
}

/** Main photo with three thumbnails beside it, a tag ("Main clinic" by default) and the photo count. */
export function Gallery({ photos, name, onOpen, tr, tag, pills, className }: {
  photos: string[] | null; name: string; onOpen: (i: number) => void; tr: (k: string) => string; tag?: ReactNode;
  /** Labels in dark rounded pills (Pet Boarding design) instead of plain text on the fade. */
  pills?: boolean;
  /** Height override for the gallery row. */
  className?: string;
}) {
  const label = pills ? "rounded-full bg-slate-900/55 px-2.5 py-1 backdrop-blur-[2px]" : "";
  if (photos === null) return <div className="aspect-[16/10] w-full animate-pulse rounded-[18px] bg-surface-tertiary" />;
  if (photos.length === 0) return <div aria-hidden="true" className="h-28 w-full overflow-hidden rounded-[18px]"><PlaceCover alt="" /></div>;
  const thumbs = photos.slice(1, 4);
  return (
    <div className={cn("grid h-[150px] gap-1.5 min-[400px]:h-[164px]", thumbs.length ? "grid-cols-[minmax(0,2.55fr)_minmax(0,1fr)]" : "grid-cols-1", className)}>
      <button type="button" onClick={() => onOpen(0)} className="relative overflow-hidden rounded-[18px]" aria-label={name}>
        <img src={photos[0]} alt={name} className="h-full w-full object-cover" />
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-900/65 to-transparent" />
        {tag === null ? null : <span className={cn("absolute bottom-2 left-2.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-white", label)}>{tag ?? <><MapPin className="h-4 w-4 fill-white text-slate-700" />{tr("pdMainClinic")}</>}</span>}
        <span className={cn("absolute bottom-2 right-2.5 inline-flex items-center gap-1 text-[13px] font-semibold text-white", label)}><ImageIcon className="h-4 w-4" />1 / {photos.length}</span>
      </button>
      {thumbs.length > 0 && (
        <div className="grid min-h-0 gap-1.5" style={{ gridTemplateRows: `repeat(${thumbs.length}, minmax(0, 1fr))` }}>
          {thumbs.map((src, i) => (
            <button key={i} type="button" onClick={() => onOpen(i + 1)} className="relative min-h-0 overflow-hidden rounded-[14px]">
              <img src={src} alt="" className="h-full w-full object-cover" />
              {i === thumbs.length - 1 && photos.length > 4 && <span className="absolute inset-0 flex items-center justify-center bg-slate-900/50 text-sm font-semibold text-white">+{photos.length - 4}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A small OpenStreetMap preview (four tiles around the clinic) with a pin; tapping opens directions. */
export function MiniMap({ lat, lng }: { lat: number; lng: number }) {
  const z = 15;
  const n = 2 ** z;
  const fx = ((lng + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const x0 = Math.floor(fx - 0.5);
  const y0 = Math.floor(fy - 0.5);
  const px = (fx - x0) * 256;
  const py = (fy - y0) * 256;
  return (
    <span aria-hidden="true" className="relative block h-[68px] w-[68px] shrink-0 overflow-hidden rounded-2xl bg-surface-tertiary">
      <span className="absolute left-1/2 top-1/2 block h-[512px] w-[512px]" style={{ transform: `translate(${-px}px, ${-py}px)` }}>
        {[0, 1].map((dy) => [0, 1].map((dx) => (
          <img key={`${dx}${dy}`} src={`https://tile.openstreetmap.org/${z}/${x0 + dx}/${y0 + dy}.png`} alt="" loading="lazy" className="absolute h-64 w-64 max-w-none" style={{ left: dx * 256, top: dy * 256 }} />
        )))}
      </span>
      <MapPin className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-full fill-danger text-white drop-shadow" />
    </span>
  );
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** An icon for a service name the clinic typed (paw when nothing fits). */
function serviceIcon(name: string): LucideIcon {
  const s = name.toLowerCase();
  if (/vacc|immun/.test(s)) return Syringe;
  if (/groom|bath/.test(s)) return Scissors;
  if (/surg|operat/.test(s)) return BriefcaseMedical;
  if (/emerg|urgent|24/.test(s)) return Siren;
  if (/lab|diagn|test/.test(s)) return Microscope;
  if (/x-?ray|imag|scan|ultra/.test(s)) return ScanLine;
  if (/dent|teeth/.test(s)) return Smile;
  if (/ortho|bone|fract/.test(s)) return Bone;
  if (/general|consult|check|medic/.test(s)) return Stethoscope;
  return PawPrint;
}


/** The clinic's main photo, full width; a count pill when there are more (tap opens the viewer). */
function HeroPhoto({ photos, name, onOpen, compact }: { photos: string[] | null; name: string; onOpen: (i: number) => void; compact?: boolean }) {
  if (photos === null) return <div className={cn("w-full animate-pulse rounded-[22px] bg-surface-tertiary", compact ? "h-full min-h-[120px]" : "aspect-[4/3]")} />;
  if (photos.length === 0) return <div aria-hidden="true" className={cn("w-full overflow-hidden rounded-[22px]", compact ? "h-full min-h-[120px]" : "h-[36vw] max-h-[170px]")}><PlaceCover alt="" /></div>;
  return (
    // The whole photo, never cropped: a blurred copy fills the frame behind it when its shape differs.
    <button type="button" onClick={() => onOpen(0)} aria-label={name} className={cn("relative block w-full overflow-hidden bg-slate-900", compact ? "h-full min-h-[120px] rounded-[18px]" : "aspect-[16/10] rounded-[22px]")}>
      <img src={photos[0]} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-xl" />
      <img src={photos[0]} alt={name} className="relative h-full w-full object-contain" />
      {photos.length > 1 && <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-slate-900/55 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-[2px]"><ImageIcon className="h-3.5 w-3.5" />{photos.length}</span>}
    </button>
  );
}

/** A wide OpenStreetMap strip centred on the clinic (nine tiles around it) with the design's green pin. */
export function MapStrip({ lat, lng, glyph = "plus" }: { lat: number; lng: number; glyph?: "plus" | "paw" }) {
  const z = 14;
  const n = 2 ** z;
  const fx = ((lng + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const tx = Math.floor(fx);
  const ty = Math.floor(fy);
  return (
    <span aria-hidden="true" className="absolute inset-0 block">
      <span className="absolute left-1/2 top-1/2 block">
        {[-1, 0, 1].map((dy) => [-1, 0, 1].map((dx) => (
          <img key={`${dx}${dy}`} src={`https://tile.openstreetmap.org/${z}/${tx + dx}/${ty + dy}.png`} alt="" loading="lazy" className="absolute h-64 w-64 max-w-none opacity-90 dark:opacity-60" style={{ left: (tx + dx - fx) * 256, top: (ty + dy - fy) * 256 }} />
        )))}
      </span>
      <span className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1d6fb0]/15" />
      <svg viewBox="0 0 24 30" className="absolute left-1/2 top-1/2 h-9 w-[29px] -translate-x-1/2 -translate-y-full drop-shadow">
        <path d="M12 0C5.4 0 0 5.2 0 11.7 0 20 12 30 12 30s12-10 12-18.3C24 5.2 18.6 0 12 0z" fill="#156b55" />
        <circle cx="12" cy="11.5" r="7" fill="#fff" />
        {glyph === "plus"
          ? <path d="M12 7.5v8M8 11.5h8" stroke="#156b55" strokeWidth="2.4" strokeLinecap="round" />
          : <g fill="#156b55"><ellipse cx="12" cy="13.6" rx="2.6" ry="2.1" /><circle cx="8.9" cy="10.6" r="1.1" /><circle cx="10.9" cy="9.1" r="1.1" /><circle cx="13.1" cy="9.1" r="1.1" /><circle cx="15.1" cy="10.6" r="1.1" /></g>}
      </svg>
    </span>
  );
}
