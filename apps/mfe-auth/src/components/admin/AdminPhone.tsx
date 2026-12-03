import type { ReactNode } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight, Filter, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { useLanguageStore } from "../../lib/language";
import { AdminTopHero } from "../ui/phone-art-hero";
import heroAppts from "../../assets/images/vet-appts-hero-d1.webp";
import heroPatients from "../../assets/images/vet-patients-hero-d3.webp";
import heroFollowUps from "../../assets/images/vet-followups-hero-d3.webp";
import heroMessages from "../../assets/images/vet-messages-hero-d3.webp";
import heroGreet from "../../assets/images/vet-greet-hero-d3.webp";

/** The vet app's full-width heroes (Bookings and the pages made like it), shared by the admin pages. */
export const WIDE_HEROES = [
  { art: heroAppts, height: 45.8, clear: 53 },
  { art: heroPatients, height: 45.8, clear: 50 },
  { art: heroFollowUps, height: 40, clear: 44 },
  { art: heroMessages, height: 36, clear: 48 },
  { art: heroGreet, height: 56, clear: 57 },
] as const;

/**
 * Pieces for the Dec 1 admin phone designs ("Mint Pet Health Dashboard.png", "SathSuwā Veterinary Approvals
 * Dashboard.png", "SathSuwā Veterinarian Approvals.png", "SathSuwā Veterinary Clinic Dashboard.png", "SathSuwā Pet
 * Boarding Dashboard (1).png", "SathSuwā Pet Shop Dashboard.png", "Pet Support Tickets Empty State.png",
 * "SathSuwā Announcements Dashboard.png", "SathSuwā AI Performance Dashboard.png", "SathSuwā Pet Profile Dashboard.png").
 */

export const AD_NAVY = "text-[#13304a] dark:text-accent";
export const AD_SUB = "text-[#3a5468] dark:text-accent-subtle";
export const AD_CARD = "rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border";

/**
 * The page's own art card (cut whole from its PNG, words removed): the page illustration on the left, the dog and
 * cat on the right. The title and line are set live between them. The art keeps its own shape on the bottom-right,
 * so when longer Sinhala / Tamil text makes the card taller it grows in the art's own mint and the pets never move
 * under the words.
 */
export function AdminHero({ art, ratio, left, clear, title, subtitle, footer, titleClass, subClass, wide = 0, card }: {
  /** Which of the vet heroes to draw (Bookings style). */
  wide?: number;
  /** Keep the old inset art card (a page with its own header, e.g. the new-announcement page). */
  card?: boolean;
  art: string;
  /** The art's height ÷ width. */
  ratio: number;
  /** Where the words start (fraction of the width, after the illustration). */
  left: number;
  /** Where the pets start (fraction of the width). */
  clear: number;
  title: string;
  subtitle: string;
  footer?: ReactNode;
  /** English sizes for a narrow text space (the defaults fit the admin section cards). */
  titleClass?: string;
  subClass?: string;
}) {
  const language = useLanguageStore((s) => s.language);
  const en = language === "en";
  if (!card) {
    // The admin Overview's hero ("Mint Pet Health Dashboard.png") on every admin section.
    void wide;
    return <AdminTopHero title={title} subtitle={subtitle} stroke={!footer} footer={footer} />;
  }
  // The card always has the art's own shape and the art fills it untouched; the words are sized to fit the gap
  // between the illustration and the pets (smaller text rather than a stretched card or words over the pets).
  return (
    <section className="relative isolate overflow-hidden rounded-[24px] bg-[#e4f6ee] shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:bg-surface-tertiary" style={{ aspectRatio: `1 / ${ratio}` }}>
      <img src={art} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none dark:opacity-60" />
      <div
        className="flex h-full flex-col justify-center overflow-hidden py-[3%]"
        style={{ paddingLeft: `${(left * 100).toFixed(1)}%`, paddingRight: `${((1 - clear + 0.015) * 100).toFixed(1)}%` }}
      >
        <h2 title={title} className={cn("font-extrabold tracking-[-0.01em]", AD_NAVY, en ? cn("line-clamp-2 text-[min(4.4vw,18px)]/[1.15]", titleClass) : "line-clamp-2 text-[min(3.6vw,14px)]/[1.25]")}>{title}</h2>
        <p title={subtitle} className={cn("mt-1", AD_SUB, en ? cn("line-clamp-3 text-[min(2.95vw,11.5px)]/[1.3]", subClass) : "line-clamp-3 text-[11px]/[1.3]")}>{subtitle}</p>
        {footer ? <div className="mt-1.5">{footer}</div> : null}
      </div>
    </section>
  );
}

export type AdminTile = {
  key: string;
  icon: LucideIcon;
  value: ReactNode;
  label: string;
  /** Icon disc + icon colours. */
  tone: string;
  active?: boolean;
  onClick?: () => void;
  /** A tinted tile (shop) rather than a white one. */
  tint?: string;
};

/** Four number tiles: icon disc, number, label (a green underline on the chosen one). 2 × 2 in Sinhala / Tamil. */
export function AdminTiles({ tiles, numberFirst = true }: { tiles: AdminTile[]; numberFirst?: boolean }) {
  const language = useLanguageStore((s) => s.language);
  const en = language === "en";
  return (
    <div className={cn("grid gap-1.5", en ? "grid-cols-4" : "grid-cols-2")}>
      {tiles.map((t) => {
        const num = <span className="block text-[19px] font-extrabold leading-tight tabular-nums text-[#13304a] dark:text-accent">{t.value}</span>;
        const label = <span className={cn("block w-full leading-tight", t.active ? "font-semibold text-[#156b55] dark:text-primary" : "text-[#3a5468] dark:text-accent-subtle", en ? "line-clamp-2 text-[11.5px]" : "text-[11.5px]")}>{t.label}</span>;
        return (
          <button
            key={t.key}
            type="button"
            disabled={!t.onClick}
            onClick={t.onClick}
            aria-pressed={t.onClick ? Boolean(t.active) : undefined}
            className={cn(
              "relative flex min-w-0 items-center overflow-hidden rounded-[18px] px-1 py-2.5 text-center shadow-[0_4px_14px_rgba(14,59,67,0.06)] disabled:cursor-default dark:border dark:border-border",
              en ? "flex-col" : "gap-2 px-2.5 text-left",
              t.tint ?? "bg-surface",
            )}
          >
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", t.tone)}><t.icon className="h-[18px] w-[18px]" /></span>
            <span className={cn("min-w-0", en ? "mt-1 w-full" : "flex-1")}>
              {numberFirst ? <>{num}{label}</> : <>{label}{num}</>}
            </span>
            {t.active ? <span aria-hidden="true" className={cn("absolute bottom-1 h-[3px] rounded-full bg-[#156b55] dark:bg-primary", en ? "left-1/2 w-10 -translate-x-1/2" : "left-3 w-8")} /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The designs' outlined "Filter" pill: opens a menu of choice groups (sort, category, priority …). */
export function AdminFilterMenu({ label, groups, active }: {
  label: string;
  active?: boolean;
  groups: Array<{ label: string; value: string; options: Array<{ key: string; label: string }>; onChange: (k: string) => void }>;
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className={cn("relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full border bg-surface px-4 text-[13.5px] font-semibold shadow-[0_2px_8px_rgba(14,59,67,0.05)] outline-none focus-visible:ring-2 focus-visible:ring-primary", active ? "border-[#156b55]/60 text-[#156b55] dark:text-primary" : "border-[#dbe7e2] text-[#13304a] dark:border-border dark:text-accent")}>
        <Filter className="h-[18px] w-[18px]" />{label}
        {active ? <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#156b55]" /> : null}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 max-h-[70vh] w-64 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 shadow-lg">
          {groups.map((g, i) => (
            <div key={g.label} className={cn(i > 0 && "mt-1 border-t border-border pt-1")}>
              <DropdownMenu.Label className="px-2.5 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-wide text-accent-faint">{g.label}</DropdownMenu.Label>
              <DropdownMenu.RadioGroup value={g.value} onValueChange={g.onChange}>
                {g.options.map((o) => (
                  <DropdownMenu.RadioItem key={o.key} value={o.key} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-accent outline-none data-[highlighted]:bg-surface-secondary data-[state=checked]:font-semibold data-[state=checked]:text-primary">
                    <span className="min-w-0 flex-1">{o.label}</span>
                    <DropdownMenu.ItemIndicator><Check className="h-4 w-4" /></DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </div>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** The tinted card that closes each design (icon, title, one line, optional button on the right). */
export function AdminNoteCard({ icon, title, sub, action, onClick }: { icon: ReactNode; title: string; sub?: string; action?: string; onClick?: () => void }) {
  return (
    <div className="relative flex items-center gap-3 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#e6f7ef] to-[#d6f1e4] px-4 py-3 dark:from-surface-secondary dark:to-surface-secondary">
      <span className="shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-[13.5px] font-bold leading-snug", AD_NAVY)}>{title}</p>
        {sub ? <p className={cn("text-[12px]/[1.35]", AD_SUB)}>{sub}</p> : null}
      </div>
      {action && onClick ? (
        <button type="button" onClick={onClick} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#156b55] px-3.5 text-[12.5px] font-semibold text-white shadow-[0_4px_10px_rgba(21,107,85,0.25)] dark:bg-primary">
          {action}<ChevronRight className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

/** Status pill as drawn: tinted, with a dot or an icon. */
export function AdminPill({ tone, icon: Icon, dot, children, className }: { tone: string; icon?: LucideIcon; dot?: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11.5px] font-semibold", tone, className)}>
      {dot ? <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", dot)} /> : Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

export const PILL = {
  pending: "bg-[#fdebd3] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg",
  active: "bg-[#dcf3e8] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
  done: "bg-[#e3edfc] text-[#1d4f9c] dark:bg-info/15 dark:text-info-fg",
  red: "bg-[#fde4e4] text-[#c62828] dark:bg-danger-light dark:text-danger-fg",
  violet: "bg-[#efe6fd] text-[#6d3fd0] dark:bg-info/15 dark:text-info-fg",
  grey: "bg-[#eef1f5] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle",
  blue: "bg-[#e1ecfb] text-[#1d5fb0] dark:bg-info/15 dark:text-info-fg",
};

/**
 * Desktop banner for the Dec 1 admin designs ("Pastel Green Pet Shop Dashboard.png", "Pet Care Support Ticket
 * Dashboard.png", "Friendly Pet Clinic Announcements Dashboard.png"): the design's whole banner (icon on the left, pets
 * on the right, words painted out) drawn at its own shape, with the title, line and action set live between them.
 */
export function AdminDeskBanner({ art, ratio, left, clear, title, subtitle, action }: {
  art: string;
  ratio: number;
  left: number;
  clear: number;
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <section className="relative isolate grid overflow-hidden rounded-[24px] bg-[#eaf7f1] shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:bg-surface-tertiary">
      <img src={art} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-auto w-full select-none dark:opacity-50" />
      {/* the art's own height; the words share its cell and may make it taller */}
      <span aria-hidden="true" className="[grid-area:1/1]" style={{ paddingTop: `${(ratio * 100).toFixed(2)}%` }} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 py-4 [grid-area:1/1]" style={{ paddingLeft: `${(left * 100).toFixed(1)}%`, paddingRight: `${((1 - clear) * 100).toFixed(1)}%` }}>
        <div className="min-w-0 flex-1 basis-56">
          <h2 className={cn("text-[clamp(24px,1.9vw,32px)]/[1.15] font-extrabold tracking-tight", AD_NAVY)}>{title}</h2>
          <p className={cn("mt-1.5 text-[clamp(13.5px,0.95vw,15.5px)]/[1.4]", AD_SUB)}>{subtitle}</p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </section>
  );
}
