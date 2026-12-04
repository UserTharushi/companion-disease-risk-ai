import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";

/** "YYYY-MM-DD" helpers in local time (no UTC shift). */
const toKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};

/**
 * The app's date picker, in place of the browser's native one: a rounded field
 * showing the date in words ("12 Oct 2026") that opens a calendar card with
 * month and year navigation, "Today" and "Clear". Values stay "YYYY-MM-DD",
 * exactly like <input type="date">, so callers did not change.
 */
export function DateField({
  value, onChange, min, max, id, disabled, placeholder, className, triggerClassName, clearable = true, size = "md", bare, available,
  "aria-label": ariaLabel, "aria-invalid": ariaInvalid,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  clearable?: boolean;
  size?: "sm" | "md" | "lg";
  /** No border/background: for fields that sit inside a styled box (search bars). */
  bare?: boolean;
  /** Days that can be chosen (e.g. days with free appointment times): only these are enabled, shown tinted with a green dot. */
  available?: string[];
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const selected = value ? fromKey(value) : null;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => selected ?? (min ? fromKey(min) : null) ?? new Date());
  // "days" = the month grid; "month" / "year" = pick one of those directly.
  const [pane, setPane] = useState<"days" | "month" | "year">("days");
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [dropUp, setDropUp] = useState(false);
  // The calendar is drawn on its own layer (portal, fixed position): cards
  // such as Panel and scrolling dialogs clip their overflow, which cut it off.
  // Inside a Radix dialog the layer is marked `data-float-layer` so the dialog
  // treats it as its own (see DialogContent) and takes pointer events back.
  const [floating, setFloating] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setView(selected ?? (min ? fromKey(min) ?? new Date() : new Date()));
    setPane("days");
    const r = rootRef.current?.getBoundingClientRect();
    setDropUp(Boolean(r && window.innerHeight - r.bottom < 360 && r.top > 360));
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target) && !popRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Place the floating calendar under the field (or above it near the bottom
  // of the screen), kept inside the viewport, and follow scrolling/resizing.
  useLayoutEffect(() => {
    if (!open) { setFloating(null); return; }
    const place = () => {
      const r = rootRef.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(296, window.innerWidth - 32);
      const height = popRef.current?.offsetHeight ?? 360;
      const up = window.innerHeight - r.bottom < height + 16 && r.top > height + 16;
      setDropUp(up);
      setFloating({
        top: up ? r.top - height - 8 : r.bottom + 8,
        left: Math.max(16, Math.min(r.left, window.innerWidth - width - 16)),
      });
    };
    place();
    const raf = requestAnimationFrame(place); // again once the card has its real height
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: "narrow" })), [locale]);
  const year = view.getFullYear();
  const month = view.getMonth();
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // weeks start on Monday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1))];
  const todayKey = toKey(new Date());
  const avail = available ? new Set(available) : null;
  const outOfRange = (key: string) => (min && key < min) || (max && key > max) || (avail && !avail.has(key));
  const minY = min ? Number(min.slice(0, 4)) : new Date().getFullYear() - 100;
  const maxY = max ? Number(max.slice(0, 4)) : new Date().getFullYear() + 10;

  const pick = (key: string) => { onChange(key); setOpen(false); };
  const height = size === "sm" ? "h-9 text-[13px]" : size === "lg" ? "h-11 text-sm" : "h-10 text-sm";

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex w-full items-center gap-2 text-left text-accent outline-none transition-colors disabled:cursor-not-allowed disabled:opacity-50",
          bare ? "h-auto bg-transparent p-0 text-sm font-medium" : cn("rounded-xl border border-border bg-surface px-3.5 shadow-xs hover:border-primary/40 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 aria-[invalid=true]:border-danger", height, open && "border-primary ring-2 ring-primary/20"),
          triggerClassName,
        )}
      >
        {!bare && <CalendarDays className="h-4 w-4 shrink-0 text-primary" />}
        <span className={cn("min-w-0 flex-1 truncate", !selected && "font-normal text-accent-faint")}>
          {selected ? selected.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : placeholder ?? tr("pickDate")}
        </span>
        {clearable && selected && !disabled && !bare && (
          <span
            role="button"
            tabIndex={0}
            aria-label={tr("clearDate")}
            onClick={(e) => { e.stopPropagation(); onChange(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onChange(""); } }}
            className="-mr-1 rounded-full p-1 text-accent-faint hover:bg-surface-secondary hover:text-accent"
          >
            <X className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      {open && (() => {
        const card = (
        <div
          ref={popRef}
          role="dialog"
          aria-label={ariaLabel ?? tr("pickDate")}
          data-float-layer=""
          style={floating ? { position: "fixed", top: floating.top, left: floating.left, pointerEvents: "auto" } : undefined}
          className={cn(
            "z-[100] w-[296px] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-surface p-3 shadow-lg animate-in",
            !floating && cn("absolute left-0", dropUp ? "bottom-full mb-2" : "top-full mt-2"),
          )}
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <span className="flex items-center gap-1">
              {(["month", "year"] as const).map((which) => (
                <button
                  key={which}
                  type="button"
                  aria-expanded={pane === which}
                  aria-label={tr(which === "month" ? "pickMonth" : "pickYear")}
                  onClick={() => setPane((p) => (p === which ? "days" : which))}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition-colors",
                    pane === which ? "border-primary bg-primary/10 text-primary" : "border-border text-[#13304a] hover:bg-surface-secondary dark:text-accent",
                  )}
                >
                  {which === "month" ? view.toLocaleDateString(locale, { month: "long" }) : year}
                  <ChevronDown className={cn("h-3.5 w-3.5 text-accent-faint transition-transform", pane === which && "rotate-180")} />
                </button>
              ))}
            </span>
            {pane === "days" && (
              <span className="flex gap-1">
                <button type="button" aria-label={tr("prevMonth")} onClick={() => setView(new Date(year, month - 1, 1))} className="flex h-8 w-8 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary hover:text-primary"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" aria-label={tr("nextMonth")} onClick={() => setView(new Date(year, month + 1, 1))} className="flex h-8 w-8 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary hover:text-primary"><ChevronRight className="h-4 w-4" /></button>
              </span>
            )}
          </div>

          {pane === "month" ? (
            <div className="grid grid-cols-3 gap-1.5 p-1">
              {Array.from({ length: 12 }, (_, m) => {
                // A month is unavailable only when it lies wholly outside min/max.
                const lastKey = toKey(new Date(year, m + 1, 0));
                const firstKey = toKey(new Date(year, m, 1));
                const off = Boolean((min && lastKey < min) || (max && firstKey > max));
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={off}
                    onClick={() => { setView(new Date(year, m, 1)); setPane("days"); }}
                    className={cn("rounded-lg py-2.5 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40", m === month ? "bg-primary font-semibold text-primary-fg" : "text-accent hover:bg-surface-secondary")}
                  >
                    {new Date(2024, m, 1).toLocaleDateString(locale, { month: "short" })}
                  </button>
                );
              })}
            </div>
          ) : pane === "year" ? (
            <div className="grid max-h-[248px] grid-cols-4 gap-1.5 overflow-y-auto p-1">
              {Array.from({ length: maxY - minY + 1 }, (_, i) => maxY - i).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => { setView(new Date(y, month, 1)); setPane("days"); }}
                  className={cn("rounded-lg py-2 text-[13px] tabular-nums transition-colors", y === year ? "bg-primary font-semibold text-primary-fg" : "text-accent hover:bg-surface-secondary")}
                >
                  {y}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-7 gap-0.5 text-center text-xs font-medium text-accent-faint">
                {weekdays.map((w, i) => <span key={i} className="py-1">{w}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {cells.map((d, i) => {
                  if (!d) return <span key={i} />;
                  const key = toKey(d);
                  const isSel = key === value;
                  const isToday = key === todayKey;
                  const off = Boolean(outOfRange(key));
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={off}
                      onClick={() => pick(key)}
                      aria-pressed={isSel}
                      className={cn(
                        "flex h-9 items-center justify-center rounded-full text-[13px] tabular-nums transition-colors",
                        isSel ? "bg-primary font-semibold text-primary-fg shadow-sm" : isToday ? "font-semibold text-primary ring-1 ring-primary/40" : avail && !off ? "bg-[#eaf6f0] font-semibold text-[#13304a] hover:bg-primary/15 dark:bg-primary/10 dark:text-accent" : "text-accent hover:bg-primary/10",
                        off && "cursor-not-allowed text-accent-faint opacity-40 hover:bg-transparent",
                      )}
                    >
                      <span className="relative">{d.getDate()}{avail && !off && !isSel ? <span aria-hidden="true" className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[#156b55] dark:bg-primary" /> : null}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-border px-1 pt-2">
            {clearable ? <button type="button" onClick={() => pick("")} className="rounded-lg px-2 py-1.5 text-[13px] font-medium text-accent-subtle hover:text-accent">{tr("clearDate")}</button> : <span />}
            <button type="button" disabled={Boolean(outOfRange(todayKey))} onClick={() => pick(todayKey)} className="rounded-lg px-2 py-1.5 text-[13px] font-semibold text-primary hover:bg-primary/5 disabled:opacity-40">{tr("today")}</button>
          </div>
        </div>
        );
        return floating ? createPortal(card, document.body) : card;
      })()}
    </div>
  );
}
