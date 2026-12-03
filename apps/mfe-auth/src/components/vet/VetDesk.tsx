import { DESK_BANNER_BG } from "../ui/page";
import type { ReactNode } from "react";
import { ArrowLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * Desktop pieces of the vet "nn" designs ("SathSuwā Veterinary Dashboard Overview nn.png", "… Appointments
 * Dashboard nn.png", "Modern Veterinary Patient Dashboard nn.png"): the page banner with the design's dog and
 * cat, stat cards, Quick Actions and the small info cards of the right column. Art is cut from the PNGs; every
 * word is live text.
 */

export const VD_NAVY = "text-[#13304a] dark:text-accent";
export const VD_SUB = "text-[#3a5468] dark:text-accent-subtle";
export const VD_GREEN = "rounded-[22px] bg-gradient-to-br from-[#f1faf5] to-[#dcf3e7] shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:from-surface dark:to-surface";
export const VD_CARD = VD_GREEN;

/**
 * Banner: mint card with an icon disc and text on the left and the design's art on the right. The art is drawn
 * at min(its own width, 56% of the card) and the card's height follows it (padding in % of the width), so the
 * picture is never cropped; `band` is the share of the art above the card (the dog's head), shown by a second
 * copy outside the card's clip that keeps only that strip.
 */
export function VetDeskBanner({ art, artW, artH, band, icon, children, className, iconFrame, fade }: {
  art: string;
  /** The art's size at 1x (px) and the share of it above the card. */
  artW: number;
  artH: number;
  band: number;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
  /** Classes for the icon's frame in place of the mint circle (e.g. a rounded square tile). */
  iconFrame?: string;
  /** Soften the art's left edge into the banner (art cut from the middle of a design's banner). */
  fade?: boolean;
}) {
  const cardH = artH * (1 - band);
  const w = `min(${artW}px, 56%)`;
  const img = "pointer-events-none absolute bottom-0 right-0 h-auto max-w-none select-none dark:opacity-55";
  return (
    <section className={cn("relative isolate", className)}>
      <div className={cn("relative isolate flex overflow-hidden rounded-[24px] shadow-[0_4px_18px_rgba(14,59,67,0.06)]", DESK_BANNER_BG)}>
        <img src={art} alt="" aria-hidden="true" style={{ width: w, ...(fade ? { maskImage: "linear-gradient(to right,transparent,#000 14%)", WebkitMaskImage: "linear-gradient(to right,transparent,#000 14%)" } : {}) }} className={cn(img, "-z-10")} />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 hidden w-[55%] bg-gradient-to-r from-surface via-surface/85 to-transparent dark:block" />
        {/* min height = the card part of the art at the width it is drawn */}
        <span aria-hidden="true" className="w-0 shrink-0" style={{ paddingTop: `min(${cardH}px, ${(56 * cardH / artW).toFixed(3)}%)` }} />
        <div className="flex max-w-[46%] items-center gap-6 py-4 pl-5 pr-2 2xl:gap-7 2xl:pl-6">
          <span className={cn("flex h-[clamp(84px,6.5vw,108px)] w-[clamp(84px,6.5vw,108px)] shrink-0 items-center justify-center dark:bg-primary/15", iconFrame ?? "rounded-full bg-[#dcf2e8]")}>{icon}</span>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
      <img src={art} alt="" aria-hidden="true" style={{ width: w, maskImage: `linear-gradient(to bottom,#000 ${band * 100}%,transparent ${band * 100 + 0.3}%)`, WebkitMaskImage: `linear-gradient(to bottom,#000 ${band * 100}%,transparent ${band * 100 + 0.3}%)` }} className={img} />
    </section>
  );
}

/** "← Back" beside the floating header controls (Appointments PNG). */
export function VetBackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="-mt-[58px] mb-3 flex min-h-[40px] w-fit items-center gap-2.5 py-2 pr-3 text-[16px] font-medium text-[#156b55] hover:underline dark:text-primary">
      <ArrowLeft className="h-5 w-5" />{label}
    </button>
  );
}

// Owner-style tints: a soft gradient card per tone with a solid icon disc.
const STAT_TONE = {
  mint: { card: "from-[#eefaf4] to-[#d6f1e3]", disc: "from-[#25a882] to-[#156b55]" },
  blue: { card: "from-[#eef4fd] to-[#d9e7fb]", disc: "from-[#4a8be0] to-[#2a64b8]" },
  amber: { card: "from-[#fff6e8] to-[#fde5c3]", disc: "from-[#f7a63a] to-[#e2820f]" },
  violet: { card: "from-[#f4f1fe] to-[#e3dcfc]", disc: "from-[#8f79ea] to-[#6a52d4]" },
} as const;

export function VetDeskStat({ tone, icon: Icon, value, label, hint, onClick, active }: {
  tone: keyof typeof STAT_TONE; icon: LucideIcon; value: ReactNode; label: string; hint?: string; onClick?: () => void;
  /** Used as a filter: the chosen tile gets a ring. */
  active?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn(active && "ring-2 ring-[#156b55] ring-offset-2 ring-offset-[#f2f9f7] dark:ring-primary dark:ring-offset-surface-secondary", "flex min-w-0 items-center gap-4 rounded-[22px] bg-gradient-to-br p-4 text-left shadow-[0_6px_22px_rgba(14,59,67,0.06)] transition-shadow hover:shadow-[0_8px_26px_rgba(14,59,67,0.12)] dark:border dark:border-border dark:from-surface dark:to-surface 2xl:gap-5 2xl:p-5", STAT_TONE[tone].card)}>
      <span className={cn("flex h-[clamp(56px,4.4vw,76px)] w-[clamp(56px,4.4vw,76px)] shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-[0_6px_14px_rgba(14,59,67,0.15)] dark:from-primary dark:to-primary dark:text-primary-fg", STAT_TONE[tone].disc)}><Icon className="h-[46%] w-[46%]" strokeWidth={1.9} /></span>
      <span className="min-w-0">
        <span className={cn("block text-[clamp(24px,1.8vw,30px)] font-semibold leading-none tabular-nums", VD_NAVY)}>{value}</span>
        <span className={cn("mt-1.5 block text-[clamp(14px,1vw,16px)]/[1.3] font-medium", VD_NAVY)}>{label}</span>
        {hint ? <span className={cn("mt-0.5 block text-[13px]/[1.3]", VD_SUB)}>{hint}</span> : null}
      </span>
    </button>
  );
}

/** Card title row: icon, title, and an optional "View all →". */
export function VetCardHead({ icon: Icon, title, sub, action, onAction }: { icon?: LucideIcon; title: string; sub?: string; action?: string; onAction?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className={cn("flex items-center gap-3 text-[clamp(17px,1.25vw,20px)] font-semibold", VD_NAVY)}>
          {Icon ? <Icon className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} /> : null}{title}
        </h3>
        {sub ? <p className={cn("mt-0.5 text-[14px]", VD_SUB)}>{sub}</p> : null}
      </div>
      {action && onAction ? (
        <button type="button" onClick={onAction} className="-my-1 inline-flex shrink-0 items-center gap-1.5 py-1.5 text-[15px] font-medium text-[#156b55] hover:underline dark:text-primary">
          {action}<ChevronRight className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

/** Right column "Quick Actions": rows with a tinted icon disc, title, one line and a chevron. */
export function VetQuickActions({ title, items }: { title: string; items: Array<{ icon: LucideIcon; title: string; sub: string; onClick: () => void }> }) {
  return (
    <section className={cn(VD_GREEN, "p-4 2xl:p-5")}>
      <h3 className={cn("text-[clamp(17px,1.25vw,20px)] font-semibold", VD_NAVY)}>{title}</h3>
      <ul className="mt-3 space-y-2">
        {items.map((it) => (
          <li key={it.title}>
            <button type="button" onClick={it.onClick} className="flex w-full items-center gap-3 rounded-[16px] bg-surface/85 px-3 py-2.5 text-left transition-colors hover:bg-surface dark:border dark:border-border dark:bg-surface dark:hover:bg-surface-tertiary">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f4ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><it.icon className="h-5 w-5" strokeWidth={1.9} /></span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[15px] font-medium", VD_NAVY)}>{it.title}</span>
                <span className={cn("block text-[13px]", VD_SUB)}>{it.sub}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#3a5468] dark:text-accent-subtle" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A mint note card for the right column (icon disc, title, text). */
export function VetNoteCard({ icon: Icon, title, children }: { icon: LucideIcon; title?: string; children: ReactNode }) {
  return (
    <section className="flex items-start gap-4 rounded-[22px] bg-gradient-to-br from-[#e9f7f0] to-[#dcf2e7] p-4 dark:from-surface-tertiary dark:to-surface-tertiary 2xl:p-5">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/70 text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-7 w-7" strokeWidth={1.8} /></span>
      <div className="min-w-0">
        {title ? <h3 className={cn("text-[16px] font-semibold", VD_NAVY)}>{title}</h3> : null}
        <div className={cn("text-[13.5px]/[1.45]", title ? "mt-1" : "", "text-[#13304a] dark:text-accent-muted")}>{children}</div>
      </div>
    </section>
  );
}

/** The design's shield: a solid green shield with a white paw (the "Keep Pets Healthy" card). */
export function ShieldPaw({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="vdShield" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#23a37f" /><stop offset="1" stopColor="#0f6e57" /></linearGradient>
      </defs>
      <path d="M24 3 6 9.5v12.2C6 33.4 13.7 41.6 24 45c10.3-3.4 18-11.6 18-23.3V9.5z" fill="url(#vdShield)" />
      <g fill="#fff" transform="translate(12 12) scale(1)">
        <ellipse cx="5.2" cy="10.2" rx="2.1" ry="2.7" transform="rotate(-22 5.2 10.2)" />
        <ellipse cx="9.2" cy="5.6" rx="2.2" ry="2.9" transform="rotate(-6 9.2 5.6)" />
        <ellipse cx="14.8" cy="5.6" rx="2.2" ry="2.9" transform="rotate(6 14.8 5.6)" />
        <ellipse cx="18.8" cy="10.2" rx="2.1" ry="2.7" transform="rotate(22 18.8 10.2)" />
        <path d="M12 11.4c-2.7 0-5.8 3.5-5.8 6 0 1.7 1.3 2.8 3 2.8 1.2 0 1.9-.6 2.8-.6s1.6.6 2.8.6c1.7 0 3-1.1 3-2.8 0-2.5-3.1-6-5.8-6z" />
      </g>
    </svg>
  );
}

/**
 * The Nov 29 "mn" desktop banner (admin Overview, vet Follow-ups, vet Messages): a mint card with a large icon
 * disc, the title and one line on the left and the design's dog, cat, heart and paws on the right. The art is
 * cut from each PNG with its left edge faded, so it blends into the card at any width.
 */
export function MintDeskBanner({ art, icon, title, subtitle, className }: {
  art: string; icon: ReactNode; title: ReactNode; subtitle?: ReactNode; className?: string;
}) {
  return (
    <section className={cn("relative isolate flex min-h-[clamp(120px,9vw,152px)] items-center overflow-hidden rounded-[24px] shadow-[0_4px_18px_rgba(14,59,67,0.06)]", DESK_BANNER_BG, className)}>
      <img src={art} alt="" aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-auto max-w-[64%] select-none object-cover object-left dark:opacity-55" />
      <div className="flex min-w-0 max-w-[58%] items-center gap-5 py-4 pl-5 pr-3 2xl:gap-6 2xl:pl-6">
        <span className="flex h-[clamp(76px,6vw,100px)] w-[clamp(76px,6vw,100px)] shrink-0 items-center justify-center rounded-full bg-[#d4efe3] text-[#156b55] dark:bg-primary/15 dark:text-primary">{icon}</span>
        <div className="min-w-0">
          <h2 className={cn("text-[clamp(24px,1.95vw,32px)]/[1.15] font-bold tracking-tight [overflow-wrap:anywhere]", VD_NAVY)}>{title}</h2>
          {subtitle ? <p className="mt-1.5 text-[clamp(14px,1vw,16px)]/[1.45] text-[#13304a] dark:text-accent-muted">{subtitle}</p> : null}
        </div>
      </div>
    </section>
  );
}
