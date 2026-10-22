import type { OpeningDay, OpeningHours } from "@companion-ai/shared-types";

export type { OpeningDay, OpeningHours };

/** Mon–Sat 08:00–18:00, Sunday closed: the commonest pattern, edited from there. */
export function defaultOpeningHours(): OpeningHours {
  return {
    alwaysOpen: false,
    days: Array.from({ length: 7 }, (_, day) => ({ day, closed: day === 6, open: "08:00", close: "18:00" })),
  };
}

/** True when the hours say something (null/undefined/empty = not given). */
export function hasOpeningHours(hours: OpeningHours | null | undefined): hours is OpeningHours {
  return Boolean(hours && (hours.alwaysOpen || hours.days?.length === 7));
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** JS getDay() (0 = Sunday) → our index (0 = Monday). */
const dayIndex = (date: Date) => (date.getDay() + 6) % 7;

/** Day name in the viewer's language; 2024-01-01 was a Monday. */
export function dayName(day: number, locale: string, width: "long" | "short" = "long") {
  return new Date(2024, 0, 1 + day).toLocaleDateString(locale, { weekday: width });
}

/** "08:00" → "8:00 AM" (or the local equivalent). */
export function formatTime(hhmm: string, locale: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2024, 0, 1, h, m)
    .toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true })
    .replace(/\s/g, " "); // Intl puts narrow no-break spaces before AM/PM
}

export type OpenStatus =
  | { state: "always" }
  | { state: "open"; closesAt: string; soon: boolean }
  | { state: "closed"; opensDay: number | null; opensAt: string }
  | { state: "unknown" };

/**
 * Whether the place is open at `now`, and when that changes. Handles hours
 * that run past midnight (close earlier than open) from the previous day.
 */
export function openStatus(hours: OpeningHours | null | undefined, now = new Date()): OpenStatus {
  if (!hasOpeningHours(hours)) return { state: "unknown" };
  if (hours.alwaysOpen) return { state: "always" };

  const byDay = new Map(hours.days.map((d) => [d.day, d]));
  const today = dayIndex(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const overnight = (d: OpeningDay) => toMinutes(d.close) < toMinutes(d.open);

  // Still open from last night?
  const yesterday = byDay.get((today + 6) % 7);
  if (yesterday && !yesterday.closed && overnight(yesterday) && minutes < toMinutes(yesterday.close)) {
    return { state: "open", closesAt: yesterday.close, soon: toMinutes(yesterday.close) - minutes <= 60 };
  }

  const t = byDay.get(today);
  if (t && !t.closed) {
    const open = toMinutes(t.open);
    const close = toMinutes(t.close);
    const isOpen = overnight(t) ? minutes >= open : minutes >= open && minutes < close;
    if (isOpen) {
      const left = overnight(t) ? 24 * 60 - minutes + close : close - minutes;
      return { state: "open", closesAt: t.close, soon: left <= 60 };
    }
    if (minutes < open) return { state: "closed", opensDay: null, opensAt: t.open };
  }

  for (let step = 1; step <= 7; step += 1) {
    const d = byDay.get((today + step) % 7);
    if (d && !d.closed) return { state: "closed", opensDay: d.day, opensAt: d.open };
  }
  return { state: "unknown" };
}

export type HoursLine = { days: string; time: string; closed: boolean };

/**
 * The week in a few lines, joining neighbouring days with the same hours:
 * "Mon – Fri  8:00 am – 6:00 pm", "Sat  8:00 am – 1:00 pm", "Sun  Closed".
 */
export function summarizeHours(hours: OpeningHours, locale: string, closedLabel: string): HoursLine[] {
  const days = [...hours.days].sort((a, b) => a.day - b.day);
  const key = (d: OpeningDay) => (d.closed ? "closed" : `${d.open}-${d.close}`);
  const groups: OpeningDay[][] = [];
  for (const d of days) {
    const last = groups[groups.length - 1];
    if (last && key(last[last.length - 1]) === key(d)) last.push(d);
    else groups.push([d]);
  }
  return groups.map((g) => {
    const first = g[0];
    const last = g[g.length - 1];
    const label = g.length === 1
      ? dayName(first.day, locale, "short")
      : `${dayName(first.day, locale, "short")} – ${dayName(last.day, locale, "short")}`;
    return {
      days: label,
      time: first.closed ? closedLabel : `${formatTime(first.open, locale)} – ${formatTime(first.close, locale)}`,
      closed: first.closed,
    };
  });
}

/** Today's hours as one string ("8:00 am – 6:00 pm", closedLabel, "24h"); null when not given. */
export function todayHours(hours: OpeningHours | null | undefined, locale: string, closedLabel = "Closed", now = new Date()): string | null {
  if (!hasOpeningHours(hours)) return null;
  if (hours.alwaysOpen) return "24h";
  const d = hours.days.find((x) => x.day === dayIndex(now));
  if (!d) return null;
  return d.closed ? closedLabel : `${formatTime(d.open, locale)} – ${formatTime(d.close, locale)}`;
}

/**
 * The next day (today included) the place opens, from its weekly hours.
 * No hours given = no reason to think it is closed, so today.
 */
export function nextOpenDay(hours: OpeningHours | null | undefined, now = new Date()): Date {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!hasOpeningHours(hours) || hours.alwaysOpen) return today;
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const day = hours.days[dayIndex(date)];
    if (!day || day.closed) continue;
    // Today only counts while it has not closed yet.
    if (i === 0 && toMinutes(day.close) > toMinutes(day.open) && now.getHours() * 60 + now.getMinutes() >= toMinutes(day.close)) continue;
    return date;
  }
  return today;
}
