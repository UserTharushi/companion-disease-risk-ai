import { Schema, model, type Document } from "mongoose";

/**
 * A review of a clinic visit.
 *
 * Written against an appointment, never against a clinic directly: only the
 * owner who booked it can write one, only after the visit time has passed and
 * the appointment was not cancelled, and only once (unique appointmentId). So
 * every rating comes from a real visit. No seeding: reviews are real or absent.
 */
export interface ClinicReviewRatings {
  care: number;
  communication: number;
  waiting: number;
}

export interface ClinicReviewReport {
  by: string;
  reason: string;
  at: Date;
}

export interface ClinicReviewDocument extends Document {
  clinicId: string;
  appointmentId: string;
  ownerId: string;
  authorName: string;
  petName: string;
  surgeonName: string;
  /** When the visit was (the slot's datetime). */
  visitedAt: string;
  overall: number;
  ratings: ClinicReviewRatings;
  wouldRecommend: boolean;
  text: string;
  status: "published" | "hidden";
  reports: ClinicReviewReport[];
  createdAt: Date;
  updatedAt: Date;
}

const rating = { type: Number, required: true, min: 1, max: 5 };

const ClinicReviewSchema = new Schema<ClinicReviewDocument>(
  {
    clinicId: { type: String, required: true, index: true },
    // unique: "one review per visit" is enforced by the database, so two quick
    // submits cannot both land.
    appointmentId: { type: String, required: true, unique: true },
    ownerId: { type: String, required: true, index: true },
    authorName: { type: String, required: true, maxlength: 40 },
    petName: { type: String, default: "" },
    surgeonName: { type: String, default: "" },
    visitedAt: { type: String, default: "" },
    overall: rating,
    ratings: { care: rating, communication: rating, waiting: rating },
    wouldRecommend: { type: Boolean, required: true },
    text: { type: String, default: "", maxlength: 2000 },
    status: { type: String, enum: ["published", "hidden"], default: "published", index: true },
    reports: {
      type: [{ by: String, reason: { type: String, maxlength: 300 }, at: { type: Date, default: Date.now } }],
      default: [],
    },
  },
  { timestamps: true },
);

export const ClinicReviewModel = model<ClinicReviewDocument>("ClinicReview", ClinicReviewSchema);
