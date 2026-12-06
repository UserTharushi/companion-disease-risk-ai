import { Router, type Request, type Response, type NextFunction } from "express";
import { Schema, model, isValidObjectId } from "mongoose";
import { AppointmentModel, ClinicModel, SurgeonModel, TimeSlotModel } from "../models/clinic.models";
import { cleanSchedule, DEFAULT_SLOT_MINUTES, type DoctorSchedule, type ScheduleException } from "../services/schedule";
import { generateSlotsForClinic, workingWindow } from "../services/slots";
import type { OpeningHours } from "../services/hours";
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
type TimeOffEntry = { vetUid: string; from: string; to: string; start?: string; end?: string; note: string; status: "active" | "removed"; affected: number; removedAt?: Date; createdAt?: Date };
const TimeOffEntrySchema = new Schema<TimeOffEntry>({
  vetUid: { type: String, required: true, index: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  // Part of one day: the hours the vet is away ("HH:MM"); absent = whole days.
  start: String,
  end: String,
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
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHHMM = (min: number) => min >= 24 * 60 ? "23:59" : `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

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
type Listings = Awaited<ReturnType<typeof listingsOf>>;

/** Each listing's working window on this date (own hours, else the clinic's); null = not working there that day. */
async function windowsOn(listings: Listings, date: string) {
  const clinics = await ClinicModel.find({ _id: { $in: listings.map((s) => s.clinicId) } }).select("_id openingHours").lean();
  const clinicHours = new Map(clinics.map((c) => [String(c._id), c.openingHours as OpeningHours | null | undefined]));
  return listings.map((s) => workingWindow((s as { schedule?: DoctorSchedule }).schedule?.hours, clinicHours.get(String(s.clinicId)), date));
}

/**
 * Half-day time off: any away hours in the day (morning, evening or e.g. 11:00–14:00) become an "away" exception on
 * each listing that works then — the usual hours stay, only appointments overlapping the away time go.
 * Hours outside every listing's working day are refused.
 */
type PartPlan = Array<ScheduleException | null>;
function partPlan(windows: Array<[number, number] | null>, date: string, start: number, end: number, note: string): PartPlan | { code: string; error: string } {
  const plan: PartPlan = windows.map((w) => (!w || end <= w[0] || start >= w[1])
    ? null
    : { date, kind: "away", start: toHHMM(start), end: toHHMM(end), ...(note ? { note } : {}) });
  if (plan.every((p) => p === null)) return { code: "time_off_outside", error: "You don't work during those hours that day" };
  return plan;
}

/** Validates the away hours of a part-day request; null when it is whole days. */
function awayHours(body: { start?: unknown; end?: unknown; from?: unknown; to?: unknown }): { away: [number, number] | null } | { code: string; error: string } {
  if (!body.start && !body.end) return { away: null };
  const start = String(body.start ?? "");
  const end = String(body.end ?? "");
  if (!TIME_RE.test(start) || !TIME_RE.test(end) || toMin(start) >= toMin(end)) return { code: "time_off_times", error: "Enter when you are away and back, back after away" };
  if (body.to && body.to !== body.from) return { code: "time_off_part_one_day", error: "A half day can only be one day" };
  return { away: [toMin(start), toMin(end)] };
}

/** Booked visits (pending or confirmed) on these local dates for these listings. */
async function bookedOn(surgeonIds: string[], dates: string[], away?: [number, number]) {
  if (!surgeonIds.length || !dates.length) return [];
  const first = Date.parse(`${dates[0]}T00:00:00Z`) - TZ_OFFSET_MIN * 60_000;
  const last = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`) + 86_400_000 - TZ_OFFSET_MIN * 60_000;
  const wanted = new Set(dates);
  const slots = await TimeSlotModel.find({
    surgeonId: { $in: surgeonIds },
    isBooked: true,
    datetime: { $gte: new Date(Math.max(first, Date.now())).toISOString(), $lt: new Date(last).toISOString() },
  }).select("_id datetime").lean();
  const minuteOf = (iso: string) => { const d = new Date(Date.parse(iso) + TZ_OFFSET_MIN * 60_000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const inRange = slots.filter((s) => wanted.has(localDay(Date.parse(s.datetime)))
    && (!away || (minuteOf(s.datetime) >= away[0] && minuteOf(s.datetime) < away[1])));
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
async function applyDays(listings: Listings, dates: string[], note: string, off: boolean, anyKind = false) {
  const set = new Set(dates);
  for (const s of listings) {
    const exceptions = (s as { schedule?: DoctorSchedule }).schedule?.exceptions ?? [];
    const kept = exceptions.filter((e) => !(set.has(e.date) && (off || anyKind || e.kind === "off")));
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
    // Part-day entries count only the booked visits inside their away hours.
    const bookedPart = new Map<string, number>();
    for (const e of entries.filter((x) => x.status === "active" && x.to >= now && x.start && x.end)) {
      bookedPart.set(String(e._id), (await bookedOn(listings.map((s) => String(s._id)), [e.from], [toMin(e.start!), toMin(e.end!)])).length);
    }
    const bookedIn = (from: string, to: string) => datesBetween(from, to).reduce((n, d) => n + (bookedByDay.get(d) ?? 0), 0);

    const list = entries.map((e) => ({
      id: String(e._id),
      from: e.from,
      to: e.to,
      start: e.start,
      end: e.end,
      days: datesBetween(e.from, e.to).length,
      note: e.note || "",
      status: e.status === "removed" ? "cancelled" : e.to < now ? "past" : "upcoming",
      booked: e.status === "active" && e.to >= now
        ? (e.start && e.end ? bookedPart.get(String(e._id)) ?? 0 : bookedIn(e.from > now ? e.from : now, e.to))
        : 0,
      affected: e.affected ?? 0,
      createdAt: e.createdAt,
      removedAt: e.removedAt,
      byAdmin: false,
    }));
    for (const d of adminDays) {
      list.push({ id: `admin-${d.date}`, from: d.date, to: d.date, start: undefined, end: undefined, days: 1, note: d.note, status: "upcoming", booked: bookedByDay.get(d.date) ?? 0, affected: 0, createdAt: undefined, removedAt: undefined, byAdmin: true });
    }
    res.json({ success: true, data: { clinics: clinics.map((c) => ({ id: String(c._id), name: c.name })), entries: list } });
  } catch (err) {
    next(err);
  }
});

/** GET /api/clinics/time-off/hours?date= — the vet's working hours that day (earliest start, latest finish), for Morning / Afternoon. */
timeOffRouter.get("/time-off/hours", vetOnly, async (req, res, next) => {
  try {
    const date = String(req.query.date ?? "");
    if (!DATE_RE.test(date)) return res.status(400).json({ success: false, message: "Pick a valid date", code: "time_off_dates" });
    const windows = (await windowsOn(await listingsOf(String(req.headers["x-user-id"])), date)).filter((w): w is [number, number] => Boolean(w));
    const data = windows.length ? { open: toHHMM(Math.min(...windows.map((w) => w[0]))), close: toHHMM(Math.max(...windows.map((w) => w[1]))) } : null;
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

/** Shared checks for /check and POST: dates, away hours, linked listing, overlap. */
async function prepare(uid: string, body: Record<string, unknown>) {
  const range = dateRange(body?.from, body?.to);
  if ("error" in range) return { status: 400, code: range.code, error: range.error } as const;
  const part = awayHours(body ?? {});
  if ("error" in part) return { status: 400, code: part.code, error: part.error } as const;
  const listings = await listingsOf(uid);
  if (!listings.length) return { status: 409, code: "time_off_no_clinic", error: "Your account isn't linked to a clinic listing yet" } as const;
  const from = range.dates[0];
  const to = range.dates[range.dates.length - 1];
  if (await overlapping(uid, from, to)) return { status: 409, code: "time_off_overlap", error: "Some of these days are already marked as time off" } as const;
  let plan: PartPlan | null = null;
  if (part.away) {
    const made = partPlan(await windowsOn(listings, from), from, part.away[0], part.away[1], "");
    if (!Array.isArray(made)) return { status: 400, code: made.code, error: made.error } as const;
    plan = made;
  }
  return { range, from, to, away: part.away, listings, plan } as const;
}

/** POST /api/clinics/time-off/check {from, to, start?, end?} — booked visits these days / hours would move (nothing saved). */
timeOffRouter.post("/time-off/check", vetOnly, async (req, res, next) => {
  try {
    const p = await prepare(String(req.headers["x-user-id"]), req.body ?? {});
    if ("error" in p) return res.status(p.status ?? 400).json({ success: false, message: p.error, code: p.code });
    const booked = await bookedOn(p.listings.map((s) => String(s._id)), p.range.dates, p.away ?? undefined);
    res.json({ success: true, data: { days: p.range.dates.length, affected: booked.length } });
  } catch (err) {
    next(err);
  }
});

/** POST /api/clinics/time-off {from, to, note, start?, end?} — whole days, or part of one day, on every linked listing. */
timeOffRouter.post("/time-off", vetOnly, async (req, res, next) => {
  try {
    const uid = String(req.headers["x-user-id"]);
    const p = await prepare(uid, req.body ?? {});
    if ("error" in p) return res.status(p.status ?? 400).json({ success: false, message: p.error, code: p.code });
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 80) : "";
    const { range, from, to, away, listings } = p;

    const affected = await bookedOn(listings.map((s) => String(s._id)), range.dates, away ?? undefined);
    const start = away ? toHHMM(away[0]) : undefined;
    const end = away ? toHHMM(away[1]) : undefined;
    const entry = await TimeOffEntryModel.create({ vetUid: uid, from, to, start, end, note, affected: affected.length });

    if (p.plan) {
      // Part of the day: each listing gets what it still works that day (or the whole day off).
      for (const [k, s] of listings.entries()) {
        const change = p.plan[k];
        if (!change) continue;
        const kept = ((s as { schedule?: DoctorSchedule }).schedule?.exceptions ?? []).filter((e) => e.date !== from);
        await saveExceptions(s as never, [...kept, note ? { ...change, note } : change]);
      }
      for (const clinicId of new Set(listings.map((s) => s.clinicId))) {
        await generateSlotsForClinic(clinicId).catch((err) => console.warn("[clinic-service] slot regeneration failed", err));
      }
    } else {
      await applyDays(listings, range.dates, note, true);
    }

    const vetName = listings[0].name || "A veterinarian";
    const span = away ? `${from} ${start}–${end}` : range.dates.length > 1 ? `${from} to ${to}` : from;
    const length = away ? "half day" : `${range.dates.length} day${range.dates.length === 1 ? "" : "s"}`;
    await audit("Vet marked time off", `${vetName}: ${span} (${length}, ${affected.length} booked visit${affected.length === 1 ? "" : "s"} affected)`);
    const startsAt = Date.parse(`${from}T00:00:00Z`) + (away ? away[0] : 0) * 60_000 - TZ_OFFSET_MIN * 60_000;
    const startsSoon = startsAt - Date.now() < SHORT_NOTICE_HOURS * 3_600_000;
    const unusual = affected.length > 0 && (startsSoon || affected.length >= MANY_AFFECTED);
    if (unusual) await alertAdmins(away ? `${vetName} (${start}–${end})` : vetName, range.dates, affected.length, uid);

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
    const part = Boolean(entry.start && entry.end);
    // A part-day entry left shorter hours (or a day off) on that date: clear whichever it wrote.
    await applyDays(listings, datesBetween(entry.from > now ? entry.from : now, entry.to), "", false, part);
    entry.status = "removed";
    entry.removedAt = new Date();
    await entry.save();
    const span = part ? `${entry.from} ${entry.start}–${entry.end}` : entry.from === entry.to ? entry.from : `${entry.from} to ${entry.to}`;
    await audit("Vet cancelled time off", `${listings[0]?.name || "A veterinarian"}: ${span}`);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});
