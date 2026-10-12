import { ClinicModel, SurgeonModel, TimeSlotModel } from "../models/clinic.models";
import type { OpeningHours } from "./hours";

/**
 * Bookable time slots, generated from each clinic's opening hours.
 *
 * Slots used to be added by an administrator one at a time, so booking quietly
 * stopped working whenever nobody remembered to add more. Every surgeon at a
 * clinic that has opening hours now gets slots for the next SLOT_DAYS days,
 * SLOT_MINUTES apart, inside the hours the clinic is open. Clinics without
 * opening hours are left alone (their slots stay manual), existing slots are
 * never duplicated, and booked slots are never touched.
 */

const DAYS = Math.max(1, Number(process.env.SLOT_DAYS) || 14);
const STEP = Math.max(10, Number(process.env.SLOT_MINUTES) || 30);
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

/** Slot start times (UTC ms) for the next DAYS days of these opening hours. */
export function slotTimes(hours: OpeningHours, now = Date.now()): number[] {
  const times: number[] = [];
  const local = new Date(now + TZ_OFFSET_MIN * 60_000); // shifted so getUTC* reads local time
  for (let i = 0; i < DAYS; i += 1) {
    const y = local.getUTCFullYear();
    const m = local.getUTCMonth();
    const d = local.getUTCDate() + i;
    const weekday = (new Date(Date.UTC(y, m, d)).getUTCDay() + 6) % 7;
    for (const [start, end] of windowsFor(hours, weekday)) {
      for (let t = start; t + STEP <= end; t += STEP) {
        const at = localToUtc(y, m, d, t);
        if (at > now + LEAD_MIN * 60_000) times.push(at);
      }
    }
  }
  return times;
}

/** Fill in missing slots for one clinic's surgeons. Returns how many were added. */
export async function generateSlotsForClinic(clinicId: string): Promise<number> {
  const clinic = await ClinicModel.findById(clinicId).lean();
  const hours = clinic?.openingHours as OpeningHours | null | undefined;
  if (!clinic || clinic.isOpen === false || !hours || (!hours.alwaysOpen && hours.days?.length !== 7)) return 0;
  const surgeons = await SurgeonModel.find({ clinicId: String(clinic._id) }).select("_id").lean();
  if (!surgeons.length) return 0;

  const times = slotTimes(hours);
  if (!times.length) return 0;
  const from = new Date(times[0]).toISOString();
  let added = 0;
  for (const surgeon of surgeons) {
    const surgeonId = String(surgeon._id);
    const existing = await TimeSlotModel.find({ surgeonId, datetime: { $gte: from } }).select("datetime").lean();
    const taken = new Set(existing.map((s) => Date.parse(s.datetime)));
    const fresh = times
      .filter((t) => !taken.has(t))
      .map((t) => ({ surgeonId, datetime: new Date(t).toISOString(), durationMins: STEP, isBooked: false }));
    if (fresh.length) {
      await TimeSlotModel.insertMany(fresh);
      added += fresh.length;
    }
  }
  return added;
}

/** Every clinic with opening hours, plus a clean-up of old unbooked slots. */
export async function generateAllSlots(): Promise<{ added: number; removed: number }> {
  const clinics = await ClinicModel.find({ openingHours: { $ne: null } }).select("_id").lean();
  let added = 0;
  for (const clinic of clinics) {
    try {
      added += await generateSlotsForClinic(String(clinic._id));
    } catch (err) {
      console.warn("[clinic-service] slot generation failed for clinic", String(clinic._id), err);
    }
  }
  // Unbooked times more than a week old are never shown or used again.
  const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { deletedCount } = await TimeSlotModel.deleteMany({ isBooked: false, datetime: { $lt: cutoff } });
  return { added, removed: deletedCount ?? 0 };
}
