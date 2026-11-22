import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight, Camera, CalendarDays, ChevronDown, ChevronRight, Clock, Home, Hospital, Image as ImageIcon, Mail, Map as MapIcon, MapPin, Navigation, PawPrint, Phone, Settings, ShieldCheck, Star, Stethoscope,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { formatTime, hasOpeningHours, openStatus, summarizeHours } from "../../lib/opening-hours";
import type { OpeningHours } from "../../lib/opening-hours";
import { OpeningHoursTable } from "../OpeningHours";
import { PlaceCover } from "../boarding/BoardingUI";
import { VetAvatar } from "../VetAvatar";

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

  return (
    <div className="-mx-4 -mt-20 space-y-3 bg-gradient-to-b from-[#f3fcf8] to-transparent bg-[length:100%_240px] bg-no-repeat px-4 pt-20 dark:from-surface">
      <Gallery photos={photos} name={clinic.name} onOpen={onOpenPhoto} tr={tr} />

      {/* Name, rating, contact and actions */}
      <section className={cn(card, "p-3")}>
        <div className="flex items-start justify-between gap-2">
          <h1 className="min-w-0 flex-1 text-[17px]/[1.3] font-bold text-[#0e3b43] dark:text-accent">{clinic.name}</h1>
          {openLabel && language === "en" && (
            <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold", status.state === "closed" ? "bg-danger-light text-danger-fg" : "bg-[#e3f5ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg")}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />{openLabel}
            </span>
          )}
        </div>
        {(clinic.ratingCount || services.length || (openLabel && language !== "en")) ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {clinic.ratingCount && clinic.ratingAvg !== undefined ? (
              <button type="button" onClick={() => setTab("reviews")} className="inline-flex items-center gap-1 text-[14px]">
                <Star className="h-[18px] w-[18px] fill-star text-star" />
                <span className="font-bold text-[#0e3b43] dark:text-accent">{clinic.ratingAvg.toFixed(1)}</span>
                <span className="text-[#4b6475] dark:text-accent-muted">{tr(clinic.ratingCount === 1 ? "pdReviewCount1" : "pdReviewCountN").replace("{n}", String(clinic.ratingCount))}</span>
              </button>
            ) : null}
            {services.slice(0, 2).map((s) => <span key={s} className="rounded-full bg-[#e6f1fb] px-3 py-1 text-[13px] font-medium text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg">{s}</span>)}
            {/* Sinhala/Tamil "Open now" is long: beside the name it squeezed the name into four lines */}
            {openLabel && language !== "en" && (
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", status.state === "closed" ? "bg-danger-light text-danger-fg" : "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg")}>
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{openLabel}
              </span>
            )}
          </div>
        ) : null}

        {/* Address | phone | email on one row, as in the design (the address takes a second row
            when there is no room beside the phone and email). */}
        <div className="mt-3 flex flex-wrap items-center gap-y-2 text-xs text-[#24485a] dark:text-accent-muted">
          <p className={cn("flex min-w-0 items-start gap-1.5", clinic.phone && clinic.email ? "basis-full min-[400px]:basis-[40%] min-[400px]:pr-2" : "flex-1 pr-2")}><MapPin className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#1b6f5e] dark:text-primary" /><span className="leading-snug">{clinic.address}</span></p>
          {clinic.phone ? <a href={tel ?? undefined} className={cn("flex min-w-0 items-center gap-1.5 pr-2", clinic.email && "flex-1 min-[400px]:flex-none min-[400px]:border-l min-[400px]:border-[#dfeae6] min-[400px]:pl-2 dark:border-border", !clinic.email && "border-l border-[#dfeae6] pl-2 dark:border-border")}><Phone className="h-4 w-4 shrink-0 text-[#1b6f5e] dark:text-primary" /><span className="truncate">{clinic.phone}</span></a> : null}
          {clinic.email ? <a href={`mailto:${clinic.email}`} className="flex min-w-0 flex-1 items-center gap-1.5 border-l border-[#dfeae6] pl-2 dark:border-border"><Mail className="h-4 w-4 shrink-0 text-[#1b6f5e] dark:text-primary" /><span className="truncate">{clinic.email}</span></a> : null}
        </div>

        {/* Sinhala and Tamil labels are longer: Book takes its own row there. */}
        <div className={cn("mt-3 gap-1.5", language === "en" ? "grid grid-cols-2 [&>*:first-child]:col-span-2 min-[400px]:flex min-[400px]:gap-1 min-[400px]:[&>*]:flex-auto" : "grid grid-cols-2 [&>*:first-child]:col-span-2")}>
          <button type="button" onClick={toBooking} className="inline-flex h-11 min-w-0 items-center justify-center gap-1 rounded-full bg-[#1b6f5e] px-2.5 text-xs font-semibold leading-tight text-white shadow-[0_4px_10px_rgba(17,115,101,0.25)] active:scale-[0.98] dark:bg-primary">
            <CalendarDays className="h-4 w-4 shrink-0" /><span className={cn("min-w-0 text-center", language === "en" && "whitespace-nowrap")}>{tr("pdBookAppt")}</span><ArrowRight className="h-4 w-4 shrink-0 max-[399px]:hidden" />
          </button>
          {tel ? (
            <a href={tel} className="inline-flex h-11 min-w-0 items-center justify-center gap-1 rounded-full border border-[#cfe2db] bg-surface px-2.5 text-xs font-semibold text-[#1b6f5e] dark:border-border dark:text-primary">
              <Phone className="h-4 w-4 shrink-0" />{tr("phCall")}
            </a>
          ) : <span />}
          <a href={directions} target="_blank" rel="noreferrer" className="inline-flex h-11 min-w-0 items-center justify-center gap-1 rounded-full border border-[#cfe2db] bg-surface px-2.5 text-xs font-semibold text-[#1b6f5e] dark:border-border dark:text-primary">
            <Navigation className="h-4 w-4 shrink-0" /><span className="min-w-0 whitespace-nowrap">{tr("pdGetDirections")}</span>
          </a>
        </div>
      </section>

      {/* Tabs */}
      <div role="tablist" className={cn("flex items-stretch gap-0.5 rounded-[18px] border border-[#e8f0ed] bg-surface p-1 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border", language !== "en" && "overflow-x-auto [scrollbar-width:none]")}>
        {([["overview", Home], ["services", Stethoscope], ["reviews", Star], ["photos", Camera]] as const).map(([k, Icon], i, all) => {
          const on = tab === k;
          const nextOn = all[i + 1] && tab === all[i + 1][0];
          return (
            <button key={k} type="button" role="tab" aria-selected={on} onClick={() => setTab(k)}
              className={cn("relative flex min-w-0 flex-auto items-center justify-center gap-1 rounded-[14px] px-1.5 text-[12.5px] font-semibold leading-tight transition-colors",
                language === "en" ? "h-10" : "h-10 flex-none whitespace-nowrap px-3 text-xs",
                on ? "bg-[#1b6f5e] text-white shadow-sm dark:bg-primary" : "text-[#0e3b43] dark:text-accent")}>
              <Icon className={cn("h-4 w-4 shrink-0", on ? "text-white" : "text-[#1b6f5e] max-[389px]:hidden dark:text-primary")} />
              <span className="whitespace-nowrap">{tr(`phTab_${k}`)}</span>
              {on ? <span aria-hidden="true" className="absolute inset-x-4 bottom-1 h-0.5 rounded-full bg-white/70" /> : null}
              {!on && !nextOn && i < all.length - 1 ? <span aria-hidden="true" className="absolute -right-px top-1/2 h-5 w-px -translate-y-1/2 bg-[#e3efea] dark:bg-border" /> : null}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="space-y-3">
          <section className={cn(card, "flex gap-3 bg-[#f4faf8] p-3.5 dark:bg-surface")}>
            <Hospital aria-hidden="true" className="mt-0.5 h-8 w-8 shrink-0 text-[#1b6f5e] dark:text-primary" strokeWidth={1.8} />
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("pdAboutClinic")}</h2>
              <ExpandableText
                text={`${tr(vets === 1 ? "phAboutOneVet" : "phAboutVets").replace("{clinic}", clinic.name).replace("{n}", String(vets))}${services.length ? ` ${tr("phAboutServices").replace("{services}", services.join(", "))}` : ""}`}
                more={tr("pdReadMore")}
                less={tr("pdShowLess")}
              />
            </div>
          </section>

          {/* Facts as one soft strip (no boxes): vets · services · rating */}
          <section className={cn(card, "grid grid-cols-3 divide-x divide-[#e3efea] px-1 py-3 dark:divide-border")}>
            <Fact icon={PawPrint} title={vets === 1 ? tr("pdOneVet") : tr("pdNVets").replace("{n}", String(vets))} detail={clinic.surgeons[0]?.name ?? tr("phNoVetsYet")} onClick={() => setTab("services")} />
            <Fact icon={Settings} title={services.length === 1 ? tr("pdOneService") : tr("pdNServices").replace("{n}", String(services.length))} detail={services[0] ?? tr("phGeneralCare")} onClick={() => setTab("services")} />
            <Fact icon={Star} title={clinic.ratingCount && clinic.ratingAvg !== undefined ? `${clinic.ratingAvg.toFixed(1)} / 5` : tr("phNoRatingYet")} detail={clinic.ratingCount ? tr(clinic.ratingCount === 1 ? "phOneReview" : "phNReviews").replace("{n}", String(clinic.ratingCount)) : tr("phFromVisits")} onClick={() => setTab("reviews")} />
          </section>

          {/* Hours and location as two rows of one card */}
          <section className={cn(card, "divide-y divide-border px-3")}>
            <div className="flex items-start gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><Clock className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-[13.5px] font-bold text-[#0e3b43] dark:text-accent">{tr("openingHours")}</p>
                  {hasOpeningHours(clinic.openingHours) && status.state !== "unknown" && (
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", status.state === "closed" ? "bg-danger-light text-danger-fg" : "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg")}>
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
                <button type="button" onClick={() => setAllHours((v) => !v)} aria-expanded={allHours} aria-label={tr(allHours ? "phHideHours" : "phAllHours")} className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#1b6f5e] dark:text-primary">
                  <ChevronRight className={cn("h-5 w-5 transition-transform", allHours && "rotate-90")} />
                </button>
              )}
            </div>
            {allHours && <div className="py-3"><OpeningHoursTable hours={clinic.openingHours} /></div>}
            <a href={directions} target="_blank" rel="noreferrer" className="flex items-center gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><MapPin className="h-[18px] w-[18px]" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold text-[#0e3b43] dark:text-accent">{tr("phLocation")}</span>
                <span className="block line-clamp-2 text-xs leading-snug text-accent-subtle">{clinic.address}</span>
                <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1b6f5e] dark:text-primary"><MapIcon className="h-3.5 w-3.5" />{tr("phViewMap")}</span>
                {hasMap ? <span className="block text-xs text-accent-faint">© OpenStreetMap</span> : null}
              </span>
              {hasMap ? <MiniMap lat={clinic.latitude!} lng={clinic.longitude!} /> : null}
            </a>
          </section>


          <div id="clinic-book" className="scroll-mt-20">{booking}</div>
        </div>
      )}

      {tab === "services" && (
        <div className="space-y-3.5">
          <section className={cn(card, "p-4")}>
            <h2 className="text-[15px] font-bold text-[#0e3b43] dark:text-accent">{tr("phServicesTitle")}</h2>
            {services.length ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {services.map((s) => <li key={s} className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f4ee] px-3 py-1.5 text-[13px] font-medium text-[#17734f] dark:bg-success/15 dark:text-success-fg"><ShieldCheck className="h-4 w-4" />{s}</li>)}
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
            <button type="button" onClick={toBooking} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1b6f5e] text-[14px] font-semibold text-white dark:bg-primary"><CalendarDays className="h-4 w-4" />{tr("phBook")}</button>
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

/** Two lines of text with "Read More" / "Show less" in place — the toggle only appears when the text is cut off. */
function ExpandableText({ text, more, less }: { text: string; more: string; less: string }) {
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
      <p ref={ref} className={cn("mt-1 text-[13px] leading-snug text-[#24485a] dark:text-accent-muted", !open && "line-clamp-2")}>{text}</p>
      {(clamped || open) && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="ml-auto mt-0.5 flex items-center gap-1 py-1.5 text-[13px] font-semibold text-[#1b6f5e] dark:text-primary">
          {open ? less : more}<ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
      )}
    </>
  );
}

export function Fact({ icon: Icon, title, detail, onClick }: { icon: typeof Star; title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 flex-col items-center gap-0.5 px-1.5 text-center">
      <Icon className="h-5 w-5 fill-[#1b6f5e]/15 text-[#1b6f5e] dark:text-primary" />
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
