import type { Appointment, DoctorSchedule, OpeningHours, Surgeon, SurgeonInquiry, VetClinic } from "@companion-ai/shared-types";
import { getAccessToken } from "./session";
import { API_BASE_URL } from "./api-base";


async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
    ...init,
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Request failed");
  }

  return data.data as T;
}

export async function listClinics(query = ""): Promise<VetClinic[]> {
  const suffix = query ? `?query=${encodeURIComponent(query)}` : "";
  return request<VetClinic[]>(`/api/clinics${suffix}`);
}

export type NearbyClinic = VetClinic & { distanceKm?: number; external?: boolean };

export async function listNearbyClinics(lat: number, lng: number, maxKm = 100): Promise<NearbyClinic[]> {
  return request<NearbyClinic[]>(`/api/clinics/nearby?lat=${lat}&lng=${lng}&maxKm=${maxKm}`);
}

export async function getClinic(clinicId: string): Promise<VetClinic> {
  return request<VetClinic>(`/api/clinics/${clinicId}`);
}

export async function listAppointments(ownerId: string): Promise<Appointment[]> {
  return request<Appointment[]>(`/api/appointments?ownerId=${encodeURIComponent(ownerId)}`);
}

// Admin: all appointments (identity headers scope owners server-side)
export async function listAllAppointments(): Promise<Appointment[]> {
  return request<Appointment[]>(`/api/appointments`);
}

// ── Admin clinic management (vet/admin role required by the service) ──

export type ClinicWritePayload = {
  name: string;
  address: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  email?: string;
  specializations?: string[];
  isOpen?: boolean;
  /** Gallery, first photo is the cover; `thumbnail` is a small copy of it for lists. */
  photos?: string[];
  thumbnail?: string;
  /** null clears them. */
  openingHours?: OpeningHours | null;
};

export type GeocodeMatch = { label: string; latitude: number; longitude: number };

/**
 * Look up coordinates for a typed address.
 *
 * Returns several candidates rather than one: place names are rarely unique,
 * and silently taking the first match is how a Colombo clinic ended up plotted
 * at the administrator's own location.
 */
export async function geocodeAddress(query: string): Promise<GeocodeMatch[]> {
  return request<GeocodeMatch[]>(`/api/clinics/geocode?q=${encodeURIComponent(query)}`);
}

export async function createClinic(payload: ClinicWritePayload): Promise<{ id: string }> {
  return request<{ id: string }>(`/api/clinics`, { method: "POST", body: JSON.stringify(payload) });
}

export async function updateClinic(clinicId: string, payload: Partial<ClinicWritePayload>): Promise<unknown> {
  return request<unknown>(`/api/clinics/${clinicId}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export async function deleteClinic(clinicId: string): Promise<void> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/clinics/${clinicId}`, {
    method: "DELETE",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.message || "Delete failed");
}

export async function addSurgeon(
  clinicId: string,
  payload: { name: string; specialization?: string; userId?: string },
): Promise<{ id: string }> {
  return request<{ id: string }>(`/api/clinics/${clinicId}/surgeons`, { method: "POST", body: JSON.stringify(payload) });
}

/**
 * Link (or unlink, with userId: null) a clinic surgeon to the veterinarian's
 * auth account, so the doctor patients book with is the same entity as the
 * user who logs in and records diagnoses.
 */
/**
 * Withdraw a booking entirely rather than leaving a cancelled row behind.
 * Releases the slot and revokes the appointment-based access grant when the pet
 * has no other live appointment with that veterinarian.
 */
export async function cancelAppointment(appointmentId: string): Promise<void> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/appointments/${encodeURIComponent(appointmentId)}`, {
    method: "DELETE",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.message || "Could not cancel appointment");
}

/** Remove a past or cancelled visit from the owner's own list (the clinic's record stays). */
export async function removeAppointment(appointmentId: string): Promise<void> {
  await request<unknown>(`/api/appointments/${encodeURIComponent(appointmentId)}/remove`, { method: "POST" });
}

export async function updateSurgeon(
  surgeonId: string,
  payload: { name?: string; specialization?: string; userId?: string | null },
): Promise<unknown> {
  return request<unknown>(`/api/clinics/surgeons/${surgeonId}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export async function deleteSurgeon(surgeonId: string): Promise<void> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}/api/clinics/surgeons/${surgeonId}`, {
    method: "DELETE",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.message || "Delete failed");
}

export async function addTimeSlot(surgeonId: string, datetime: string, durationMins = 30): Promise<unknown> {
  return request<unknown>(`/api/clinics/surgeons/${surgeonId}/slots`, {
    method: "POST",
    body: JSON.stringify({ datetime, durationMins }),
  });
}

// ── Surgeon inquiries (owner ↔ vet messaging) ──

export async function listInquiries(params?: { status?: string }): Promise<SurgeonInquiry[]> {
  const suffix = params?.status ? `?status=${encodeURIComponent(params.status)}` : "";
  return request<SurgeonInquiry[]>(`/api/inquiries${suffix}`);
}

export type InquiryWritePayload = {
  clinicId: string;
  clinicName?: string;
  surgeonId?: string;
  surgeonName?: string;
  petId?: string;
  petName?: string;
  message: string;
};

export async function createInquiry(payload: InquiryWritePayload): Promise<SurgeonInquiry> {
  return request<SurgeonInquiry>(`/api/inquiries`, { method: "POST", body: JSON.stringify(payload) });
}

/**
 * Append a turn to an inquiry thread. Used by both sides — the service decides
 * whether the sender is the owner or the vet from the verified identity header,
 * so the caller cannot claim to be someone else.
 *
 * Throws when the thread has hit its message cap (the owner is told to book an
 * appointment instead).
 */
/**
 * Clear a thread. Scoped server-side: an owner may clear their own, a vet only
 * one addressed to their listing, an admin any.
 */
export async function deleteInquiry(inquiryId: string): Promise<void> {
  await request<unknown>(`/api/inquiries/${encodeURIComponent(inquiryId)}`, { method: "DELETE" });
}

export async function sendInquiryMessage(inquiryId: string, body: string): Promise<SurgeonInquiry> {
  return request<SurgeonInquiry>(`/api/inquiries/${inquiryId}/messages`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export async function createAppointment(payload: Omit<Appointment, "id" | "createdAt">): Promise<Appointment> {
  return request<Appointment>("/api/appointments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAppointment(appointmentId: string, payload: Partial<Omit<Appointment, "id" | "createdAt">>): Promise<Appointment> {
  return request<Appointment>(`/api/appointments/${appointmentId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
// ── Clinic reviews (one per visit, after it happened) ──────────────────────

export type ClinicReviewRatings = { care: number; communication: number; waiting: number };
export type ClinicReview = {
  id: string;
  clinicId: string;
  appointmentId: string;
  authorName: string;
  petName: string;
  surgeonName: string;
  visitedAt: string;
  overall: number;
  ratings: ClinicReviewRatings;
  wouldRecommend: boolean;
  text: string;
  createdAt: string;
  mine: boolean;
  /** Admin listing only. */
  status?: "published" | "hidden";
  reports?: Array<{ reason: string; at: string }>;
  clinicName?: string;
};
export type ClinicReviewSummary = {
  count: number;
  overall: number | null;
  care: number | null;
  communication: number | null;
  waiting: number | null;
  recommendPercent: number | null;
  breakdown: Array<{ stars: number; count: number }>;
};
export type ReviewableVisit = { appointmentId: string; visitedAt: string; petName: string; surgeonName: string };
export type ClinicReviewInput = { overall: number; ratings: ClinicReviewRatings; wouldRecommend: boolean; text: string };

export function listClinicReviews(clinicId: string) {
  return request<{ summary: ClinicReviewSummary; reviews: ClinicReview[]; reviewable: ReviewableVisit[] }>(`/api/clinics/${encodeURIComponent(clinicId)}/reviews`);
}
export function createClinicReview(appointmentId: string, input: ClinicReviewInput) {
  return request<ClinicReview>("/api/clinics/reviews", { method: "POST", body: JSON.stringify({ appointmentId, ...input }) });
}
export function updateClinicReview(id: string, input: ClinicReviewInput) {
  return request<ClinicReview>(`/api/clinics/reviews/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}
export async function deleteClinicReview(id: string): Promise<void> {
  await request<unknown>(`/api/clinics/reviews/${encodeURIComponent(id)}`, { method: "DELETE" });
}
export async function reportClinicReview(id: string, reason: string): Promise<void> {
  await request<unknown>(`/api/clinics/reviews/${encodeURIComponent(id)}/report`, { method: "POST", body: JSON.stringify({ reason }) });
}
export function listReportedClinicReviews() {
  return request<ClinicReview[]>("/api/clinics/reviews/manage/reports");
}
export function moderateClinicReview(id: string, action: "hide" | "restore" | "dismiss") {
  return request<{ id: string; status: string }>(`/api/clinics/reviews/${encodeURIComponent(id)}/moderation`, { method: "PATCH", body: JSON.stringify({ action }) });
}

/** Save a doctor's availability rules; the clinic's slots are regenerated straight away. */
export function updateSurgeonSchedule(surgeonId: string, schedule: DoctorSchedule) {
  return request<Surgeon>(`/api/clinics/surgeons/${encodeURIComponent(surgeonId)}/schedule`, { method: "PUT", body: JSON.stringify(schedule) });
}
