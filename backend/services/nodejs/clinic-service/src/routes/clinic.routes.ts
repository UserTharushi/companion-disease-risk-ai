import { Router, type Request, type Response, type NextFunction } from "express";
import { cleanOpeningHours } from "../services/hours";
import { generateSlotsForClinic } from "../services/slots";
import { cleanSchedule } from "../services/schedule";
import { AppointmentModel, ClinicModel, SurgeonModel, TimeSlotModel, grantAccessForAppointment } from "../models/clinic.models";
import { fetchOsmPois, haversineKm, locateAddress, nominatimSearch } from "../services/geo";

export const clinicRouter = Router();

// Clinic, surgeon and slot writes are for admins only (identity headers are
// stamped by the api-gateway from a verified JWT). Linking a surgeon to a vet
// account hands over that surgeon's patients, so a vet must not be able to do it.
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const role = req.headers["x-user-role"];
  if (typeof role === "string" && role !== "admin") {
    return res.status(403).json({ success: false, message: "Admin role required" });
  }
  next();
}

// Looking an address up is for vets too (a vet adds a boarding place).
function requireStaff(req: Request, res: Response, next: NextFunction) {
  const role = req.headers["x-user-role"];
  if (typeof role === "string" && role === "owner") {
    return res.status(403).json({ success: false, message: "Vet or admin role required" });
  }
  next();
}

function mapSlot(slot: any) {
  return {
    id: slot._id.toString(),
    surgeonId: slot.surgeonId,
    datetime: slot.datetime,
    durationMins: slot.durationMins,
    isBooked: slot.isBooked,
  };
}

/**
 * A slot whose time has passed is not offerable. Slots were previously returned
 * regardless of date, so a clinic that stopped adding availability kept showing
 * last week's times as bookable.
 *
 * An unparseable datetime is treated as upcoming: hiding a row because its
 * format is unexpected loses real availability, and bookSlot re-checks anyway.
 */
export function isUpcomingSlot(slot: { datetime: string }): boolean {
  const at = Date.parse(slot.datetime);
  return Number.isNaN(at) || at > Date.now();
}

function mapSurgeon(surgeon: any, slots: any[]) {
  return {
    id: surgeon._id.toString(),
    clinicId: surgeon.clinicId,
    name: surgeon.name,
    specialization: surgeon.specialization,
    qualifications: surgeon.qualifications,
    photoURL: surgeon.photoURL,
    userId: surgeon.userId,
    schedule: surgeon.schedule ?? null,
    availableSlots: slots
      .filter((slot) => slot.surgeonId === surgeon._id.toString() && isUpcomingSlot(slot))
      .map(mapSlot),
  };
}

const MAX_CLINIC_PHOTOS = 6;
const MAX_PHOTO_CHARS = 1_500_000; // ~1.1 MB image; the admin UI resizes before upload
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * Validate photos/thumbnail on a clinic write. Returns an error message, or
 * null when the body is fine (absent fields are fine: they are left unchanged).
 */
function checkClinicPhotos(body: Record<string, unknown>): string | null {
  // Opening hours are validated (and normalised in place) alongside the photos.
  if (body.openingHours !== undefined) {
    const parsed = cleanOpeningHours(body.openingHours);
    if ("error" in parsed) return parsed.error;
    body.openingHours = parsed.hours;
  }
  if (body.photos !== undefined) {
    if (!Array.isArray(body.photos) || body.photos.length > MAX_CLINIC_PHOTOS) return `Up to ${MAX_CLINIC_PHOTOS} photos`;
    if (!body.photos.every((p) => typeof p === "string" && p.length <= MAX_PHOTO_CHARS && PHOTO_RE.test(p))) {
      return "One of the photos could not be used. Use JPG, PNG or WebP images.";
    }
  }
  if (body.thumbnail !== undefined && body.thumbnail !== "" && !(typeof body.thumbnail === "string" && body.thumbnail.length <= 200_000 && PHOTO_RE.test(body.thumbnail))) {
    return "Invalid thumbnail";
  }
  return null;
}

/** `full` adds the photo gallery (single-clinic reads); lists carry only the thumbnail. */
function mapClinic(clinic: any, surgeons: any[], slots: any[], full = false) {
  return {
    id: clinic._id.toString(),
    name: clinic.name,
    address: clinic.address,
    latitude: clinic.latitude,
    longitude: clinic.longitude,
    phone: clinic.phone,
    email: clinic.email,
    specializations: clinic.specializations,
    isOpen: clinic.isOpen,
    // Only from real visit reviews; absent until the first one.
    ratingAvg: clinic.ratingCount ? Math.round(clinic.ratingAvg * 10) / 10 : undefined,
    ratingCount: clinic.ratingCount ?? 0,
    thumbnail: clinic.thumbnail || undefined,
    openingHours: clinic.openingHours ?? undefined,
    photos: full ? clinic.photos ?? [] : undefined,
    surgeons: surgeons.map((surgeon) => mapSurgeon(surgeon, slots)),
  };
}

clinicRouter.get("/surgeons/:surgeonId", async (req, res, next) => {
  try {
    const surgeon = await SurgeonModel.findById(req.params.surgeonId).lean();
    if (!surgeon) return res.status(404).json({ success: false, message: "Surgeon not found" });
    const slots = await TimeSlotModel.find({ surgeonId: surgeon._id.toString() }).lean();
    res.json({ success: true, data: mapSurgeon(surgeon, slots) });
  } catch (err) {
    next(err);
  }
});

clinicRouter.get("/surgeons/:surgeonId/slots", async (req, res, next) => {
  try {
    const slots = await TimeSlotModel.find({ surgeonId: req.params.surgeonId }).lean();
    res.json({ success: true, data: slots.map(mapSlot) });
  } catch (err) {
    next(err);
  }
});

clinicRouter.post("/surgeons/:surgeonId/slots", requireAdmin, async (req, res, next) => {
  try {
    // Reject the mistake at the source rather than creating availability that
    // the listing then has to hide.
    const at = Date.parse(String(req.body.datetime ?? ""));
    if (Number.isNaN(at)) {
      return res.status(400).json({ success: false, message: "A valid datetime is required" });
    }
    if (at <= Date.now()) {
      return res.status(400).json({ success: false, message: "Slot time must be in the future" });
    }
    const slot = await TimeSlotModel.create({
      surgeonId: req.params.surgeonId,
      datetime: req.body.datetime,
      durationMins: req.body.durationMins || 30,
      isBooked: Boolean(req.body.isBooked),
    });
    res.status(201).json({ success: true, data: mapSlot(slot) });
  } catch (err) {
    next(err);
  }
});

clinicRouter.get("/", async (req, res, next) => {
  try {
    const query = String(req.query.query || "").trim().toLowerCase();
    // Lists are polled; the gallery is only sent with a single clinic.
    const clinics = await ClinicModel.find({}).select("-photos").lean();
    const surgeons = await SurgeonModel.find({}).lean();
    const slots = await TimeSlotModel.find({}).lean();
    const data = clinics
      .map((clinic) => mapClinic(clinic, surgeons.filter((surgeon) => surgeon.clinicId === clinic._id.toString()), slots))
      .filter((clinic) => {
        if (!query) return true;
        const searchable = [clinic.name, clinic.address, ...(clinic.specializations || []), ...(clinic.surgeons || []).map((surgeon: any) => surgeon.name)].join(" ").toLowerCase();
        return searchable.includes(query);
      });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

/**
 * Resolve an address to coordinates, best match only.
 *
 * Used when a clinic is saved without coordinates, so that supplying the
 * address is enough. Falls back to the address alone when the full
 * "name, address" string finds nothing — business names are usually absent
 * from map data while streets and towns are present.
 */
async function geocodeBest(name: string, address: string): Promise<{ lat: number; lng: number } | null> {
  const named = [name, address].filter(Boolean).join(", ");
  const byName = named.trim().length >= 3 ? (await nominatimSearch(named))[0] : undefined;
  if (byName) return { lat: byName.latitude, lng: byName.longitude };
  // Street addresses are often missing from the map: fall back to street, then town.
  const located = await locateAddress(address);
  return located ? { lat: located.matches[0].latitude, lng: located.matches[0].longitude } : null;
}

clinicRouter.post("/", requireAdmin, async (req, res, next) => {
  try {
    const body = { ...req.body };
    const photoError = checkClinicPhotos(body);
    if (photoError) return res.status(400).json({ success: false, message: photoError });

    // The address is what an administrator actually knows, so it decides the
    // position unless coordinates were given deliberately. Without this the
    // fields could stay empty, or keep whatever the device last filled in,
    // which put a Ratmalana clinic at the administrator's own desk.
    if (!Number.isFinite(Number(body.latitude)) || !Number.isFinite(Number(body.longitude))) {
      const resolved = await geocodeBest(String(body.name ?? ""), String(body.address ?? ""));
      if (resolved) {
        body.latitude = resolved.lat;
        body.longitude = resolved.lng;
      }
    }

    const clinic = await ClinicModel.create(body);
    res.status(201).json({ success: true, data: mapClinic(clinic.toObject(), [], [], true) });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/clinics/geocode?q=<address> — turn an address into coordinates.
 *
 * Coordinates were only enterable by hand or by copying the admin's own
 * position, so a clinic in Colombo added by someone sitting in Warakapola was
 * placed in Warakapola. An address is the thing an administrator actually
 * knows, so look the position up from that instead.
 *
 * Uses Nominatim, the OpenStreetMap search service - free, no key, same family
 * as the Overpass lookup already used for nearby clinics. Several matches are
 * returned rather than one, because "PetVet Clinic" is not unique and silently
 * picking the first is how the original mistake happened.
 *
 * Must stay registered before /:clinicId.
 */
clinicRouter.get("/geocode", requireStaff, async (req, res, next) => {
  try {
    const query = String(req.query.q ?? "").trim();
    if (query.length < 3) {
      return res.status(400).json({ success: false, message: "Enter an address to search" });
    }
    // Street addresses are often missing from the map; fall back to the
    // street and then the town rather than returning nothing.
    const located = await locateAddress(query);
    res.json({ success: true, data: located?.matches ?? [] });
  } catch (err) {
    next(err);
  }
});

// GET /api/clinics/nearby?lat=&lng=&maxKm=50 — must stay registered before /:clinicId
clinicRouter.get("/nearby", async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ success: false, message: "lat and lng are required numbers" });
    }
    const maxKm = Math.max(1, Number(req.query.maxKm ?? 50));
    const includeExternal = String(req.query.includeExternal ?? "true") !== "false";

    const [clinics, surgeons, slots, osmClinics] = await Promise.all([
      ClinicModel.find({}).select("-photos").lean(),
      SurgeonModel.find({}).lean(),
      TimeSlotModel.find({}).lean(),
      includeExternal ? fetchOsmPois("veterinary", lat, lng, maxKm) : Promise.resolve([]),
    ]);

    const registry = clinics
      .map((clinic) => ({
        clinic,
        distanceKm:
          typeof clinic.latitude === "number" && typeof clinic.longitude === "number"
            ? haversineKm(lat, lng, clinic.latitude, clinic.longitude)
            : Number.POSITIVE_INFINITY,
      }))
      .filter((entry) => entry.distanceKm <= maxKm)
      .map((entry) => ({
        ...mapClinic(entry.clinic, surgeons.filter((surgeon) => surgeon.clinicId === entry.clinic._id.toString()), slots),
        distanceKm: Math.round(entry.distanceKm * 10) / 10,
        external: false,
      }));

    // External OSM results — skip any that duplicate a registered clinic (same name, <300m)
    const external = osmClinics
      .map((poi) => ({ poi, distanceKm: haversineKm(lat, lng, poi.latitude, poi.longitude) }))
      .filter((entry) => entry.distanceKm <= maxKm)
      .filter((entry) =>
        !registry.some(
          (reg) =>
            // Same name within 2km = the registered clinic (admin coordinates are approximate)
            reg.name.trim().toLowerCase() === entry.poi.name.trim().toLowerCase()
            && haversineKm(reg.latitude, reg.longitude, entry.poi.latitude, entry.poi.longitude) < 2,
        ),
      )
      .map((entry) => ({
        id: entry.poi.id,
        name: entry.poi.name,
        address: entry.poi.address,
        latitude: entry.poi.latitude,
        longitude: entry.poi.longitude,
        phone: "",
        email: "",
        specializations: [] as string[],
        isOpen: true,
        surgeons: [] as unknown[],
        distanceKm: Math.round(entry.distanceKm * 10) / 10,
        external: true,
      }));

    const data = [...registry, ...external].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

clinicRouter.get("/:clinicId", async (req, res, next) => {
  try {
    const clinic = await ClinicModel.findById(req.params.clinicId).lean();
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    const surgeons = await SurgeonModel.find({ clinicId: req.params.clinicId }).lean();
    const slots = await TimeSlotModel.find({ surgeonId: { $in: surgeons.map((surgeon) => surgeon._id.toString()) } }).lean();
    res.json({ success: true, data: mapClinic(clinic, surgeons, slots, true) });
  } catch (err) {
    next(err);
  }
});

clinicRouter.patch("/:clinicId", requireAdmin, async (req, res, next) => {
  try {
    const body = { ...req.body };
    const photoError = checkClinicPhotos(body);
    if (photoError) return res.status(400).json({ success: false, message: photoError });

    // Correcting an address should move the clinic. Only re-resolve when the
    // address changed and no explicit coordinates came with the edit, so an
    // administrator who deliberately set a position keeps it.
    const addressChanged = typeof body.address === "string" && body.address.trim().length >= 3;
    const coordsGiven = Number.isFinite(Number(body.latitude)) && Number.isFinite(Number(body.longitude));
    if (addressChanged && !coordsGiven) {
      const existing = await ClinicModel.findById(req.params.clinicId).lean();
      if (existing && existing.address !== body.address) {
        const resolved = await geocodeBest(String(body.name ?? existing.name ?? ""), String(body.address));
        if (resolved) {
          body.latitude = resolved.lat;
          body.longitude = resolved.lng;
        }
      }
    }

    const clinic = await ClinicModel.findByIdAndUpdate(req.params.clinicId, body, { new: true }).lean();
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    // New or changed opening hours: offer bookable times straight away.
    if (body.openingHours !== undefined) void generateSlotsForClinic(req.params.clinicId).catch(() => undefined);
    res.json({ success: true, data: mapClinic(clinic, [], [], true) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/clinics/:clinicId — removes the clinic with its surgeons and slots
clinicRouter.delete("/:clinicId", requireAdmin, async (req, res, next) => {
  try {
    const clinic = await ClinicModel.findByIdAndDelete(req.params.clinicId);
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    const surgeons = await SurgeonModel.find({ clinicId: req.params.clinicId }).lean();
    await TimeSlotModel.deleteMany({ surgeonId: { $in: surgeons.map((s) => s._id.toString()) } });
    await SurgeonModel.deleteMany({ clinicId: req.params.clinicId });
    res.json({ success: true, message: "Clinic deleted" });
  } catch (err) {
    next(err);
  }
});

// POST /api/clinics/:clinicId/surgeons — add a surgeon to a clinic
clinicRouter.post("/:clinicId/surgeons", requireAdmin, async (req, res, next) => {
  try {
    const clinic = await ClinicModel.findById(req.params.clinicId).lean();
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    if (!req.body?.name) return res.status(400).json({ success: false, message: "Surgeon name is required" });
    const surgeon = await SurgeonModel.create({
      clinicId: req.params.clinicId,
      name: String(req.body.name),
      specialization: String(req.body.specialization || "General"),
      qualifications: Array.isArray(req.body.qualifications) ? req.body.qualifications : [],
      photoURL: req.body.photoURL ? String(req.body.photoURL) : undefined,
      // Optional link to the veterinarian's auth account.
      userId: req.body.userId ? String(req.body.userId) : undefined,
    });
    // A new vet at a clinic with opening hours gets bookable times at once.
    void generateSlotsForClinic(req.params.clinicId).catch(() => undefined);
    res.status(201).json({ success: true, data: mapSurgeon(surgeon.toObject(), []) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/clinics/surgeons/:surgeonId — edit details or link/unlink the
// veterinarian's account. Pass userId: null to unlink.
/**
 * PUT /api/clinics/surgeons/:surgeonId/schedule — save a doctor's availability
 * rules, then regenerate that clinic's slots straight away so the change shows.
 */
clinicRouter.put("/surgeons/:surgeonId/schedule", requireAdmin, async (req, res, next) => {
  try {
    const today = new Date(Date.now() + Number(process.env.CLINIC_TZ_OFFSET_MINUTES ?? 330) * 60_000).toISOString().slice(0, 10);
    const parsed = cleanSchedule(req.body, today);
    if ("error" in parsed) return res.status(400).json({ success: false, message: parsed.error, code: "schedule_invalid" });
    const surgeon = await SurgeonModel.findByIdAndUpdate(req.params.surgeonId, { $set: { schedule: parsed.schedule } }, { new: true }).lean();
    if (!surgeon) return res.status(404).json({ success: false, message: "Surgeon not found" });
    await generateSlotsForClinic(surgeon.clinicId).catch((err) => console.warn("[clinic-service] slot regeneration failed", err));
    const slots = await TimeSlotModel.find({ surgeonId: req.params.surgeonId }).lean();
    res.json({ success: true, data: mapSurgeon(surgeon, slots) });
  } catch (err) {
    next(err);
  }
});

clinicRouter.patch("/surgeons/:surgeonId", requireAdmin, async (req, res, next) => {
  try {
    const set: Record<string, unknown> = {};
    const unset: Record<string, unknown> = {};
    if (req.body?.name !== undefined) set.name = String(req.body.name);
    if (req.body?.specialization !== undefined) set.specialization = String(req.body.specialization);
    if (req.body?.qualifications !== undefined) set.qualifications = req.body.qualifications;
    if (req.body?.photoURL !== undefined) set.photoURL = String(req.body.photoURL);
    if (req.body?.userId !== undefined) {
      // Mongoose drops `undefined` from an update object, so clearing the link
      // needs an explicit $unset — assigning undefined silently kept the old id.
      if (req.body.userId === null || req.body.userId === "") unset.userId = "";
      else set.userId = String(req.body.userId);
    }
    const update: Record<string, unknown> = {};
    if (Object.keys(set).length) update.$set = set;
    if (Object.keys(unset).length) update.$unset = unset;
    const surgeon = await SurgeonModel.findByIdAndUpdate(req.params.surgeonId, update, { new: true }).lean();
    if (!surgeon) return res.status(404).json({ success: false, message: "Surgeon not found" });

    /**
     * Linking is retroactive.
     *
     * grantAccessForAppointment() runs at booking time and needs the listing to
     * already carry a userId; it silently does nothing otherwise. So every
     * appointment booked before an admin linked the account produced no grant,
     * and the vet then saw the booking with the patient's name replaced by a
     * "not shared" placeholder — the record existed but was unreadable.
     *
     * Backfill on link so the vet inherits the patients they were already
     * treating. Cancelled bookings are skipped: they establish no care
     * relationship. Best-effort — a grant failure must not fail the link.
     */
    if (set.userId) {
      const existing = await AppointmentModel.find({
        surgeonId: req.params.surgeonId,
        status: { $ne: "cancelled" },
      }).lean();
      for (const appointment of existing) {
        await grantAccessForAppointment({
          petId: appointment.petId,
          ownerId: appointment.ownerId,
          surgeonId: req.params.surgeonId,
          appointmentId: String(appointment._id),
        }).catch((err) => console.warn("[clinic-service] backfill grant failed", err));
      }
    }

    const slots = await TimeSlotModel.find({ surgeonId: req.params.surgeonId }).lean();
    res.json({ success: true, data: mapSurgeon(surgeon, slots) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/clinics/surgeons/:surgeonId — remove a surgeon and their slots
clinicRouter.delete("/surgeons/:surgeonId", requireAdmin, async (req, res, next) => {
  try {
    const surgeon = await SurgeonModel.findByIdAndDelete(req.params.surgeonId);
    if (!surgeon) return res.status(404).json({ success: false, message: "Surgeon not found" });
    await TimeSlotModel.deleteMany({ surgeonId: req.params.surgeonId });
    res.json({ success: true, message: "Surgeon deleted" });
  } catch (err) {
    next(err);
  }
});
