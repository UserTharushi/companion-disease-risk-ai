import { Router, type Request, type Response, type NextFunction } from "express";
import { Schema, model, isValidObjectId } from "mongoose";
import { AppointmentModel, ClinicModel, SurgeonModel, TimeSlotModel } from "../models/clinic.models";
import { cleanSchedule, DEFAULT_SLOT_MINUTES, type DoctorSchedule, type ScheduleException } from "../services/schedule";
import { generateSlotsForClinic } from "../services/slots";
import { notifyCopy, recipientLanguage } from "../services/notify-i18n";

/**
 * A veterinarian's own time off — self-service, with safeguards.
 *
 * SathSuwā is not the vet's employer, so leave entitlement (quotas) belongs to
 * the clinic's HR; the platform only needs to know when a vet is unavailable.
 * A vet marks days off on every clinic listing linked to their account (they
 * are away as a person, not per clinic). The days become "off" exceptions in
 * the doctor's schedule, so no new bookings can be made; owners already booked
 * on those days are told by notifyScheduleConflicts (via slot regeneration) and
 * keep their booking until they move it. Every change is written to the audit
 * trail, and admins are alerted only for unusual cases (short notice with
 * bookings, or many owners affected) — they watch, they don't approve.
 *
 * Only "off" exceptions are touched here; other schedule rules (hours, breaks,
 * slot length, "different hours" days) stay admin-only, because linking and
 * hours decide who gets booked.
 */
export const timeOffRouter = Router();

/**
 * One time-off request as the vet made it (a range of days). The schedule's "off" exceptions decide availability;
 * these entries are the vet's own history — upcoming, past and cancelled — because past exceptions are dropped
 * from the schedule and a removed day would otherwise leave no trace.
 */
type TimeOffEntry = { vetUid: string; from: string; to: string; note: string; status: "active" | "removed"; affected: number; removedAt?: Date; createdAt?: Date };
const TimeOffEntrySchema = new Schema<TimeOffEntry>({
  vetUid: { type: String, required: true, index: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  note: { type: String, default: "" },
  status: { type: String, enum: ["active", "removed"], default: "active" },
  affected: { type: Number, default: 0 },
  removedAt: Date,
}, { timestamps: true, collection: "vet_time_off" });
export const TimeOffEntryModel = model<TimeOffEntry>("VetTimeOff", TimeOffEntrySchema);

const ADMIN_SERVICE_URL = process.env.ADMIN_SERVICE_URL || "http://localhost:4006";
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:4001";
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004";
const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";
const TZ_OFFSET_MIN = Number(process.env.CLINIC_TZ_OFFSET_MINUTES ?? 330);
/** One request covers at most this many days; the schedule holds at most 60 exceptions. */
const MAX_DAYS = 31;
/** How far ahead time off may be planned. */
const MAX_AHEAD_DAYS = 365;
/** Admins hear about time off that starts this soon while visits are booked… */
const SHORT_NOTICE_HOURS = 24;
/** …or that moves this many booked visits, whatever the notice. */
const MANY_AFFECTED = 5;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function vetOnly(req: Request, res: Response, next: NextFunction) {
  const uid = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  if (typeof uid !== "string" || !uid || role !== "vet") {
    return res.status(403).json({ success: false, message: "Only a veterinarian can manage their time off", code: "vet_only" });
  }
  next();
}

const localDay = (ms: number) => new Date(ms + TZ_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
const today = () => localDay(Date.now());
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Every date from `from` to `to`, inclusive, or an error code. */
function dateRange(from: unknown, to: unknown): { dates: string[] } | { error: string; code: string } {
  const a = String(from ?? "");
  const b = String(to ?? "") || a;
  if (!DATE_RE.test(a) || !DATE_RE.test(b) || Number.isNaN(Date.parse(a)) || Number.isNaN(Date.parse(b))) {
    return { error: "Pick a start and end date", code: "time_off_dates" };
  }
  if (b < a) return { error: "The last day must be on or after the first day", code: "time_off_order" };
  if (a < today()) return { error: "Time off can't start in the past", code: "time_off_past" };
  if (a > addDays(today(), MAX_AHEAD_DAYS)) return { error: "Time off can be planned up to a year ahead", code: "time_off_far" };
  const dates: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) {
    dates.push(d);
    if (dates.length > MAX_DAYS) return { error: `Up to ${MAX_DAYS} days at a time`, code: "time_off_too_long" };
  }
  return { dates };
}

/** The clinic listings linked to this vet's account. */
async function listingsOf(uid: string) {
  return SurgeonModel.find({ userId: uid }).select("_id clinicId name schedule").lean();
}

/** Booked visits (pending or confirmed) on these local dates for these listings. */
async function bookedOn(surgeonIds: string[], dates: string[]) {
  if (!surgeonIds.length || !dates.length) return [];
  const first = Date.parse(`${dates[0]}T00:00:00Z`) - TZ_OFFSET_MIN * 60_000;
  const last = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`) + 86_400_000 - TZ_OFFSET_MIN * 60_000;
  const wanted = new Set(dates);
  const slots = await TimeSlotModel.find({
    surgeonId: { $in: surgeonIds },
    isBooked: true,
    datetime: { $gte: new Date(Math.max(first, Date.now())).toISOString(), $lt: new Date(last).toISOString() },
  }).select("_id datetime").lean();
  const inRange = slots.filter((s) => wanted.has(localDay(Date.parse(s.datetime))));
  if (!inRange.length) return [];
  const appts = await AppointmentModel.find({ slotId: { $in: inRange.map((s) => String(s._id)) }, status: { $in: ["pending", "confirmed"] } })
    .select("_id slotId").lean();
  const at = new Map(inRange.map((s) => [String(s._id), s.datetime]));
  return appts.map((a) => ({ id: String(a._id), datetime: at.get(a.slotId) ?? "" }));
}

/** The vet's upcoming days off, merged across listings (a day counts once). */
function daysOff(listings: Awaited<ReturnType<typeof listingsOf>>) {
  const byDate = new Map<string, string>();
  for (const s of listings) {
    for (const e of ((s as { schedule?: DoctorSchedule }).schedule?.exceptions ?? [])) {
      if (e.kind === "off" && e.date >= today() && !byDate.has(e.date)) byDate.set(e.date, e.note ?? "");
    }
  }
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, note]) => ({ date, note }));
}

/** Saves new exceptions on one listing, through the same validation the admin editor uses. */
async function saveExceptions(surgeon: { _id: unknown; schedule?: DoctorSchedule | null }, exceptions: ScheduleException[]) {
  const current = surgeon.schedule ?? null;
  const parsed = cleanSchedule({
    hours: current?.hours ?? null,
    slotMinutes: current?.slotMinutes ?? DEFAULT_SLOT_MINUTES,
    breaks: current?.breaks ?? [],
    exceptions,
  }, today());
  if ("error" in parsed) throw Object.assign(new Error(parsed.error), { statusCode: 400 });
  // hours absent = the clinic's hours; keep it absent rather than storing null.
  const schedule: Record<string, unknown> = { ...parsed.schedule };
  if (!parsed.schedule.hours) delete schedule.hours;
  await SurgeonModel.updateOne({ _id: surgeon._id }, { $set: { schedule } });
}

async function audit(action: string, target: string) {
  // admin-service's audit trail is append-only; service-to-service calls carry no user role.
  await fetch(`${ADMIN_SERVICE_URL}/api/audit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-service-key": SERVICE_KEY },
    body: JSON.stringify({ action, target }),
  }).catch(() => undefined);
}

async function alertAdmins(vetName: string, dates: string[], affected: number, uid: string) {
  try {
    const res = await fetch(`${AUTH_SERVICE_URL}/api/auth/admins`, { headers: { "x-service-key": SERVICE_KEY } });
    const admins = res.ok ? (((await res.json()) as { data?: { ids?: string[] } }).data?.ids ?? []) : [];
    const span = dates.length > 1 ? `${dates[0]} – ${dates[dates.length - 1]}` : dates[0];
    await Promise.all(admins.map(async (adminId) => {
      const { title, body } = notifyCopy("vet_time_off_alert", await recipientLanguage(adminId), `${vetName}, ${span}`);
      await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: adminId,
          type: "vet_time_off_alert",
          title,
          body: body.replace("{n}", String(affected)),
          urgency: "high",
          data: { vetId: uid, from: dates[0], to: dates[dates.length - 1], affected },
          dedupeKey: `vet_time_off_alert:${uid}:${dates[0]}:${dates[dates.length - 1]}:${adminId}`,
        }),
      }).catch(() => undefined);
    }));
  } catch {
    // the alert is a convenience; the time off is already saved
  }
}

/** Every local date from `from` to `to`, inclusive (no validation — for stored entries). */
function datesBetween(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** An active entry of this vet, not yet over, that shares a day with from..to. */
function overlapping(uid: string, from: string, to: string) {
  const start = from > today() ? from : today();
  return TimeOffEntryModel.findOne({ vetUid: uid, status: "active", from: { $lte: to }, to: { $gte: start } }).lean();
}

/** Writes or clears these dates as "off" on every listing, then regenerates slots (owners told by the regeneration). */
async function applyDays(listings: Awaited<ReturnType<typeof listingsOf>>, dates: string[], note: string, off: boolean) {
  const set = new Set(dates);
  for (const s of listings) {
    const exceptions = (s as { schedule?: DoctorSchedule }).schedule?.exceptions ?? [];
    const kept = exceptions.filter((e) => !(set.has(e.date) && (off || e.kind === "off")));
    const added: ScheduleException[] = off ? dates.map((date) => ({ date, kind: "off", ...(note ? { note } : {}) })) : [];
    if (!off && kept.length === exceptions.length) continue;
    await saveExceptions(s as never, [...kept, ...added]);
  }
  for (const clinicId of new Set(listings.map((s) => s.clinicId))) {
    await generateSlotsForClinic(clinicId).catch((err) => console.warn("[clinic-service] slot regeneration failed", err));
  }
}

/**
 * GET /api/clinics/time-off — linked clinics and the vet's time off: upcoming (with the booked visits still on those
 * days), past and cancelled. Days an admin set as off (e.g. a Poya day for the clinic) are listed as upcoming too,
 * read-only, so the vet sees every day they can't be booked.
 */
timeOffRouter.get("/time-off", vetOnly, async (req, res, next) => {
  try {
    const uid = String(req.headers["x-user-id"]);
    const listings = await listingsOf(uid);
    const clinics = await ClinicModel.find({ _id: { $in: listings.map((s) => s.clinicId) } }).select("_id name").lean();
    const entries = await TimeOffEntryModel.find({ vetUid: uid }).sort({ from: -1 }).limit(200).lean();
    const now = today();

    // Booked visits still on upcoming days (an owner may not have moved yet).
    const upcomingDates = entries.filter((e) => e.status === "active" && e.to >= now).flatMap((e) => datesBetween(e.from > now ? e.from : now, e.to));
    const covered = new Set(entries.filter((e) => e.status === "active").flatMap((e) => datesBetween(e.from, e.to)));
    const adminDays = daysOff(listings).filter((d) => !covered.has(d.date));
    const booked = await bookedOn(listings.map((s) => String(s._id)), [...new Set([...upcomingDates, ...adminDays.map((d) => d.date)])].sort());
    const bookedByDay = new Map<string, number>();
    for (const b of booked) { const d = localDay(Date.parse(b.datetime)); bookedByDay.set(d, (bookedByDay.get(d) ?? 0) + 1); }
    const bookedIn = (from: string, to: string) => datesBetween(from, to).reduce((n, d) => n + (bookedByDay.get(d) ?? 0), 0);

    const list = entries.map((e) => ({
      id: String(e._id),
      from: e.from,
      to: e.to,
      days: datesBetween(e.from, e.to).length,
      note: e.note || "",
      status: e.status === "removed" ? "cancelled" : e.to < now ? "past" : "upcoming",
      booked: e.status === "active" && e.to >= now ? bookedIn(e.from > now ? e.from : now, e.to) : 0,
      affected: e.affected ?? 0,
      createdAt: e.createdAt,
      removedAt: e.removedAt,
      byAdmin: false,
    }));
    for (const d of adminDays) {
      list.push({ id: `admin-${d.date}`, from: d.date, to: d.date, days: 1, note: d.note, status: "upcoming", booked: bookedByDay.get(d.date) ?? 0, affected: 0, createdAt: undefined, removedAt: undefined, byAdmin: true });
    }
    res.json({ success: true, data: { clinics: clinics.map((c) => ({ id: String(c._id), name: c.name })), entries: list } });
  } catch (err) {
    next(err);
  }
});

/** POST /api/clinics/time-off/check {from, to} — booked visits these days would move, or an overlap (nothing saved). */
timeOffRouter.post("/time-off/check", vetOnly, async (req, res, next) => {
  try {
    const uid = String(req.headers["x-user-id"]);
    const range = dateRange(req.body?.from, req.body?.to);
    if ("error" in range) return res.status(400).json({ success: false, message: range.error, code: range.code });
    const listings = await listingsOf(uid);
    if (!listings.length) return res.status(409).json({ success: false, message: "Your account isn't linked to a clinic listing yet", code: "time_off_no_clinic" });
    if (await overlapping(uid, range.dates[0], range.dates[range.dates.length - 1])) {
      return res.status(409).json({ success: false, message: "Some of these days are already marked as time off", code: "time_off_overlap" });
    }
    const booked = await bookedOn(listings.map((s) => String(s._id)), range.dates);
    res.json({ success: true, data: { days: range.dates.length, affected: booked.length } });
  } catch (err) {
    next(err);
  }
});

/** POST /api/clinics/time-off {from, to, note} — mark days off on every linked listing. */
timeOffRouter.post("/time-off", vetOnly, async (req, res, next) => {
  try {
    const uid = String(req.headers["x-user-id"]);
    const range = dateRange(req.body?.from, req.body?.to);
    if ("error" in range) return res.status(400).json({ success: false, message: range.error, code: range.code });
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 80) : "";
    const listings = await listingsOf(uid);
    if (!listings.length) return res.status(409).json({ success: false, message: "Your account isn't linked to a clinic listing yet", code: "time_off_no_clinic" });
    const from = range.dates[0];
    const to = range.dates[range.dates.length - 1];
    if (await overlapping(uid, from, to)) {
      return res.status(409).json({ success: false, message: "Some of these days are already marked as time off", code: "time_off_overlap" });
    }

    const affected = await bookedOn(listings.map((s) => String(s._id)), range.dates);
    const entry = await TimeOffEntryModel.create({ vetUid: uid, from, to, note, affected: affected.length });
    await applyDays(listings, range.dates, note, true);

    const vetName = listings[0].name || "A veterinarian";
    const span = range.dates.length > 1 ? `${from} to ${to}` : from;
    await audit("Vet marked time off", `${vetName}: ${span} (${range.dates.length} day${range.dates.length === 1 ? "" : "s"}, ${affected.length} booked visit${affected.length === 1 ? "" : "s"} affected)`);
    const startsSoon = Date.parse(`${from}T00:00:00Z`) - TZ_OFFSET_MIN * 60_000 - Date.now() < SHORT_NOTICE_HOURS * 3_600_000;
    const unusual = affected.length > 0 && (startsSoon || affected.length >= MANY_AFFECTED);
    if (unusual) await alertAdmins(vetName, range.dates, affected.length, uid);

    res.status(201).json({ success: true, data: { id: String(entry._id), days: range.dates.length, affected: affected.length, adminAlerted: unusual } });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/clinics/time-off/:id — cancel an upcoming entry: its remaining days (from today) become bookable again.
 * The entry stays in the history as "cancelled". Past entries can't be cancelled.
 */
timeOffRouter.delete("/time-off/:id", vetOnly, async (req, res, next) => {
  try {
    const uid = String(req.headers["x-user-id"]);
    if (!isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: "Time off not found", code: "time_off_not_found" });
    const entry = await TimeOffEntryModel.findOne({ _id: req.params.id, vetUid: uid, status: "active" });
    if (!entry) return res.status(404).json({ success: false, message: "Time off not found", code: "time_off_not_found" });
    const now = today();
    if (entry.to < now) return res.status(409).json({ success: false, message: "Past time off can't be cancelled", code: "time_off_over" });

    const listings = await listingsOf(uid);
    await applyDays(listings, datesBetween(entry.from > now ? entry.from : now, entry.to), "", false);
    entry.status = "removed";
    entry.removedAt = new Date();
    await entry.save();
    const span = entry.from === entry.to ? entry.from : `${entry.from} to ${entry.to}`;
    await audit("Vet cancelled time off", `${listings[0]?.name || "A veterinarian"}: ${span}`);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});
