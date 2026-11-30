import { useRef, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowDownAZ, ArrowRight, Bell, CalendarDays, ChevronDown, ChevronRight, Clock, Info, Lightbulb, List, MapPin,
  MessageCircleMore, Navigation, Phone, Search, ShieldCheck, Star, Stethoscope, Zap, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { formatTime, openStatus, todayHours } from "../../lib/opening-hours";
import { ClinicMap, type MapClinic } from "../ClinicMap";
import { PlaceCover } from "../boarding/BoardingUI";
import { SelectField } from "../ui/select-field";
import { SolidPaw } from "../ui/solid-paw";
import { SortMenu } from "../ui/sort-menu";
import bannerArt from "../../assets/images/clinics-desk-art.webp";
import helpArt from "../../assets/images/clinics-help-art.webp";

/**
 * Desktop clinic finder ("SathSuwā Clinics Finder Dashboard DB.png"): banner, search row, map with its floating
 * controls, clinic cards and the Quick Actions column. Artwork is cut from the PNG; every word and figure is live.
 */

type Tr = (k: string) => string;
export type DeskClinic = {
  id: string; name: string; address: string; phone?: string; thumbnail?: string; openingHours?: Parameters<typeof openStatus>[0];
  latitude?: number; longitude?: number; ratingAvg?: number; ratingCount?: number; services: string[]; distanceKm: number | null;
  vets: number; openTimes: number;
};
const NAVY = "text-[#0f2a4d] dark:text-accent";
const BODY = "text-[#2f4a68] dark:text-accent-muted";
const PILL = "rounded-full border border-[#e3eff0] bg-white shadow-[0_4px_14px_rgba(14,59,67,0.06)] dark:border-border dark:bg-surface";
const MINT_DISC = "flex shrink-0 items-center justify-center rounded-full bg-[#d6f3e7] text-[#156b55] dark:bg-primary/15 dark:text-primary";

function MapPinSolid({ className }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className}><path fill="currentColor" fillRule="evenodd" d="M12 1.8a7.9 7.9 0 0 0-7.9 7.9c0 5.6 6.2 11 7.3 12a.9.9 0 0 0 1.2 0c1.1-1 7.3-6.4 7.3-12A7.9 7.9 0 0 0 12 1.8zm0 10.7a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 0 1 0 5.8z" /></svg>;
}

function FolderSolid({ className }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className}><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M3 18.5v-12A1.8 1.8 0 0 1 4.8 4.700h4l2.200 2.500h6.700a1.800 1.800 0 0 1 1.800 1.800v1.500" /><path fill="currentColor" d="M6.300 10.200h15.200a1.200 1.200 0 0 1 1.150 1.550l-2.100 6.900a1.800 1.800 0 0 1-1.720 1.270H4.100a1.200 1.200 0 0 1-1.150-1.550l2.200-7.320a1.200 1.200 0 0 1 1.150-.85z" /></svg>;
}

/** 141px mint card; the dog's head rises above its top edge (a masked second copy of the picture). */
function FinderBanner({ tr, latin }: { tr: Tr; latin: boolean }) {
  // Art is 1014x163 at 1x, the card part 141 high.
  const art = "pointer-events-none absolute bottom-0 right-0 h-[115.6%] w-full max-w-none select-none object-cover object-right-bottom xl:max-[1399px]:-right-[84px] xl:max-[1399px]:w-[calc(100%+84px)] min-[1400px]:max-[1599px]:-right-[60px] min-[1400px]:max-[1599px]:w-[calc(100%+60px)]";
  return (
    <section className="relative isolate -ml-4 [overflow-x:clip] max-xl:mt-5 xl:-mt-[44px]">
      <div className="desk-banner-bg relative isolate overflow-hidden rounded-[28px] border border-[#def0ea] bg-[#f5fbf9] dark:border-border shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:bg-surface">
        <img src={bannerArt} alt="" aria-hidden="true" className={cn(art, "-z-10 dark:opacity-55")} />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 hidden w-[62%] bg-gradient-to-r from-surface via-surface/85 to-transparent dark:block" />
        <div className={cn("flex min-h-[132px] items-center gap-5 py-5 pl-8 pr-2 max-[1399px]:gap-4 max-[1399px]:pl-5 2xl:min-h-[141px]", latin ? "max-w-[56%] min-[1400px]:max-w-[66%]" : "max-w-[58%]")}>
          <span className={cn(MINT_DISC, "h-[64px] w-[64px] 2xl:h-20 2xl:w-20")}><MapPinSolid className="h-[52%] w-[52%]" /></span>
          <div className="min-w-0">
            <h2 className={cn("font-bold tracking-[-0.01em] [text-wrap:balance]", latin ? "text-[clamp(18px,1.48vw,25px)]/[1.25]" : "text-[clamp(15px,1.1vw,20px)]/[1.35]", NAVY)}>{tr("dkFindTrusted")}</h2>
            <p className={cn("mt-1.5", latin ? "text-[clamp(14px,1vw,17px)]/[1.4]" : "text-[13.5px]/[1.45] [text-wrap:balance]", BODY)}>{tr("dkFindTrustedSub")}</p>
          </div>
        </div>
      </div>
      <img src={bannerArt} alt="" aria-hidden="true" className={cn(art, "[mask-image:linear-gradient(to_bottom,#000_13.4%,transparent_13.6%)] dark:opacity-55")} />
    </section>
  );
}

/** Rows of the right column's Quick Actions card. */
function QuickRow({ icon: Icon, title, sub, onClick }: { icon: LucideIcon | typeof MapPinSolid; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center gap-4 rounded-[20px] border border-[#e6eff6] bg-[#f7fafd] px-3 py-2.5 text-left transition hover:border-[#156b55]/40 hover:bg-white dark:border-border dark:bg-surface-secondary dark:hover:bg-surface-tertiary">
      <span className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-[#cff3e4] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[15px]/[1.35] font-bold", NAVY)}>{title}</span>
        <span className={cn("block text-[13.5px]/[1.4]", BODY)}>{sub}</span>
      </span>
      <ChevronRight aria-hidden="true" className={cn("h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5", NAVY)} strokeWidth={2.4} />
    </button>
  );
}

export function ClinicFinderDesk({
  tr, locale, query, onQuery, onSearchArea, service, onService, services, onLocate, locating, userLocation, locationLabel, notice,
  radius, onRadius, sort, onSort, mapClinics, clinics, emptyText, farNote, expandedId, onExpand, renderBooking, vetAvatars, onOpenClinic,
  extra, appointmentCount, messageCount, onAppointments, onMessages, onReminder, onRecords, onChat,
}: {
  tr: Tr; locale: string; query: string; onQuery: (v: string) => void;
  /** Enter on a place no clinic matches: move the search there (true = handled). */
  onSearchArea: (text: string) => boolean;
  service: string; onService: (v: string) => void; services: string[]; onLocate: () => void; locating: boolean;
  userLocation: { latitude: number; longitude: number; accuracyKm?: number | null } | null; locationLabel: string | null; notice: string;
  radius: string; onRadius: (v: string) => void; sort: "nearest" | "name"; onSort: (v: "nearest" | "name") => void;
  mapClinics: MapClinic[]; clinics: DeskClinic[]; emptyText: string | null; farNote: string | null;
  expandedId: string | null; onExpand: (id: string | null) => void; renderBooking: (id: string) => ReactNode; vetAvatars: (id: string) => ReactNode;
  onOpenClinic: (id: string) => void; extra: ReactNode; appointmentCount: number; messageCount: number;
  onAppointments: () => void; onMessages: () => void; onReminder: () => void; onRecords: () => void; onChat: () => void;
}) {
  const listRef = useRef<HTMLElement>(null);
  const toList = () => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter" && onSearchArea(query.trim())) e.preventDefault(); };
  const book = () => { if (clinics[0]) onExpand(clinics[0].id); requestAnimationFrame(toList); };
  const coords = userLocation ? `${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}` : "";
  const latin = locale.startsWith("en");
  const overlay = "absolute z-[500] rounded-full bg-white shadow-[0_4px_14px_rgba(14,59,67,0.14)] dark:bg-surface";

  return (
    <div className="relative isolate grid grid-cols-1 gap-x-5 gap-y-6 xl:grid-cols-[minmax(0,1fr)_330px] 2xl:grid-cols-[minmax(0,1fr)_352px]">
      <div className="min-w-0">
        <FinderBanner tr={tr} latin={latin} />

        {/* Search row */}
        <div className="mt-4 flex flex-wrap gap-3">
          <div className={cn(PILL, "relative flex h-[46px] min-w-[240px] flex-1 items-center pl-[58px] pr-4 focus-within:border-[#156b55] focus-within:ring-2 focus-within:ring-[#156b55]/15")}>
            <span aria-hidden="true" className={cn("absolute -left-px -top-[3px] flex h-[50px] w-[50px] items-center justify-center rounded-full bg-white shadow-[0_3px_12px_rgba(14,59,67,0.12)] dark:bg-surface-tertiary", NAVY)}><Search className="h-[22px] w-[22px]" /></span>
            <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} onKeyDown={onKeyDown} placeholder={tr("searchClinicsPh")} aria-label={tr("searchClinicsPh")} className="h-full w-full min-w-0 text-ellipsis bg-transparent text-[15.5px] text-[#0f2a4d] outline-none placeholder:text-[#3d5573] dark:text-accent dark:placeholder:text-accent-faint" />
          </div>
          <SelectField
            className="min-w-[150px] min-[1400px]:min-w-[188px]"
            triggerClassName={cn(PILL, "h-[46px] !rounded-full px-5 text-[15.5px] font-medium [&_svg]:!h-5 [&_svg]:!w-5 [&>span]:gap-3 [&>span>svg]:text-[#156b55]", NAVY)}
            aria-label={tr("dkAllServices")}
            value={service}
            onValueChange={onService}
            options={[{ value: "", label: tr("dkAllServices"), icon: Stethoscope }, ...services.map((sv) => ({ value: sv, label: sv }))]}
          />
          <button type="button" onClick={onLocate} disabled={locating} className={cn(PILL, "flex h-[46px] min-w-[120px] items-center min-[1400px]:min-w-[150px] justify-center gap-3 px-5 text-[15.5px] font-medium transition hover:border-[#156b55]/40 disabled:opacity-60", NAVY)}>
            <MapPinSolid className="h-[22px] w-[22px] text-[#156b55] dark:text-primary" />{locating ? tr("locating") : tr("dkNearMe")}
          </button>
        </div>
        {notice && <p role="status" className="mt-3 flex items-start gap-2 rounded-2xl bg-[#fff6e8] px-4 py-2.5 text-[13px] text-[#b45309] dark:bg-warning/10 dark:text-warning-fg"><Info className="mt-0.5 h-4 w-4 shrink-0" />{notice}</p>}

        {/* Map with the design's floating controls */}
        {(userLocation || mapClinics.length > 0) && (
          <div className="relative isolate mt-4 overflow-hidden rounded-[24px] border border-[#dcebea] shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border-border">
            <ClinicMap userLocation={userLocation} clinics={mapClinics} pins pinGlyph="paw" desk className="h-[270px] !rounded-[24px] !border-0 2xl:h-[282px]" />
            <button type="button" onClick={toList} className={cn(overlay, "left-3.5 top-3.5 flex h-[42px] items-center gap-3 px-4 text-[15px] font-medium", NAVY)}><List className="h-5 w-5 text-[#0b4f8a] dark:text-primary" strokeWidth={2.4} />{tr("dkViewList")}</button>
            {userLocation ? (
              <div className={cn(overlay, "right-3.5 top-3.5 flex max-w-[46%] items-center gap-3.5 px-5 py-2")}>
                <Navigation aria-hidden="true" className="h-6 w-6 shrink-0 fill-[#156b55] text-[#156b55] dark:fill-primary dark:text-primary" />
                <span className="min-w-0">
                  <span className={cn("block text-[14.5px]/[1.3] font-semibold", NAVY)}>{tr("dkYourLocation")}</span>
                  <span className={cn("block truncate text-[13px]/[1.35]", BODY)}>{locationLabel ?? coords}</span>
                  {userLocation.accuracyKm != null && userLocation.accuracyKm > 2 ? <span className="block text-xs text-warning-fg">±{userLocation.accuracyKm} km, {tr("locationApprox")}</span> : null}
                </span>
              </div>
            ) : (
              <button type="button" onClick={onLocate} disabled={locating} className={cn(overlay, "right-3.5 top-3.5 flex h-[46px] items-center gap-3 px-5 text-[14.5px] font-semibold disabled:opacity-60", NAVY)}><Navigation className="h-5 w-5 fill-[#156b55] text-[#156b55] dark:fill-primary dark:text-primary" />{locating ? tr("locating") : tr("dkUseLocation")}</button>
            )}
            {userLocation && (
              <div className={cn(overlay, "bottom-3.5 left-3.5")}>
                <SelectField
                  triggerClassName={cn("h-[42px] !rounded-full !border-0 !bg-transparent pl-4 pr-4 text-[15px] font-medium shadow-none [&>span>svg]:text-[#156b55] [&_svg]:!h-[18px] [&_svg]:!w-[18px] [&>span]:gap-3", NAVY)}
                  aria-label={tr("searchDistance")}
                  value={radius}
                  onValueChange={onRadius}
                  options={[{ value: "", label: tr("anyDistance"), icon: MapPin }, ...["5", "10", "25", "50"].map((km) => ({ value: km, label: tr("dkWithinKm").replace("{km}", km), icon: MapPin }))]}
                />
              </div>
            )}
          </div>
        )}

        {/* Clinics */}
        <section ref={listRef} className="mt-4 scroll-mt-4 rounded-[22px] border border-[#e1edf0] bg-white/80 shadow-[0_6px_20px_rgba(14,59,67,0.05)] dark:border-border dark:bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
            <h3 className={cn("flex flex-wrap items-center gap-x-3 text-[20px]/[1.25] font-semibold", NAVY)}>
              <span className={cn(MINT_DISC, "h-10 w-10")}><SolidPaw className="h-7 w-7" /></span>
              {userLocation ? tr("dkNearbyClinics") : tr("clinicsOnSathsuwa")} <span className="-ml-1 font-medium">{tr("nFound").replace("{n}", String(clinics.length))}</span>
            </h3>
            {userLocation && (
              <SortMenu<"nearest" | "name">
                label={tr("sortBy")}
                value={sort}
                onChange={onSort}
                className="ml-auto [&>span:first-child]:text-[15px] [&>span:first-child]:text-[#2f4a68] dark:[&>span:first-child]:text-accent-muted [&_button]:h-10 [&_button]:min-w-[8.4rem] [&_button]:!rounded-full [&_button]:px-4 [&_button]:text-[15px]"
                options={[
                  { key: "nearest", icon: Navigation, label: tr("sortNearest"), hint: tr("sortNearestHint") },
                  { key: "name", icon: ArrowDownAZ, label: tr("sortName"), hint: tr("sortNameHint") },
                ]}
              />
            )}
          </div>
          {farNote && <p className="mx-4 mb-3 flex items-start gap-2 rounded-xl bg-info-light px-3.5 py-2 text-[13px] text-info-fg"><Info className="mt-0.5 h-4 w-4 shrink-0" />{farNote}</p>}
          {emptyText ? (
            <p className={cn("flex items-center justify-center gap-3 border-t border-[#e1edf0] px-5 py-10 text-[15px] dark:border-border", BODY)}><Search className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{emptyText}</p>
          ) : (
            <ul className="space-y-3">
              {clinics.map((c) => {
                const status = openStatus(c.openingHours);
                const today = todayHours(c.openingHours, locale, tr("closedNow"));
                const expanded = expandedId === c.id;
                const open = () => onOpenClinic(c.id);
                return (
                  <li key={c.id} className="-mx-px rounded-[22px] border border-[#e1edf0] bg-white shadow-[0_4px_16px_rgba(14,59,67,0.04)] last:-mb-px dark:border-border dark:bg-surface">
                    {/* The photo is as tall as the card's details (a fixed 138px photo left an empty band under short ones). */}
                    <div className="flex items-stretch gap-6 px-5 py-4">
                      <button type="button" onClick={open} aria-label={c.name} className="group relative min-h-[112px] w-[170px] shrink-0 self-stretch overflow-hidden rounded-[18px] bg-surface-tertiary 2xl:w-[204px]">
                        <PlaceCover src={c.thumbnail} alt="" className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.04]" />
                        {status.state !== "unknown" && (
                          <span className={cn("absolute bottom-2 left-2 inline-flex items-center max-w-[calc(100%-16px)] gap-2 rounded-full py-1 pl-2 pr-3 text-left font-medium text-white", latin ? "text-[13px]" : "text-xs", status.state === "closed" ? "bg-[#b42318]/90" : status.state === "open" && status.soon ? "bg-[#c2700c]/90" : "bg-[#136b4c]/90")}>
                            <span aria-hidden="true" className={cn("h-3 w-3 shrink-0 rounded-full", status.state === "closed" ? "bg-white/80" : status.state === "open" && status.soon ? "bg-[#ffe08a]" : "bg-[#8be51c]")} />
                            {status.state === "always" ? tr("open24h") : status.state === "closed" ? tr("closedNow") : status.soon ? tr("closesAt").replace("{time}", formatTime(status.closesAt, locale)) : tr("openNow")}
                          </span>
                        )}
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col justify-center">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <button type="button" onClick={open} className={cn("text-left text-[clamp(17px,1.22vw,20px)]/[1.3] font-bold [overflow-wrap:anywhere] hover:text-[#156b55]", NAVY)}>{c.name}</button>
                            {/* The clinic's services, then its reviews on the same line (reviews only when there are some). */}
                            {c.services.length > 0 || (c.ratingCount && c.ratingAvg !== undefined) ? (
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                {c.services.slice(0, 2).map((s) => <span key={s} className="inline-flex items-center gap-1.5 rounded-full bg-[#d2f4e6] px-2.5 py-0.5 text-[13.5px] text-[#124a4a] dark:bg-success/15 dark:text-success-fg"><ShieldCheck className="h-4 w-4 text-[#156b55] dark:text-success-fg" />{s}</span>)}
                                {c.services.length > 2 && <span className="rounded-full bg-surface-secondary px-2.5 py-0.5 text-[13px] text-accent-subtle">+{c.services.length - 2} {tr("moreWord")}</span>}
                                {c.ratingCount && c.ratingAvg !== undefined ? (
                                  <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[14.5px]", NAVY)}><Star className="h-[18px] w-[18px] fill-star text-star" /><span className="font-bold">{c.ratingAvg.toFixed(1)}</span><span className={BODY}>· {tr(c.ratingCount === 1 ? "dkReview1" : "dkReviewN").replace("{n}", String(c.ratingCount)).replace(/[()]/g, "")}</span></span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                          {c.distanceKm !== null ? <p className={cn("flex shrink-0 items-center gap-2.5 whitespace-nowrap pt-1 text-[15px]", BODY)}><Navigation aria-hidden="true" className="h-5 w-5 fill-[#156b55] text-[#156b55] dark:fill-primary dark:text-primary" />{c.distanceKm.toFixed(1)} {tr("kmAway")}</p> : null}
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                          <div className="min-w-[200px] flex-1">
                            {/* Address on one line (full text on hover), then phone and today's hours side by side. */}
                            <p title={c.address} className={cn("flex min-w-0 items-center gap-3 text-[14.5px]", BODY)}><MapPin className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0 truncate">{c.address}</span></p>
                            {(c.phone || today) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[14.5px]">
                                {c.phone && <a href={`tel:${c.phone}`} className={cn("flex items-center gap-3 whitespace-nowrap hover:text-[#156b55]", BODY)}><Phone className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" />{c.phone}</a>}
                                {today && <p className={cn("flex items-center gap-3", BODY)}><Clock className="h-[18px] w-[18px] shrink-0 text-[#0b6a86] dark:text-primary" />{tr("todayHours").replace("{hours}", today)}</p>}
                              </div>
                            )}
                          </div>
                          <div className="ml-auto flex flex-col items-end gap-2.5">
                            {/* Not in the design: the vets, times to book and "ask a question", opened on demand. */}
                            <button type="button" onClick={() => onExpand(expanded ? null : c.id)} aria-expanded={expanded} className="inline-flex items-center gap-2 py-0.5 text-[13.5px] font-medium text-[#0f5545] hover:underline dark:text-primary">
                              <span className="flex -space-x-2">{vetAvatars(c.id)}</span>
                              {tr(c.vets === 1 ? "oneVet" : "nVets").replace("{n}", String(c.vets))} · {tr(c.openTimes === 1 ? "oneOpenTime" : "nOpenTimes").replace("{n}", String(c.openTimes))}
                              <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
                            </button>
                            <div className="flex flex-wrap justify-end gap-3">
                              <button type="button" onClick={open} className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full border-[1.5px] border-[#5cc3a2] bg-white px-5 py-1.5 text-[15px] font-semibold text-[#0b4f7a] transition hover:bg-[#effaf6] dark:bg-transparent dark:text-accent dark:hover:bg-surface-tertiary">{tr("dkViewDetails")}<ArrowRight className="h-4 w-4 text-[#156b55] dark:text-primary" /></button>
                              {typeof c.latitude === "number" && typeof c.longitude === "number" && (
                                <a href={`https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`} target="_blank" rel="noreferrer" className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full bg-gradient-to-br from-[#25a882] to-[#156b55] px-5 py-1.5 text-[15px] font-semibold text-white shadow-[0_6px_14px_rgba(11,93,80,0.2)] transition hover:brightness-110 dark:from-primary dark:to-primary">{tr("dkGetDirections")}<ArrowRight className="h-4 w-4" /></a>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    {expanded && <div className="overflow-hidden rounded-b-[22px]">{renderBooking(c.id)}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {extra && <div className="mt-5">{extra}</div>}
      </div>

      {/* Right column. The design has no way to visits and messages, so they sit in the gap above Quick Actions. */}
      <aside className="relative space-y-4">
        <div className="flex flex-wrap justify-end gap-2">
          {([[CalendarDays, tr("tabMyAppointments"), appointmentCount, onAppointments], [MessageCircleMore, tr("navMessages"), messageCount, onMessages]] as const).map(([Icon, label, count, go]) => (
            <button key={label} type="button" onClick={go} className={cn(PILL, "inline-flex min-h-9 items-center gap-2 px-3.5 py-1 text-[13px] font-semibold transition hover:border-[#156b55]/40", NAVY)}>
              <Icon className="h-4 w-4 text-[#156b55] dark:text-primary" />{label}{count ? <span className="rounded-full bg-[#d6f3e7] px-1.5 text-xs tabular-nums text-[#0f5545] dark:bg-primary/15 dark:text-primary">{count}</span> : null}
            </button>
          ))}
        </div>
        <section className="rounded-[24px] bg-white px-4 pb-5 pt-4 shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:bg-surface">
          <h3 className={cn("flex items-center gap-3 text-[20px] font-bold", NAVY)}><span className={cn(MINT_DISC, "h-9 w-9")}><Zap className="h-5 w-5" /></span>{tr("dkQuickActions")}</h3>
          <div className="mt-4 space-y-3">
            <QuickRow icon={CalendarDays} title={tr("dkQaBook")} sub={tr("dkQaBookSub")} onClick={book} />
            <QuickRow icon={MapPinSolid} title={tr("dkQaFind")} sub={tr("dkQaFindSub")} onClick={onLocate} />
            <QuickRow icon={Bell} title={tr("dkQaRemind")} sub={tr("dkQaRemindSub")} onClick={onReminder} />
            <QuickRow icon={FolderSolid} title={tr("dkQaRecords")} sub={tr("dkQaRecordsSub")} onClick={onRecords} />
          </div>
        </section>
        <section className="relative isolate min-h-[186px] overflow-hidden rounded-[22px] border border-[#c9ebdd] bg-[#dcf5ee] px-6 py-5 dark:border-border dark:bg-surface-tertiary">
          <img src={helpArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-full w-full scale-[1.03] select-none object-cover object-right-bottom dark:brightness-[0.4]" />
          <h3 className={cn("flex items-center gap-4 text-[20px] font-bold", NAVY)}><Lightbulb className="h-8 w-8 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />{tr("dkNeedHelpT")}</h3>
          <p className={cn("mt-2 text-[14.5px]/[1.4]", latin ? "max-w-[62%]" : "max-w-[56%]", BODY)}>{tr("dkNeedHelpClinic")}</p>
          <button type="button" onClick={onChat} className="mt-4 inline-flex min-h-[46px] max-w-[66%] items-center gap-2 rounded-full bg-gradient-to-br from-[#25a882] to-[#156b55] px-4 py-1.5 text-left text-[14px]/[1.25] 2xl:gap-2.5 2xl:px-5 2xl:text-[15px]/[1.25] font-semibold text-white shadow-[0_6px_14px_rgba(11,93,80,0.22)] transition hover:brightness-110 dark:from-primary dark:to-primary"><MessageCircleMore className="h-5 w-5 shrink-0" />{tr("dkChatWithAi")}<ArrowRight className="h-4 w-4 shrink-0" /></button>
        </section>
        <section className="relative isolate overflow-hidden rounded-[22px] border border-[#c9ebdd] bg-gradient-to-br from-[#e9faf4] to-[#c9efe0] px-5 py-4 dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
          <SolidPaw className="absolute bottom-4 right-4 -z-10 h-14 w-14 text-[#8fdcbf] dark:text-primary/30" />
          <div className="flex items-center gap-4">
            <span className="flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full bg-[#d6f5e9] dark:bg-primary/15"><ShieldCheck className="h-9 w-9 fill-[#0f9a72] text-white" strokeWidth={1.8} /></span>
            <div className="min-w-0 pr-14">
              <h3 className="text-[15.5px] font-bold text-[#0c3f4a] dark:text-accent">{tr("dkTrusted")}</h3>
              <p className={cn("mt-0.5 text-[13.5px]/[1.4]", BODY)}>{tr("dkTrustedSub")}</p>
            </div>
          </div>
        </section>
        {/* The design's mint waves behind the top and the foot of the column. */}
        <svg aria-hidden="true" viewBox="0 0 400 70" preserveAspectRatio="none" className="pointer-events-none absolute -right-8 -top-1 -z-10 !mt-0 hidden h-[110px] w-[calc(100%+56px)] [mask-image:linear-gradient(to_bottom,#000_55%,transparent)] xl:block dark:!hidden"><path fill="#d8f3e8" d="M0 14c50 14 90-6 150-4s90 26 150 14 70-16 100-12v58H0z" /><path fill="#c2ebda" d="M0 34c60-18 110-14 170 2s120 12 230-6v40H0z" opacity=".55" /></svg>
        <svg aria-hidden="true" viewBox="0 0 400 60" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-12 -right-8 -z-10 hidden h-14 w-[420px] text-[#dcf4ea] xl:block dark:!hidden"><path fill="currentColor" d="M0 60C70 20 130 10 190 22s110 30 160 8c25-11 38-20 50-30v60z" /></svg>
      </aside>
    </div>
  );
}
