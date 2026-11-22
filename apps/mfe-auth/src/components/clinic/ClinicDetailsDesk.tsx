import { useState, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, BriefcaseMedical, CalendarDays, Camera, ChevronDown, Clock, Heart, Home, Hospital, Mail, MapPin, PawPrint, Phone, Star, Stethoscope, Syringe, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { dayName, formatTime, hasOpeningHours, openStatus, summarizeHours } from "../../lib/opening-hours";
import { ClinicMap } from "../ClinicMap";
import { OpeningHoursTable } from "../OpeningHours";
import { PlaceCover } from "../boarding/BoardingUI";
import { SolidPaw } from "../ui/solid-paw";
import { VetAvatar } from "../VetAvatar";
import headerArt from "../../assets/images/clinic-desk-art.webp";
import aboutArt from "../../assets/images/clinic-about-art.webp";
import type { PhoneClinic } from "./PhoneClinicDetails";

/**
 * Desktop clinic page ("SathSuwā Veterinary Clinic Details.png"): full-width header, photos, tabs, Clinic Information
 * and Book an Appointment. Artwork is cut from the PNG; the services, rating, contact details and hours are the
 * clinic's own. The design's description and its five sample services are not copied.
 */

type Tab = "overview" | "services" | "reviews" | "location" | "contact" | "book";
const NAVY = "text-[#0b2a4c] dark:text-accent";
const BODY = "text-[#24456b] dark:text-accent-muted";
const GREEN = "text-[#0f7f69] dark:text-primary";
const CARD = "rounded-[24px] bg-white shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:bg-surface";
const DISC = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#dff5ec] text-[#0f7f69] dark:bg-primary/15 dark:text-primary";
const CTA = "bg-[#0b7864] text-white shadow-[0_6px_14px_rgba(11,120,100,0.18)] hover:brightness-110 dark:bg-primary";

function PinSolid({ className }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className}><path fill="currentColor" fillRule="evenodd" d="M12 1.8a7.9 7.9 0 0 0-7.9 7.9c0 5.6 6.2 11 7.3 12a.9.9 0 0 0 1.2 0c1.1-1 7.3-6.4 7.3-12A7.9 7.9 0 0 0 12 1.8zm0 10.7a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 0 1 0 5.8z" /></svg>;
}

function CalendarSolid({ className }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className}><path fill="currentColor" fillRule="evenodd" d="M7 1.2a1 1 0 0 1 1 1v1.200h8V2.200a1 1 0 1 1 2 0v1.200h1a2.800 2.800 0 0 1 2.800 2.800v13.400a2.800 2.800 0 0 1-2.800 2.800H5a2.800 2.800 0 0 1-2.800-2.800V6.200A2.800 2.800 0 0 1 5 3.400h1V2.200a1 1 0 0 1 1-1zM4.200 9.400v10c0 .5.4.9.9.9h13.800c.5 0 .9-.4.9-.9v-10zM6.600 11.500h2.600v2.600H6.600zm4.100 0h2.600v2.600h-2.600zm4.100 0h2.600v2.600h-2.600zM6.600 15.700h2.600v2.600H6.600zm4.100 0h2.600v2.600h-2.600z" /></svg>;
}

function serviceIcon(name: string): LucideIcon | typeof SolidPaw {
  const n = name.toLowerCase();
  if (/vaccin/.test(n)) return Syringe;
  if (/surg/.test(n)) return BriefcaseMedical;
  if (/emerg/.test(n)) return PawPrint;
  if (/general|check/.test(n)) return SolidPaw;
  return Stethoscope;
}
const TINT = ["bg-[#e6f7ef]", "bg-[#ebf4fd]", "bg-[#e6f5f5]", "bg-[#f2f0fd]", "bg-[#e9f5fa]"];

/** The cover and up to four more photos; the layout follows how many the clinic has. */
function Photos({ photos, name, onOpen, tr }: { photos: string[] | null; name: string; onOpen: (i: number) => void; tr: (k: string) => string }) {
  if (photos === null) return <div className="h-[217px] animate-pulse rounded-[20px] bg-surface-tertiary" />;
  if (photos.length === 0) return <div aria-hidden="true" className="h-[150px] overflow-hidden rounded-[20px]"><PlaceCover alt="" /></div>;
  const rest = photos.slice(1, 5);
  return (
    <div className={cn("grid gap-[13px]", photos.length === 1 ? "h-[280px] grid-cols-1" : "h-[217px]", rest.length > 2 ? "grid-cols-2" : rest.length > 0 && "grid-cols-[minmax(0,2fr)_minmax(0,1fr)]")}>
      <button type="button" onClick={() => onOpen(0)} className="group relative min-h-0 overflow-hidden rounded-[20px]">
        <img src={photos[0]} alt={name} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-[14px] bg-[#1d2b41]/85 px-3 py-1.5 text-[15px] font-medium text-white"><Camera className="h-[18px] w-[18px]" />{tr("dkViewPhotos").replace("{n}", String(photos.length))}</span>
      </button>
      {rest.length > 0 && (
        <div className={cn("grid min-h-0 gap-[13px]", rest.length >= 3 ? "grid-cols-2 grid-rows-2" : rest.length === 2 ? "grid-rows-2" : "grid-rows-1")}>
          {rest.map((src, i) => (
            <button key={i} type="button" onClick={() => onOpen(i + 1)} aria-label={`${name} ${i + 2}`} className={cn("group relative min-h-0 overflow-hidden rounded-[16px]", rest.length === 3 && i === 2 && "col-span-2")}>
              <img src={src} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
              {i === rest.length - 1 && photos.length > 5 && <span className="absolute inset-0 flex items-center justify-center bg-slate-900/45 text-[17px] font-semibold text-white">+{photos.length - 5}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ClinicDetailsDesk({ clinic, photos, onOpenPhoto, vetPhoto, booking, reviews, initialTab = "overview", onBack }: {
  clinic: PhoneClinic;
  photos: string[] | null;
  onOpenPhoto: (index: number) => void;
  vetPhoto: (userId?: string) => string | undefined;
  /** The vet / pet / time picker and Book button. */
  booking: ReactNode;
  reviews: ReactNode;
  initialTab?: Tab;
  onBack: () => void;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const latin = language === "en";
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [hoursOpen, setHoursOpen] = useState(false);
  const status = openStatus(clinic.openingHours);
  const hasMap = typeof clinic.latitude === "number" && typeof clinic.longitude === "number";
  const directions = hasMap ? `https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.address)}`;
  const tel = clinic.phone ? `tel:${clinic.phone.replace(/\s/g, "")}` : null;
  const services = clinic.specializations;
  const vets = clinic.surgeons.length;
  const upper = (s: string) => s.replace(/\b(am|pm)\b/g, (m) => m.toUpperCase());
  const time = (hhmm: string) => upper(formatTime(hhmm, locale));
  const book = () => {
    setTab("book");
    requestAnimationFrame(() => document.getElementById("clinic-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const about = tr(vets === 1 ? "phAboutOneVet" : "phAboutVets").replace("{n}", String(vets)).split("{clinic}");
  const serviceTiles = (
    <ul className="mt-3 grid grid-cols-3 gap-3.5 2xl:grid-cols-5">
      {services.map((s, i) => {
        const Icon = serviceIcon(s);
        return (
          <li key={s} className={cn("flex min-h-[93px] flex-col items-center justify-center gap-1.5 rounded-[18px] px-3 py-3 text-center dark:bg-surface-tertiary", TINT[i % TINT.length])}>
            <Icon className={cn("h-7 w-7", Icon === SolidPaw ? GREEN : NAVY)} />
            <span className={cn("text-[15.5px]/[1.2] font-semibold [overflow-wrap:anywhere]", NAVY)}>{s}</span>
          </li>
        );
      })}
    </ul>
  );
  const heading = (Icon: LucideIcon, text: string, solid?: boolean) => (
    <h3 className={cn("flex items-center gap-[18px] text-[19px] font-bold", NAVY)}><Icon className={cn("h-[25px] w-[25px] shrink-0", GREEN, solid && "fill-current")} strokeWidth={1.9} />{text}</h3>
  );
  const contacts = [
    tel ? { icon: Phone, text: clinic.phone, href: tel, label: tr("phCall"), solid: true } : null,
    clinic.email ? { icon: Mail, text: clinic.email, href: `mailto:${clinic.email}`, label: tr("dkEmail"), solid: false } : null,
  ].filter((c) => c !== null);

  return (
    <div className="relative">
      {/* Full-width header, up to the top of the page */}
      <header className="relative isolate -mx-8 -mt-[76px] min-h-[231px] overflow-hidden bg-[#f7fcfb] px-8 pb-5 pt-[18px] dark:bg-surface min-[1700px]:rounded-b-[28px]">
        <img src={headerArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 -right-[220px] -z-10 h-full w-[1392px] max-w-none select-none object-cover object-right-bottom [mask-image:linear-gradient(to_right,transparent_44%,#000_50%)] dark:opacity-40 xl:-right-[160px] min-[1400px]:-right-[60px] min-[1600px]:right-0 min-[1600px]:w-full min-[1600px]:min-w-[1392px] min-[1600px]:[mask-image:none]" />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 hidden w-[60%] bg-gradient-to-r from-surface via-surface/85 to-transparent dark:block" />
        <button type="button" onClick={onBack} className={cn("-ml-1 inline-flex min-h-10 items-center gap-4 rounded-full pr-3 text-[16.5px] font-medium hover:text-[#0f7f69]", NAVY)}><ArrowLeft className="h-[22px] w-[22px]" />{tr("dkBackClinics")}</button>
        <div className="mt-2.5 flex items-start gap-[22px] pl-1">
          <span className="hidden h-[clamp(68px,5.9vw,98px)] w-[clamp(68px,5.9vw,98px)] shrink-0 items-center justify-center rounded-full bg-[#d7f4e9] text-[#0d4a58] dark:bg-primary/15 dark:text-primary xl:flex"><Hospital className="h-[54%] w-[54%]" strokeWidth={1.8} /></span>
          <div className="min-w-0 max-w-[270px] pt-3 xl:max-w-[330px] min-[1400px]:max-w-[360px] min-[1600px]:max-w-[450px]">
            <h2 className={cn("font-bold tracking-[-0.005em] [overflow-wrap:anywhere]", latin ? "text-[clamp(20px,1.79vw,30px)]/[1.14]" : "text-[clamp(18px,1.6vw,27px)]/[1.2]", NAVY)}>{clinic.name}</h2>
            <p className={cn("mt-2", latin ? "text-[clamp(15px,1.14vw,19px)]/[1.35] min-[1600px]:whitespace-nowrap" : "text-[14px]/[1.4]", "text-[#4a6480] dark:text-accent-muted")}>{tr("dkTrustedCare")}{" "}<Heart aria-hidden="true" className="inline h-5 w-5 align-[-0.2em] text-[#0d3f5c] dark:text-primary" /></p>
            {(clinic.ratingCount || services.length) ? (
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5">
                {clinic.ratingCount && clinic.ratingAvg !== undefined ? (
                  <button type="button" onClick={() => setTab("reviews")} className="inline-flex items-center gap-2 text-[17px]"><Star className="h-[21px] w-[21px] fill-star text-star" /><span className={cn("font-semibold", NAVY)}>{clinic.ratingAvg.toFixed(1)}</span><span className="text-[#4a6480] dark:text-accent-muted">{tr(clinic.ratingCount === 1 ? "dkReview1" : "dkReviewN").replace("{n}", String(clinic.ratingCount))}</span></button>
                ) : null}
                {services.slice(0, 2).map((s) => <span key={s} className="inline-flex items-center gap-1.5 rounded-full bg-[#d7f4e9] px-2.5 py-0.5 text-[14.5px] font-semibold text-[#0f7a66] dark:bg-success/15 dark:text-success-fg"><BadgeCheck className="h-[18px] w-[18px] fill-[#0f8a6e] text-[#d7f4e9] dark:fill-success dark:text-surface" />{s}</span>)}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mt-[18px] grid gap-x-5 gap-y-5 xl:grid-cols-[minmax(0,1fr)_340px] min-[1500px]:grid-cols-[minmax(0,1fr)_429px]">
        <div className="min-w-0">
          <Photos photos={photos} name={clinic.name} onOpen={onOpenPhoto} tr={tr} />

          <div id="clinic-tabs" role="tablist" className="mt-5 flex scroll-mt-4 flex-wrap gap-x-1.5 rounded-[24px] bg-white p-2 pl-0.5 shadow-[0_4px_16px_rgba(14,59,67,0.05)] dark:bg-surface">
            {([["overview", Home, "phTab_overview"], ["services", PawPrint, "phTab_services"], ["reviews", Star, "phTab_reviews"], ["location", MapPin, "dkTabLocation"], ["contact", Mail, "dkTabContact"]] as const).map(([k, Icon, label]) => {
              const on = tab === k;
              return (
                <button key={k} type="button" role="tab" aria-selected={on} onClick={() => setTab(k)}
                  className={cn("relative inline-flex min-h-10 items-center justify-center gap-2.5 rounded-full text-[16px] font-medium transition", latin ? "px-[28px] max-[1499px]:px-4 max-[1499px]:text-[15px] xl:max-[1399px]:gap-1.5 xl:max-[1399px]:px-2.5 xl:max-[1399px]:text-[14px]" : "px-3.5 text-[14px] xl:max-[1499px]:gap-1.5 xl:max-[1499px]:px-2.5 xl:max-[1499px]:text-[13px]",
                    on ? "bg-[#15876f] text-white dark:bg-primary" : cn("hover:bg-[#eef8f4] dark:hover:bg-surface-tertiary", NAVY),
                    "after:absolute after:inset-x-0 after:-bottom-2 after:h-1", on ? "after:bg-[#119475] dark:after:bg-primary" : "after:bg-transparent")}>
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={2} />{tr(label)}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            {tab === "overview" && (
              <section className={cn(CARD, "px-[18px] pb-[18px] pt-3.5")}>
                <div className="relative isolate min-h-[135px]">
                  <img src={aboutArt} alt="" aria-hidden="true" className="pointer-events-none absolute right-0 top-0 -z-10 hidden h-[135px] w-auto select-none min-[1400px]:block dark:!hidden" />
                  <div className="pt-2 min-[1400px]:pr-[270px]">
                    {heading(Heart, tr("dkAboutClinic"), true)}
                    <p className={cn("mt-4 text-[16px]/[1.45]", BODY)}>
                      {vets === 0 ? <><b className={cn("font-semibold", NAVY)}>{clinic.name}</b>: {tr("phNoVetsYet")}</> : about.map((part, i) => <span key={i}>{i > 0 && <b className={cn("font-semibold", NAVY)}>{clinic.name}</b>}{part}</span>)}
                    </p>
                  </div>
                </div>
                <div className="mt-2 border-t border-[#dfeeea] pt-5 dark:border-border">
                  {heading(Star, tr("dkKeyServices"))}
                  {services.length ? serviceTiles : <p className={cn("mt-3 text-[15px]", BODY)}>{tr("phNoServicesListed")}</p>}
                </div>
              </section>
            )}
            {tab === "services" && (
              <section className={cn(CARD, "space-y-6 p-5")}>
                <div>{heading(Star, tr("phServicesTitle"))}{services.length ? serviceTiles : <p className={cn("mt-3 text-[15px]", BODY)}>{tr("phNoServicesListed")}</p>}</div>
                <div className="border-t border-[#dfeeea] pt-5 dark:border-border">
                  {heading(Stethoscope, tr("phVetsTitle"))}
                  {vets ? (
                    <ul className="mt-3 grid gap-3 2xl:grid-cols-2">
                      {clinic.surgeons.map((s) => (
                        <li key={s.id} className="flex items-center gap-3.5 rounded-[18px] bg-[#f5faf9] px-4 py-3 dark:bg-surface-tertiary">
                          <VetAvatar name={s.name} photoUrl={vetPhoto(s.userId)} className="h-12 w-12 shrink-0" />
                          <span className="min-w-0"><span className={cn("block text-[15.5px] font-semibold", NAVY)}>{s.name}</span><span className={cn("block text-[14px]", BODY)}>{[s.specialization, ...s.qualifications].filter(Boolean).join(" · ")}</span></span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className={cn("mt-3 text-[15px]", BODY)}>{tr("phNoVetsYet")}</p>}
                </div>
              </section>
            )}
            {tab === "reviews" && reviews}
            {tab === "location" && (
              <section className={cn(CARD, "space-y-4 p-5")}>
                {heading(MapPin, tr("dkTabLocation"))}
                {hasMap && <ClinicMap userLocation={null} clinics={[{ id: clinic.id, name: clinic.name, latitude: clinic.latitude!, longitude: clinic.longitude! }]} pins pinGlyph="paw" desk className="h-[300px] !rounded-[20px]" />}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className={cn("flex min-w-0 flex-1 items-start gap-3 text-[16px]", BODY)}><MapPin className={cn("mt-0.5 h-5 w-5 shrink-0", GREEN)} />{clinic.address}</p>
                  <a href={directions} target="_blank" rel="noreferrer" className={cn("inline-flex min-h-[46px] items-center gap-2 rounded-full px-5 text-[15px] font-semibold transition", CTA)}>{tr("dkGetDirections")}<ArrowUpRight className="h-[18px] w-[18px]" /></a>
                </div>
              </section>
            )}
            {tab === "contact" && (
              <section className={cn(CARD, "space-y-5 p-5")}>
                {heading(Mail, tr("dkTabContact"))}
                <ul className={cn("space-y-3 text-[16px]", BODY)}>
                  <li className="flex items-start gap-3"><MapPin className={cn("mt-0.5 h-5 w-5 shrink-0", GREEN)} />{clinic.address}</li>
                  {contacts.map((c) => <li key={c.href}><a href={c.href} className="inline-flex items-center gap-3 [overflow-wrap:anywhere] hover:underline"><c.icon className={cn("h-5 w-5 shrink-0", GREEN)} />{c.text}</a></li>)}
                </ul>
                <OpeningHoursTable hours={clinic.openingHours} />
              </section>
            )}
            {tab === "book" && booking}
          </div>
        </div>

        <aside className="min-w-0 space-y-[21px]">
          <section className={cn(CARD, "px-5 py-[18px]")}>
            <h3 className={cn("flex items-center gap-[18px] text-[18.5px] font-bold", NAVY)}><span className="flex w-8 shrink-0 justify-center"><PinSolid className={cn("h-7 w-7", GREEN)} /></span>{tr("dkClinicInfo")}</h3>
            <div className="mt-3.5 flex items-start gap-[18px]">
              <span className={DISC}><MapPin className="h-5 w-5" /></span>
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <p className={cn("min-w-[150px] flex-1 text-[15.5px]/[1.18]", NAVY)}>{clinic.address}</p>
                <a href={directions} target="_blank" rel="noreferrer" className={cn("inline-flex items-center gap-1 py-0.5 text-[14px] font-medium hover:underline", GREEN)}>{tr("dkGetDirections")}<ArrowUpRight className="h-4 w-4" /></a>
              </div>
            </div>
            {contacts.map((row) => (
              <div key={row.href} className="mt-[18px] flex items-center gap-[18px]">
                <span className={DISC}><row.icon className="h-5 w-5" /></span>
                <span className={cn("min-w-0 flex-1 text-[15.5px] [overflow-wrap:anywhere]", NAVY)}>{row.text}</span>
                <a href={row.href} className={cn("inline-flex min-h-[34px] shrink-0 items-center gap-2.5 rounded-full border border-[#e1f0ec] bg-white px-3.5 text-[15px] font-medium shadow-[0_2px_8px_rgba(14,59,67,0.07)] transition hover:bg-[#f2faf7] dark:border-border dark:bg-surface-tertiary", NAVY)}><row.icon className={cn("h-[18px] w-[18px]", row.solid && cn(GREEN, "fill-current"))} />{row.label}</a>
              </div>
            ))}
            <div className="mt-[18px] flex items-center gap-[18px]">
              <span className={DISC}><Clock className="h-5 w-5" /></span>
              {!hasOpeningHours(clinic.openingHours) || status.state === "unknown" ? (
                <p className={cn("text-[14.5px]", BODY)}>{tr("hoursNotAdded")}</p>
              ) : (
                <button type="button" aria-expanded={hoursOpen} onClick={() => setHoursOpen((v) => !v)} className="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-3 text-left">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <span className={cn("font-semibold", latin ? "text-[17px]" : "text-[15.5px]", status.state === "closed" ? "text-[#b42318] dark:text-danger-fg" : "text-[#0f9463] dark:text-success-fg")}>{tr(status.state === "closed" ? "closedNow" : status.state === "always" ? "open24h" : "dkOpenNow")}</span>
                    {status.state !== "always" && (
                      <>
                        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", status.state === "closed" ? "bg-[#b42318]" : "bg-[#16a571]")} />
                        <span className={cn("text-[15.5px]", NAVY)}>{status.state === "open" ? tr("dkCloses").replace("{time}", time(status.closesAt)) : tr("dkOpens").replace("{when}", `${status.opensDay !== null ? `${dayName(status.opensDay, locale, "short")} ` : ""}${time(status.opensAt)}`)}</span>
                      </>
                    )}
                  </span>
                  <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform", NAVY, hoursOpen && "rotate-180")} />
                </button>
              )}
            </div>
            {hoursOpen && clinic.openingHours && (
              <ul className={cn("ml-[50px] mt-2 space-y-1.5 text-[14.5px]", BODY)}>
                {clinic.openingHours.alwaysOpen ? <li>{tr("open24hEveryDay")}</li> : summarizeHours(clinic.openingHours, locale, tr("closedNow")).map((l) => <li key={l.days} className="flex justify-between gap-3"><span>{l.days}</span><span className={cn("tabular-nums", l.closed && "text-danger-fg")}>{upper(l.time)}</span></li>)}
              </ul>
            )}
          </section>

          <section className="relative isolate overflow-hidden rounded-[24px] bg-gradient-to-br from-[#daf4ef] via-[#e2f6f0] to-[#eaf8f4] px-[26px] pb-[58px] pt-6 dark:from-surface-tertiary dark:via-surface-tertiary dark:to-surface-tertiary">
            <svg aria-hidden="true" viewBox="0 0 429 332" preserveAspectRatio="none" className="absolute inset-0 -z-10 h-full w-full dark:opacity-10"><path fill="#cfefe4" opacity=".75" d="M360 0c-16 70 14 108-22 160s-60 56-92 92 90 24 183-24V0z" /><path fill="#f2fbf8" opacity=".9" d="M60 332c74-10 110-44 160-70s130-18 209-30v100z" /></svg>
            <SolidPaw className="absolute right-4 top-4 -z-10 h-10 w-10 text-[#b5e6d6] dark:text-primary/25" />
            <SolidPaw className="absolute bottom-1 right-6 -z-10 h-[46px] w-[46px] text-[#a5e0cb] dark:text-primary/25" />
            <div className="flex items-start gap-[18px]">
              <CalendarSolid className={cn("h-[46px] w-[46px] shrink-0", GREEN)} />
              <div className="min-w-0 pr-9">
                <h3 className={cn("text-[19.5px]/[1.3] font-bold", NAVY)}>{tr("dkBookAn")}</h3>
                <p className={cn("mt-2 text-[14.5px]/[1.35] min-[1500px]:-mr-9", BODY)}>{tr("dkBookSub")}</p>
              </div>
            </div>
            <button type="button" onClick={book} className={cn("mt-5 flex min-h-[57px] w-full items-center justify-center gap-3.5 rounded-full px-4 py-1.5 text-[17.5px] font-semibold transition", CTA)}><CalendarDays className="h-6 w-6 shrink-0" />{tr("pdBookAppt")}<ArrowRight className="h-5 w-5 shrink-0" /></button>
            <p className={cn("my-4 flex items-center justify-center gap-2 text-[15.5px]", BODY)}><span aria-hidden="true" className="h-px w-3.5 bg-current" />{tr("orWord")}<span aria-hidden="true" className="h-px w-3.5 bg-current" /></p>
            <button type="button" onClick={onBack} className={cn("flex min-h-[57px] w-full items-center justify-center gap-3 rounded-full border-[1.5px] border-[#2a9279] px-4 py-1.5 text-[17.5px] font-semibold transition hover:bg-white/60 dark:border-primary/60 dark:hover:bg-surface", GREEN)}><PinSolid className="h-6 w-6 shrink-0" />{tr("dkQaFind")}</button>
          </section>
        </aside>
      </div>
    </div>
  );
}
