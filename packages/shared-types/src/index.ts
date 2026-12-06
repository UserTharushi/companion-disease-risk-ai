// ─────────────────────────────────────────────
// Companion Disease Risk AI — Shared Types
// ─────────────────────────────────────────────

// ── User & Auth ───────────────────────────────
export interface User {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phoneNumber?: string;
  address?: string;
  dateOfBirth?: string;
  preferredLanguage?: "en" | "si" | "ta";
  specialization?: string;
  bio?: string;
  /** When the user last signed in. */
  lastLoginAt?: string;
  createdAt: string;
  role: "owner" | "admin" | "vet";
}

// ── Pet ───────────────────────────────────────
export type PetSpecies = "dog" | "cat";
export type PetSex = "male" | "female";

export interface Pet {
  id: string;
  ownerId: string;
  name: string;
  species: PetSpecies;
  breed: string;
  ageYears: number;
  /** Date of birth (YYYY-MM-DD) when the owner gave one; the age is then counted from it. */
  dateOfBirth?: string;
  weightKg: number;
  sex: PetSex;
  neutered: boolean;
  photoURL?: string;
  vaccinationName?: string;
  vaccinationDate?: string;
  vaccinationFrequency?: string;
  nextVaccinationDate?: string;
  /** Owner's short note about the pet (temperament, likes, care tips). */
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// ── Symptom Input ─────────────────────────────
export type AppetiteLevel      = "normal" | "reduced" | "increased" | "none";
export type WaterIntakeLevel   = "normal" | "increased" | "decreased";
export type ActivityLevel      = "normal" | "lethargic" | "hyperactive";
export type UrineFrequency     = "normal" | "increased" | "decreased" | "absent";
export type VomitingFrequency  = "none" | "once" | "multiple" | "persistent";

export interface SymptomInput {
  petId: string;
  appetiteLevel: AppetiteLevel;
  waterIntake: WaterIntakeLevel;
  activityLevel: ActivityLevel;
  urineFrequency: UrineFrequency;
  vomitingFrequency: VomitingFrequency;
  diarrhoea: boolean;
  coughing: boolean;
  sneezing: boolean;
  skinIssues: boolean;
  eyeDischarge: boolean;
  weightLoss: boolean;
  swollenAbdomen: boolean;
  additionalNotes?: string;
  symptomDurationDays: number;
  submittedAt: string;
}

// ── Risk Prediction ───────────────────────────
export type RiskLevel = "low" | "medium" | "high";

export interface RiskPrediction {
  id: string;
  petId: string;
  symptomInputId: string;
  riskLevel: RiskLevel;
  confidenceScore: number;          // 0–1
  predictedDiseases: DiseaseRisk[];
  urgencyAction: string;
  explanation: string;              // Plain-language explainability
  topFeatures: FeatureImportance[];
  agentRecommendations: AgentRecommendation[];
  createdAt: string;
}

export interface DiseaseRisk {
  disease: string;
  probability: number;
}

export interface FeatureImportance {
  feature: string;
  weight: number;
}

export interface AgentRecommendation {
  type: "vet_visit" | "vaccination" | "home_monitoring" | "emergency";
  message: string;
  urgencyHours?: number;
}

// ── Vaccination ───────────────────────────────
export interface VaccinationRecord {
  id: string;
  petId: string;
  vaccineName: string;
  administeredAt: string;
  nextDueAt: string;
  administeredBy?: string;
  batchNumber?: string;
  notes?: string;
}

// ── Clinic & Booking ──────────────────────────
/** One day of the week; `day` 0 = Monday … 6 = Sunday. Times are "HH:MM". */
export interface OpeningDay {
  day: number;
  closed: boolean;
  open: string;
  close: string;
}

/** Weekly opening hours of a clinic or boarding place. */
export interface OpeningHours {
  alwaysOpen: boolean;
  days: OpeningDay[];
}

export interface VetClinic {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  email?: string;
  specializations: string[];
  isOpen: boolean;
  /** Small cover image, sent in clinic lists. */
  thumbnail?: string;
  /** Full photo gallery, sent only when a single clinic is fetched. */
  photos?: string[];
  /** Weekly opening hours; absent when the clinic hasn't given them. */
  openingHours?: OpeningHours | null;
  /** Average of published visit reviews; absent until the first review. */
  ratingAvg?: number;
  ratingCount?: number;
  surgeons: Surgeon[];
}

export interface Surgeon {
  id: string;
  clinicId: string;
  name: string;
  specialization: string;
  qualifications: string[];
  photoURL?: string;
  /**
   * Optional link to the veterinarian's `users` account (role=vet). A surgeon
   * is the clinic-facing listing patients book with; the account is who logs
   * in and records diagnoses. Linking them makes the two the same person
   * instead of two unrelated records that happen to share a name.
   */
  userId?: string;
  /** Availability rules the slots are generated from; null = clinic hours, 30-minute appointments. */
  schedule?: DoctorSchedule | null;
  availableSlots: TimeSlot[];
}

/** A doctor's availability rules (clinic-service services/schedule.ts). */
export interface DoctorSchedule {
  /** Own weekly hours; absent or null = the clinic's opening hours. */
  hours?: OpeningHours | null;
  /** Appointment length in minutes: 15, 20, 30, 45 or 60. */
  slotMinutes: number;
  /** Daily breaks, "HH:MM". */
  breaks: Array<{ start: string; end: string }>;
  /** A date with no appointments, or different hours that day. */
  exceptions: Array<{ date: string; kind: "off" | "hours" | "away"; open?: string; close?: string; start?: string; end?: string; note?: string }>;
}

export interface TimeSlot {
  id: string;
  surgeonId: string;
  datetime: string;
  durationMins: number;
  isBooked: boolean;
}

export interface Appointment {
  id: string;
  ownerId: string;
  petId: string;
  clinicId: string;
  surgeonId: string;
  slotId: string;
  status: "pending" | "confirmed" | "cancelled" | "completed";
  notes?: string;
  /** Vet's optional message when declining or cancelling. */
  cancelReason?: string;
  /** The booked slot's date and time (ISO), when known. */
  datetime?: string | null;
  /** Owners only: the visit happened and has no review yet. */
  canReview?: boolean;
  /** Owners only: the review written for this visit. */
  reviewId?: string;
  createdAt: string;
}

// ── Surgeon inquiry (owner ↔ vet messaging) ────
export interface SurgeonInquiry {
  id: string;
  ownerId: string;
  clinicId: string;
  clinicName: string;
  surgeonId: string;
  surgeonName: string;
  petId: string;
  petName: string;
  /** Attached for vet/admin callers only. */
  ownerName?: string;
  /** The original question, mirrored from messages[0]. */
  message: string;
  messages: InquiryThreadMessage[];
  /**
   * Derived from the last speaker. "closed" means the message cap was reached
   * and the owner should book an appointment to continue.
   */
  status: "awaiting_vet" | "answered" | "closed";
  remainingMessages: number;
  maxMessages: number;
  createdAt: string;
  updatedAt?: string;
}

export interface InquiryThreadMessage {
  senderRole: "owner" | "vet";
  body: string;
  createdAt: string;
}

// ── API Responses ─────────────────────────────
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  errors?: string[];
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

// ── Notifications ─────────────────────────────
export type NotificationType =
  | "risk_alert"
  | "vaccination_due"
  | "appointment_reminder"
  | "appointment_confirmation"
  | "follow_up";

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, string>;
  read: boolean;
  createdAt: string;
}
