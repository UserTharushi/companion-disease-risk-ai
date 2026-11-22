import { useRef, useState } from "react";
import { OpeningHoursSummary } from "../OpeningHours";
import { openStatus, todayHours } from "../../lib/opening-hours";
import { Button } from "../ui/button";
import {
  ArrowRight, BadgeCheck, Camera, Car, Cat, Cctv, Clock, Dog, ImagePlus, MapPin, MessageCircle, PawPrint, Phone, Pill,
  Scissors, ShieldCheck, Snowflake, Star, Stethoscope, Trees, Utensils, X, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { resizeImageFile } from "../../lib/image";
import { toast } from "../../lib/use-toast";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import {
  formatPrice, whatsappLink, type BoardingFeature, type BoardingPlace, type RatingSummary,
} from "../../lib/boarding-api";

export function useTr() {
  const language = useLanguageStore((state) => state.language);
  return { language, tr: (key: string) => t(language, key) };
}

export const FEATURE_ICONS: Record<BoardingFeature, LucideIcon> = {
  ac_rooms: Snowflake,
  separate_cat_area: Cat,
  vet_on_call: Stethoscope,
  staff_24h: Clock,
  daily_updates: Camera,
  outdoor_play: Trees,
  grooming: Scissors,
  pickup_dropoff: Car,
  cctv: Cctv,
  special_diets: Utensils,
  medication_given: Pill,
};

// ── Stars ────────────────────────────────────────────────────────────────

/** Read-only stars; fills to the nearest half. */
export function Stars({ value, size = "sm", className }: { value: number; size?: "xs" | "sm" | "md"; className?: string }) {
  const px = size === "xs" ? "h-3 w-3" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = rounded >= i ? 100 : rounded >= i - 0.5 ? 50 : 0;
        return (
          <span key={i} className={cn("relative inline-block", px)}>
            <Star className={cn("absolute inset-0 text-border-strong", px)} />
            {fill > 0 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill}%` }}>
                <Star className={cn("fill-star text-star", px)} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

/** 1–5 star picker; keyboard and screen-reader friendly (it is a radio group). */
export function StarInput({ value, onChange, label, size = "md" }: { value: number; onChange: (v: number) => void; label: string; size?: "sm" | "md" | "lg" }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const px = size === "lg" ? "h-8 w-8" : size === "sm" ? "h-[22px] w-[22px]" : "h-6 w-6";
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex items-center gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} / 5`}
          onClick={() => onChange(i)}
          onMouseEnter={() => setHover(i)}
          className="rounded-md p-0.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Star className={cn(px, i <= shown ? "fill-star text-star" : "text-border-strong")} />
        </button>
      ))}
    </div>
  );
}

/** "★ 4.6 (12)" or a "New" pill when there are no reviews yet. */
export function RatingInline({ rating, className }: { rating: RatingSummary; className?: string }) {
  const { tr } = useTr();
  if (!rating.count || rating.overall === null) {
    return <span className={cn("rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary", className)}>{tr("bdNew")}</span>;
  }
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm", className)}>
      <Star className="h-4 w-4 fill-star text-star" />
      <span className="font-semibold text-accent">{rating.overall.toFixed(1)}</span>
      <span className="text-accent-subtle">({rating.count})</span>
    </span>
  );
}

// ── Place visuals ────────────────────────────────────────────────────────

/** The cover photo, or a soft branded placeholder when the place has none. */
export function PlaceCover({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  if (src) return <img src={src} alt={alt} loading="lazy" className={cn("h-full w-full object-cover", className)} />;
  return (
    <div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/15 via-primary/5 to-peach-light", className)}>
      <PawPrint className="h-10 w-10 text-primary/40" />
    </div>
  );
}

export function SpeciesIcons({ species }: { species: Array<"dog" | "cat"> }) {
  const { tr } = useTr();
  return (
    <span className="inline-flex items-center gap-1 text-accent-subtle" aria-label={species.map((s) => tr(s === "dog" ? "bdDogs" : "bdCats")).join(", ")}>
      {species.includes("dog") && <Dog className="h-4 w-4" />}
      {species.includes("cat") && <Cat className="h-4 w-4" />}
    </span>
  );
}

export function FeatureTags({ features, limit, className }: { features: BoardingFeature[]; limit?: number; className?: string }) {
  const { tr } = useTr();
  const shown = limit ? features.slice(0, limit) : features;
  const more = features.length - shown.length;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {shown.map((feature) => {
        const Icon = FEATURE_ICONS[feature];
        return (
          <li key={feature} className="inline-flex items-center gap-1 rounded-full bg-surface-tertiary px-2.5 py-1 text-xs font-medium text-accent-muted">
            <Icon className="h-3.5 w-3.5 text-primary" />{tr(`bf_${feature}`)}
          </li>
        );
      })}
      {more > 0 && <li className="rounded-full px-1.5 py-1 text-xs font-medium text-accent-faint">+{more}</li>}
    </ul>
  );
}

export function TrustBadges({ place, className }: { place: Pick<BoardingPlace, "isVetClinic" | "status"> ; className?: string }) {
  const { tr } = useTr();
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {place.isVetClinic && (
        <span className="inline-flex items-center gap-1 rounded-full bg-info-light px-2 py-0.5 text-xs font-semibold text-info-fg">
          <Stethoscope className="h-3 w-3" />{tr("bdVetClinic")}
        </span>
      )}
      {place.status === "approved" && (
        <span className="inline-flex items-center gap-1 rounded-full bg-success-light px-2 py-0.5 text-xs font-semibold text-success-fg">
          <ShieldCheck className="h-3 w-3" />{tr("bdApproved")}
        </span>
      )}
    </span>
  );
}

/** Contact buttons. WhatsApp is how most Sri Lankan boarding bookings actually happen. */
export function ContactButtons({ place, size = "sm", message }: { place: Pick<BoardingPlace, "phone" | "whatsapp">; size?: "sm" | "md"; message?: string }) {
  const { tr } = useTr();
  const base = cn(
    "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg font-medium transition-colors sm:flex-none",
    size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm",
  );
  return (
    <div className="flex gap-2">
      <a href={`tel:${place.phone.replace(/\s/g, "")}`} onClick={(e) => e.stopPropagation()} className={cn(base, "bg-primary/10 text-primary hover:bg-primary/15")}>
        <Phone className="h-4 w-4" />{tr("bdCall")}
      </a>
      {place.whatsapp ? (
        <a
          href={whatsappLink(place.whatsapp, message)}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          // WhatsApp's own brand green, so the button is recognised at a glance.
          className={cn(base, "bg-[#25D366] text-white hover:bg-[#1ebe5b]")}
        >
          <MessageCircle className="h-4 w-4" />WhatsApp
        </a>
      ) : null}
    </div>
  );
}

/** Airbnb-style result card: photo, name, rating, distance, price, top features. */
export function PlaceCard({ place, onOpen }: { place: BoardingPlace; onOpen: () => void }) {
  const { tr } = useTr();
  const price = formatPrice(place, tr("bdPerNight"));
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-shadow hover:shadow-md">
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface-tertiary">
          <PlaceCover src={place.thumbnail} alt={place.name} className="transition-transform duration-300 group-hover:scale-[1.03]" />
          <TrustBadges place={place} className="absolute left-3 top-3 [&>span]:shadow-sm" />
          {place.photoCount > 1 && (
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-slate-900/60 px-2 py-0.5 text-xs font-medium text-white">
              <Camera className="h-3 w-3" />{place.photoCount}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="line-clamp-2 font-semibold leading-snug text-accent">{place.name}</h3>
            <RatingInline rating={place.rating} className="shrink-0" />
          </div>
          <p className="flex items-center gap-1.5 text-sm text-accent-subtle">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {typeof place.distanceKm === "number" ? `${place.distanceKm.toFixed(1)} ${tr("kmAway")} · ` : ""}{place.address}
            </span>
          </p>
          <div className="flex items-center justify-between gap-2">
            {price ? <p className="text-sm font-semibold text-accent">{price}</p> : <span />}
            <SpeciesIcons species={place.species} />
          </div>
          <OpeningHoursSummary hours={place.openingHours} />
          {place.features.length > 0 && <FeatureTags features={place.features} limit={3} className="mt-1" />}
          {place.rating.wouldReturnPct !== null && place.rating.count > 0 && (
            <p className="mt-auto flex items-center gap-1.5 pt-1 text-xs font-medium text-success-fg">
              <BadgeCheck className="h-3.5 w-3.5" />{place.rating.wouldReturnPct}% {tr("bdWouldReturnShort")}
            </p>
          )}
        </div>
      </button>
      <div className="border-t border-border px-4 py-3">
        <ContactButtons place={place} message={`${tr("bdWhatsappHello")} ${place.name}`} />
      </div>
    </article>
  );
}

/**
 * Horizontal result row (Pet Boarding design): photo with the approval badge,
 * name, rating, address, features and today's hours, species and price on the
 * right, then "View details" and a way to book. Bookings are arranged with the
 * place itself, so the main button opens WhatsApp (or a call), not a form.
 */
export function PlaceRow({ place, onOpen }: { place: BoardingPlace; onOpen: () => void }) {
  const { tr, language } = useTr();
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const price = formatPrice(place, tr("bdPerNight"));
  const today = todayHours(place.openingHours, locale, tr("closedNow"));
  const status = openStatus(place.openingHours);
  const both = place.species.includes("dog") && place.species.includes("cat");
  const SpeciesIcon = both ? PawPrint : place.species.includes("cat") ? Cat : Dog;
  const speciesLabel = both ? tr("bdDogCatFriendly") : place.species.includes("cat") ? tr("bdCatFriendly") : tr("bdDogFriendly");
  const message = `${tr("bdWhatsappHello")} ${place.name}`;
  const speciesPill = (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff4ec] px-3 py-1 text-xs font-semibold text-[#17734f] dark:bg-success/15 dark:text-success-fg">
      <SpeciesIcon className="h-3.5 w-3.5" />{speciesLabel}
    </span>
  );
  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={onOpen} className="h-9 rounded-full border-border-strong px-4 text-[#0e3b43] hover:bg-surface-secondary dark:text-accent">{tr("viewDetails")}<ArrowRight /></Button>
      <Button asChild className="h-9 rounded-full px-5">
        {place.whatsapp ? (
          <a href={whatsappLink(place.whatsapp, message)} target="_blank" rel="noreferrer"><MessageCircle />{tr("bdBookWhatsapp")}</a>
        ) : (
          <a href={`tel:${place.phone.replace(/\s/g, "")}`}><Phone />{tr("bdCallToBook")}</a>
        )}
      </Button>
    </div>
  );
  return (
    <article className="group flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-xs transition-shadow hover:shadow-md sm:flex-row">
      <button type="button" onClick={onOpen} className="relative h-44 w-full shrink-0 overflow-hidden rounded-xl bg-surface-tertiary sm:h-[132px] sm:w-[170px]" aria-label={place.name}>
        <PlaceCover src={place.thumbnail} alt="" className="transition-transform duration-300 group-hover:scale-[1.04]" />
        {place.status === "approved" && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#17734f]/90 px-2.5 py-0.5 text-xs font-semibold text-white shadow-sm">
            <BadgeCheck className="h-3.5 w-3.5" />{tr("bdVerified")}
          </span>
        )}
        {place.photoCount > 1 && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-slate-900/60 px-2 py-0.5 text-xs font-medium text-white"><Camera className="h-3 w-3" />{place.photoCount}</span>
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <button type="button" onClick={onOpen} className="text-left text-[16px] font-bold text-[#0e3b43] hover:text-primary dark:text-accent">{place.name}</button>
          <span className="2xl:hidden">{speciesPill}</span>
        </div>
        <div className="mt-0.5"><RatingInline rating={place.rating} /></div>
        <p className="mt-1.5 flex items-start gap-1.5 text-[13px] text-accent-subtle">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-faint" />
          <span>{typeof place.distanceKm === "number" ? `${place.distanceKm.toFixed(1)} ${tr("kmAway")} · ` : ""}{place.address}</span>
        </p>
        {today && (
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-accent-muted">
            <Clock className="h-3.5 w-3.5 shrink-0 text-accent-faint" /><span className="whitespace-nowrap">{tr("todayHours").replace("{hours}", today)}</span>
            {status.state === "open" || status.state === "always" ? <span className="font-medium text-[#17734f] dark:text-success-fg">· {tr("openNow")}</span> : status.state === "closed" ? <span className="font-medium text-danger-fg">· {tr("closedNow")}</span> : null}
          </p>
        )}
        {place.features.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {place.features.slice(0, 4).map((f) => {
              const Icon = FEATURE_ICONS[f];
              return <span key={f} className="inline-flex items-center gap-1 rounded-md bg-[#f1f7f5] px-2 py-1 text-xs text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted"><Icon className="h-3.5 w-3.5 text-primary" />{tr(`bf_${f}`)}</span>;
            })}
            {place.features.length > 4 && <span className="self-center px-1 text-xs text-accent-faint">+{place.features.length - 4}</span>}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 2xl:hidden">
          {price ? <p className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{price}</p> : <span />}
          {actions}
        </div>
      </div>

      {/* Wide screens: species, price and buttons in their own column, as in the design */}
      <div className="hidden shrink-0 flex-col items-end justify-between gap-3 2xl:flex">
        {speciesPill}
        {price && <p className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{price}</p>}
        {actions}
      </div>
    </article>
  );
}

// ── Photos ───────────────────────────────────────────────────────────────

/** Add / remove up to `max` photos; each is resized in the browser first. */
export function PhotoListInput({ value, onChange, max, cover = false }: { value: string[]; onChange: (photos: string[]) => void; max: number; cover?: boolean }) {
  const { tr } = useTr();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const added: string[] = [];
    for (const file of Array.from(files).slice(0, max - value.length)) {
      try {
        added.push(await resizeImageFile(file));
      } catch {
        toast({ title: tr("bdPhotoUnreadable"), variant: "error" });
      }
    }
    onChange([...value, ...added].slice(0, max));
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div>
      <div className="grid max-w-3xl grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {value.map((photo, index) => (
          <div key={index} className="group relative aspect-square overflow-hidden rounded-xl border border-border">
            <img src={photo} alt="" className="h-full w-full object-cover" />
            {cover && index === 0 && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/65 px-1.5 py-0.5 text-xs font-medium text-white">{tr("bdCover")}</span>}
            <button
              type="button"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              aria-label={tr("removePhoto")}
              className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/65 p-1 text-white transition-colors hover:bg-danger"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {value.length < max && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border-strong text-accent-subtle transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary disabled:opacity-60"
          >
            <ImagePlus className="h-6 w-6" />
            <span className="text-xs font-medium">{busy ? tr("bdAddingPhotos") : tr("addPhoto")}</span>
          </button>
        )}
      </div>
      <p className="mt-1.5 text-xs text-accent-faint">{tr(cover ? "bdPhotosHint" : "bdPhotosHintPlain").replace("{max}", String(max))}</p>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => void add(e.target.files)} />
    </div>
  );
}

/** Tap a thumbnail to see it full size. */
export function PhotoViewer({ photos, index, onClose }: { photos: string[]; index: number | null; onClose: () => void }) {
  const { tr } = useTr();
  const [current, setCurrent] = useState(index ?? 0);
  if (index === null) return null;
  const shown = Math.min(current, photos.length - 1);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl bg-slate-950 p-3 sm:p-4" onOpenAutoFocus={() => setCurrent(index)}>
        <DialogTitle className="sr-only">{tr("bdPhotos")}</DialogTitle>
        <img src={photos[shown]} alt="" className="max-h-[70dvh] w-full rounded-lg object-contain" />
        {photos.length > 1 && (
          <div className="mt-3 flex justify-center gap-2 overflow-x-auto">
            {photos.map((photo, i) => (
              <button key={i} type="button" onClick={() => setCurrent(i)} className={cn("h-12 w-12 shrink-0 overflow-hidden rounded-md ring-2", i === shown ? "ring-white" : "ring-transparent opacity-60")}>
                <img src={photo} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
