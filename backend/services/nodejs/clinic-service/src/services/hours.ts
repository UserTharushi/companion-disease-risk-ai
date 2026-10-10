import { Schema } from "mongoose";

/**
 * Opening days and hours, shared by clinics and boarding places.
 *
 * `days` always holds the whole week, Monday (0) to Sunday (6), so the front
 * end can show "Closed" for a day rather than guessing. `alwaysOpen` covers the
 * many boarding places (and a few hospitals) that take pets round the clock.
 * A close time earlier than the open time means the place closes after
 * midnight (e.g. 18:00–02:00).
 */
export type OpeningDay = { day: number; closed: boolean; open: string; close: string };
export type OpeningHours = { alwaysOpen: boolean; days: OpeningDay[] };

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const OpeningHoursSchema = new Schema<OpeningHours>(
  {
    alwaysOpen: { type: Boolean, default: false },
    days: {
      type: [new Schema<OpeningDay>({ day: Number, closed: Boolean, open: String, close: String }, { _id: false })],
      default: [],
    },
  },
  { _id: false },
);

/**
 * Validates opening hours from a request body.
 * `null` (or "") clears them; anything malformed is an error, never half-saved.
 */
export function cleanOpeningHours(value: unknown): { hours: OpeningHours | null } | { error: string } {
  if (value === null || value === "") return { hours: null };
  if (typeof value !== "object" || !Array.isArray((value as OpeningHours).days)) return { error: "Invalid opening hours" };
  const input = value as { alwaysOpen?: unknown; days: unknown[] };
  const alwaysOpen = input.alwaysOpen === true;

  const byDay = new Map<number, OpeningDay>();
  for (const raw of input.days) {
    const d = raw as Partial<OpeningDay>;
    const day = Number(d?.day);
    if (!Number.isInteger(day) || day < 0 || day > 6 || byDay.has(day)) return { error: "Invalid opening hours" };
    const closed = d.closed === true;
    const open = String(d.open ?? "");
    const close = String(d.close ?? "");
    if (!alwaysOpen && !closed) {
      if (!TIME_RE.test(open) || !TIME_RE.test(close)) return { error: "Enter opening and closing times as HH:MM" };
      if (open === close) return { error: "Opening and closing times can't be the same" };
    }
    byDay.set(day, {
      day,
      closed,
      open: TIME_RE.test(open) ? open : "",
      close: TIME_RE.test(close) ? close : "",
    });
  }
  if (!alwaysOpen && byDay.size !== 7) return { error: "Set the hours for every day of the week" };
  if (!alwaysOpen && [...byDay.values()].every((d) => d.closed)) return { error: "Open on at least one day, or choose open 24 hours" };

  return { hours: { alwaysOpen, days: [...byDay.values()].sort((a, b) => a.day - b.day) } };
}
