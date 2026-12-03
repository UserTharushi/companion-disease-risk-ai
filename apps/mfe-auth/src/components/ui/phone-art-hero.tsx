import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useLanguageStore } from "../../lib/language";
import { cn } from "../../lib/utils";
import petsCutout from "../../assets/images/pets-cutout.png";
import vetTopArt from "../../assets/images/vet-top-e2.webp";
import adminTopArt from "../../assets/images/adm-ov-top-g.webp";
import { Heart } from "lucide-react";

/**
 * Phone page hero drawn from a design's own artwork ("Pastel Pet Health Check Dashboard.png",
 * "Pet Clinics Map and Care Finder.png"): the art starts under the floating header (`AppShell tintHeader`),
 * with the icon, title, subtitle and the short green stroke set live on its left. `height` is the art's
 * height as a share of the screen width; the text column stops before the pets (`clear`, % of the width). When the
 * words need more room than the art, the art fills the taller panel from its bottom-right, so the pets are never cut.
 */
const WAVE_SVG = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" preserveAspectRatio="none"><path d="M0 0H400V95.5C352 91.5 318 99.5 262 98C206 96.5 170 91 116 93.5C70 95.5 34 99.5 0 96.5Z"/></svg>')}")`;
/** A soft wave along the hero art's bottom edge (the page shows through below it) instead of a straight cut. */
export const HERO_WAVE: CSSProperties = { WebkitMaskImage: WAVE_SVG, maskImage: WAVE_SVG, WebkitMaskSize: "100% 100%", maskSize: "100% 100%", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat" };

/**
 * The colour along the top edge of a picture (average of its first rows), so a panel that grows above the picture
 * continues in the same colour. Cached per picture.
 */
const topColours = new Map<string, string>();
export function useTopColour(src: string, fallback = "#f3faf7") {
  const [colour, setColour] = useState(() => topColours.get(src) ?? fallback);
  useEffect(() => {
    if (topColours.has(src)) { setColour(topColours.get(src)!); return; }
    const img = new Image();
    img.onload = () => {
      try {
        const w = 64, h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * 64));
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const ctx = c.getContext("2d"); if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, Math.min(2, h)).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        if (!n) return;
        const hex = `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
        topColours.set(src, hex); setColour(hex);
      } catch { /* keep the fallback */ }
    };
    img.src = src;
  }, [src]);
  return colour;
}
/** The art's top 7% fades into the panel colour above it, so there is never a visible edge. */
const ART_TOP_FADE: CSSProperties = { WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 7%)", maskImage: "linear-gradient(to bottom, transparent, #000 7%)" };

export function PhoneArtHero({ art, icon, title, subtitle, height, clear = 50, inset, titleClass, subtitleClass, stroke = true, footer, clearAlways, below, natural, localTitleClass }: {
  art: string;
  icon: ReactNode;
  title: string;
  subtitle: ReactNode;
  /** Art height ÷ art width, in vw (e.g. 44.4). */
  height: number;
  clear?: number;
  /** The design draws its hero as an inset card: the text starts this far in (px) past the page gutter. */
  inset?: number;
  /** English title size when a design draws it larger or smaller than the default. */
  titleClass?: string;
  /** Extra classes on the English subtitle (e.g. a narrower measure, as drawn). */
  subtitleClass?: string;
  /** The short green stroke under the subtitle (some designs have none). */
  stroke?: boolean;
  /** A small link set under the subtitle, in place of the stroke. */
  footer?: ReactNode;
  /** Keep the same text column in Sinhala / Tamil (art whose pets start near the middle). */
  clearAlways?: boolean;
  /** Something set inside the hero panel under the art (the clinic finder's tabs). */
  below?: ReactNode;
  /** Art whose top fades to the page's near-white: drawn at its own size on the bottom, never scaled up, so when the
   *  words need more height (Sinhala / Tamil) the panel grows upward in that white instead of the pets growing. */
  natural?: boolean;
  /** Sinhala / Tamil title size (e.g. smaller so a long word fits the column whole). */
  localTitleClass?: string;
}) {
  const en = useLanguageStore((st) => st.language) === "en";
  const top = useTopColour(art);
  // The words stop 8px before the pets in every language (the art is drawn at the screen's width, so `clear` is a
  // share of the screen); when they need more height the panel grows upward instead.
  void clearAlways;
  const words = (
    <div style={{ paddingRight: `calc(${clear}vw - 8px)`, paddingLeft: inset }}>
        <h2 className={cn("flex items-center gap-2.5 font-extrabold tracking-[-0.01em] text-[#13304a] dark:text-accent", en ? titleClass ?? "text-[min(5.4vw,22px)]/[1.15]" : localTitleClass ?? "text-[max(13px,min(3.6vw,18px))]/[1.3]")}>
          {/* Sinhala/Tamil words are long: the title gets the icon's room so no word is split. */}
          {en && icon ? <span className="shrink-0">{icon}</span> : null}
          {/* Whole words only: a Sinhala / Tamil word is never split across lines (the size above keeps it in the column). */}
          <span className={cn("min-w-0", en ? "break-words" : "[overflow-wrap:normal]")}>{title}</span>
        </h2>
        <p className={cn("mt-2 break-words font-medium text-[#3a5468] dark:text-accent-muted", en ? "text-[max(12px,min(3.3vw,15px))]/[1.3]" : "line-clamp-4 text-[11px]/[1.45]", en && subtitleClass)}>{subtitle}</p>
        {footer ? <div className="max-w-full [&>*]:max-w-full [&>*]:whitespace-normal">{footer}</div> : (stroke ? <span aria-hidden="true" className="mt-2 block h-[3px] w-[53px] rounded-full bg-[#156b55] dark:bg-primary" /> : null)}
    </div>
  );
  if (below) {
    // `below` (the clinic tabs) sits over the bottom edge of the picture, as the design's location card does: the
    // pets' faces stay clear above it, their lower bodies run on behind the pills.
    return (
      <div className="relative isolate -mx-4 -mt-20">
        <div className="relative isolate flex flex-col justify-center px-4 pb-[8vw] pt-[calc(20.5vw-2px)]" style={{ minHeight: `${height}vw` }}>
          {/* The art at its own size along the bottom (never zoomed or cut); any extra height above is its top colour. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 dark:hidden" style={{ background: top }}>
            <img src={art} alt="" style={ART_TOP_FADE} className="absolute inset-x-0 bottom-0 h-auto w-full select-none" />
          </div>
          <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[40%] max-w-[190px] select-none dark:block" />
          {words}
        </div>
        <div className="relative z-10 -mt-[5.5vw] px-4">{below}</div>
      </div>
    );
  }
  if (natural) {
    return (
      <div className="relative isolate -mx-4 -mt-20 flex flex-col justify-center px-4 pb-[5vw] pt-[calc(20.5vw-2px)]" style={{ minHeight: `${height + 3}vw` }}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[#f6fcf9] dark:hidden" style={HERO_WAVE}>
          <img src={art} alt="" className="absolute inset-x-0 bottom-0 h-auto w-full select-none" />
        </div>
        <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[40%] max-w-[190px] select-none dark:block" />
        {words}
      </div>
    );
  }
  return (
    <div className="relative isolate -mx-4 -mt-20 flex flex-col justify-center px-4 pb-[5vw] pt-[calc(20.5vw-2px)]" style={{ minHeight: `${height + 3}vw` }}>
      {/* The art at its own size along the bottom (never zoomed, so the pets are never cut); when the words need more
          height the panel grows upward in the art's own top colour. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 dark:hidden" style={{ ...HERO_WAVE, background: top }}>
        <img src={art} alt="" style={ART_TOP_FADE} className="absolute inset-x-0 bottom-0 h-auto w-full select-none" />
      </div>
      <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[40%] max-w-[190px] select-none dark:block" />
      {words}
    </div>
  );
}

/**
 * Hero card of "SathSuwā Veterinarian Dashboard.png", used by every vet and admin page on phones: a rounded card
 * below the floating header with the design's own art (dog with a stethoscope, cat, paw, leaves) drawn unchanged at
 * its own shape on the bottom-right. The words sit on the left and stop before the paw (54% of the width); when
 * they need more height the card grows upward in the art's own pale mint, so the pets are never covered or cut.
 */
const TOP_FADE = { WebkitMaskImage: "linear-gradient(to bottom, #000 96%, transparent)", maskImage: "linear-gradient(to bottom, #000 96%, transparent)" } as const;

/**
 * The admin app's hero ("Mint Pet Health Dashboard.png"): the design's whole top — mint waves behind the floating
 * header, the dog and cat with the heart and chart bubble on the right — drawn full width from the top of the screen
 * at its own shape (64.29vw), with the words on its left before the dog (57%). Used on every admin phone page.
 */
/** The header strip (logo, bell, account) sits on the plain page: the art's waves fade in only below it. */
const ADMIN_TOP_CLEAR = { WebkitMaskImage: "linear-gradient(to bottom, transparent 14vw, #000 19.5vw)", maskImage: "linear-gradient(to bottom, transparent 14vw, #000 19.5vw)" } as const;

export function AdminTopHero({ eyebrow, title, subtitle, lead, footer, stroke }: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  lead?: ReactNode;
  footer?: ReactNode;
  stroke?: boolean;
}) {
  const en = useLanguageStore((st) => st.language) === "en";
  const longest = typeof title === "string" ? Math.max(...title.split(/\s+/).map((w) => w.length)) : 0;
  const titleSize = longest > 12 ? "text-[min(4.6vw,19px)]/[1.15]" : longest > 9 ? "text-[min(5.2vw,21px)]/[1.15]" : "text-[min(6vw,24px)]/[1.15]";
  return (
    <section className="relative isolate -mx-4 -mt-20 flex flex-col" style={{ minHeight: "64.29vw", paddingTop: "26vw", paddingBottom: "6vw" }}>
      <img src={adminTopArt} alt="" aria-hidden="true" style={ADMIN_TOP_CLEAR} className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover object-[100%_100%] dark:hidden" />
      <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[46%] max-w-[210px] select-none dark:block" />
      <div className={cn("flex flex-1 flex-col justify-center pl-[6.2vw]", en ? "pr-[57%]" : "pr-[58.5%]")}>
        {lead}
        {eyebrow ? <p className={cn("font-medium text-[#13304a] dark:text-accent-muted", en ? "text-[min(3.7vw,15px)]/[1.2]" : "text-[12px]/[1.35]")}>{eyebrow}</p> : null}
        <h2 className={cn("font-extrabold tracking-[-0.02em] text-[#13304a] [overflow-wrap:break-word] dark:text-accent", eyebrow ? "truncate" : "", en ? titleSize : "text-[min(4.2vw,17px)]/[1.3]")}>{title}</h2>
        {subtitle ? <p className={cn("mt-1 text-[#3a5468] dark:text-accent-muted", en ? "text-[min(3vw,12px)]/[1.35]" : "line-clamp-4 text-[11px]/[1.4]")}>{subtitle}</p> : null}
        {stroke ? <span aria-hidden="true" className="mt-2 block h-[3px] w-[34px] rounded-full bg-[#156b55] dark:bg-primary" /> : null}
        {footer ? <div className="mt-2.5">{footer}</div> : null}
      </div>
    </section>
  );
}

export function HeroCard({ eyebrow, title, subtitle, heart, lead, stroke = true, admin }: {
  /** Small line above the title (the greeting). */
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** The design's outline heart after the subtitle. */
  heart?: boolean;
  /** Something above the words (the profile photo). */
  lead?: ReactNode;
  /** The short green stroke under the words. */
  stroke?: boolean;
  /** Admin app: the admin Overview's picture instead of the vet card. */
  admin?: boolean;
}) {
  const en = useLanguageStore((st) => st.language) === "en";
  if (admin) return <AdminTopHero eyebrow={eyebrow} title={title} subtitle={subtitle} lead={lead} stroke={stroke} />;
  // A long single word (e.g. "Announcements") gets a smaller size rather than splitting across two lines.
  const longest = typeof title === "string" ? Math.max(...title.split(/\s+/).map((w) => w.length)) : 0;
  const titleSize = longest > 12 ? "text-[min(4.6vw,18px)]/[1.15]" : longest > 10 ? "text-[min(5vw,20px)]/[1.15]" : "text-[min(5.6vw,22px)]/[1.12]";
  return (
    // The design's whole top: the mint waves behind the floating header flow into the card (one picture, drawn full
    // width from the top of the screen); the words sit inside the card's left part.
    <section className="relative isolate -mx-4 -mt-20" style={{ minHeight: "53.67vw", paddingTop: lead ? "15vw" : "17.9vw", paddingBottom: "1.2vw" }}>
      <img src={vetTopArt} alt="" aria-hidden="true" style={TOP_FADE} className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover object-[100%_100%] dark:opacity-50" />
      <div className={cn("flex flex-col py-2 pl-[7.2vw] pr-[54%]", lead ? "justify-start" : "justify-center")} style={{ minHeight: "34.6vw" }}>
        {lead}
        {eyebrow ? <p className={cn("text-[#3a5468] dark:text-accent-muted", en ? "text-[min(3.4vw,13.5px)]/[1.3]" : "text-[11.5px]/[1.35]")}>{eyebrow}</p> : null}
        <h2 className={cn("font-extrabold tracking-[-0.01em] text-[#13304a] [overflow-wrap:break-word] dark:text-accent", eyebrow && "mt-0.5", en ? titleSize : "text-[15px]/[1.3]")}>{title}</h2>
        {subtitle ? (
          <p className={cn("mt-1.5 text-[#3a5468] dark:text-accent-muted", en ? "-mr-[12%] text-[min(2.95vw,11.5px)]/[1.35]" : "line-clamp-4 text-[11px]/[1.4]")}>
            {subtitle}{heart ? <Heart aria-hidden="true" className="ml-1 inline-block h-[1.15em] w-[1.15em] -translate-y-px text-[#156b55] dark:text-primary" strokeWidth={2} /> : null}
          </p>
        ) : null}
        {stroke ? <span aria-hidden="true" className="mt-2 block h-[3px] w-[34px] rounded-full bg-[#156b55] dark:bg-primary" /> : null}
      </div>
    </section>
  );
}
