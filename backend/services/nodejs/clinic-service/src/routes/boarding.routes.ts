import { Router, type Request, type Response, type NextFunction } from "express";
import { cleanOpeningHours } from "../services/hours";
import {
  BOARDING_FEATURES,
  BOARDING_SPECIES,
  BOARDING_VACCINES,
  BoardingPlaceModel,
  BoardingReviewModel,
  PetStayModel,
  type BoardingPlaceDocument,
  type BoardingReviewDocument,
  type PetStayDocument,
} from "../models/boarding.models";
import { ClinicModel, SurgeonModel } from "../models/clinic.models";
import { fetchOsmPois, haversineKm, locateAddress, nominatimSearch } from "../services/geo";
import { notifyCopy, recipientLanguage } from "../services/notify-i18n";

/**
 * /api/boarding — pet boarding places, owners' stays, and verified-stay reviews.
 * See models/boarding.models.ts for the rules behind each collection.
 */
export const boardingRouter = Router();

const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004";

type Identity = { uid: string; role: string };

// Identity headers stamped by the api-gateway from a verified JWT
function identity(req: Request): Identity | null {
  const uid = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  if (typeof uid === "string" && uid) return { uid, role: typeof role === "string" ? role : "owner" };
  return null;
}

/** 401 without a signed-in user; 403 when signed in with the wrong role. */
function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = identity(req);
    if (!user) return res.status(401).json({ success: false, message: "Sign in required" });
    if (roles.length && !roles.includes(user.role)) {
      return res.status(403).json({ success: false, message: "Not allowed for this account" });
    }
    (req as Request & { user: Identity }).user = user;
    next();
  };
}

const userOf = (req: Request) => (req as Request & { user: Identity }).user;

function fail(res: Response, status: number, message: string, code?: string) {
  return res.status(status).json({ success: false, message, ...(code ? { code } : {}) });
}

// ── Dates ──────────────────────────────────────────────────────────────────
// Stays are whole days in Sri Lanka time; comparing YYYY-MM-DD strings avoids
// a stay "ending" at 05:30 because the server runs in UTC.
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayLocal(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

function nightsBetween(checkIn: string, checkOut: string): number {
  const ms = Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86_400_000));
}

function stayPhase(stay: { checkIn: string; checkOut: string }): "upcoming" | "current" | "completed" {
  const today = todayLocal();
  if (today < stay.checkIn) return "upcoming";
  if (today <= stay.checkOut) return "current";
  return "completed";
}

// ── Input cleaning ─────────────────────────────────────────────────────────
const MAX_PLACE_PHOTOS = 6;
const MAX_REVIEW_PHOTOS = 4;
const MAX_PHOTO_CHARS = 1_500_000; // ~1.1 MB image; the client resizes before upload
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanList<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is T => allowed.includes(v as T)))];
}

function cleanPhotos(value: unknown, max: number): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const photos = value.filter((v) => typeof v === "string" && v.length <= MAX_PHOTO_CHARS && PHOTO_RE.test(v));
  if (photos.length !== value.length) return null; // reject rather than silently drop a photo
  return photos.slice(0, max);
}

function cleanPrice(value: unknown): number | undefined {
  const n = Number(value);
  return value === "" || value === null || value === undefined || !Number.isFinite(n) || n < 0 ? undefined : Math.round(n);
}

function cleanRating(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

/** "Nimal Perera" -> "Nimal P." — reviews show who wrote them without a full name. */
function publicName(raw: unknown): string {
  const parts = cleanText(raw, 80).split(/\s+/).filter(Boolean);
  if (!parts.length) return "Pet owner";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

// ── Rating summary ─────────────────────────────────────────────────────────
type RatingSummary = {
  count: number;
  overall: number | null;
  care: number | null;
  cleanliness: number | null;
  communication: number | null;
  value: number | null;
  wouldReturnPct: number | null;
  distribution: number[]; // index 0 = 1 star … index 4 = 5 stars
};

function summarise(reviews: Array<Pick<BoardingReviewDocument, "overall" | "ratings" | "wouldReturn">>): RatingSummary {
  const count = reviews.length;
  const avg = (pick: (r: (typeof reviews)[number]) => number) =>
    count ? Math.round((reviews.reduce((sum, r) => sum + pick(r), 0) / count) * 10) / 10 : null;
  const distribution = [0, 0, 0, 0, 0];
  reviews.forEach((r) => { distribution[r.overall - 1] += 1; });
  return {
    count,
    overall: avg((r) => r.overall),
    care: avg((r) => r.ratings.care),
    cleanliness: avg((r) => r.ratings.cleanliness),
    communication: avg((r) => r.ratings.communication),
    value: avg((r) => r.ratings.value),
    wouldReturnPct: count ? Math.round((reviews.filter((r) => r.wouldReturn).length / count) * 100) : null,
    distribution,
  };
}

async function summariesFor(placeIds: string[]): Promise<Map<string, RatingSummary>> {
  const reviews = await BoardingReviewModel.find({ placeId: { $in: placeIds }, status: "published" })
    .select("placeId overall ratings wouldReturn")
    .lean();
  const grouped = new Map<string, typeof reviews>();
  reviews.forEach((r) => grouped.set(r.placeId, [...(grouped.get(r.placeId) ?? []), r]));
  return new Map(placeIds.map((id) => [id, summarise(grouped.get(id) ?? [])]));
}

async function clinicNames(clinicIds: string[]): Promise<Map<string, string>> {
  const ids = clinicIds.filter((id) => /^[a-f0-9]{24}$/i.test(id));
  if (!ids.length) return new Map();
  const clinics = await ClinicModel.find({ _id: { $in: ids } }).select("name").lean();
  return new Map(clinics.map((c) => [String(c._id), c.name]));
}

function mapPlace(
  place: BoardingPlaceDocument | (Record<string, any> & { _id: unknown }),
  extra: { rating: RatingSummary; clinicName?: string; distanceKm?: number; full?: boolean; manage?: boolean },
) {
  const p = place as BoardingPlaceDocument;
  return {
    id: String(p._id),
    name: p.name,
    description: p.description,
    address: p.address,
    latitude: p.latitude,
    longitude: p.longitude,
    phone: p.phone,
    whatsapp: p.whatsapp || undefined,
    email: p.email || undefined,
    species: p.species,
    priceMin: p.priceMin,
    priceMax: p.priceMax,
    capacity: p.capacity ?? undefined,
    ownerName: p.ownerName || undefined,
    features: p.features,
    vaccinesRequired: p.vaccinesRequired,
    openingHours: p.openingHours ?? undefined,
    // Lists carry a small thumbnail only; the detail view loads the gallery.
    // Places saved before thumbnails existed fall back to their cover photo.
    thumbnail: p.thumbnail || (p as unknown as { cover?: string }).cover || p.photos?.[0],
    photos: extra.full ? p.photos : undefined,
    photoCount: (p as unknown as { photoCount?: number }).photoCount ?? p.photos?.length ?? 0,
    clinicId: p.clinicId || undefined,
    clinicName: extra.clinicName,
    isVetClinic: Boolean(extra.clinicName),
    status: p.status,
    reviewNote: extra.manage ? p.reviewNote : undefined,
    createdByRole: extra.manage ? p.createdByRole : undefined,
    rating: extra.rating,
    distanceKm: extra.distanceKm,
    external: false,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function mapStay(stay: PetStayDocument | (Record<string, any> & { _id: unknown }), reviewId?: string) {
  const s = stay as PetStayDocument;
  return {
    id: String(s._id),
    placeId: s.placeId,
    placeName: s.placeName,
    petId: s.petId,
    petName: s.petName,
    petSpecies: s.petSpecies,
    checkIn: s.checkIn,
    checkOut: s.checkOut,
    nights: nightsBetween(s.checkIn, s.checkOut),
    phase: stayPhase(s),
    careNotes: s.careNotes ?? {},
    checklist: s.checklist ?? [],
    reviewId,
    canReview: !reviewId && todayLocal() >= s.checkOut,
    createdAt: s.createdAt,
  };
}

function mapReview(review: BoardingReviewDocument | (Record<string, any> & { _id: unknown }), viewer?: Identity, admin = false) {
  const r = review as BoardingReviewDocument;
  const created = new Date(r.createdAt).getTime();
  const updated = new Date(r.updatedAt).getTime();
  return {
    id: String(r._id),
    placeId: r.placeId,
    stayId: r.stayId,
    authorName: r.authorName,
    petName: r.petName,
    petSpecies: r.petSpecies,
    nights: r.nights,
    stayedAt: r.stayedAt,
    overall: r.overall,
    ratings: r.ratings,
    wouldReturn: r.wouldReturn,
    text: r.text,
    photos: r.photos ?? [],
    status: r.status,
    mine: Boolean(viewer && r.ownerId === viewer.uid),
    reportedByMe: Boolean(viewer && (r.reports ?? []).some((rep) => rep.by === viewer.uid)),
    // Reports themselves (who / why) are for moderators only.
    reports: admin ? (r.reports ?? []).map((rep) => ({ reason: rep.reason, at: rep.at })) : undefined,
    edited: updated - created > 60_000,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/** Clinic ids a veterinarian's account is linked to (via their surgeon listing). */
async function clinicIdsForVet(uid: string): Promise<string[]> {
  const surgeons = await SurgeonModel.find({ userId: uid }).select("clinicId").lean();
  return [...new Set(surgeons.map((s) => s.clinicId))];
}

async function canManage(user: Identity, place: BoardingPlaceDocument): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "vet") return false;
  if (place.createdBy === user.uid) return true;
  return Boolean(place.clinicId && (await clinicIdsForVet(user.uid)).includes(place.clinicId));
}

/** Fire-and-forget: a notification failure must not fail the decision itself. */
async function notifyCreator(place: BoardingPlaceDocument, key: "boarding_approved" | "boarding_rejected") {
  if (place.createdByRole !== "vet" || !place.createdBy) return;
  try {
    const language = await recipientLanguage(place.createdBy);
    const { title, body } = notifyCopy(key, language, place.name);
    await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: place.createdBy,
        type: key,
        title,
        body,
        dedupeKey: `${key}:${String(place._id)}:${Date.now()}`,
      }),
    });
  } catch (err) {
    console.warn("[clinic-service] boarding notification failed", err);
  }
}

/**
 * Validate and normalise a place body. `partial` allows omitted fields (PATCH).
 * Returns an error message instead of throwing so routes answer 400.
 */
async function placeFields(body: any, partial: boolean): Promise<{ fields: Record<string, unknown> } | { error: string }> {
  const fields: Record<string, unknown> = {};
  const has = (key: string) => body?.[key] !== undefined;

  if (!partial || has("name")) {
    const name = cleanText(body?.name, 120);
    if (name.length < 2) return { error: "Enter the place's name" };
    fields.name = name;
  }
  if (!partial || has("address")) {
    const address = cleanText(body?.address, 300);
    if (address.length < 3) return { error: "Enter the address" };
    fields.address = address;
  }
  if (!partial || has("phone")) {
    const phone = cleanText(body?.phone, 40);
    if (!/^[+\d][\d\s-]{6,}$/.test(phone)) return { error: "Enter a valid phone number" };
    fields.phone = phone;
  }
  if (has("whatsapp")) {
    const whatsapp = cleanText(body.whatsapp, 40);
    if (whatsapp && !/^[+\d][\d\s-]{6,}$/.test(whatsapp)) return { error: "Enter a valid WhatsApp number" };
    fields.whatsapp = whatsapp;
  }
  if (has("email")) {
    const email = cleanText(body.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address" };
    fields.email = email;
  }
  if (has("description")) fields.description = cleanText(body.description, 1500);
  if (!partial || has("species")) {
    const species = cleanList(body?.species, BOARDING_SPECIES);
    if (!species.length) return { error: "Choose at least one: dogs or cats" };
    fields.species = species;
  }
  if (has("features")) fields.features = cleanList(body.features, BOARDING_FEATURES);
  if (has("vaccinesRequired")) fields.vaccinesRequired = cleanList(body.vaccinesRequired, BOARDING_VACCINES);
  if (has("priceMin") || has("priceMax")) {
    const priceMin = cleanPrice(body.priceMin);
    const priceMax = cleanPrice(body.priceMax);
    if (priceMin !== undefined && priceMax !== undefined && priceMax < priceMin) {
      return { error: "The highest price must not be lower than the lowest" };
    }
    fields.priceMin = priceMin;
    fields.priceMax = priceMax;
  }
  if (has("capacity")) {
    if (body.capacity === null || body.capacity === "") fields.capacity = undefined;
    else {
      const capacity = Number(body.capacity);
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) return { error: "Capacity must be a whole number from 1 to 500" };
      fields.capacity = capacity;
    }
  }
  if (has("ownerName")) fields.ownerName = cleanText(body.ownerName, 80) || undefined;
  if (has("openingHours")) {
    const parsed = cleanOpeningHours(body.openingHours);
    if ("error" in parsed) return { error: parsed.error };
    fields.openingHours = parsed.hours;
  }
  if (has("photos")) {
    const photos = cleanPhotos(body.photos, MAX_PLACE_PHOTOS);
    if (!photos) return { error: "One of the photos could not be used. Use JPG, PNG or WebP images." };
    fields.photos = photos;
  }
  if (has("thumbnail")) {
    const thumb = body.thumbnail;
    if (thumb !== "" && !(typeof thumb === "string" && thumb.length <= 300_000 && PHOTO_RE.test(thumb))) return { error: "Invalid thumbnail" };
    fields.thumbnail = thumb || undefined;
  }

  const lat = Number(body?.latitude);
  const lng = Number(body?.longitude);
  const coordsGiven = has("latitude") && has("longitude") && Number.isFinite(lat) && Number.isFinite(lng);
  // The address is saved exactly as typed; it is what owners read. The map
  // pin is separate: normally placed (and dragged into position) in the form.
  // Street addresses in Sri Lanka are often missing from OpenStreetMap, so a
  // failed lookup must never force someone to shorten the address to a town.
  if (coordsGiven) {
    if (lat < 5.7 || lat > 10.1 || lng < 79.4 || lng > 82.1) return { error: "The map pin must be in Sri Lanka" };
    fields.latitude = lat;
    fields.longitude = lng;
  } else if (fields.address) {
    // No pin dropped: use the closest match for the address, down to its town.
    const located = await locateAddress(String(fields.address));
    if (located) {
      fields.latitude = located.matches[0].latitude;
      fields.longitude = located.matches[0].longitude;
    } else if (!partial) {
      return { error: "We couldn't place this address on the map. Use \"Find on map\" and drag the pin to the right spot." };
    }
  }
  return { fields };
}

// ═══ Places: discovery (any signed-in user) ═══════════════════════════════

/**
 * Places for a result list, without the photo gallery: lists are opened often
 * (and on phones), and a gallery is up to 6 full-size photos per place. Each
 * row keeps its thumbnail, a cover fallback for places saved before thumbnails,
 * and the photo count.
 */
async function listPlaces(filter: Record<string, unknown>, sort: Record<string, 1 | -1> = { updatedAt: -1 }) {
  return BoardingPlaceModel.aggregate([
    { $match: filter },
    { $sort: sort },
    {
      $addFields: {
        photoCount: { $size: { $ifNull: ["$photos", []] } },
        cover: { $cond: [{ $ifNull: ["$thumbnail", false] }, "$$REMOVE", { $arrayElemAt: ["$photos", 0] }] },
      },
    },
    { $project: { photos: 0 } },
  ]);
}

/**
 * GET /api/boarding/places?lat=&lng=&maxKm=&species=&q=
 * Approved places, nearest first when a position is given (otherwise best rated).
 * OpenStreetMap listings are a separate request (/external): that service can
 * take several seconds, and the platform's own places must not wait for it.
 */
boardingRouter.get("/places", requireRole(), async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const hasPosition = Number.isFinite(lat) && Number.isFinite(lng) && req.query.lat !== undefined;
    const maxKm = Math.min(200, Math.max(1, Number(req.query.maxKm ?? 50) || 50));
    const species = cleanText(req.query.species, 10);
    const query = cleanText(req.query.q, 80).toLowerCase();

    const filter: Record<string, unknown> = { status: "approved" };
    if (species === "dog" || species === "cat") filter.species = species;
    const places = await listPlaces(filter);

    const matches = places
      .map((place) => ({
        place,
        distanceKm: hasPosition ? haversineKm(lat, lng, place.latitude, place.longitude) : undefined,
      }))
      .filter((entry) => entry.distanceKm === undefined || entry.distanceKm <= maxKm)
      .filter(({ place }) => !query || `${place.name} ${place.address}`.toLowerCase().includes(query));

    const ids = matches.map(({ place }) => String(place._id));
    const [ratings, names] = await Promise.all([
      summariesFor(ids),
      clinicNames(matches.map(({ place }) => place.clinicId ?? "").filter(Boolean)),
    ]);

    const registry = matches.map(({ place, distanceKm }) =>
      mapPlace(place, {
        rating: ratings.get(String(place._id))!,
        clinicName: place.clinicId ? names.get(place.clinicId) : undefined,
        distanceKm: distanceKm === undefined ? undefined : Math.round(distanceKm * 10) / 10,
      }),
    );
    registry.sort((a, b) =>
      hasPosition
        ? (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
        : (b.rating.overall ?? 0) - (a.rating.overall ?? 0) || b.rating.count - a.rating.count,
    );

    res.json({ success: true, data: { places: registry } });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/boarding/external?lat=&lng=&maxKm=&q=
 * Display-only OpenStreetMap boarding listings near a position, minus any that
 * duplicate a registered place (same name within 2 km).
 */
boardingRouter.get("/external", requireRole(), async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail(res, 400, "lat and lng are required");
    const maxKm = Math.min(200, Math.max(1, Number(req.query.maxKm ?? 50) || 50));
    const query = cleanText(req.query.q, 80).toLowerCase();
    const [osm, registry] = await Promise.all([
      fetchOsmPois("animal_boarding", lat, lng, maxKm),
      BoardingPlaceModel.find({ status: "approved" }).select("name latitude longitude").lean(),
    ]);
    const external = osm
      .map((poi) => ({ poi, distanceKm: haversineKm(lat, lng, poi.latitude, poi.longitude) }))
      .filter((entry) => entry.distanceKm <= maxKm)
      .filter(({ poi }) => !query || `${poi.name} ${poi.address}`.toLowerCase().includes(query))
      .filter(({ poi }) => !registry.some((reg) =>
        reg.name.trim().toLowerCase() === poi.name.trim().toLowerCase()
        && haversineKm(reg.latitude, reg.longitude, poi.latitude, poi.longitude) < 2))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .map(({ poi, distanceKm }) => ({
        id: poi.id,
        name: poi.name,
        address: poi.address,
        latitude: poi.latitude,
        longitude: poi.longitude,
        phone: poi.phone,
        website: poi.website,
        distanceKm: Math.round(distanceKm * 10) / 10,
        external: true,
      }));

    res.json({ success: true, data: external });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/boarding/locate?q=<address> — where to drop the pin in the listing
 * form. Falls back from the full address to its street and town, and says when
 * the result is only approximate so the form can ask for the pin to be dragged.
 */
boardingRouter.get("/locate", requireRole("admin", "vet"), async (req, res, next) => {
  try {
    const q = cleanText(req.query.q, 300);
    if (q.length < 3) return fail(res, 400, "Enter the address first");
    res.json({ success: true, data: await locateAddress(q) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/boarding/geocode?q= — "search a town" for owners planning a trip. */
boardingRouter.get("/geocode", requireRole(), async (req, res, next) => {
  try {
    const q = cleanText(req.query.q, 120);
    if (q.length < 3) return fail(res, 400, "Type at least 3 letters");
    res.json({ success: true, data: await nominatimSearch(q) });
  } catch (err) {
    next(err);
  }
});

// ═══ Places: management (admin, or a vet for their own clinic) ════════════

/** GET /api/boarding/manage/places?status= — admin: all; vet: their own listings. */
boardingRouter.get("/manage/places", requireRole("admin", "vet"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const filter: Record<string, unknown> = {};
    const status = cleanText(req.query.status, 10);
    if (["pending", "approved", "rejected"].includes(status)) filter.status = status;
    if (user.role === "vet") {
      const clinicIds = await clinicIdsForVet(user.uid);
      filter.$or = [{ createdBy: user.uid }, ...(clinicIds.length ? [{ clinicId: { $in: clinicIds } }] : [])];
    }
    const places = await listPlaces(filter);
    const ids = places.map((p) => String(p._id));
    const today = todayLocal();
    const [ratings, names, staying] = await Promise.all([
      summariesFor(ids),
      clinicNames(places.map((p) => p.clinicId ?? "").filter(Boolean)),
      // Pets an owner has logged as being there today. There is no booking
      // system, so this is the only honest "currently staying" figure.
      PetStayModel.aggregate<{ _id: string; n: number }>([
        { $match: { placeId: { $in: ids }, checkIn: { $lte: today }, checkOut: { $gte: today } } },
        { $group: { _id: "$placeId", n: { $sum: 1 } } },
      ]),
    ]);
    const stayingNow = new Map(staying.map((s) => [s._id, s.n]));
    res.json({
      success: true,
      data: places.map((p) => ({
        ...mapPlace(p, {
          rating: ratings.get(String(p._id))!,
          clinicName: p.clinicId ? names.get(p.clinicId) : undefined,
          manage: true,
        }),
        stayingNow: stayingNow.get(String(p._id)) ?? 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/boarding/manage/my-clinics — the clinics a vet may list boarding for. */
boardingRouter.get("/manage/my-clinics", requireRole("vet", "admin"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const ids = user.role === "admin" ? undefined : await clinicIdsForVet(user.uid);
    const clinics = await ClinicModel.find(ids ? { _id: { $in: ids } } : {}).lean();
    res.json({
      success: true,
      data: clinics.map((c) => ({
        id: String(c._id), name: c.name, address: c.address, phone: c.phone, email: c.email,
        latitude: c.latitude, longitude: c.longitude,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/boarding/places — admin: published at once; vet: sent for approval. */
boardingRouter.post("/places", requireRole("admin", "vet"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const clinicId = cleanText(req.body?.clinicId, 40) || undefined;
    if (user.role === "vet") {
      const mine = await clinicIdsForVet(user.uid);
      if (!mine.length) return fail(res, 403, "Your account isn't linked to a clinic yet. Ask an admin to link it.", "no_linked_clinic");
      if (!clinicId || !mine.includes(clinicId)) return fail(res, 403, "You can only list boarding for your own clinic");
    } else if (clinicId && !(await ClinicModel.exists({ _id: clinicId }))) {
      return fail(res, 400, "That clinic no longer exists");
    }

    const parsed = await placeFields(req.body, false);
    if ("error" in parsed) return fail(res, 400, parsed.error);

    const place = await BoardingPlaceModel.create({
      ...parsed.fields,
      clinicId,
      status: user.role === "admin" ? "approved" : "pending",
      approvedAt: user.role === "admin" ? new Date() : undefined,
      createdBy: user.uid,
      createdByRole: user.role,
    });
    const names = await clinicNames(clinicId ? [clinicId] : []);
    res.status(201).json({
      success: true,
      data: mapPlace(place, { rating: summarise([]), clinicName: clinicId ? names.get(clinicId) : undefined, full: true, manage: true }),
    });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/boarding/places/:id — a vet's edit goes back to review; an admin's does not. */
boardingRouter.patch("/places/:id", requireRole("admin", "vet"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const place = await BoardingPlaceModel.findById(req.params.id);
    if (!place) return fail(res, 404, "Place not found");
    if (!(await canManage(user, place))) return fail(res, 403, "You can't edit this listing");

    const parsed = await placeFields(req.body, true);
    if ("error" in parsed) return fail(res, 400, parsed.error);
    Object.assign(place, parsed.fields);
    if (user.role === "admin" && req.body?.clinicId !== undefined) {
      place.clinicId = cleanText(req.body.clinicId, 40) || undefined;
    }
    if (user.role === "vet") {
      place.status = "pending";
      place.reviewNote = undefined;
    }
    await place.save();
    const rating = (await summariesFor([String(place._id)])).get(String(place._id))!;
    const names = await clinicNames(place.clinicId ? [place.clinicId] : []);
    res.json({ success: true, data: mapPlace(place, { rating, clinicName: place.clinicId ? names.get(place.clinicId) : undefined, full: true, manage: true }) });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/boarding/places/:id/status { status, note } — admin approval decision. */
boardingRouter.patch("/places/:id/status", requireRole("admin"), async (req, res, next) => {
  try {
    const status = cleanText(req.body?.status, 10);
    if (!["approved", "rejected", "pending"].includes(status)) return fail(res, 400, "Unknown status");
    const note = cleanText(req.body?.note, 500);
    if (status === "rejected" && note.length < 5) return fail(res, 400, "Give a short reason so the clinic can fix it");
    const place = await BoardingPlaceModel.findById(req.params.id);
    if (!place) return fail(res, 404, "Place not found");
    place.status = status as BoardingPlaceDocument["status"];
    place.reviewNote = status === "rejected" ? note : undefined;
    if (status === "approved") place.approvedAt = new Date();
    await place.save();
    if (status !== "pending") void notifyCreator(place, status === "approved" ? "boarding_approved" : "boarding_rejected");
    res.json({ success: true, data: { id: String(place._id), status: place.status, reviewNote: place.reviewNote } });
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/boarding/places/:id — removes the listing and its reviews; owners keep their stay history. */
boardingRouter.delete("/places/:id", requireRole("admin", "vet"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const place = await BoardingPlaceModel.findById(req.params.id);
    if (!place) return fail(res, 404, "Place not found");
    if (!(await canManage(user, place))) return fail(res, 403, "You can't remove this listing");
    await BoardingReviewModel.deleteMany({ placeId: String(place._id) });
    await place.deleteOne();
    res.json({ success: true, message: "Listing removed" });
  } catch (err) {
    next(err);
  }
});

// ═══ Stays (owner) ════════════════════════════════════════════════════════

/** GET /api/boarding/stays — the signed-in owner's stays, newest trip first. */
boardingRouter.get("/stays", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const stays = await PetStayModel.find({ ownerId: user.uid }).sort({ checkIn: -1 }).lean();
    const reviews = await BoardingReviewModel.find({ stayId: { $in: stays.map((s) => String(s._id)) } }).select("stayId").lean();
    const reviewByStay = new Map(reviews.map((r) => [r.stayId, String(r._id)]));
    // A short summary of each place for the stay cards (photo, address, rating, facilities, price per night).
    // A removed listing gives none; the stay still reads from its own snapshot.
    const placeIds = [...new Set(stays.map((s) => s.placeId))];
    const [places, ratings] = await Promise.all([
      BoardingPlaceModel.find({ _id: { $in: placeIds.filter((id) => /^[a-f0-9]{24}$/i.test(id)) } })
        .select("address thumbnail photos features priceMin priceMax")
        .slice("photos", 1)
        .lean(),
      summariesFor(placeIds),
    ]);
    const placeById = new Map(places.map((p) => [String(p._id), p]));
    res.json({
      success: true,
      data: stays.map((s) => {
        const place = placeById.get(s.placeId);
        const rating = ratings.get(s.placeId);
        return {
          ...mapStay(s, reviewByStay.get(String(s._id))),
          place: place
            ? {
                address: place.address,
                thumbnail: place.thumbnail || place.photos?.[0] || undefined,
                features: place.features ?? [],
                priceMin: place.priceMin,
                priceMax: place.priceMax,
                rating: rating?.overall ?? null,
                reviewCount: rating?.count ?? 0,
              }
            : undefined,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

function careNotesFrom(value: any) {
  return {
    feeding: cleanText(value?.feeding, 500),
    medication: cleanText(value?.medication, 500),
    allergies: cleanText(value?.allergies, 300),
    behaviour: cleanText(value?.behaviour, 500),
    emergencyContact: cleanText(value?.emergencyContact, 120),
  };
}

function checkDates(checkIn: string, checkOut: string): string | null {
  if (!DAY_RE.test(checkIn) || !DAY_RE.test(checkOut)) return "Choose the drop-off and pick-up dates";
  if (checkOut < checkIn) return "Pick-up can't be before drop-off";
  if (nightsBetween(checkIn, checkOut) > 90) return "A stay can be at most 90 nights";
  const yearAhead = new Date(Date.now() + 366 * 86_400_000).toISOString().slice(0, 10);
  if (checkIn > yearAhead) return "Drop-off must be within the next year";
  return null;
}

/** POST /api/boarding/stays — log a stay (planned or past) at an approved place. */
boardingRouter.post("/stays", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const place = await BoardingPlaceModel.findById(cleanText(req.body?.placeId, 40)).lean().catch(() => null);
    if (!place || place.status !== "approved") return fail(res, 404, "This place isn't available");
    const petId = cleanText(req.body?.petId, 60);
    const petName = cleanText(req.body?.petName, 60);
    const petSpecies = cleanText(req.body?.petSpecies, 10) === "cat" ? "cat" : "dog";
    if (!petId || !petName) return fail(res, 400, "Choose which pet is staying");
    if (!place.species.includes(petSpecies)) return fail(res, 400, `This place doesn't take ${petSpecies}s`);
    const checkIn = cleanText(req.body?.checkIn, 10);
    const checkOut = cleanText(req.body?.checkOut, 10);
    const dateError = checkDates(checkIn, checkOut);
    if (dateError) return fail(res, 400, dateError);

    const stay = await PetStayModel.create({
      ownerId: user.uid,
      placeId: String(place._id),
      placeName: place.name,
      petId, petName, petSpecies, checkIn, checkOut,
      careNotes: careNotesFrom(req.body?.careNotes),
      checklist: [],
    });
    res.status(201).json({ success: true, data: mapStay(stay) });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/boarding/stays/:id — dates (until reviewed), care notes, checklist ticks. */
boardingRouter.patch("/stays/:id", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const stay = await PetStayModel.findById(req.params.id).catch(() => null);
    if (!stay || stay.ownerId !== user.uid) return fail(res, 404, "Stay not found");
    const review = await BoardingReviewModel.findOne({ stayId: String(stay._id) }).select("_id").lean();

    if (req.body?.checkIn !== undefined || req.body?.checkOut !== undefined) {
      if (review) return fail(res, 400, "Dates can't change after you've reviewed the stay");
      const checkIn = cleanText(req.body.checkIn ?? stay.checkIn, 10);
      const checkOut = cleanText(req.body.checkOut ?? stay.checkOut, 10);
      const dateError = checkDates(checkIn, checkOut);
      if (dateError) return fail(res, 400, dateError);
      stay.checkIn = checkIn;
      stay.checkOut = checkOut;
    }
    if (req.body?.careNotes !== undefined) stay.careNotes = careNotesFrom(req.body.careNotes);
    if (Array.isArray(req.body?.checklist)) {
      stay.checklist = [...new Set(req.body.checklist.map((k: unknown) => cleanText(k, 40)).filter(Boolean))].slice(0, 30) as string[];
    }
    await stay.save();
    res.json({ success: true, data: mapStay(stay, review ? String(review._id) : undefined) });
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/boarding/stays/:id — also removes its review (the owner's own content). */
boardingRouter.delete("/stays/:id", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const stay = await PetStayModel.findById(req.params.id).catch(() => null);
    if (!stay || stay.ownerId !== user.uid) return fail(res, 404, "Stay not found");
    await BoardingReviewModel.deleteOne({ stayId: String(stay._id) });
    await stay.deleteOne();
    res.json({ success: true, message: "Stay removed" });
  } catch (err) {
    next(err);
  }
});

// ═══ Reviews ══════════════════════════════════════════════════════════════

function reviewFields(body: any): { fields: Record<string, unknown> } | { error: string } {
  const overall = cleanRating(body?.overall);
  const care = cleanRating(body?.ratings?.care);
  const cleanliness = cleanRating(body?.ratings?.cleanliness);
  const communication = cleanRating(body?.ratings?.communication);
  const value = cleanRating(body?.ratings?.value);
  if (!overall || !care || !cleanliness || !communication || !value) return { error: "Rate every part from 1 to 5 stars" };
  if (typeof body?.wouldReturn !== "boolean") return { error: "Say whether you'd board here again" };
  const text = cleanText(body?.text, 2000);
  if (text.length < 20) return { error: "Write at least 20 characters about the stay" };
  const photos = cleanPhotos(body?.photos, MAX_REVIEW_PHOTOS);
  if (!photos) return { error: "One of the photos could not be used. Use JPG, PNG or WebP images." };
  return { fields: { overall, ratings: { care, cleanliness, communication, value }, wouldReturn: body.wouldReturn, text, photos } };
}

/** POST /api/boarding/stays/:id/review — only for your own stay, once, after pick-up day. */
boardingRouter.post("/stays/:id/review", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const stay = await PetStayModel.findById(req.params.id).catch(() => null);
    if (!stay || stay.ownerId !== user.uid) return fail(res, 404, "Stay not found");
    if (todayLocal() < stay.checkOut) return fail(res, 400, "You can review once your pet is home", "stay_not_finished");
    if (await BoardingReviewModel.exists({ stayId: String(stay._id) })) return fail(res, 409, "You've already reviewed this stay", "already_reviewed");
    if (!(await BoardingPlaceModel.exists({ _id: stay.placeId, status: "approved" }))) return fail(res, 404, "This place is no longer listed");

    const parsed = reviewFields(req.body);
    if ("error" in parsed) return fail(res, 400, parsed.error);
    const review = await BoardingReviewModel.create({
      ...parsed.fields,
      placeId: stay.placeId,
      stayId: String(stay._id),
      ownerId: user.uid,
      authorName: publicName(req.body?.authorName),
      petName: stay.petName,
      petSpecies: stay.petSpecies,
      nights: nightsBetween(stay.checkIn, stay.checkOut),
      stayedAt: stay.checkIn,
    });
    res.status(201).json({ success: true, data: mapReview(review, user) });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return fail(res, 409, "You've already reviewed this stay", "already_reviewed");
    next(err);
  }
});

/** PATCH /api/boarding/reviews/:id — the author edits their review. */
boardingRouter.patch("/reviews/:id", requireRole("owner"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const review = await BoardingReviewModel.findById(req.params.id).catch(() => null);
    if (!review || review.ownerId !== user.uid) return fail(res, 404, "Review not found");
    const parsed = reviewFields(req.body);
    if ("error" in parsed) return fail(res, 400, parsed.error);
    Object.assign(review, parsed.fields);
    await review.save();
    res.json({ success: true, data: mapReview(review, user) });
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/boarding/reviews/:id — the author, or an admin. */
boardingRouter.delete("/reviews/:id", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const review = await BoardingReviewModel.findById(req.params.id).catch(() => null);
    if (!review || (user.role !== "admin" && review.ownerId !== user.uid)) return fail(res, 404, "Review not found");
    await review.deleteOne();
    res.json({ success: true, message: "Review removed" });
  } catch (err) {
    next(err);
  }
});

/** POST /api/boarding/reviews/:id/report { reason } — flags a review for an admin. */
boardingRouter.post("/reviews/:id/report", requireRole(), async (req, res, next) => {
  try {
    const user = userOf(req);
    const review = await BoardingReviewModel.findById(req.params.id).catch(() => null);
    if (!review || review.status !== "published") return fail(res, 404, "Review not found");
    if (review.ownerId === user.uid) return fail(res, 400, "You can't report your own review");
    const reason = cleanText(req.body?.reason, 300);
    if (reason.length < 3) return fail(res, 400, "Tell us briefly what's wrong");
    if (!review.reports.some((r) => r.by === user.uid)) {
      review.reports.push({ by: user.uid, reason, at: new Date() });
      await review.save();
    }
    res.json({ success: true, message: "Thanks — an admin will look at this review" });
  } catch (err) {
    next(err);
  }
});

/** GET /api/boarding/manage/reports — reported or hidden reviews awaiting a moderator. */
boardingRouter.get("/manage/reports", requireRole("admin"), async (req, res, next) => {
  try {
    const user = userOf(req);
    const reviews = await BoardingReviewModel.find({ $or: [{ "reports.0": { $exists: true } }, { status: "hidden" }] })
      .sort({ updatedAt: -1 })
      .lean();
    const placeIds = [...new Set(reviews.map((r) => r.placeId))];
    const places = await BoardingPlaceModel.find({ _id: { $in: placeIds } }).select("name").lean();
    const placeName = new Map(places.map((p) => [String(p._id), p.name]));
    res.json({
      success: true,
      data: reviews.map((r) => ({ ...mapReview(r, user, true), placeName: placeName.get(r.placeId) ?? "" })),
    });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/boarding/reviews/:id/moderation { action: hide | restore | dismiss } */
boardingRouter.patch("/reviews/:id/moderation", requireRole("admin"), async (req, res, next) => {
  try {
    const action = cleanText(req.body?.action, 10);
    const review = await BoardingReviewModel.findById(req.params.id).catch(() => null);
    if (!review) return fail(res, 404, "Review not found");
    if (action === "hide") review.status = "hidden";
    else if (action === "restore") { review.status = "published"; review.reports = []; }
    else if (action === "dismiss") review.reports = [];
    else return fail(res, 400, "Unknown action");
    await review.save();
    res.json({ success: true, data: { id: String(review._id), status: review.status } });
  } catch (err) {
    next(err);
  }
});

// ═══ Place detail (registered last so /places/... routes above win) ══════

/** GET /api/boarding/places/:id — full listing, rating breakdown and published reviews. */
boardingRouter.get("/places/:id", requireRole(), async (req, res, next) => {
  try {
    const user = userOf(req);
    const place = await BoardingPlaceModel.findById(req.params.id).lean().catch(() => null);
    if (!place) return fail(res, 404, "Place not found");
    // Unapproved listings are visible only to the people managing them.
    if (place.status !== "approved" && !(await canManage(user, place as unknown as BoardingPlaceDocument))) {
      return fail(res, 404, "Place not found");
    }
    const reviews = await BoardingReviewModel.find({ placeId: String(place._id), status: "published" })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const names = await clinicNames(place.clinicId ? [place.clinicId] : []);
    res.json({
      success: true,
      data: {
        ...mapPlace(place, { rating: summarise(reviews), clinicName: place.clinicId ? names.get(place.clinicId) : undefined, full: true }),
        reviews: reviews.map((r) => mapReview(r, user)),
      },
    });
  } catch (err) {
    next(err);
  }
});
