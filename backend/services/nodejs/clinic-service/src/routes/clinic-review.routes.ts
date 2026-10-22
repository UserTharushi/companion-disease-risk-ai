import { Router, type Request, type Response, type NextFunction } from "express";
import { AppointmentModel, ClinicModel, SurgeonModel, TimeSlotModel } from "../models/clinic.models";
import { ClinicReviewModel, type ClinicReviewDocument } from "../models/clinic-review.models";
import { resolveOwners } from "./appointment.routes";
import { petName } from "../services/reminders";

/**
 * Clinic reviews, mounted under /api/clinics (before clinicRouter):
 *
 *   GET    /:clinicId/reviews          summary + published reviews (+ the caller's visits they can review)
 *   POST   /reviews                    { appointmentId, overall, ratings, wouldRecommend, text }  owner
 *   PATCH  /reviews/:id                the author edits
 *   DELETE /reviews/:id                the author or an admin
 *   POST   /reviews/:id/report         { reason }  anyone signed in except the author
 *   GET    /reviews/manage/reports     admin: reported or hidden reviews
 *   PATCH  /reviews/:id/moderation     admin: { action: hide | restore | dismiss }
 *
 * Only a visit that happened can be reviewed: the owner's own appointment,
 * not cancelled, whose time has passed, once per appointment.
 */
export const clinicReviewRouter = Router();

type Identity = { uid: string; role: string };

function identity(req: Request): Identity | null {
  const uid = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  if (typeof uid === "string" && uid) return { uid, role: typeof role === "string" ? role : "owner" };
  return null;
}

function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = identity(req);
    if (!user) return res.status(401).json({ success: false, message: "Sign in required" });
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ success: false, message: "Not allowed for this account" });
    (req as Request & { user: Identity }).user = user;
    next();
  };
}
const userOf = (req: Request) => (req as Request & { user: Identity }).user;

function fail(res: Response, status: number, message: string, code?: string) {
  return res.status(status).json({ success: false, message, ...(code ? { code } : {}) });
}

const cleanText = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
function cleanRating(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

/** "Nimal Perera" -> "Nimal P." — reviews show who wrote them without a full name. */
function publicName(raw: string | undefined): string {
  const parts = (raw ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Pet owner";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

function reviewFields(body: any): { fields: Record<string, unknown> } | { error: string } {
  const overall = cleanRating(body?.overall);
  const care = cleanRating(body?.ratings?.care);
  const communication = cleanRating(body?.ratings?.communication);
  const waiting = cleanRating(body?.ratings?.waiting);
  if (!overall || !care || !communication || !waiting) return { error: "Rate every part from 1 to 5 stars" };
  if (typeof body?.wouldRecommend !== "boolean") return { error: "Say whether you'd recommend this clinic" };
  return { fields: { overall, ratings: { care, communication, waiting }, wouldRecommend: body.wouldRecommend, text: cleanText(body?.text, 2000) } };
}

function mapReview(r: ClinicReviewDocument | any, user: Identity | null, forAdmin = false) {
  return {
    id: String(r._id),
    clinicId: r.clinicId,
    appointmentId: r.appointmentId,
    authorName: r.authorName,
    petName: r.petName,
    surgeonName: r.surgeonName,
    visitedAt: r.visitedAt,
    overall: r.overall,
    ratings: r.ratings,
    wouldRecommend: r.wouldRecommend,
    text: r.text,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    mine: Boolean(user && r.ownerId === user.uid),
    ...(forAdmin ? { status: r.status, reports: (r.reports ?? []).map((x: any) => ({ reason: x.reason, at: x.at })) } : {}),
  };
}

/** Keep the clinic's average and count in step with its published reviews. */
export async function updateClinicRating(clinicId: string) {
  const [agg] = await ClinicReviewModel.aggregate([
    { $match: { clinicId, status: "published" } },
    { $group: { _id: null, avg: { $avg: "$overall" }, n: { $sum: 1 } } },
  ]);
  await ClinicModel.updateOne({ _id: clinicId }, { $set: { ratingAvg: agg?.avg ?? 0, ratingCount: agg?.n ?? 0 } }).catch(() => undefined);
}

/** The visit's time, or null when the slot is gone or unreadable. */
async function visitTime(slotId: string): Promise<string | null> {
  const slot = await TimeSlotModel.findById(slotId).select("datetime").lean().catch(() => null);
  return slot?.datetime && !Number.isNaN(Date.parse(slot.datetime)) ? slot.datetime : null;
}

/** A visit that happened: not cancelled, and its time has passed. */
export function visitHappened(status: string, datetime: string | null, now = Date.now()): boolean {
  if (status === "cancelled" || !datetime) return false;
  // A booking the vet never confirmed may never have taken place, so only
  // confirmed (or completed) visits count.
  return status === "completed" || (status === "confirmed" && Date.parse(datetime) <= now);
}

// ── Reading ────────────────────────────────────────────────────────────────

clinicReviewRouter.get("/reviews/manage/reports", requireRole("admin"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const rows = await ClinicReviewModel.find({ $or: [{ "reports.0": { $exists: true } }, { status: "hidden" }] }).sort({ updatedAt: -1 }).lean();
    const clinics = await ClinicModel.find({ _id: { $in: [...new Set(rows.map((r) => r.clinicId))] } }).select("name").lean();
    const name = new Map(clinics.map((c) => [String(c._id), c.name]));
    res.json({ success: true, data: rows.map((r) => ({ ...mapReview(r, user, true), clinicName: name.get(r.clinicId) ?? "" })) });
  } catch (err) { next(err); }
});

clinicReviewRouter.get("/:clinicId/reviews", requireRole(), async (req, res, next) => {
  try {
    const user = userOf(req);
    const clinicId = req.params.clinicId;
    const rows = await ClinicReviewModel.find({ clinicId, status: "published" }).sort({ createdAt: -1 }).limit(100).lean();
    const avg = (pick: (r: any) => number) => (rows.length ? Math.round((rows.reduce((s, r) => s + pick(r), 0) / rows.length) * 10) / 10 : null);
    const breakdown = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: rows.filter((r) => r.overall === stars).length }));

    // The caller's visits here that can still be reviewed.
    let reviewable: Array<{ appointmentId: string; visitedAt: string; petName: string; surgeonName: string }> = [];
    if (user.role === "owner") {
      const appts = await AppointmentModel.find({ ownerId: user.uid, clinicId, status: { $ne: "cancelled" } }).sort({ createdAt: -1 }).lean();
      const done = new Set((await ClinicReviewModel.find({ appointmentId: { $in: appts.map((a) => String(a._id)) } }).select("appointmentId").lean()).map((r) => r.appointmentId));
      for (const a of appts) {
        if (done.has(String(a._id))) continue;
        const at = await visitTime(a.slotId);
        if (!visitHappened(a.status, at)) continue;
        const surgeon = await SurgeonModel.findById(a.surgeonId).select("name").lean().catch(() => null);
        reviewable.push({ appointmentId: String(a._id), visitedAt: at!, petName: (await petName(a.petId)) ?? "", surgeonName: surgeon?.name ?? "" });
        if (reviewable.length >= 5) break;
      }
    }

    res.json({
      success: true,
      data: {
        summary: {
          count: rows.length,
          overall: avg((r) => r.overall),
          care: avg((r) => r.ratings.care),
          communication: avg((r) => r.ratings.communication),
          waiting: avg((r) => r.ratings.waiting),
          recommendPercent: rows.length ? Math.round((rows.filter((r) => r.wouldRecommend).length / rows.length) * 100) : null,
          breakdown,
        },
        reviews: rows.map((r) => mapReview(r, user)),
        reviewable,
      },
    });
  } catch (err) { next(err); }
});

// ── Writing ────────────────────────────────────────────────────────────────

clinicReviewRouter.post("/reviews", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const appt = await AppointmentModel.findById(cleanText(req.body?.appointmentId, 40)).lean().catch(() => null);
    if (!appt || appt.ownerId !== user.uid) return fail(res, 404, "Appointment not found");
    const at = await visitTime(appt.slotId);
    if (!visitHappened(appt.status, at)) return fail(res, 400, "You can review a clinic after your visit", "visit_not_finished");
    if (await ClinicReviewModel.exists({ appointmentId: String(appt._id) })) return fail(res, 409, "You've already reviewed this visit", "already_reviewed");

    const parsed = reviewFields(req.body);
    if ("error" in parsed) return fail(res, 400, parsed.error, "review_invalid");
    const [owners, surgeon, pet] = await Promise.all([
      resolveOwners([user.uid]),
      SurgeonModel.findById(appt.surgeonId).select("name").lean().catch(() => null),
      petName(appt.petId),
    ]);
    const review = await ClinicReviewModel.create({
      ...parsed.fields,
      clinicId: appt.clinicId,
      appointmentId: String(appt._id),
      ownerId: user.uid,
      authorName: publicName(owners.get(user.uid)?.name),
      petName: pet ?? "",
      surgeonName: surgeon?.name ?? "",
      visitedAt: at!,
    });
    await updateClinicRating(appt.clinicId);
    res.status(201).json({ success: true, data: mapReview(review, user) });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return fail(res, 409, "You've already reviewed this visit", "already_reviewed");
    next(err);
  }
});

clinicReviewRouter.patch("/reviews/:id/moderation", requireRole("admin"), async (req, res, next) => {
  try {
    const action = cleanText(req.body?.action, 10);
    const review = await ClinicReviewModel.findById(req.params.id).catch(() => null);
    if (!review) return fail(res, 404, "Review not found");
    if (action === "hide") review.status = "hidden";
    else if (action === "restore") { review.status = "published"; review.reports = []; }
    else if (action === "dismiss") review.reports = [];
    else return fail(res, 400, "Unknown action");
    await review.save();
    await updateClinicRating(review.clinicId);
    res.json({ success: true, data: { id: String(review._id), status: review.status } });
  } catch (err) { next(err); }
});

clinicReviewRouter.patch("/reviews/:id", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const review = await ClinicReviewModel.findById(req.params.id).catch(() => null);
    if (!review || review.ownerId !== user.uid) return fail(res, 404, "Review not found");
    const parsed = reviewFields(req.body);
    if ("error" in parsed) return fail(res, 400, parsed.error, "review_invalid");
    Object.assign(review, parsed.fields);
    await review.save();
    await updateClinicRating(review.clinicId);
    res.json({ success: true, data: mapReview(review, user) });
  } catch (err) { next(err); }
});

clinicReviewRouter.delete("/reviews/:id", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const review = await ClinicReviewModel.findById(req.params.id).catch(() => null);
    if (!review || (user.role !== "admin" && review.ownerId !== user.uid)) return fail(res, 404, "Review not found");
    await review.deleteOne();
    await updateClinicRating(review.clinicId);
    res.json({ success: true, message: "Review removed" });
  } catch (err) { next(err); }
});

clinicReviewRouter.post("/reviews/:id/report", requireRole(), async (req, res, next) => {
  try {
    const user = userOf(req);
    const review = await ClinicReviewModel.findById(req.params.id).catch(() => null);
    if (!review || review.status !== "published") return fail(res, 404, "Review not found");
    if (review.ownerId === user.uid) return fail(res, 400, "You can't report your own review");
    const reason = cleanText(req.body?.reason, 300);
    if (reason.length < 3) return fail(res, 400, "Tell us briefly what's wrong");
    if (!review.reports.some((r) => r.by === user.uid)) {
      review.reports.push({ by: user.uid, reason, at: new Date() });
      await review.save();
    }
    res.json({ success: true, message: "Thanks, an admin will look at this review" });
  } catch (err) { next(err); }
});
