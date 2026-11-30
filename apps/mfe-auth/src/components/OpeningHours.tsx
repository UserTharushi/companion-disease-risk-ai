import { Clock, Copy, Plus, X } from "lucide-react";
import { t, useLanguageStore } from "../lib/language";
import {
  dayName, defaultOpeningHours, formatTime, hasOpeningHours, openStatus, summarizeHours,
  type OpeningDay, type OpeningHours,
} from "../lib/opening-hours";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import { SelectField, timeOptions } from "./ui/select-field";

function useTr() {
  const language = useLanguageStore((state) => state.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { tr: (key: string) => t(language, key), locale };
}

/**
 * "Open now · closes 6:00 PM", "Closes soon", "Closed · opens Mon 8:00 AM" or
 * "Open 24 hours". Renders nothing when no hours were given, so a list never
 * claims a place is closed just because it hasn't filled them in.
 */
export function OpenStatusPill({ hours, className, short }: { hours: OpeningHours | null | undefined; className?: string; /** Only "Open now" / "Closed now" / "Open 24 hours", no times. */ short?: boolean }) {
  const { tr, locale } = useTr();
  const status = openStatus(hours);
  if (status.state === "unknown") return null;

  let tone = "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg";
  let label: string;
  if (status.state === "always") {
    label = tr("open24h");
  } else if (status.state === "open") {
    if (status.soon) tone = "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg";
    label = short ? (status.soon ? tr("closesSoon") : tr("openNow")) : `${status.soon ? tr("closesSoon") : tr("openNow")} · ${tr("closesAt").replace("{time}", formatTime(status.closesAt, locale))}`;
  } else {
    tone = "bg-danger-light text-danger-fg";
    const when = status.opensDay === null
      ? formatTime(status.opensAt, locale)
      : `${dayName(status.opensDay, locale, "short")} ${formatTime(status.opensAt, locale)}`;
    label = short ? tr("closedNow") : `${tr("closedNow")} · ${tr("opensAt").replace("{when}", when)}`;
  }
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", tone, className)}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

/** The whole week, today highlighted. */
export function OpeningHoursTable({ hours, title, className }: { hours: OpeningHours | null | undefined; title?: string; className?: string }) {
  const { tr, locale } = useTr();
  if (!hasOpeningHours(hours)) {
    // Say so plainly rather than hiding the section: owners look for it.
    return (
      <div className={className}>
        <h4 className="flex items-center gap-2 text-[14px] font-bold text-accent">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Clock className="h-4 w-4" /></span>
          {title ?? tr("openingHours")}
        </h4>
        <p className="mt-3 rounded-xl bg-surface-secondary px-3 py-2.5 text-sm text-accent-subtle">{tr("hoursNotAdded")}</p>
      </div>
    );
  }
  const today = (new Date().getDay() + 6) % 7;
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-[14px] font-bold text-accent">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Clock className="h-4 w-4" /></span>
          {title ?? tr("openingHours")}
        </h4>
        <OpenStatusPill hours={hours} />
      </div>
      {hours.alwaysOpen ? (
        <p className="mt-3 rounded-xl bg-surface-secondary px-3 py-2.5 text-sm font-medium text-accent">{tr("open24hEveryDay")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border text-sm">
          {hours.days.map((d) => (
            <li key={d.day} className={cn("flex items-center justify-between gap-3 px-3 py-2", d.day === today && "bg-primary/[0.06] font-semibold")}>
              <span className="text-accent">
                {dayName(d.day, locale)}
                {d.day === today ? <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-fg">{tr("today")}</span> : null}
              </span>
              <span className={cn("tabular-nums", d.closed ? "text-danger-fg" : "text-accent-muted")}>
                {d.closed ? tr("closedNow") : `${formatTime(d.open, locale)} – ${formatTime(d.close, locale)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Days and hours in a few lines for cards: "Mon – Fri 8:00 am – 6:00 pm",
 * "Sun Closed", with the open/closed pill on top. Nothing when not given.
 */
export function OpeningHoursSummary({ hours, className }: { hours: OpeningHours | null | undefined; className?: string }) {
  const { tr, locale } = useTr();
  if (!hasOpeningHours(hours)) return null;
  return (
    <div className={cn("rounded-xl bg-surface-secondary/70 px-3 py-2.5", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Clock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="text-xs font-semibold text-accent">{tr("openingHours")}</span>
        <OpenStatusPill hours={hours} className="ml-auto" />
      </div>
      {hours.alwaysOpen ? (
        <p className="mt-1.5 pl-6 text-xs font-medium text-accent-muted">{tr("open24hEveryDay")}</p>
      ) : (
        <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pl-6 text-xs">
          {summarizeHours(hours, locale, tr("closedNow")).map((line) => (
            <div key={line.days} className="contents">
              <dt className="font-medium text-accent">{line.days}</dt>
              <dd className={cn("tabular-nums", line.closed ? "font-medium text-danger-fg" : "text-accent-muted")}>{line.time}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * Form control for opening hours. `null` = not given (an "Add opening hours"
 * button); otherwise a 24-hour switch and one row per day.
 */
export function OpeningHoursEditor({
  value, onChange, hint,
}: {
  value: OpeningHours | null | undefined;
  onChange: (next: OpeningHours | null) => void;
  hint?: string;
}) {
  const { tr, locale } = useTr();

  if (!hasOpeningHours(value)) {
    return (
      <div className="rounded-xl border border-dashed border-border p-4">
        <p className="text-sm text-accent-subtle">{hint ?? tr("hoursEditorHint")}</p>
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => onChange(defaultOpeningHours())}>
          <Plus />{tr("addOpeningHours")}
        </Button>
      </div>
    );
  }

  const days = value.days.length === 7 ? value.days : defaultOpeningHours().days;
  const setDay = (day: number, patch: Partial<OpeningDay>) =>
    onChange({ ...value, days: days.map((d) => (d.day === day ? { ...d, ...patch } : d)) });

  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-accent-subtle">{hint ?? tr("hoursEditorHint")}</p>
        <Button type="button" size="sm" variant="dangerGhost" onClick={() => onChange(null)}><X />{tr("removeHours")}</Button>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-accent">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[rgb(var(--color-primary))]"
          checked={value.alwaysOpen}
          onChange={(e) => onChange({ ...value, alwaysOpen: e.target.checked, days })}
        />
        {tr("open24hEveryDay")}
      </label>

      {!value.alwaysOpen && (
        <>
          <ul className="space-y-2">
            {days.map((d) => (
              <li key={d.day} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <label className="flex w-36 cursor-pointer items-center gap-2 text-sm font-medium text-accent">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[rgb(var(--color-primary))]"
                    checked={!d.closed}
                    onChange={(e) => setDay(d.day, { closed: !e.target.checked })}
                  />
                  {dayName(d.day, locale)}
                </label>
                {d.closed ? (
                  <span className="text-sm text-accent-faint">{tr("closedNow")}</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <SelectField size="sm" className="w-[7.5rem]" value={d.open} aria-label={`${dayName(d.day, locale)} ${tr("opensLabel")}`} onValueChange={(v) => setDay(d.day, { open: v })} options={timeOptions(locale, 15, d.open)} />
                    <span className="text-accent-faint">–</span>
                    <SelectField size="sm" className="w-[7.5rem]" value={d.close} aria-label={`${dayName(d.day, locale)} ${tr("closesLabel")}`} onValueChange={(v) => setDay(d.day, { close: v })} options={timeOptions(locale, 15, d.close)} />
                  </span>
                )}
              </li>
            ))}
          </ul>
          <Button
            type="button"
            size="sm"
            variant="tertiary"
            onClick={() => {
              const mon = days[0];
              onChange({ ...value, days: days.map((d) => ({ ...d, closed: mon.closed, open: mon.open, close: mon.close })) });
            }}
          >
            <Copy />{tr("copyMondayToAll").replace("{day}", dayName(0, locale))}
          </Button>
        </>
      )}
    </div>
  );
}
