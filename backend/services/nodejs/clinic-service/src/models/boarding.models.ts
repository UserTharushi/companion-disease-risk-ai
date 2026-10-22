import { Schema, model, type Document } from "mongoose";
import { OpeningHoursSchema, type OpeningHours } from "../services/hours";

/**
 * Pet boarding ("Pet stays").
 *
 * Three collections:
 *
 *   BoardingPlace  — a place that looks after pets while the owner is away.
 *                    Added by an admin (approved immediately) or by a vet for
 *                    their own clinic (pending until an admin approves). Only
 *                    approved places are shown to owners, so the "Approved by
 *                    SathSuwā" badge always means an admin checked the listing
 *                    as it currently reads — a vet's edit sends it back to review.
 *   PetStay        — an owner's record of leaving a pet at a place for given
 *                    dates, with care notes for the carer and a trip checklist.
 *   BoardingReview — written against a stay, never against a place directly,
 *                    and only once that stay has ended. One per stay. This is
 *                    what makes every review a verified stay: there is no way to
 *                    review somewhere you did not (claim to have) left your pet.
 *
 * There is no seeding. Reviews are real or absent — never invented.
 */

/** Amenities an owner can filter on. Labels live in the front end (trilingual). */
export const BOARDING_FEATURES = [
  "ac_rooms",
  "separate_cat_area",
  "vet_on_call",
  "staff_24h",
  "daily_updates",
  "outdoor_play",
  "grooming",
  "pickup_dropoff",
  "cctv",
  "special_diets",
  "medication_given",
] as const;

/** Vaccinations a place can require before accepting a pet. */
export const BOARDING_VACCINES = ["rabies", "dhpp", "kennel_cough", "fvrcp"] as const;

export const BOARDING_SPECIES = ["dog", "cat"] as const;

export type BoardingStatus = "pending" | "approved" | "rejected";

export interface BoardingPlaceDocument extends Document {
  name: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  whatsapp?: string;
  email?: string;
  species: string[];
  priceMin?: number;
  priceMax?: number;
  /** How many pets it takes at once; absent = not given. */
  capacity?: number;
  /** The person who runs the place ("Owned by …"); absent = not given. */
  ownerName?: string;
  features: string[];
  vaccinesRequired: string[];
  photos: string[];
  /** Small copy of the cover for result lists (made in the browser on save). */
  thumbnail?: string;
  /** Opening days and hours (drop-off / pick-up times); absent/null = not given. */
  openingHours?: OpeningHours | null;
  /** Set when the place is a registered vet clinic ("Vet clinic" badge). */
  clinicId?: string;
  status: BoardingStatus;
  reviewNote?: string;
  createdBy: string;
  createdByRole: string;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const BoardingPlaceSchema = new Schema<BoardingPlaceDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 1500 },
    address: { type: String, required: true, maxlength: 300 },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    phone: { type: String, required: true, maxlength: 40 },
    whatsapp: { type: String, maxlength: 40 },
    email: { type: String, maxlength: 120 },
    species: { type: [String], enum: BOARDING_SPECIES, default: ["dog", "cat"] },
    priceMin: { type: Number, min: 0 },
    priceMax: { type: Number, min: 0 },
    capacity: { type: Number, min: 1, max: 500 },
    ownerName: { type: String, maxlength: 80 },
    features: { type: [String], enum: BOARDING_FEATURES, default: [] },
    vaccinesRequired: { type: [String], enum: BOARDING_VACCINES, default: [] },
    photos: { type: [String], default: [] },
    thumbnail: { type: String },
    openingHours: { type: OpeningHoursSchema, default: undefined },
    clinicId: { type: String, index: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    reviewNote: { type: String, maxlength: 500 },
    createdBy: { type: String, required: true, index: true },
    createdByRole: { type: String, required: true },
    approvedAt: { type: Date },
  },
  { timestamps: true }
);

export interface StayCareNotes {
  feeding?: string;
  medication?: string;
  allergies?: string;
  behaviour?: string;
  emergencyContact?: string;
}

export interface PetStayDocument extends Document {
  ownerId: string;
  placeId: string;
  /** Snapshot, so the stay still reads correctly if the listing is removed. */
  placeName: string;
  petId: string;
  petName: string;
  petSpecies: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  careNotes: StayCareNotes;
  /** Keys of the trip-checklist items the owner has ticked. */
  checklist: string[];
  createdAt: Date;
  updatedAt: Date;
}

const PetStaySchema = new Schema<PetStayDocument>(
  {
    ownerId: { type: String, required: true, index: true },
    placeId: { type: String, required: true, index: true },
    placeName: { type: String, required: true },
    petId: { type: String, required: true },
    petName: { type: String, required: true },
    petSpecies: { type: String, default: "dog" },
    checkIn: { type: String, required: true },
    checkOut: { type: String, required: true },
    careNotes: {
      feeding: { type: String, maxlength: 500 },
      medication: { type: String, maxlength: 500 },
      allergies: { type: String, maxlength: 300 },
      behaviour: { type: String, maxlength: 500 },
      emergencyContact: { type: String, maxlength: 120 },
    },
    checklist: { type: [String], default: [] },
  },
  { timestamps: true }
);

export interface ReviewRatings {
  care: number;
  cleanliness: number;
  communication: number;
  value: number;
}

export interface ReviewReport {
  by: string;
  reason: string;
  at: Date;
}

export interface BoardingReviewDocument extends Document {
  placeId: string;
  stayId: string;
  ownerId: string;
  authorName: string;
  petName: string;
  petSpecies: string;
  nights: number;
  stayedAt: string; // check-in date of the stay
  overall: number;
  ratings: ReviewRatings;
  wouldReturn: boolean;
  text: string;
  photos: string[];
  status: "published" | "hidden";
  reports: ReviewReport[];
  createdAt: Date;
  updatedAt: Date;
}

const rating = { type: Number, required: true, min: 1, max: 5 };

const BoardingReviewSchema = new Schema<BoardingReviewDocument>(
  {
    placeId: { type: String, required: true, index: true },
    // unique: the "one review per stay" rule is enforced by the database, not
    // only by the route, so two quick submits cannot both land.
    stayId: { type: String, required: true, unique: true },
    ownerId: { type: String, required: true, index: true },
    authorName: { type: String, required: true, maxlength: 40 },
    petName: { type: String, default: "" },
    petSpecies: { type: String, default: "dog" },
    nights: { type: Number, default: 1 },
    stayedAt: { type: String, required: true },
    overall: rating,
    ratings: { care: rating, cleanliness: rating, communication: rating, value: rating },
    wouldReturn: { type: Boolean, required: true },
    text: { type: String, required: true, minlength: 20, maxlength: 2000 },
    photos: { type: [String], default: [] },
    status: { type: String, enum: ["published", "hidden"], default: "published", index: true },
    reports: {
      type: [{ by: String, reason: { type: String, maxlength: 300 }, at: { type: Date, default: Date.now } }],
      default: [],
    },
  },
  { timestamps: true }
);

export const BoardingPlaceModel = model<BoardingPlaceDocument>("BoardingPlace", BoardingPlaceSchema);
export const PetStayModel = model<PetStayDocument>("PetStay", PetStaySchema);
export const BoardingReviewModel = model<BoardingReviewDocument>("BoardingReview", BoardingReviewSchema);
