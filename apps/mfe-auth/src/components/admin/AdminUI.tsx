import { useEffect, useRef, useState, type ReactNode } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, CalendarDays, Check, ChevronDown, Info, MoreVertical, X, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { useLanguageStore } from "../../lib/language";

/**
 * Small building blocks shared by the admin Veterinarians, Approvals and
 * Clinics pages (SathSuwā admin designs).
 */

/** Plain page header (Clinics design): mint circle icon, title, subtitle, actions on the right. */
export function AdminPageHeader({ icon: Icon, title, subtitle, action }: { icon: LucideIcon; title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 max-sm:gap-3">
      <div className="flex min-w-0 items-center gap-4 max-sm:gap-3">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#dcefe7] text-[#156b55] max-sm:h-11 max-sm:w-11 sm:h-[76px] sm:w-[76px] dark:bg-primary/15 dark:text-primary">
          <Icon className="h-8 w-8 max-sm:h-5 max-sm:w-5 sm:h-9 sm:w-9" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2 className="text-[24px]/[1.2] font-bold tracking-tight text-[#13304a] dark:text-accent max-sm:text-[17px]/[1.25] sm:text-[28px]/[1.2]">{title}</h2>
          {subtitle ? <p className="mt-1 text-[14px] text-[#3a5468] dark:text-accent-subtle max-sm:mt-0.5 max-sm:text-[13px] sm:text-[15px]">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

/** White rounded strip that holds search and filters. */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2.5 rounded-[18px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border max-sm:gap-2 max-sm:p-2.5 max-sm:[&>*]:min-w-0", className)}>{children}</div>;
}

/** "All statuses ⌄" pill: a dropdown of options with a check on the current one. */
export function FilterSelect<T extends string>({ value, options, onChange, label, icon: Icon, className }: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  /** Accessible name, e.g. "Status". */
  label: string;
  icon?: LucideIcon;
  className?: string;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  // Phones below 400px: the Sinhala/Tamil label gets the icon's room
  const language = useLanguageStore((st) => st.language);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={label} data-long={language !== "en" && (current?.label.length ?? 0) > 14} className={cn("group inline-flex h-11 min-w-[150px] items-center justify-between gap-3 rounded-full max-sm:h-auto max-sm:min-h-9 max-sm:py-1 max-sm:min-w-0 max-sm:flex-1 max-sm:basis-[calc(50%-4px)] max-[399px]:data-[long=true]:basis-full max-sm:gap-1.5 max-sm:pl-3 max-sm:pr-2.5 max-sm:text-[13px] border border-[#dfece7] bg-surface pl-4 pr-3.5 text-[14px] font-medium text-[#13304a] shadow-xs outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:border-primary dark:border-border dark:text-accent", className)}>
        <span className="flex min-w-0 items-center gap-2">{Icon ? <Icon className={cn("h-4 w-4 shrink-0 text-[#156b55] dark:text-primary", language !== "en" && "max-[399px]:hidden")} /> : null}{/* phones: long SI/TA labels wrap instead of being cut */}<span className="truncate max-sm:whitespace-normal max-sm:text-left max-sm:leading-tight">{current?.label}</span></span>
        <ChevronDown className="h-4 w-4 shrink-0 text-accent-faint transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-50 max-h-80 min-w-[200px] overflow-y-auto rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          {options.map((o) => (
            <DropdownMenu.Item key={o.value} onSelect={() => onChange(o.value)} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-accent outline-none data-[highlighted]:bg-surface-secondary">
              <span className="flex-1">{o.label}</span>
              {o.value === value ? <Check className="h-4 w-4 text-primary" /> : null}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export type MenuAction = { icon: LucideIcon; label: string; onSelect: () => void; danger?: boolean } | null | false;

/** The ⋮ button with a short list of actions. Empty entries are skipped. */
export function MoreMenu({ actions, label }: { actions: MenuAction[]; label: string }) {
  const items = actions.filter(Boolean) as Array<Exclude<MenuAction, null | false>>;
  if (!items.length) return null;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={label} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#13304a] outline-none transition-colors hover:bg-surface-secondary focus-visible:ring-2 focus-visible:ring-primary dark:text-accent">
        <MoreVertical className="h-5 w-5" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-[210px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          {items.map((a) => (
            <DropdownMenu.Item key={a.label} onSelect={a.onSelect} className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] outline-none data-[highlighted]:bg-surface-secondary", a.danger ? "text-danger-fg" : "text-accent")}>
              <a.icon className="h-4 w-4" />{a.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/**
 * "Select date range" box: opens a small panel with From / To dates.
 * Values are YYYY-MM-DD strings ("" = open end).
 */
export function DateRangeFilter({ from, to, onChange, labels, locale, className }: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  labels: { placeholder: string; from: string; to: string; clear: string };
  locale: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const text = from && to ? `${fmt(from)} – ${fmt(to)}` : from ? `${labels.from} ${fmt(from)}` : to ? `${labels.to} ${fmt(to)}` : "";
  const field = "h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-accent outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30";
  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-[#dfece7] bg-surface px-4 text-left text-[14px] outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary dark:border-border"
      >
        <CalendarDays className="h-[18px] w-[18px] shrink-0 text-[#3a5468] dark:text-accent-muted" strokeWidth={1.75} />
        <span className={cn("min-w-0 flex-1 truncate", text ? "text-[#13304a] dark:text-accent" : "text-accent-faint")}>{text || labels.placeholder}</span>
        {text ? (
          <span role="button" tabIndex={0} aria-label={labels.clear} onClick={(e) => { e.stopPropagation(); onChange("", ""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onChange("", ""); } }} className="rounded-full p-1 text-accent-faint hover:bg-surface-secondary hover:text-accent">
            <X className="h-3.5 w-3.5" />
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-border bg-surface p-3 shadow-lg">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-medium text-accent-subtle">{labels.from}
              <input type="date" value={from} max={to || undefined} onChange={(e) => onChange(e.target.value, to)} className={field} />
            </label>
            <label className="space-y-1 text-xs font-medium text-accent-subtle">{labels.to}
              <input type="date" value={to} min={from || undefined} onChange={(e) => onChange(from, e.target.value)} className={field} />
            </label>
          </div>
          {from || to ? (
            <button type="button" onClick={() => onChange("", "")} className="mt-2 py-1.5 text-xs font-semibold text-primary hover:underline">{labels.clear}</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** True when an ISO timestamp falls inside a YYYY-MM-DD range (both ends inclusive, local time). */
export function inDateRange(iso: string, from: string, to: string) {
  const t = new Date(iso).getTime();
  if (from && t < new Date(`${from}T00:00:00`).getTime()) return false;
  if (to && t > new Date(`${to}T23:59:59.999`).getTime()) return false;
  return true;
}

export type SortDir = "asc" | "desc";

/** A column heading that sorts the table; shows ↑ / ↓ on the active column. */
export function SortHeader<K extends string>({ column, label, sort, onSort, ariaLabel, className }: {
  column: K;
  label: string;
  sort: { key: K; dir: SortDir };
  onSort: (key: K) => void;
  ariaLabel: string;
  className?: string;
}) {
  const active = sort.key === column;
  const Icon = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      aria-label={ariaLabel}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
      className={cn("group inline-flex items-center gap-1 rounded py-1 text-left font-semibold outline-none hover:text-[#156b55] focus-visible:ring-2 focus-visible:ring-primary dark:hover:text-primary", className)}
    >
      {label}
      <Icon className={cn("h-3.5 w-3.5 shrink-0", active ? "text-[#156b55] dark:text-primary" : "text-accent-faint opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100")} />
    </button>
  );
}

/** Mint note at the foot of a page, with an optional link on the right. */
export function InfoBar({ children, linkLabel, onLink }: { children: ReactNode; linkLabel?: string; onLink?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[#dcefe7] bg-[#eef8f4] px-4 py-3 dark:border-border dark:bg-surface-secondary">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white dark:bg-primary"><Info className="h-4 w-4" /></span>
      <p className="min-w-[55%] flex-1 text-[13px] text-[#0e4c5f] dark:text-accent-muted">{children}</p>
      {linkLabel && onLink ? (
        <button type="button" onClick={onLink} className="inline-flex items-center gap-1 py-2 text-[13px] font-semibold text-[#156b55] hover:underline dark:text-primary">{linkLabel}<ArrowRight className="h-4 w-4" /></button>
      ) : null}
    </div>
  );
}

/** Small tinted status pill (Active, Pending approval, Inactive…). */
export function StatusChip({ tone, children, className }: { tone: "success" | "warning" | "danger" | "neutral"; children: ReactNode; className?: string }) {
  const tones = {
    success: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
    warning: "bg-[#fdf0d5] text-[#a15c07] dark:bg-warning/15 dark:text-warning-fg",
    danger: "bg-[#fde4e4] text-[#b42318] dark:bg-danger/15 dark:text-danger-fg",
    neutral: "bg-surface-tertiary text-accent-muted",
  } as const;
  return <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}
