import { Schema, model, type Document } from "mongoose";
import bcrypt from "bcryptjs";

export interface UserDocument extends Document {
  email: string;
  passwordHash: string;
  displayName: string;
  phoneNumber?: string;
  address?: string;
  photoURL?: string;
  dateOfBirth?: string;
  specialization?: string;
  bio?: string;
  /** Set on each successful sign-in (profile "Last login"). */
  lastLoginAt?: Date;
  preferredLanguage: "en" | "si" | "ta";
  mustChangePassword: boolean;
  role: "owner" | "vet" | "admin";
  // Admin-provisioned veterinarian details. These lived only in the admin's
  // browser (localStorage "managed veterinarians"), so the roster vanished on
  // another machine even though the accounts existed here.
  doctorRegistrationNumber?: string;
  age?: string;
  gender?: string;
  // pending/rejected apply to self-registered veterinarians only: the account
  // exists but cannot sign in until an administrator approves it.
  status: "pending" | "active" | "inactive" | "rejected";
  /** The administrator's optional reason for rejecting a vet's sign-up, shown when they try to sign in. */
  rejectionReason?: string;
  /** Set when sign-up matched the VCSL public register (no admin needed). */
  vcslVerified?: boolean;
  vcslVerifiedAt?: Date;
  /** Name as it appears on the VCSL register, for the admin to compare. */
  vcslRegisteredName?: string;
  /** Optional photo of the VCSL registration certificate, for admin spot checks. */
  vcslCertificate?: string;
  /** Google account id ("sub") once the person has used "Continue with Google"; a different Google account for the same email is refused. */
  googleSub?: string;
  /** How the account was created: the sign-up form, or "Continue with Google" (random unusable password until reset). */
  authProvider?: "password" | "google";
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

const userSchema = new Schema<UserDocument>(
  {
    email:        { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    displayName:  { type: String, required: true, trim: true },
    phoneNumber:  { type: String, trim: true },
    address:      { type: String, trim: true },
    photoURL:     { type: String, trim: true },
    dateOfBirth:  { type: String, trim: true },
    specialization: { type: String, trim: true },
    bio:          { type: String, trim: true },
    lastLoginAt:  { type: Date },
    preferredLanguage: { type: String, enum: ["en", "si", "ta"], default: "en" },
    mustChangePassword: { type: Boolean, default: false },
    role:         { type: String, enum: ["owner", "vet", "admin"], default: "owner", index: true },
    doctorRegistrationNumber: { type: String, trim: true },
    age:          { type: String, trim: true },
    gender:       { type: String, trim: true },
    status:       { type: String, enum: ["pending", "active", "inactive", "rejected"], default: "active" },
    rejectionReason: { type: String, maxlength: 300 },
    vcslVerified: { type: Boolean, default: false },
    vcslVerifiedAt: { type: Date },
    vcslRegisteredName: { type: String },
    vcslCertificate: { type: String },
    googleSub:    { type: String, index: true, sparse: true },
    authProvider: { type: String, enum: ["password", "google"], default: "password" },
  },
  { timestamps: true },
);

userSchema.methods.comparePassword = async function (candidate: string) {
  return bcrypt.compare(candidate, this.passwordHash);
};

export const UserModel = model<UserDocument>("User", userSchema);
