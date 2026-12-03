import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { HeroCard } from "./phone-art-hero";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronRight, PawPrint, Search, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { useLanguageStore } from "../../lib/language";

/**
 * Phone building blocks for the veterinarian and administrator workspaces
 * (the Nov 2 phone designs: "Pastel Veterinary Clinic Dashboard",
 * "Pet Clinic Appointments", "Pet Patients", "Messages", "Follow-ups",
 * "Admin Dashboard Overview", "Approvals"). Desktop keeps its own layout.
 */

const TONES = {
  mint: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
  blue: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg",
  amber: "bg-[#fde9c8] text-[#c2700c] dark:bg-warning/15 dark:text-warning-fg",
  violet: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  rose: "bg-[#fde3e3] text-[#c53030] dark:bg-danger/15 dark:text-danger-fg",
} as const;
export type PhoneTone = keyof typeof TONES;
export const phoneToneClass = (tone: PhoneTone) => TONES[tone];

/**
 * "Good morning, Dr. …" header: photo (or icon), greeting, the name on one
 * line, then the role and a short meta line (today's date). No photo art —
 * beside a long name it pushed the text into three lines.
 */
export function GreetingHero({ photoUrl, initial, icon: Icon, greeting, name, subtitle, roleIcon: RoleIcon, roleLabel, meta }: {
  photoUrl?: string;
  initial?: string;
  /** Shown instead of a photo (the administrator design uses a shield). */
  icon?: LucideIcon;
  greeting?: string;
  name: string;
  /** A plain line under the name (administrator design). */
  subtitle?: string;
  roleIcon?: LucideIcon;
  roleLabel?: string;
  /** Small text after the role chip, e.g. today's date. */
  meta?: string;
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl border border-[#d9eee6] bg-gradient-to-br from-[#f3faf7] to-[#e2f2eb] px-3.5 py-3 shadow-xs dark:border-border dark:from-surface dark:to-surface-secondary">
      <PawPrint aria-hidden="true" className="pointer-events-none absolute -bottom-3 -right-2 -z-10 h-20 w-20 -rotate-12 fill-current text-primary/[0.07]" />
      <div className="flex items-center gap-3">
        {Icon ? (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#25a882] to-[#156b55] text-white shadow-sm"><Icon className="h-6 w-6" /></span>
        ) : photoUrl ? (
          <img src={photoUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-surface" />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#d5efe4] text-xl font-bold text-[#156b55] ring-2 ring-white dark:bg-primary/15 dark:text-primary dark:ring-surface">{initial || "?"}</span>
        )}
        <div className="min-w-0 flex-1">
          {greeting ? <p className="text-xs text-[#3a5468] dark:text-accent-muted">{greeting}</p> : null}
          <h2 className="truncate text-[16.5px]/[1.3] font-bold tracking-tight text-[#13304a] dark:text-accent">{name}</h2>
          {subtitle ? <p className="text-xs/[1.4] text-[#3a5468] dark:text-accent-muted">{subtitle}</p> : null}
          {roleLabel || meta ? (
            <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#3a5468] dark:text-accent-muted">
              {roleLabel ? (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-semibold text-[#156b55] ring-1 ring-[#cfe8de] dark:bg-primary/15 dark:text-primary dark:ring-transparent">
                  {RoleIcon ? <RoleIcon className="h-3.5 w-3.5 shrink-0" /> : null}<span className="truncate">{roleLabel}</span>
                </span>
              ) : null}
              {meta ? <span className="truncate">{meta}</span> : null}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export type PhoneStat = { tone: PhoneTone; icon: LucideIcon; value: ReactNode; label: string; onClick?: () => void; active?: boolean };

const TONE_TEXT = {
  mint: "text-[#156b55] dark:text-success-fg",
  blue: "text-[#1d6fb0] dark:text-info-fg",
  amber: "text-[#c2700c] dark:text-warning-fg",
  violet: "text-[#6c4fd6] dark:text-primary",
  rose: "text-[#c53030] dark:text-danger-fg",
} as const;

/**
 * Key numbers as one slim bar: value over label, divided by hairlines — no
 * box per number (the owner found four tiles in a row heavy on a phone).
 * Four across, or two by two with `cols={2}` / below 360 px.
 */
export function PhoneStats({ items, cols = 4 }: { items: PhoneStat[]; cols?: 2 | 4 }) {
  const four = cols === 4;
  return (
    <div className={cn("grid overflow-hidden rounded-2xl border border-[#e3efea] bg-surface shadow-xs dark:border-border", four ? "grid-cols-2 min-[360px]:grid-cols-4" : "grid-cols-2")}>
      {items.map((s, i) => (
        <button
          key={s.label}
          type="button"
          onClick={s.onClick}
          disabled={!s.onClick}
          aria-pressed={s.active}
          className={cn(
            "relative flex min-w-0 flex-col items-center justify-start px-1.5 py-2.5 text-center transition-colors disabled:cursor-default",
            // hairlines between cells (right edge, and a bottom edge on the first row when wrapping to 2 × 2)
            i % 2 === 0 && "border-r border-[#eef3f1] dark:border-border",
            four && i === 1 && "min-[360px]:border-r",
            i < 2 && (four ? "border-b border-[#eef3f1] min-[360px]:border-b-0 dark:border-border" : "border-b border-[#eef3f1] dark:border-border"),
            s.active && "bg-[#eef8f4] dark:bg-primary/10",
          )}
        >
          <span className={cn("text-[18px] font-bold leading-tight tabular-nums", TONE_TEXT[s.tone])}>{s.value}</span>
          <span className="mt-0.5 text-xs leading-tight text-accent-subtle [overflow-wrap:break-word]">{s.label}</span>
          {s.active ? <span aria-hidden="true" className="absolute inset-x-4 bottom-0 h-[2.5px] rounded-full bg-[#156b55] dark:bg-primary" /> : null}
        </button>
      ))}
    </div>
  );
}

export type PhoneChip<K extends string> = { key: K; label: string; count?: number; icon?: LucideIcon; dot?: boolean };

/** Rounded filter chips with counts; they wrap onto a second row when they don't fit. */
export function PhoneChips<K extends string>({ value, onChange, options, label }: { value: K; onChange: (k: K) => void; options: Array<PhoneChip<K>>; label?: string }) {
  return (
    // Chips wrap onto a second row rather than running off the screen (long SI/TA labels).
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.key)}
            className={cn(
              "inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3.5 py-1 text-left text-[13px] leading-tight transition-colors",
              on ? "border-[#156b55] bg-[#eaf7f0] font-medium text-[#156b55] dark:border-primary dark:bg-primary/15 dark:text-primary" : "border-[#e3ece9] bg-surface text-[#13304a] shadow-[0_2px_6px_rgba(14,59,67,0.04)] dark:border-border dark:text-accent",
            )}
          >
            {o.dot ? <span className="h-2 w-2 rounded-full bg-[#156b55] dark:bg-primary" /> : null}
            {o.icon ? <o.icon className="h-3.5 w-3.5" /> : null}
            <span className="min-w-0">{o.label}{o.count !== undefined ? <span className="whitespace-nowrap tabular-nums"> ({o.count})</span> : null}</span>
          </button>
        );
      })}
    </div>
  );
}

export type PhoneTab<K extends string> = { key: K; label: string; count?: number; warn?: boolean };

/**
 * Thin underline tabs for phones: text on one hairline, the active tab marked
 * by a short green bar — no boxes or filled pills. `fill` spreads a few tabs
 * across the width (filters); otherwise the row scrolls sideways.
 */
export function PhoneTabs<K extends string>({ tabs, value, onChange, label, fill, className }: {
  tabs: Array<PhoneTab<K>>;
  value: K;
  onChange: (k: K) => void;
  label?: string;
  fill?: boolean;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("flex w-full border-b border-[#e3efea] dark:border-border", fill ? "" : "gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {tabs.map((tab) => {
        const on = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tab.key)}
            className={cn(
              "relative flex min-h-10 items-center justify-center gap-1.5 pb-2 pt-1.5 text-[13.5px] leading-tight transition-colors",
              fill ? "min-w-0 flex-1 px-0.5 text-center text-[13px] max-[360px]:text-[12.5px]" : "shrink-0 whitespace-nowrap",
              on ? "font-semibold text-[#156b55] dark:text-primary" : "font-medium text-accent-subtle hover:text-accent",
            )}
          >
            {/* The count rides on the label's last word, so it never drops onto a line of its own. */}
            <span className={cn("min-w-0", fill && "[overflow-wrap:break-word]")}>
              {tab.label}
              {tab.count !== undefined ? (
                <span className={cn("ml-1 whitespace-nowrap text-xs font-semibold tabular-nums", on ? "text-[#156b55] dark:text-primary" : tab.warn ? "text-warning-fg" : "text-accent-faint")}>{tab.count}</span>
              ) : null}
            </span>
            <span aria-hidden="true" className={cn("absolute -bottom-px left-1/2 h-[2.5px] -translate-x-1/2 rounded-full bg-[#156b55] transition-all dark:bg-primary", on ? "w-full max-w-[72px]" : "w-0")} />
          </button>
        );
      })}
    </div>
  );
}

/** Search box with an optional control (a filter menu) on its right. */
/**
 * Vet phone page card (Appointments / Patients / Messages designs). The art is the design's card with whatever
 * rises above it (the dog's head) kept and the page around it transparent: it sits at its natural size in the
 * bottom-right, so the pets look exactly as drawn, and the dog breaks out over the card's top edge.
 * `overflow` / `ratio` are the art's height above the card / the card's height, each ÷ the art's width.
 */
export function VetPageCard({ art, overflow, ratio, clear, from, to, icon: Icon, iconImage, iconStyle = "circle", title, subtitle, wide, titleClass, iconClass }: {
  art: string;
  /** where the art's pets and decorations begin, as a share of the card width (measured from the picture):
   *  in Sinhala / Tamil the text column stops before it */
  clear?: number;
  overflow: number;
  ratio: number;
  /** the card's own mint, top and bottom (sampled from the art) */
  from: string;
  to: string;
  icon?: LucideIcon | ((p: { className?: string }) => ReactNode);
  /** a picture in place of the icon circle (the admin design's shield) */
  iconImage?: string;
  /** circle = mint disc (most designs), solid = green rounded square with a white icon (Shop, Pet Boarding),
   *  tile = mint rounded square (Announcements) */
  iconStyle?: "circle" | "solid" | "tile";
  /** the text may run a little further right (the admin greeting, whose art leaves more room) */
  wide?: boolean;
  /** English title size when a design draws it larger (Dec 1 vet designs). */
  titleClass?: string;
  /** Size of the icon disc when a design draws it larger. */
  iconClass?: string;
  title: string;
  subtitle: string;
}) {
  // Sinhala / Tamil run longer: keep them clear of the dog (narrower column, subtitle to three lines).
  const latin = useLanguageStore((st) => st.language) === "en";
  // Sinhala / Tamil text runs longer and makes the card taller. Scaling the art up with it (as in English) moves
  // the pets left over the words, so there the art keeps its design size at the bottom-right, the card grows
  // upward in its own top mint, and the text column stops where the pets begin.
  const fixedArt = !latin && clear !== undefined;
  return (
    <section className="relative isolate" style={{ paddingTop: `calc((100vw - 2rem) * ${overflow})` }}>
      <div className="relative overflow-visible rounded-[20px] shadow-[0_4px_14px_rgba(14,59,67,0.06)]" style={{ backgroundImage: fixedArt ? `linear-gradient(to top, ${to}, ${from} calc((100vw - 2rem) * ${ratio}), ${from})` : `linear-gradient(${from}, ${to})`, minHeight: `calc((100vw - 2rem) * ${ratio})` }}>
        {/* Height follows the card (plus the part that rises above it), width follows the picture: at the normal card
            height this is the art at its own size; when longer text makes the card taller the picture scales up from
            the bottom-right with it, so the design never stops part-way down the card. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0" style={{ clipPath: "inset(-400px 0 0 0 round 0 0 20px 20px)" }}>
          <img src={art} alt="" className="absolute bottom-0 right-0 w-auto max-w-none select-none dark:brightness-[0.92]" style={fixedArt ? { height: `calc((100vw - 2rem) * ${overflow + ratio})` } : { height: `${((overflow + ratio) / ratio) * 100}%`, minWidth: "100%", objectFit: "cover", objectPosition: "right bottom" }} />
        </div>
        <div className={cn("relative z-10 flex items-center gap-2.5 py-2 pl-[3.5%]", !fixedArt && (latin ? (wide ? "pr-[35%]" : "pr-[40%]") : "pr-[44%]"))} style={{ minHeight: `calc((100vw - 2rem) * ${ratio})`, paddingRight: fixedArt ? `${((1 - clear + 0.025) * 100).toFixed(1)}%` : undefined }}>
          {iconImage
            ? <img src={iconImage} alt="" aria-hidden="true" className={cn("h-12 w-11 shrink-0 select-none object-contain", !latin && "max-[399px]:hidden")} />
            : Icon ? (
              // Sinhala / Tamil titles are long single words: below 400px the icon gives its room to the text.
              <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center", iconClass, !latin && "max-[399px]:hidden",
                iconStyle === "solid" ? "rounded-[14px] bg-gradient-to-br from-[#25a882] to-[#156b55] text-white shadow-[0_4px_10px_rgba(23,104,79,0.25)]"
                  : iconStyle === "tile" ? "rounded-[14px] bg-[#d2efe2] text-[#156b55]"
                    : "rounded-full bg-[#d2efe2] text-[#156b55]")}><Icon className="h-[22px] w-[22px]" /></span>
            ) : null}
          <div className="min-w-0">
            <h2 className={cn("font-bold tracking-tight text-[#0d2a4a] [overflow-wrap:anywhere]", latin ? titleClass ?? "line-clamp-2 text-[16px]/[1.2] max-[359px]:text-[14px]" : "text-[15px]/[1.25]")}>{title}</h2>
            <p className={cn("mt-0.5 text-[#3a5468]", latin && titleClass ? "mt-1 line-clamp-3 text-[min(3.15vw,13px)]/[1.35]" : "text-xs/[1.3]", latin && !titleClass && "line-clamp-2 max-[359px]:line-clamp-1")}>{subtitle}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "Awaiting approval 2 ⎯⎯" / "Published Announcements" heading with the short green underline (admin designs). */
export function PhoneListHeading({ title, count, action }: { title: string; count?: number; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1 pt-0.5">
      <h3 className="relative flex min-w-0 items-baseline pb-1.5 text-[15px] font-bold text-[#0d2a4a] dark:text-accent">
        <span className="min-w-0">{title}</span>{count !== undefined ? <span className="ml-2 shrink-0 font-medium tabular-nums text-[#156b55] dark:text-primary">{count}</span> : null}
        <span aria-hidden="true" className="absolute bottom-0 left-0 h-[3px] w-9 rounded-full bg-[#156b55] dark:bg-primary" />
      </h3>
      {action}
    </div>
  );
}

export function PhoneSearch({ value, onChange, placeholder, children }: { value: string; onChange: (v: string) => void; placeholder: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#3a5468] dark:text-accent-faint" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-11 w-full text-ellipsis rounded-full border border-[#e3ece9] bg-surface pl-10 pr-3 text-[13.5px] text-accent shadow-[0_2px_8px_rgba(14,59,67,0.05)] placeholder:text-[#7a8696] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-border"
        />
      </div>
      {children}
    </div>
  );
}

/** Coloured status pill with a dot ("● Confirmed"). */
export function StatusDot({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />{children}
    </span>
  );
}

/** White card with a title row ("Today's schedule … View all >"). */
export function PhoneCard({ icon: Icon, title, action, className, children }: { icon?: LucideIcon; title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border border-[#e3efea] bg-surface p-3 shadow-xs dark:border-border", className)}>
      {title ? (
        <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-2">
          <h3 className="flex min-w-[55%] flex-1 items-center gap-2 text-[15px] font-bold text-[#13304a] dark:text-accent">
            {Icon ? <Icon className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" /> : null}<span className="min-w-0 truncate">{title}</span>
          </h3>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** "View all >" text link used in card headers. */
export function ViewAll({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex shrink-0 items-center gap-0.5 py-2 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">
      {children}<ChevronRight className="h-4 w-4" />
    </button>
  );
}

/**
 * Pill tabs with an icon and a count (admin AI & audit, Announcements and Support
 * phone designs): the active pill is solid brand green, the others white.
 * Long Sinhala/Tamil labels wrap inside equal pills instead of running off the screen.
 */
export function PhonePillTabs<K extends string>({ tabs, value, onChange, label, plainCount = false, solid = false }: {
  tabs: Array<{ key: K; label: string; icon?: LucideIcon; count?: number; /** Icon colour while not chosen. */ tone?: string }>;
  value: K;
  onChange: (k: K) => void;
  label?: string;
  /** No longer needed: icons now show whenever the row fits (kept so callers don't break). */
  wideIcons?: boolean;
  /** Count shown as "Requests 0" rather than "Requests (0)". */
  plainCount?: boolean;
  /** Owner pages: the active pill is the same solid green as the page's buttons (admin designs keep the gradient). */
  solid?: boolean;
}) {
  // As in the designs, the pills carry icons — but only while the row fits: when it would overflow the icons
  // go first (step 1), then the padding tightens (step 2), and then (long SI/TA labels) the pills wrap onto a
  // second row (step 3) — the row never runs off the screen and no word is broken.
  const rowRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  const [width, setWidth] = useState(0);
  const sig = `${width}|${tabs.map((t) => `${t.label}${t.count ?? ""}`).join("|")}`;
  const sigRef = useRef(sig);
  useEffect(() => {
    const el = rowRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (sigRef.current !== sig) { sigRef.current = sig; if (fit !== 0) { setFit(0); return; } }
    const el = rowRef.current;
    if (el && fit < 3 && el.scrollWidth > el.clientWidth + 1) setFit(fit + 1);
  });
  const wraps = fit === 3;
  return (
    <div
      ref={rowRef}
      role="tablist"
      aria-label={label}
      className={cn("-mx-4 -mb-3 -mt-1 flex gap-1.5 overflow-hidden px-4 pb-3 pt-1", wraps && "flex-wrap")}
    >
      {tabs.map((t) => {
        const on = t.key === value;
        const Icon = t.icon;
        const count = t.count !== undefined ? <span className={cn("tabular-nums", plainCount || wraps ? "ml-1" : "-ml-0.5", on ? "text-white" : "text-[#13304a] dark:text-accent")}>{plainCount ? t.count : `(${t.count})`}</span> : null;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.key)}
            className={cn(
              "inline-flex min-w-0 items-center justify-center rounded-full border font-medium transition-colors",
              wraps ? "min-h-10 max-w-full flex-1 basis-auto px-3 py-1 text-center text-[13px] leading-tight"
                : cn("h-10 flex-1 shrink-0 basis-auto whitespace-nowrap", fit === 2 ? "gap-1 px-2.5 text-[12.5px]" : "gap-1.5 px-3 text-[13px]"),
              on ? cn("border-transparent text-white shadow-[0_4px_10px_rgba(23,104,79,0.22)]", solid ? "bg-[#156b55] dark:bg-primary" : "bg-[#156b55] dark:from-primary dark:to-primary") : "border-[#e6eeeb] bg-surface text-[#13304a] shadow-[0_2px_8px_rgba(14,59,67,0.05)] dark:border-border dark:text-accent",
            )}
          >
            {Icon && fit === 0 ? <Icon className={cn("h-4 w-4 shrink-0", on ? "text-white" : t.tone ?? "text-[#156b55] dark:text-primary")} /> : null}
            {t.label}{count}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A full-screen detail page on phones (instead of a pop-up): top bar with a back
 * arrow and the title, scrolling content, and the actions fixed at the bottom.
 * Opening it adds a history entry, so the phone's back button / gesture closes it.
 */
export function PhoneDetailPage({ open, title, onClose, children, footer, backLabel = "Back", bare }: {
  open: boolean;
  /** The page draws its own header and footer (a design page); only the scroll area is provided. */
  bare?: boolean;
  backLabel?: string;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    let poppedByUser = false;
    window.history.pushState({ sathsuwaDetail: true }, "");
    const onPop = () => { poppedByUser = true; closeRef.current(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") window.history.back(); };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      // Closed by an action (saved, deleted…): drop the entry this page added.
      if (!poppedByUser && window.history.state?.sathsuwaDetail) window.history.back();
    };
  }, [open]);
  if (!open) return null;
  if (bare) {
    return createPortal(
      <div role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} className="fixed inset-0 z-[45] flex flex-col overflow-y-auto overflow-x-hidden bg-[#f4faf7] animate-in dark:bg-background">{children}</div>,
      document.body,
    );
  }
  return createPortal(
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[45] flex flex-col bg-[#f3f8f6] animate-in dark:bg-background">
      <header className="flex shrink-0 items-center gap-1 border-b border-[#e3efea] bg-surface px-1 pb-1.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] dark:border-border">
        <button type="button" onClick={() => window.history.back()} aria-label={backLabel} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#13304a] hover:bg-surface-secondary dark:text-accent">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="min-w-0 flex-1 truncate pr-3 text-[17px] font-bold text-[#13304a] dark:text-accent">{title}</h1>
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">{children}</div>
      {footer ? <div className="shrink-0 border-t border-[#e3efea] bg-surface px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 dark:border-border [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal [&_button]:px-2 [&_button]:py-1.5 [&_button]:leading-tight">{footer}</div> : null}
    </div>,
    document.body,
  );
}

/**
 * Phones: an add / edit form as its own page (Add vet, Add clinic, Add boarding place, Add item) — a round back
 * button over the hero card with the page's title and line, then the form in one white card. It sits above the
 * app like PhoneDetailPage, so the phone's back gesture closes it.
 */
export function AddFormPage({ open, onClose, title, subtitle, children, admin }: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  backLabel?: string;
  /** Admin app: the admin Overview's hero. */
  admin?: boolean;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!open) return;
    let poppedByUser = false;
    window.history.pushState({ sathsuwaDetail: true }, "");
    // AppShell reads this: its back arrow and tabs close the page first.
    document.body.dataset.addPage = "1";
    const onPop = () => { poppedByUser = true; closeRef.current(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      delete document.body.dataset.addPage;
      if (!poppedByUser && window.history.state?.sathsuwaDetail) window.history.back();
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    // z-[19]: under the floating header (z-20) and the tab bar (z-30), over the page.
    <div role="dialog" aria-modal="true" aria-label={title} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
      className="fixed inset-0 z-[19] overflow-y-auto overflow-x-hidden bg-[#f3f9f6] animate-in dark:bg-background lg:hidden">
      {/* Once the form scrolls, a solid band sits behind the header so its words stay readable. */}
      <div aria-hidden="true" className={cn("pointer-events-none fixed inset-x-0 top-0 z-[1] h-[calc(env(safe-area-inset-top)+64px)] bg-[#eef7f3] shadow-[0_2px_10px_rgba(14,59,67,0.08)] transition-opacity dark:bg-surface", scrolled ? "opacity-100" : "opacity-0")} />
      <div className="relative min-h-full px-4 pb-[calc(env(safe-area-inset-bottom)+110px)] pt-20">
        <HeroCard title={title} subtitle={subtitle} admin={admin} />
        <section className="mt-3 rounded-[22px] bg-surface p-4 shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border dark:border-border">{children}</section>
      </div>
    </div>,
    document.body,
  );
}
