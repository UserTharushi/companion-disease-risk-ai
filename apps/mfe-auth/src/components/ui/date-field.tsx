import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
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
  value, onChange, min, max, id, disabled, placeholder, className, triggerClassName, clearable = true, size = "md", bare,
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
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const selected = value ? fromKey(value) : null;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => selected ?? (min ? fromKey(min) : null) ?? new Date());
  const [pickYear, setPickYear] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [dropUp, setDropUp] = useState(false);

  useEffect(() => {
    if (!open) return;
    setView(selected ?? (min ? fromKey(min) ?? new Date() : new Date()));
    setPickYear(false);
    const r = rootRef.current?.getBoundingClientRect();
    setDropUp(Boolean(r && window.innerHeight - r.bottom < 360 && r.top > 360));
    const onDown = (e: MouseEvent | TouchEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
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

  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: "narrow" })), [locale]);
  const year = view.getFullYear();
  const month = view.getMonth();
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // weeks start on Monday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1))];
  const todayKey = toKey(new Date());
  const outOfRange = (key: string) => (min && key < min) || (max && key > max);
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

      {open && (
        <div
          role="dialog"
          aria-label={ariaLabel ?? tr("pickDate")}
          className={cn("absolute left-0 z-[100] w-[296px] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-surface p-3 shadow-lg animate-in", dropUp ? "bottom-full mb-2" : "top-full mt-2")}
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <button type="button" onClick={() => setPickYear((v) => !v)} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-[#0e3b43] hover:bg-surface-secondary dark:text-accent">
              {view.toLocaleDateString(locale, { month: "long", year: "numeric" })}
              <ChevronRight className={cn("ml-1 inline h-4 w-4 align-[-3px] text-accent-faint transition-transform", pickYear && "rotate-90")} />
            </button>
            {!pickYear && (
              <span className="flex gap-1">
                <button type="button" aria-label={tr("prevMonth")} onClick={() => setView(new Date(year, month - 1, 1))} className="flex h-8 w-8 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary hover:text-primary"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" aria-label={tr("nextMonth")} onClick={() => setView(new Date(year, month + 1, 1))} className="flex h-8 w-8 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary hover:text-primary"><ChevronRight className="h-4 w-4" /></button>
              </span>
            )}
          </div>

          {pickYear ? (
            <div className="grid max-h-[248px] grid-cols-4 gap-1.5 overflow-y-auto p-1">
              {Array.from({ length: maxY - minY + 1 }, (_, i) => maxY - i).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => { setView(new Date(y, month, 1)); setPickYear(false); }}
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
                        isSel ? "bg-primary font-semibold text-primary-fg shadow-sm" : isToday ? "font-semibold text-primary ring-1 ring-primary/40" : "text-accent hover:bg-primary/10",
                        off && "cursor-not-allowed text-accent-faint opacity-40 hover:bg-transparent",
                      )}
                    >
                      {d.getDate()}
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
      )}
    </div>
  );
}
