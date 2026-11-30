import type { ReactNode } from "react";
import { useLanguageStore } from "../../lib/language";
import { cn } from "../../lib/utils";
import petsCutout from "../../assets/images/pets-cutout.png";

/**
 * Phone page hero drawn from a design's own artwork ("Pastel Pet Health Check Dashboard.png",
 * "Pet Clinics Map and Care Finder.png"): the art starts under the floating header (`AppShell tintHeader`),
 * with the icon, title, subtitle and the short green stroke set live on its left. `height` is the art's
 * height as a share of the screen width; the text column stops before the pets (`clear`, % of the width). When the
 * words need more room than the art, the art fills the taller panel from its bottom-right, so the pets are never cut.
 */
export function PhoneArtHero({ art, icon, title, subtitle, height, clear = 50, inset, titleClass, subtitleClass, stroke = true, footer }: {
  art: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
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
}) {
  const en = useLanguageStore((st) => st.language) === "en";
  return (
    <div className="relative isolate -mx-4 -mt-20 px-4 pb-2 pt-[calc(20.5vw-2px)]" style={{ minHeight: `${height}vw` }}>
      <img src={art} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover object-[100%_100%] dark:hidden" />
      <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[40%] max-w-[190px] select-none dark:block" />
      <div style={{ paddingRight: `${en ? clear : Math.max(36, clear - 10)}%`, paddingLeft: inset }}>
        <h2 className={cn("flex items-center gap-2.5 font-extrabold tracking-[-0.01em] text-[#0f3d30] dark:text-accent", en ? titleClass ?? "text-[min(5.4vw,22px)]/[1.15]" : "text-[max(14px,min(3.9vw,19px))]/[1.3]")}>
          {/* Sinhala/Tamil words are long: the title gets the icon's room so no word is split. */}
          {en ? <span className="shrink-0">{icon}</span> : null}
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        <p className={cn("mt-2 font-medium text-[#3d4b5c] dark:text-accent-muted", en ? "text-[max(12px,min(3.3vw,15px))]/[1.3]" : "line-clamp-3 text-[11.5px]/[1.4]", en && subtitleClass)}>{subtitle}</p>
        {footer ?? (stroke ? <span aria-hidden="true" className="mt-2 block h-[3px] w-[53px] rounded-full bg-[#1d8a60] dark:bg-primary" /> : null)}
      </div>
    </div>
  );
}
