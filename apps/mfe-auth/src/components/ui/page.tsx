import type { ReactNode } from "react";
import { ChevronRight, Heart, Moon, PawPrint, Search, Sun, Sunset, X, type LucideIcon } from "lucide-react";
import greetingPets from "../../assets/images/greeting-pets.png";
import { cn } from "../../lib/utils";

/** Segmented tabs for switching views within a page (e.g. Requests / Upcoming / Past). */
export function SegmentedTabs<T extends string>({
  value, onChange, options, className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; count?: number }>;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("flex w-full max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1 shadow-xs sm:inline-flex sm:w-auto [&>button]:flex-1 [&>button]:justify-center sm:[&>button]:flex-none", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-semibold transition-colors sm:gap-2 sm:px-4 sm:text-sm",
              active ? "bg-primary/10 text-primary" : "text-accent-subtle hover:text-accent",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn(
                "min-w-[20px] rounded-full px-1.5 text-center text-xs font-semibold tabular-nums",
                active ? "bg-primary/10 text-primary" : "bg-surface text-accent-faint",
              )}>
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Pill-shaped quick filters (e.g. All / High risk / Vaccine overdue). */
export function FilterChips<T extends string>({
  value, onChange, options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; count?: number }>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
              active
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-surface text-accent-muted hover:border-primary/50 hover:text-accent",
            )}
          >
            {option.label}
            {option.count !== undefined && <span className={cn("tabular-nums", active ? "opacity-90" : "text-accent-faint")}>{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Search field with a leading icon and a clear button. */
export function SearchInput({
  value, onChange, placeholder, className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 w-full rounded-full border border-border-strong bg-surface pl-10 pr-9 text-sm text-accent shadow-xs outline-none transition-colors placeholder:text-accent-faint focus:border-primary focus:ring-2 focus:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-accent-faint hover:bg-surface-tertiary hover:text-accent"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/** Calendar-style date chip used at the start of appointment rows. */
export function DateBadge({ iso, locale, tone = "default" }: { iso: string | null; locale: string; tone?: "default" | "primary" }) {
  const date = iso ? new Date(iso) : null;
  const valid = date && !Number.isNaN(date.getTime());
  return (
    <div className={cn(
      "flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border",
      tone === "primary" ? "border-primary/20 bg-primary/10 text-primary" : "border-border bg-surface-secondary text-accent",
    )}>
      {valid ? (
        <>
          <span className="text-[11px] font-semibold uppercase leading-none tracking-wide opacity-80">
            {date!.toLocaleDateString(locale, { month: "short" })}
          </span>
          <span className="mt-1 text-lg font-bold leading-none tabular-nums">{date!.getDate()}</span>
        </>
      ) : (
        <span className="text-lg text-accent-faint">—</span>
      )}
    </div>
  );
}

/**
 * Page-level building blocks shared by every dashboard, so section titles,
 * stat tiles and empty states look the same everywhere.
 *
 * These used to be re-declared inside each dashboard's render function, which
 * also made React remount them on every render.
 */

/**
 * Section header as a designed banner (SathSuwā dashboard style): mint
 * gradient card, teal icon tile, title and subtitle, actions on the right,
 * with soft green shapes, paw prints and hearts in the corner.
 */
export function SectionHeader({ title, subtitle, action, icon: Icon = PawPrint }: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="relative isolate mb-5 overflow-hidden rounded-2xl border border-[#d6ebe4] bg-gradient-to-br from-[#f3fbf8] via-[#eef8f4] to-[#e2f3ec] px-4 py-4 shadow-xs dark:border-border dark:from-surface dark:via-surface dark:to-surface-tertiary sm:px-6 sm:py-5">
      {/* With actions on the right, keep only the soft shape so nothing collides. */}
      <BannerDecor shapesOnly={Boolean(action)} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3aa892] to-[#1d8a76] text-white shadow-sm sm:h-14 sm:w-14">
            <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-accent sm:text-[22px]">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-[#5a7389] dark:text-accent-subtle sm:text-[14px]">{subtitle}</p> : null}
          </div>
        </div>
        {action ? <div className="relative z-10 flex flex-wrap items-center gap-2">{action}</div> : null}
      </div>
    </div>
  );
}

/** Decorative corner of a banner: soft green shapes, a paw print and hearts. */
export function BannerDecor({ shapesOnly }: { shapesOnly?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[340px] md:block">
      <svg viewBox="0 0 340 120" preserveAspectRatio="xMaxYMax slice" className="absolute bottom-0 right-0 h-full w-full text-[#cfe8dd] dark:text-primary/10">
        <path d="M340 120 L70 120 C92 96 128 82 168 78 C210 74 228 46 262 30 C292 16 318 14 340 16 Z" fill="currentColor" opacity="0.65" />
        <path d="M340 120 L170 120 C190 104 222 96 254 92 C286 88 312 72 340 52 Z" fill="currentColor" />
      </svg>
      {!shapesOnly && (
        <>
          <PawPrint className="absolute right-[42%] top-4 h-6 w-6 -rotate-12 fill-current text-primary/15" />
          <Heart className="absolute right-[26%] top-3 h-5 w-5 text-primary/25" strokeWidth={1.75} />
          <Heart className="absolute right-5 top-5 h-4 w-4 text-primary/25" strokeWidth={1.75} />
        </>
      )}
    </div>
  );
}

type Tone = "default" | "primary" | "success" | "warning" | "danger" | "info";

const TONE_ICON: Record<Tone, string> = {
  default: "bg-primary/10 text-primary",
  primary: "bg-primary/10 text-primary",
  success: "bg-success-light text-success-fg",
  warning: "bg-warning-light text-warning-fg",
  danger: "bg-danger-light text-danger-fg",
  info: "bg-info-light text-info-fg",
};

/** A single headline number. Clickable when `onClick` is given. */
export function StatTile({
  label, value, icon: Icon, tone = "default", hint, onClick,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  /** One short line under the number explaining it, e.g. "due in 7 days". */
  hint?: ReactNode;
  onClick?: () => void;
}) {
  const body = (
    <span className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-3.5">
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12", TONE_ICON[tone])}>
        <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-bold leading-tight tracking-tight text-accent tabular-nums">{value}</span>
        <span className="block text-[13px] font-medium leading-snug text-accent-subtle">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs text-accent-faint">{hint}</span> : null}
      </span>
    </span>
  );
  // justify-start: a <button> centres its content vertically by default,
  // which made tiles with and without a hint line sit unevenly.
  const base = "flex h-full flex-col justify-center rounded-2xl border border-border bg-surface p-4 text-left shadow-xs";
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(base, "group w-full transition-colors hover:border-border-strong hover:shadow-sm")}>
      {body}
    </button>
  ) : (
    <div className={base}>{body}</div>
  );
}

/** Friendly "nothing here yet" with an optional next step. */
export function EmptyState({
  icon: Icon, title, description, action, className,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      {/* A small illustration: soft rings, the section's icon on a teal tile, paws and hearts around it. */}
      <span aria-hidden="true" className="relative mb-4 flex h-28 w-28 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-primary/[0.06]" />
        <span className="absolute inset-3 rounded-full bg-primary/[0.08]" />
        <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3aa892] to-[#117365] text-white shadow-md shadow-primary/20">
          <Icon className="h-7 w-7" strokeWidth={1.9} />
        </span>
        <PawPrint className="absolute -left-3 top-3 h-5 w-5 -rotate-12 fill-current text-primary/20" />
        <PawPrint className="absolute -right-2 bottom-2 h-4 w-4 rotate-12 fill-current text-primary/20" />
        <Heart className="absolute -right-1 top-1 h-4 w-4 fill-current text-peach/60" />
        <span className="absolute bottom-4 left-0 h-2 w-2 rounded-full bg-info/30" />
      </span>
      <p className="text-base font-bold text-accent">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-accent-subtle">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/**
 * Profile summary card: a teal cover with paws, the avatar (passed as
 * `avatar`) overlapping it, name, a role pill and an optional stat row.
 */
export function ProfileCover({
  avatar, name, role, roleIcon: RoleIcon, stats, children,
}: {
  avatar: ReactNode;
  name: ReactNode;
  role: ReactNode;
  roleIcon: LucideIcon;
  stats?: Array<[ReactNode, string]>;
  children?: ReactNode;
}) {
  return (
    <section className="h-fit overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
      <div aria-hidden="true" className="relative h-24 bg-gradient-to-br from-[#3aa892] via-[#1d8a76] to-[#0d454b]">
        <PawPrint className="absolute right-6 top-4 h-8 w-8 rotate-12 fill-current text-white/15" />
        <PawPrint className="absolute left-8 top-8 h-6 w-6 -rotate-12 fill-current text-white/15" />
        <Heart className="absolute right-20 top-10 h-5 w-5 text-white/25" />
      </div>
      <div className="relative -mt-12 px-5 pb-5">
        {avatar}
        <div className="mt-3 text-center">
          <p className="text-lg font-bold text-accent">{name}</p>
          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"><RoleIcon className="h-3.5 w-3.5" />{role}</span>
        </div>
        {stats?.length ? (
          <div className="mt-5 grid divide-x divide-border rounded-xl border border-border bg-surface-secondary/60 py-3 text-center" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
            {stats.map(([value, label]) => (
              <div key={label} className="px-1">
                <p className="text-lg font-bold text-accent tabular-nums">{value}</p>
                <p className="truncate text-[11px] text-accent-faint">{label}</p>
              </div>
            ))}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}

/** A bordered panel with an optional titled header row. */
export function Panel({
  title, description, action, children, className, bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-border bg-surface shadow-xs", className)}>
      {title ? (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pb-1 pt-4">
          <div className="min-w-0">
            <h3 className="text-[16px] font-bold text-[#0e4c5f] dark:text-accent">{title}</h3>
            {description ? <p className="mt-0.5 text-[13px] text-accent-subtle">{description}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      <div className={cn(title ? "p-5 pt-3" : "p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** A clickable list row with a trailing chevron. */
export function ListRow({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3.5 rounded-xl border border-border bg-surface p-3.5 text-left shadow-xs transition-colors hover:border-border-strong hover:bg-surface-secondary",
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 items-center gap-3.5">{children}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
    </button>
  );
}

/**
 * Placeholder shown while data loads. Showing an empty state ("No pets yet")
 * before the request finished told users their data was gone.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-lg bg-surface-tertiary", className)} />;
}

/**
 * The dashboard greeting (SathSuwā dashboard design): a time-of-day icon, the
 * greeting, a one-line summary, and the dog-and-cat illustration on the right.
 */
/**
 * Mint banner from the vet designs: a soft-green icon tile, an optional
 * eyebrow (date), the title and subtitle, and the dog-and-cat illustration.
 */
export function HeroBanner({ icon: Icon, iconClassName, eyebrow, title, subtitle, children }: {
  icon: LucideIcon;
  iconClassName?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-[#f2faf7] via-[#eaf6f1] to-[#dcefe7] px-5 py-5 shadow-xs dark:from-surface dark:via-surface dark:to-surface-secondary sm:px-6 lg:min-h-[150px]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[42%] lg:block">
        <span className="absolute -bottom-12 right-[-6%] h-[160%] w-[85%] rounded-full bg-[#cfe8dd]/70 dark:bg-primary/10" />
        <Heart className="absolute left-[6%] top-[22%] h-7 w-7 text-primary/30" strokeWidth={1.5} />
        <Heart className="absolute left-[16%] top-[58%] h-5 w-5 text-primary/25" strokeWidth={1.5} />
        <PawPrint className="absolute right-6 top-6 h-8 w-8 rotate-12 fill-current text-primary/15" />
      </div>
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-[12%] -z-10 hidden h-[136px] w-[230px] overflow-hidden xl:block">
        <img src={greetingPets} alt="" className="h-full w-full object-cover object-[52%_100%] [mask-image:linear-gradient(to_right,transparent,#000_14%,#000_86%,transparent)] dark:opacity-80" />
      </span>
      <div className="flex items-center gap-4 sm:gap-5">
        <span className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#d5efe4] text-primary sm:h-20 sm:w-20 dark:bg-primary/15", iconClassName)}>
          <Icon className="h-8 w-8 sm:h-10 sm:w-10" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 xl:max-w-[52%]">
          {eyebrow ? <p className="text-[13px] font-semibold text-primary">{eyebrow}</p> : null}
          <h2 className="text-[22px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[26px]/[1.2]">{title}</h2>
          {subtitle ? <p className="mt-1 text-[14px] text-accent-subtle sm:text-[15px]">{subtitle}</p> : null}
          {children}
        </div>
      </div>
    </section>
  );
}

/** Moon before 5 am, sun until 5 pm, sunset after. */
export function timeOfDayIcon(hour = new Date().getHours()): { icon: LucideIcon; className: string } {
  // Same thresholds as the owner's GreetingHeader.
  if (hour < 5) return { icon: Moon, className: "bg-[#e3e4fb] text-[#5a5fc7] dark:bg-primary/15" };
  if (hour < 17) return { icon: Sun, className: "bg-[#fff1cf] text-[#e6a313] dark:bg-warning/15" };
  return { icon: Sunset, className: "bg-[#ffe6d2] text-[#e07b24] dark:bg-warning/15" };
}

export function GreetingHeader({ greeting, name, subtitle, eyebrow }: {
  greeting: string;
  name: string;
  subtitle: ReactNode;
  /** Small line above the greeting, e.g. today's date. */
  eyebrow?: ReactNode;
}) {
  const hour = new Date().getHours();
  const Icon = hour < 5 ? Moon : hour < 17 ? Sun : Sunset;
  return (
    <div className="relative flex min-h-[92px] items-center gap-4 overflow-hidden">
      <Icon className="hidden h-11 w-11 shrink-0 text-[#f2b134] sm:block" strokeWidth={1.75} />
      <div className="relative z-10 min-w-0">
        {eyebrow ? <p className="text-sm font-semibold text-primary">{eyebrow}</p> : null}
        <h2 className="text-xl font-bold tracking-tight text-accent sm:text-[24px]">{greeting}, {name}</h2>
        <p className="mt-1 text-base text-[#5a7389] dark:text-accent-subtle">{subtitle}</p>
      </div>
      <img src={greetingPets} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 hidden h-[104px] w-auto select-none [mask-image:linear-gradient(to_right,transparent,#000_14%,#000_86%,transparent)] dark:opacity-80 lg:block" />
    </div>
  );
}
