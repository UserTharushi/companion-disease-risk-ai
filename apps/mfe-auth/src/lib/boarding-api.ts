import type { OpeningHours } from "@companion-ai/shared-types";
import { getAccessToken } from "./session";
import { API_BASE_URL } from "./api-base";

/**
 * Pet boarding ("Pet stays"): places, the owner's stays, and verified-stay
 * reviews. Served by clinic-service under /api/boarding.
 */

export const BOARDING_FEATURES = [
  "ac_rooms", "separate_cat_area", "vet_on_call", "staff_24h", "daily_updates",
  "outdoor_play", "grooming", "pickup_dropoff", "cctv", "special_diets", "medication_given",
] as const;
export type BoardingFeature = (typeof BOARDING_FEATURES)[number];

export const BOARDING_VACCINES = ["rabies", "dhpp", "kennel_cough", "fvrcp"] as const;
export type BoardingVaccine = (typeof BOARDING_VACCINES)[number];

export type RatingSummary = {
  count: number;
  overall: number | null;
  care: number | null;
  cleanliness: number | null;
  communication: number | null;
  value: number | null;
  wouldReturnPct: number | null;
  distribution: number[];
};

export type BoardingPlace = {
  id: string;
  name: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  whatsapp?: string;
  email?: string;
  species: Array<"dog" | "cat">;
  priceMin?: number;
  priceMax?: number;
  /** How many pets it takes at once, when given. */
  capacity?: number;
  /** The person who runs the place, when given. */
  ownerName?: string;
  features: BoardingFeature[];
  vaccinesRequired: BoardingVaccine[];
  /** Small cover image for lists; `photos` (the gallery) comes only with getPlace. */
  thumbnail?: string;
  photos?: string[];
  photoCount: number;
  /** Drop-off / pick-up days and hours; absent when not given. */
  openingHours?: OpeningHours | null;
  clinicId?: string;
  clinicName?: string;
  isVetClinic: boolean;
  status: "pending" | "approved" | "rejected";
  reviewNote?: string;
  createdByRole?: string;
  /** Admin/vet listing only: pets an owner has logged as staying there today. */
  stayingNow?: number;
  rating: RatingSummary;
  distanceKm?: number;
  external: false;
  createdAt: string;
  updatedAt: string;
};

export type ExternalBoardingPlace = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone?: string;
  website?: string;
  distanceKm: number;
  external: true;
};

export type ReviewRatings = { care: number; cleanliness: number; communication: number; value: number };

export type BoardingReview = {
  id: string;
  placeId: string;
  stayId: string;
  authorName: string;
  petName: string;
  petSpecies: string;
  nights: number;
  stayedAt: string;
  overall: number;
  ratings: ReviewRatings;
  wouldReturn: boolean;
  text: string;
  photos: string[];
  status: "published" | "hidden";
  mine: boolean;
  reportedByMe: boolean;
  reports?: Array<{ reason: string; at: string }>;
  placeName?: string;
  edited: boolean;
  createdAt: string;
};

export type BoardingPlaceDetail = BoardingPlace & { reviews: BoardingReview[] };

export type CareNotes = {
  feeding?: string;
  medication?: string;
  allergies?: string;
  behaviour?: string;
  emergencyContact?: string;
};

export type PetStay = {
  id: string;
  placeId: string;
  placeName: string;
  petId: string;
  petName: string;
  petSpecies: "dog" | "cat";
  checkIn: string;
  checkOut: string;
  nights: number;
  phase: "upcoming" | "current" | "completed";
  careNotes: CareNotes;
  checklist: string[];
  reviewId?: string;
  canReview: boolean;
  createdAt: string;
  /** The listing as owners see it (absent for a removed place). */
  place?: { address: string; thumbnail?: string; features: string[]; priceMin?: number; priceMax?: number; rating: number | null; reviewCount: number };
};

export type PlaceWritePayload = {
  name: string;
  description?: string;
  address: string;
  latitude?: number;
  longitude?: number;
  phone: string;
  whatsapp?: string;
  email?: string;
  species: Array<"dog" | "cat">;
  priceMin?: number | "";
  priceMax?: number | "";
  /** "" or null clears it. */
  capacity?: number | "" | null;
  ownerName?: string;
  features: BoardingFeature[];
  vaccinesRequired: BoardingVaccine[];
  photos: string[];
  /** Small copy of the cover for lists ("" clears it). */
  thumbnail?: string;
  /** null clears them. */
  openingHours?: OpeningHours | null;
  clinicId?: string;
};

export type ReviewWritePayload = {
  overall: number;
  ratings: ReviewRatings;
  wouldReturn: boolean;
  text: string;
  photos: string[];
  authorName?: string;
};

export type ManagedClinic = { id: string; name: string; address: string; phone: string; email?: string; latitude: number; longitude: number };

/** Error with the service's stable code, so screens can explain it in the reader's language. */
export class BoardingError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/boarding${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.success === false) {
    throw new BoardingError(body?.message || "Request failed", body?.code);
  }
  return body.data as T;
}

const json = (method: string, data: unknown): RequestInit => ({ method, body: JSON.stringify(data) });

// ── Discovery ──
export function searchPlaces(params: { lat?: number; lng?: number; maxKm?: number; species?: "dog" | "cat" | ""; q?: string }) {
  const query = new URLSearchParams();
  if (params.lat !== undefined && params.lng !== undefined) {
    query.set("lat", String(params.lat));
    query.set("lng", String(params.lng));
  }
  if (params.maxKm) query.set("maxKm", String(params.maxKm));
  if (params.species) query.set("species", params.species);
  if (params.q) query.set("q", params.q);
  return request<{ places: BoardingPlace[] }>(`/places?${query}`);
}

/**
 * OpenStreetMap boarding listings near a position. A separate, slower request
 * (several seconds), so the platform's own places can show without waiting.
 */
export function searchExternal(params: { lat: number; lng: number; maxKm?: number }) {
  const query = new URLSearchParams({ lat: String(params.lat), lng: String(params.lng), maxKm: String(params.maxKm ?? 50) });
  return request<ExternalBoardingPlace[]>(`/external?${query}`);
}

export type LocatedAddress = {
  matches: Array<{ label: string; latitude: number; longitude: number }>;
  matchedText: string;
  /** Only part of the address was found (e.g. just the town): the pin needs dragging. */
  approximate: boolean;
};

/** Where to drop the listing's map pin; null when even the town isn't found. */
export const locateAddress = (address: string) =>
  request<LocatedAddress | null>(`/locate?q=${encodeURIComponent(address)}`);

export const getPlace = (id: string) => request<BoardingPlaceDetail>(`/places/${encodeURIComponent(id)}`);
export const geocodeTown = (q: string) =>
  request<Array<{ label: string; latitude: number; longitude: number }>>(`/geocode?q=${encodeURIComponent(q)}`);

// ── Stays ──
export const listMyStays = () => request<PetStay[]>("/stays");
export const createStay = (data: {
  placeId: string; petId: string; petName: string; petSpecies: "dog" | "cat";
  checkIn: string; checkOut: string; careNotes?: CareNotes;
}) => request<PetStay>("/stays", json("POST", data));
export const updateStay = (id: string, data: Partial<Pick<PetStay, "checkIn" | "checkOut" | "careNotes" | "checklist">>) =>
  request<PetStay>(`/stays/${encodeURIComponent(id)}`, json("PATCH", data));
export const deleteStay = (id: string) => request<unknown>(`/stays/${encodeURIComponent(id)}`, { method: "DELETE" });

// ── Reviews ──
export const createReview = (stayId: string, data: ReviewWritePayload) =>
  request<BoardingReview>(`/stays/${encodeURIComponent(stayId)}/review`, json("POST", data));
export const updateReview = (id: string, data: ReviewWritePayload) =>
  request<BoardingReview>(`/reviews/${encodeURIComponent(id)}`, json("PATCH", data));
export const deleteReview = (id: string) => request<unknown>(`/reviews/${encodeURIComponent(id)}`, { method: "DELETE" });
export const reportReview = (id: string, reason: string) =>
  request<unknown>(`/reviews/${encodeURIComponent(id)}/report`, json("POST", { reason }));

// ── Management (admin; vets for their own clinic) ──
export const listManagedPlaces = (status?: string) =>
  request<BoardingPlace[]>(`/manage/places${status ? `?status=${encodeURIComponent(status)}` : ""}`);
export const listMyClinics = () => request<ManagedClinic[]>("/manage/my-clinics");
export const createPlace = (data: PlaceWritePayload) => request<BoardingPlace>("/places", json("POST", data));
export const updatePlace = (id: string, data: Partial<PlaceWritePayload>) =>
  request<BoardingPlace>(`/places/${encodeURIComponent(id)}`, json("PATCH", data));
export const decidePlace = (id: string, status: "approved" | "rejected", note?: string) =>
  request<unknown>(`/places/${encodeURIComponent(id)}/status`, json("PATCH", { status, note }));
export const deletePlace = (id: string) => request<unknown>(`/places/${encodeURIComponent(id)}`, { method: "DELETE" });
export const listReportedReviews = () => request<BoardingReview[]>("/manage/reports");
export const moderateReview = (id: string, action: "hide" | "restore" | "dismiss") =>
  request<unknown>(`/reviews/${encodeURIComponent(id)}/moderation`, json("PATCH", { action }));

// ── Helpers ──

/** "LKR 2,500 – 4,000 / night"; null when no price was given. */
export function formatPrice(place: Pick<BoardingPlace, "priceMin" | "priceMax">, perNight: string): string | null {
  const fmt = (n: number) => n.toLocaleString("en-LK");
  const { priceMin: min, priceMax: max } = place;
  if (min === undefined && max === undefined) return null;
  if (min !== undefined && max !== undefined && min !== max) return `LKR ${fmt(min)} – ${fmt(max)} ${perNight}`;
  return `LKR ${fmt((min ?? max)!)} ${perNight}`;
}

/** Digits only, Sri Lankan local numbers turned international, for wa.me links. */
export function whatsappLink(number: string, text?: string): string {
  let digits = number.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `94${digits.slice(1)}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function directionsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Today in Sri Lanka as YYYY-MM-DD (stays are whole local days). */
export function todayLocal(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysUntil(day: string): number {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${todayLocal()}T00:00:00Z`)) / 86_400_000);
}
