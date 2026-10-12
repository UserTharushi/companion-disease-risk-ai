import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { cn } from "../lib/utils";
import { t, useLanguageStore } from "../lib/language";

export type PickerSlot = {
  /** Whatever the caller uses to identify the slot (label or id). */
  key: string;
  datetime: string;
  disabled?: boolean;
};

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Pick a day, then a time. Slots are now generated for two weeks from the
 * clinic's opening hours, so a flat list of every time ran to hundreds of
 * buttons. Days with free times are chips (scrollable on phones); the chosen
 * day's times are shown as a grid.
 */
export function SlotPicker({ slots, selected, onPick, emptyLabel, className }: {
  slots: PickerSlot[];
  selected?: string;
  onPick: (key: string) => void;
  emptyLabel?: string;
  className?: string;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";

  const days = useMemo(() => {
    const map = new Map<string, { date: Date; slots: PickerSlot[] }>();
    for (const slot of [...slots].sort((a, b) => a.datetime.localeCompare(b.datetime))) {
      const date = new Date(slot.datetime);
      if (Number.isNaN(date.getTime())) continue;
      const key = dayKey(date);
      if (!map.has(key)) map.set(key, { date, slots: [] });
      map.get(key)!.slots.push(slot);
    }
    return [...map.entries()].map(([key, v]) => ({ key, ...v, free: v.slots.filter((s) => !s.disabled).length }));
  }, [slots]);

  const selectedDay = selected ? days.find((d) => d.slots.some((s) => s.key === selected))?.key : undefined;
  const [day, setDay] = useState<string | undefined>(selectedDay ?? days.find((d) => d.free)?.key);
  useEffect(() => {
    if (!day || !days.some((d) => d.key === day)) setDay(selectedDay ?? days.find((d) => d.free)?.key);
  }, [days, day, selectedDay]);

  const strip = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => strip.current?.scrollBy({ left: dir * 240, behavior: "smooth" });

  if (!days.length) return <p className={cn("text-sm text-accent-faint", className)}>{emptyLabel ?? tr("noSlots")}</p>;

  const current = days.find((d) => d.key === day);
  const todayKey = dayKey(new Date());
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);

  return (
    <div className={className}>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={tr("prevMonth")} onClick={() => scroll(-1)} className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary sm:flex"><ChevronLeft className="h-4 w-4" /></button>
        <div ref={strip} role="tablist" aria-label={tr("pickADay")} className="flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {days.map((d) => {
            const active = d.key === day;
            const label = d.key === todayKey ? tr("today") : d.key === dayKey(tomorrow) ? tr("bdTomorrow") : d.date.toLocaleDateString(locale, { weekday: "short" });
            return (
              <button
                key={d.key}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={!d.free}
                onClick={() => setDay(d.key)}
                className={cn(
                  "flex w-[4.25rem] shrink-0 snap-start flex-col items-center rounded-xl border px-1 py-2 transition-colors",
                  active ? "border-primary bg-primary text-primary-fg shadow-sm" : "border-border bg-surface text-accent hover:border-primary/40",
                  !d.free && "cursor-not-allowed opacity-40",
                )}
              >
                <span className={cn("max-w-full truncate text-[11px] font-medium", active ? "text-primary-fg/90" : "text-accent-subtle")}>{label}</span>
                <span className="text-lg font-bold leading-tight tabular-nums">{d.date.getDate()}</span>
                <span className={cn("text-[11px]", active ? "text-primary-fg/90" : "text-accent-faint")}>{d.date.toLocaleDateString(locale, { month: "short" })}</span>
              </button>
            );
          })}
        </div>
        <button type="button" aria-label={tr("nextMonth")} onClick={() => scroll(1)} className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary sm:flex"><ChevronRight className="h-4 w-4" /></button>
      </div>

      {current && (
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
          {current.slots.map((slot) => {
            const isSel = slot.key === selected;
            return (
              <button
                key={slot.key}
                type="button"
                disabled={slot.disabled}
                onClick={() => onPick(slot.key)}
                aria-pressed={isSel}
                className={cn(
                  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-2 text-[13px] font-medium tabular-nums transition-colors",
                  slot.disabled
                    ? "cursor-not-allowed border-border bg-surface-tertiary text-accent-faint line-through"
                    : isSel ? "border-primary bg-primary text-primary-fg shadow-sm" : "border-primary/30 bg-primary/5 text-primary hover:bg-primary hover:text-primary-fg",
                )}
              >
                <Clock className="h-3.5 w-3.5" />
                {new Date(slot.datetime).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, " ")}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
