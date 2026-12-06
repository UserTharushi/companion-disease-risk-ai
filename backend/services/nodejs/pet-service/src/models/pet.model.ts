import { Schema, model, Document } from "mongoose";
import type { Pet } from "@companion-ai/shared-types";

export interface PetDocument extends Omit<Pet, "id">, Document {
  /** When ageYears was entered; the shown age counts on from here. */
  ageSetAt?: Date;
}

const PetSchema = new Schema<PetDocument>(
  {
    ownerId:  { type: String, required: true, index: true },
    name:     { type: String, required: true },
    species:  { type: String, enum: ["dog", "cat"], required: true },
    breed:    { type: String, required: true },
    ageYears: { type: Number, required: true },
    // When ageYears was entered. The age shown is ageYears plus the time since,
    // so a pet added as "4 years" is 5 a year later (see currentAge in the routes).
    ageSetAt: { type: Date },
    // Optional date of birth (YYYY-MM-DD). When set, the age is counted from it.
    dateOfBirth: { type: String },
    weightKg: { type: Number, required: true },
    sex:      { type: String, enum: ["male", "female"], required: true },
    neutered: { type: Boolean, default: false },
    photoURL: { type: String },
    vaccinationName: { type: String },
    vaccinationDate: { type: String },
    vaccinationFrequency: { type: String },
    nextVaccinationDate: { type: String },
    // Owner's short note about the pet (temperament, likes, care tips), shown
    // on the profile and in the boarding health summary's context.
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" } }
);

export const PetModel = model<PetDocument>("Pet", PetSchema);
