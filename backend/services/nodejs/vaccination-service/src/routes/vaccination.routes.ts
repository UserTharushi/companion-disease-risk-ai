import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { VaccinationModel, toRecord } from "../models/vaccination.model";

export const vaccinationRouter = Router();

const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";

function isServiceCall(headerValue: unknown): boolean {
  return typeof headerValue === "string" && headerValue === SERVICE_KEY;
}

/**
 * An owner may only touch vaccination records for their own animals.
 *
 * The list route already scoped by ownerId, but fetch-by-id, update and delete
 * did not, so any authenticated owner could read or destroy another owner's
 * records by guessing an id. Vets and admins are unrestricted here; their access
 * to a pet is governed by the access-grant model in clinic-service.
 */
function ownerMayNotTouch(req: { headers: Record<string, unknown> }, recordOwnerId?: string): boolean {
  const uid = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  if (role !== "owner") return false;
  if (typeof uid !== "string" || !uid) return false;
  return recordOwnerId !== uid;
}

// GET /api/vaccinations?petId=
vaccinationRouter.get("/", async (req, res, next) => {
  try {
    const petId = req.query.petId ? String(req.query.petId) : "";
    const query: Record<string, string> = petId ? { petId } : {};
    // Owners without a petId filter only see their own records
    const uid = req.headers["x-user-id"];
    const role = req.headers["x-user-role"];
    if (!petId && typeof uid === "string" && uid && role === "owner") {
      query.ownerId = uid;
    }
    const docs = await VaccinationModel.find(query).sort({ administeredAt: -1 });
    res.json({ success: true, data: docs.map(toRecord) });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/vaccinations/due?withinDays=14&overdueDays=14 — the reminder window.
 *
 * Service-to-service (monitoring agent). Bounded at BOTH ends. The query used
 * to be `nextDueAt <= cutoff` with no floor, which returned every record ever
 * missed; since the agent's dedupe key is per-day, a shot missed in January was
 * still generating a fresh notification every day in December. Reminders now
 * run from `overdueDays` before to `withinDays` after and then stop.
 *
 * Pass overdueDays=0 to exclude overdue records, or a large value to restore
 * the old unbounded sweep.
 */
vaccinationRouter.get("/due", async (req, res, next) => {
  try {
    if (!isServiceCall(req.headers["x-service-key"])) {
      return res.status(403).json({ success: false, message: "Service key required" });
    }
    const dayMs = 24 * 60 * 60 * 1000;
    const withinDays = Math.max(0, Number(req.query.withinDays ?? 14));
    const overdueDays = Math.max(0, Number(req.query.overdueDays ?? 14));
    const now = Date.now();
    const cutoff = new Date(now + withinDays * dayMs).toISOString();
    const floor = new Date(now - overdueDays * dayMs).toISOString();
    const docs = await VaccinationModel.find({ nextDueAt: { $gte: floor, $lte: cutoff } }).sort({ nextDueAt: 1 });
    res.json({ success: true, data: docs.map(toRecord) });
  } catch (err) {
    next(err);
  }
});

// GET /api/vaccinations/overdue/:petId
vaccinationRouter.get("/overdue/:petId", async (req, res, next) => {
  try {
    const now = new Date().toISOString();
    const docs = await VaccinationModel.find({ petId: req.params.petId, nextDueAt: { $lt: now } }).sort({ nextDueAt: 1 });
    res.json({ success: true, data: docs.map(toRecord) });
  } catch (err) {
    next(err);
  }
});

// GET /api/vaccinations/upcoming/:petId
vaccinationRouter.get("/upcoming/:petId", async (req, res, next) => {
  try {
    const now = new Date().toISOString();
    const docs = await VaccinationModel.find({ petId: req.params.petId, nextDueAt: { $gte: now } }).sort({ nextDueAt: 1 });
    res.json({ success: true, data: docs.map(toRecord) });
  } catch (err) {
    next(err);
  }
});

// GET /api/vaccinations/:vaccinationId
vaccinationRouter.get("/:vaccinationId", async (req, res, next) => {
  try {
    const { vaccinationId } = req.params;
    if (!isValidObjectId(vaccinationId)) {
      return res.status(404).json({ success: false, message: "Vaccination record not found" });
    }
    const doc = await VaccinationModel.findById(vaccinationId);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Vaccination record not found" });
    }
    if (ownerMayNotTouch(req, doc.ownerId)) {
      return res.status(403).json({ success: false, message: "You can only view your own records" });
    }
    res.json({ success: true, data: toRecord(doc) });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/vaccinations/pet/:petId — remove every record for a pet.
 *
 * Called by pet-service when a pet is deleted. Without it, records survive
 * their pet and become invisible: the history view filters by the current pet
 * id, so a pet that is deleted and re-added appears to have lost its history
 * while the rows remain in the database forever.
 *
 * Service-key guarded - this is an internal cleanup, not a user action.
 */
vaccinationRouter.delete("/pet/:petId", async (req, res, next) => {
  try {
    if (!isServiceCall(req.headers["x-service-key"])) {
      return res.status(403).json({ success: false, message: "Service key required" });
    }
    const result = await VaccinationModel.deleteMany({ petId: req.params.petId });
    res.json({ success: true, data: { deleted: result.deletedCount ?? 0 } });
  } catch (err) {
    next(err);
  }
});

// POST /api/vaccinations
vaccinationRouter.post("/", async (req, res, next) => {
  try {
    const { petId, vaccineName, administeredAt, nextDueAt } = req.body ?? {};
    if (!petId || !vaccineName || !administeredAt || !nextDueAt) {
      return res.status(400).json({
        success: false,
        message: "petId, vaccineName, administeredAt, and nextDueAt are required",
      });
    }
    const doc = await VaccinationModel.create({
      petId: String(petId),
      ownerId: req.body.ownerId ? String(req.body.ownerId) : undefined,
      vaccineName: String(vaccineName),
      administeredAt: String(administeredAt),
      nextDueAt: String(nextDueAt),
      administeredBy: req.body.administeredBy ? String(req.body.administeredBy) : undefined,
      batchNumber: req.body.batchNumber ? String(req.body.batchNumber) : undefined,
      notes: req.body.notes ? String(req.body.notes) : undefined,
    });
    res.status(201).json({ success: true, data: toRecord(doc) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/vaccinations/:vaccinationId
vaccinationRouter.patch("/:vaccinationId", async (req, res, next) => {
  try {
    const { vaccinationId } = req.params;
    if (!isValidObjectId(vaccinationId)) {
      return res.status(404).json({ success: false, message: "Vaccination record not found" });
    }
    const updatable = ["petId", "vaccineName", "administeredAt", "nextDueAt", "administeredBy", "batchNumber", "notes"] as const;
    const updates: Record<string, string | undefined> = {};
    for (const field of updatable) {
      if (req.body?.[field] !== undefined) {
        updates[field] = String(req.body[field]) || undefined;
      }
    }
    const existing = await VaccinationModel.findById(vaccinationId);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Vaccination record not found" });
    }
    if (ownerMayNotTouch(req, existing.ownerId)) {
      return res.status(403).json({ success: false, message: "You can only modify your own records" });
    }
    const doc = await VaccinationModel.findByIdAndUpdate(vaccinationId, updates, { new: true });
    if (!doc) {
      return res.status(404).json({ success: false, message: "Vaccination record not found" });
    }
    res.json({ success: true, data: toRecord(doc) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/vaccinations/:vaccinationId
vaccinationRouter.delete("/:vaccinationId", async (req, res, next) => {
  try {
    const { vaccinationId } = req.params;
    if (!isValidObjectId(vaccinationId)) {
      return res.status(404).json({ success: false, message: "Vaccination record not found" });
    }
    const existing = await VaccinationModel.findById(vaccinationId);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Vaccination record not found" });
    }
    if (ownerMayNotTouch(req, existing.ownerId)) {
      return res.status(403).json({ success: false, message: "You can only delete your own records" });
    }
    await VaccinationModel.findByIdAndDelete(vaccinationId);
    res.json({ success: true, message: "Vaccination record deleted" });
  } catch (err) {
    next(err);
  }
});
