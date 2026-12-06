import { Schema } from "mongoose";
import { cleanOpeningHours, OpeningHoursSchema, type OpeningHours } from "./hours";

/**
 * A doctor's availability rules (the "rules + exceptions" model used by
 * scheduling tools such as Cal.com): working hours, appointment length, daily
 * breaks and one-off date exceptions. Bookable slots are generated from these
 * rules by services/slots.ts; nobody adds or removes slots by hand.
 *
 *   hours       the doctor's own weekly hours; absent = the clinic's hours
 *   slotMinutes appointment length, one of SLOT_LENGTHS
 *   breaks      daily breaks (e.g. lunch 12:30–13:30), no slot overlaps them
 *   exceptions  a date with no appointments ("off"), or different hours that
 *               day ("hours"): leave, Poya days, an extra Saturday clinic
 */
export const SLOT_LENGTHS = [15, 20, 30, 45, 60] as const;
export type ScheduleBreak = { start: string; end: string };
/** "away": the usual hours, but no appointments from `start` to `end` (a vet's half day — morning, evening or mid-day). */
export type ScheduleException = { date: string; kind: "off" | "hours" | "away"; open?: string; close?: string; start?: string; end?: string; note?: string };
export type DoctorSchedule = {
  hours?: OpeningHours | null;
  slotMinutes: number;
  breaks: ScheduleBreak[];
  exceptions: ScheduleException[];
};

export const DEFAULT_SLOT_MINUTES = 30;
const MAX_BREAKS = 3;
const MAX_EXCEPTIONS = 60;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const DoctorScheduleSchema = new Schema<DoctorSchedule>(
  {
    hours: { type: OpeningHoursSchema, default: undefined },
    slotMinutes: { type: Number, default: DEFAULT_SLOT_MINUTES },
    breaks: { type: [new Schema<ScheduleBreak>({ start: String, end: String }, { _id: false })], default: [] },
    exceptions: {
      type: [new Schema<ScheduleException>({ date: String, kind: String, open: String, close: String, start: String, end: String, note: String }, { _id: false })],
      default: [],
    },
  },
  { _id: false },
);

/** Validates a schedule from a request body; anything malformed is an error, never half-saved. */
export function cleanSchedule(value: unknown, today: string): { schedule: DoctorSchedule } | { error: string } {
  if (!value || typeof value !== "object") return { error: "Invalid schedule" };
  const v = value as Record<string, unknown>;

  let hours: OpeningHours | null = null;
  if (v.hours !== undefined && v.hours !== null) {
    const parsed = cleanOpeningHours(v.hours);
    if ("error" in parsed) return { error: parsed.error };
    hours = parsed.hours;
  }

  const slotMinutes = Number(v.slotMinutes ?? DEFAULT_SLOT_MINUTES);
  if (!(SLOT_LENGTHS as readonly number[]).includes(slotMinutes)) return { error: "Choose an appointment length" };

  const rawBreaks = Array.isArray(v.breaks) ? v.breaks : [];
  if (rawBreaks.length > MAX_BREAKS) return { error: `Up to ${MAX_BREAKS} breaks a day` };
  const breaks: ScheduleBreak[] = [];
  for (const raw of rawBreaks) {
    const b = raw as Partial<ScheduleBreak>;
    if (!TIME_RE.test(String(b?.start)) || !TIME_RE.test(String(b?.end))) return { error: "Enter break times as HH:MM" };
    if (String(b.start) >= String(b.end)) return { error: "A break must end after it starts" };
    breaks.push({ start: String(b.start), end: String(b.end) });
  }

  const rawExceptions = Array.isArray(v.exceptions) ? v.exceptions : [];
  const exceptions: ScheduleException[] = [];
  const seen = new Set<string>();
  for (const raw of rawExceptions) {
    const e = raw as Partial<ScheduleException>;
    const date = String(e?.date ?? "");
    if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) return { error: "Pick a valid date for each exception" };
    if (date < today) continue; // past exceptions no longer matter; drop them quietly
    if (seen.has(date)) return { error: "Each date can have only one exception" };
    seen.add(date);
    const note = typeof e.note === "string" ? e.note.trim().slice(0, 80) : "";
    if (e.kind === "off") {
      exceptions.push({ date, kind: "off", ...(note ? { note } : {}) });
    } else if (e.kind === "hours") {
      if (!TIME_RE.test(String(e.open)) || !TIME_RE.test(String(e.close))) return { error: "Enter the hours for each exception as HH:MM" };
      if (String(e.open) >= String(e.close)) return { error: "Exception hours must end after they start" };
      exceptions.push({ date, kind: "hours", open: String(e.open), close: String(e.close), ...(note ? { note } : {}) });
    } else if (e.kind === "away") {
      if (!TIME_RE.test(String(e.start)) || !TIME_RE.test(String(e.end))) return { error: "Enter the away times as HH:MM" };
      if (String(e.start) >= String(e.end)) return { error: "Away time must end after it starts" };
      exceptions.push({ date, kind: "away", start: String(e.start), end: String(e.end), ...(note ? { note } : {}) });
    } else {
      return { error: "Invalid exception" };
    }
  }
  if (exceptions.length > MAX_EXCEPTIONS) return { error: `Up to ${MAX_EXCEPTIONS} exceptions` };
  exceptions.sort((a, b) => a.date.localeCompare(b.date));

  return { schedule: { hours, slotMinutes, breaks, exceptions } };
}
