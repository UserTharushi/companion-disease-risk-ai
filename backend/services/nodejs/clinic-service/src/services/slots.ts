import { ClinicModel, SurgeonModel, TimeSlotModel } from "../models/clinic.models";
import type { OpeningHours } from "./hours";
import { DEFAULT_SLOT_MINUTES, type DoctorSchedule } from "./schedule";
import { notifyScheduleConflicts } from "./reminders";

/**
 * Bookable time slots, generated from each doctor's availability rules.
 *
 * The rules (services/schedule.ts) are the source of truth: working hours (the
 * doctor's own, or the clinic's), appointment length, daily breaks and date
 * exceptions. Every run makes the stored slots for the next SLOT_DAYS days
 * match those rules: missing slots are added, and unbooked future slots that
 * no longer fit (a new break, a day off, shorter hours) are removed. Booked
 * slots are never touched, so a rule change never cancels anyone's visit.
 * Doctors with no hours at all (no clinic hours, no own hours) are left alone.
 */

const DAYS = Math.max(1, Number(process.env.SLOT_DAYS) || 14);
/** Minutes east of UTC for clinic opening hours; Sri Lanka is +05:30 all year. */
const TZ_OFFSET_MIN = Number(process.env.CLINIC_TZ_OFFSET_MINUTES ?? 330);
/** "Open 24 hours" places get bookable times in normal visiting hours only. */
const ALWAYS_OPEN_WINDOW: [number, number] = [8 * 60, 20 * 60];
/** No slot sooner than this, so a fresh slot is still bookable when someone sees it. */
const LEAD_MIN = 60;

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** UTC instant for a local calendar day (y, m, d) at `minutes` past local midnight. */
function localToUtc(y: number, m: number, d: number, minutes: number): number {
  return Date.UTC(y, m, d, 0, minutes) - TZ_OFFSET_MIN * 60_000;
}

/** Open windows (minutes from local midnight) for one local day; day 0 = Monday. */
function windowsFor(hours: OpeningHours, day: number): Array<[number, number]> {
  if (hours.alwaysOpen) return [ALWAYS_OPEN_WINDOW];
  const today = hours.days.find((d) => d.day === day);
  const yesterday = hours.days.find((d) => d.day === (day + 6) % 7);
  const out: Array<[number, number]> = [];
  // Hours that run past midnight from the previous day.
  if (yesterday && !yesterday.closed && toMin(yesterday.close) < toMin(yesterday.open)) out.push([0, toMin(yesterday.close)]);
  if (today && !today.closed) {
    const open = toMin(today.open);
    const close = toMin(today.close);
    out.push([open, close > open ? close : 24 * 60]);
  }
  return out;
}

const usable = (hours: OpeningHours | null | undefined): hours is OpeningHours =>
  Boolean(hours && (hours.alwaysOpen || hours.days?.length === 7));

/**
 * A doctor's working window on one local date (minutes from midnight), from their own hours or else the clinic's,
 * ignoring any exception for that date; null when they don't work that day. Used by vet part-day time off.
 */
export function workingWindow(own: OpeningHours | null | undefined, clinic: OpeningHours | null | undefined, date: string): [number, number] | null {
  const hours = usable(own) ? own : clinic;
  if (!usable(hours)) return null;
  const day = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  if (hours.alwaysOpen) return ALWAYS_OPEN_WINDOW;
  const today = hours.days.find((d) => d.day === day);
  if (!today || today.closed) return null;
  const open = toMin(today.open);
  const close = toMin(today.close);
  return [open, close > open ? close : 24 * 60];
}

/**
 * Slot start times (UTC ms) for the next DAYS days under these rules.
 * `hours` = the doctor's own hours when set, else the clinic's.
 */
export function slotTimes(hours: OpeningHours, rules: Partial<DoctorSchedule> = {}, now = Date.now()): number[] {
  const step = rules.slotMinutes || DEFAULT_SLOT_MINUTES;
  const breaks = (rules.breaks ?? []).map((b) => [toMin(b.start), toMin(b.end)] as const);
  const exceptions = new Map((rules.exceptions ?? []).map((e) => [e.date, e]));
  const times: number[] = [];
  const local = new Date(now + TZ_OFFSET_MIN * 60_000); // shifted so getUTC* reads local time
  for (let i = 0; i < DAYS; i += 1) {
    const date = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + i));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth();
    const d = date.getUTCDate();
    const key = date.toISOString().slice(0, 10);
    const exception = exceptions.get(key);
    if (exception?.kind === "off") continue;
    const windows: Array<[number, number]> = exception?.kind === "hours"
      ? [[toMin(exception.open!), toMin(exception.close!)]]
      : windowsFor(hours, (date.getUTCDay() + 6) % 7);
    // Away for part of the day: no appointment may overlap that time either.
    const away = exception?.kind === "away" ? [toMin(exception.start!), toMin(exception.end!)] as const : null;
    for (const [start, end] of windows) {
      for (let t = start; t + step <= end; t += step) {
        // No appointment may overlap a break.
        if (breaks.some(([bs, be]) => t < be && t + step > bs)) continue;
        if (away && t < away[1] && t + step > away[0]) continue;
        const at = localToUtc(y, m, d, t);
        if (at > now + LEAD_MIN * 60_000) times.push(at);
      }
    }
  }
  return times;
}

/**
 * Make one clinic's stored slots match its doctors' rules: add what's
 * missing, remove unbooked future slots that no longer fit.
 */
export async function generateSlotsForClinic(clinicId: string): Promise<{ added: number; removed: number }> {
  const clinic = await ClinicModel.findById(clinicId).lean();
  if (!clinic || clinic.isOpen === false) return { added: 0, removed: 0 };
  const clinicHours = clinic.openingHours as OpeningHours | null | undefined;
  const surgeons = await SurgeonModel.find({ clinicId: String(clinic._id) }).select("_id schedule").lean();

  let added = 0;
  let removed = 0;
  const now = Date.now();
  for (const surgeon of surgeons) {
    const rules = (surgeon as { schedule?: DoctorSchedule }).schedule;
    const hours = usable(rules?.hours) ? rules!.hours! : clinicHours;
    if (!usable(hours)) continue; // no hours anywhere: nothing to generate from
    const surgeonId = String(surgeon._id);
    const step = rules?.slotMinutes || DEFAULT_SLOT_MINUTES;
    const wanted = new Set(slotTimes(hours, rules ?? {}, now));
    const nowIso = new Date(now).toISOString();
    const existing = await TimeSlotModel.find({ surgeonId, datetime: { $gte: nowIso } }).select("datetime isBooked").lean();

    // Unbooked future slots the rules no longer allow.
    const stale = existing.filter((s) => !s.isBooked && !wanted.has(Date.parse(s.datetime))).map((s) => s._id);
    if (stale.length) {
      const { deletedCount } = await TimeSlotModel.deleteMany({ _id: { $in: stale }, isBooked: false });
      removed += deletedCount ?? 0;
    }
    // Booked times the new rules no longer allow: keep the booking, but warn
    // the owner. Times in the next two hours are skipped, because slotTimes
    // never offers anything that close (LEAD_MIN) and would look like a clash.
    const horizon = now + DAYS * 86_400_000;
    const clashes = existing.filter((s) => {
      const t = Date.parse(s.datetime);
      return s.isBooked && !wanted.has(t) && t > now + 2 * 3_600_000 && t <= horizon;
    });
    if (clashes.length) await notifyScheduleConflicts(surgeonId, clashes).catch(() => 0);
    const have = new Set(existing.map((s) => Date.parse(s.datetime)));
    const fresh = [...wanted]
      .filter((t) => !have.has(t))
      .map((t) => ({ surgeonId, datetime: new Date(t).toISOString(), durationMins: step, isBooked: false }));
    if (fresh.length) {
      await TimeSlotModel.insertMany(fresh);
      added += fresh.length;
    }
  }
  return { added, removed };
}

/** Every open clinic, plus a clean-up of old unbooked slots. */
export async function generateAllSlots(): Promise<{ added: number; removed: number }> {
  const clinics = await ClinicModel.find({ isOpen: { $ne: false } }).select("_id").lean();
  let added = 0;
  let removed = 0;
  for (const clinic of clinics) {
    try {
      const r = await generateSlotsForClinic(String(clinic._id));
      added += r.added;
      removed += r.removed;
    } catch (err) {
      console.warn("[clinic-service] slot generation failed for clinic", String(clinic._id), err);
    }
  }
  // Unbooked times more than a week old are never shown or used again.
  const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { deletedCount } = await TimeSlotModel.deleteMany({ isBooked: false, datetime: { $lt: cutoff } });
  return { added, removed: removed + (deletedCount ?? 0) };
}
