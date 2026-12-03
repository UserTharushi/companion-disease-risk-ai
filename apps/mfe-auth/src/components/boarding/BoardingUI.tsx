import { useRef, useState } from "react";
import { OpeningHoursSummary } from "../OpeningHours";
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
 * Desktop result card ("SathSuwā Pet Boarding Dashboard.png"): photo with the photo count and the approval badge,
 * name, rating | distance, two lines of the place's own description, up to three of its facilities, and on the
 * right an "Open now" pill (only when its hours say so), the price per night, View details and a save heart.
 * Booking is arranged with the place itself (WhatsApp / call on its page), so the card has no booking button.
 */
export function PlaceRow({ place, onOpen }: { place: BoardingPlace; onOpen: () => void }) {
  const { tr } = useTr();
  const fmt = (n: number) => n.toLocaleString("en-LK");
  const { priceMin: min, priceMax: max } = place;
  const price = min === undefined && max === undefined ? null : min !== undefined && max !== undefined && min !== max ? `LKR ${fmt(min)} – ${fmt(max)}` : `LKR ${fmt((min ?? max)!)}`;
  // Name, address, reviews, up to three facilities, price and View details; description, hours and saving are
  // on the place's page.
  return (
    <article className="group flex items-stretch gap-5 rounded-[20px] bg-surface p-3 shadow-[0_6px_22px_rgba(14,59,67,0.07)] transition-shadow hover:shadow-[0_8px_28px_rgba(14,59,67,0.11)]">
      <button type="button" onClick={onOpen} className="relative h-[128px] w-[30%] max-w-[230px] shrink-0 overflow-hidden rounded-[14px] bg-surface-tertiary" aria-label={place.name}>
        <PlaceCover src={place.thumbnail} alt="" className="transition-transform duration-300 group-hover:scale-[1.04]" />
        {place.status === "approved" && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[12.5px] font-semibold text-[#13304a] shadow-sm">
            <BadgeCheck className="h-4 w-4 fill-[#156b55] text-white" />{tr("bdVerified")}
          </span>
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <button type="button" onClick={onOpen} className="text-left text-[19px]/[1.25] font-bold text-[#13304a] [overflow-wrap:anywhere] hover:text-[#156b55] dark:text-accent dark:hover:text-primary" title={place.name}>{place.name}</button>
        <p className="flex min-w-0 items-center gap-1.5 text-[14px] text-[#3a5468] dark:text-accent-muted">
          <MapPin className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />
          <span className="truncate">{[typeof place.distanceKm === "number" ? `${place.distanceKm.toFixed(1)} ${tr("kmAway")}` : "", place.address].filter(Boolean).join(" · ")}</span>
        </p>
        <p className="flex items-center gap-1 text-[14px] text-[#3a5468] dark:text-accent-muted">
          {place.rating.count && place.rating.overall !== null ? (
            <><Star className="h-[18px] w-[18px] fill-star text-star" /><span className="font-semibold text-[#13304a] dark:text-accent">{place.rating.overall.toFixed(1)}</span> ({tr("bdNReviews").replace("{n}", String(place.rating.count))})</>
          ) : <RatingInline rating={place.rating} />}
        </p>
        {/* Up to three of the place's own facilities (owner: the card looked empty without them). */}
        {place.features.length > 0 && (
          <div className="mt-0.5 flex min-w-0 flex-wrap gap-1.5 overflow-hidden [max-height:30px]">
            {place.features.slice(0, 3).map((f) => {
              const Icon = FEATURE_ICONS[f];
              return <span key={f} className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f4ee] px-2.5 py-1 text-[12.5px] font-medium text-[#13304a] dark:bg-primary/10 dark:text-accent-muted"><Icon className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" />{tr(`bfs_${f}`)}</span>;
            })}
          </div>
        )}
      </div>
      <div className="flex w-[clamp(170px,15vw,220px)] shrink-0 flex-col justify-center gap-2.5">
        {price ? (
          <p className="rounded-[14px] bg-[#eef7f3] px-3 py-2 text-center dark:bg-surface-tertiary">
            <span className="block text-[16px] font-bold text-[#13304a] dark:text-accent">{price}</span>
            <span className="block text-[13px] text-[#3a5468] dark:text-accent-muted">{tr("bdPerNightWord")}</span>
          </p>
        ) : null}
        <button type="button" onClick={onOpen} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#156b55] px-4 py-1.5 text-center text-[14.5px] font-semibold leading-tight text-white shadow-[0_4px_12px_rgba(17,115,95,0.25)] hover:bg-[#0f5545] dark:bg-primary dark:text-[#04211c]">
          <span className="min-w-0 [overflow-wrap:anywhere]">{tr("viewDetails")}</span><ArrowRight className="h-4 w-4 shrink-0" />
        </button>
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
      <DialogContent
        // The close X is a white 40px circle above the photo (it used to be a small grey X lost on the dark photo).
        className="max-w-3xl border-0 bg-slate-950 p-3 pt-[60px] sm:p-4 sm:pt-[64px] [&>button:last-child]:right-3 [&>button:last-child]:top-3 [&>button:last-child]:flex [&>button:last-child]:h-10 [&>button:last-child]:w-10 [&>button:last-child]:items-center [&>button:last-child]:justify-center [&>button:last-child]:rounded-full [&>button:last-child]:bg-white [&>button:last-child]:text-slate-900 [&>button:last-child]:shadow-lg [&>button:last-child:hover]:bg-white/90 [&>button:last-child_svg]:h-5 [&>button:last-child_svg]:w-5"
        onOpenAutoFocus={() => setCurrent(index)}
      >
        {photos.length > 1 && <p className="absolute left-4 top-5 text-[13px] font-semibold text-white/85">{shown + 1} / {photos.length}</p>}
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

/** The design's house with a paw inside (Pet Boarding phone hero and place page tile). */
/** The desktop boarding headers' icon (designs): a solid house with a white paw inside. */
export function SolidHousePaw({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path d="M24 5.5a3 3 0 0 1 1.95.72l16.6 14.2a2.4 2.4 0 0 1-1.56 4.22H39v15.6a3.8 3.8 0 0 1-3.8 3.8H12.8A3.8 3.8 0 0 1 9 40.24v-15.6H7a2.4 2.4 0 0 1-1.56-4.22l16.6-14.2A3 3 0 0 1 24 5.5Z" fill="currentColor" />
      <g fill="#fff"><ellipse cx="24" cy="33" rx="5.4" ry="4.5" /><ellipse cx="17.3" cy="27.2" rx="2.2" ry="2.7" /><ellipse cx="21.5" cy="23.3" rx="2.2" ry="2.8" /><ellipse cx="26.5" cy="23.3" rx="2.2" ry="2.8" /><ellipse cx="30.7" cy="27.2" rx="2.2" ry="2.7" /></g>
    </svg>
  );
}

export function HousePaw({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path d="M6 22.5 24 7l18 15.5" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M34 8.5h4.5v8" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 20v19.5a2.5 2.5 0 0 0 2.5 2.5h21a2.5 2.5 0 0 0 2.5-2.5V20" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <g fill="currentColor"><ellipse cx="24" cy="32" rx="5.2" ry="4.4" /><ellipse cx="17.6" cy="26.4" rx="2.1" ry="2.6" /><ellipse cx="21.6" cy="22.6" rx="2.1" ry="2.7" /><ellipse cx="26.4" cy="22.6" rx="2.1" ry="2.7" /><ellipse cx="30.4" cy="26.4" rx="2.1" ry="2.6" /></g>
    </svg>
  );
}
