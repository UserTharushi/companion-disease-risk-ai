import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type { User } from "@companion-ai/shared-types";
import { UserModel } from "../models/user.model";
import { verifyAgainstRegister } from "./vcsl";
import { randomBytes } from "node:crypto";
import { verifyGoogleIdToken } from "./google";

type UiRole = "pet-owner" | "veterinarian" | "admin";
type SystemRole = "owner" | "vet" | "admin";

type RegisterBody = {
  email: string;
  password: string;
  displayName: string;
  phoneNumber?: string;
  role?: UiRole;
  mustChangePassword?: boolean;
  // Optional veterinarian profile fields supplied by admin provisioning.
  doctorRegistrationNumber?: string;
  age?: string;
  gender?: string;
  dateOfBirth?: string;
  specialization?: string;
  address?: string;
  photoURL?: string;
  /** Optional photo of the VCSL certificate (data URL), vet self sign-up only. */
  vcslCertificate?: string;
};

type LoginBody = {
  email: string;
  password: string;
};

type UpdateProfileBody = {
  displayName?: string;
  phoneNumber?: string;
  address?: string;
  photoURL?: string;
  dateOfBirth?: string;
  specialization?: string;
  bio?: string;
  preferredLanguage?: string;
};

type ResetPasswordBody = {
  token: string;
  password: string;
};

type NotificationPayload = {
  type: "password_reset" | "vet_registration_approved" | "vet_registration_rejected";
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  message: string;
  metadata?: {
    resetToken: string;
    resetUrl: string;
    expiresInMinutes: number;
  };
};

type Lang = "en" | "si" | "ta";

// Notification copy for the veterinarian sign-up approval flow, in each
// recipient's own language (EN/SI/TA, like every user-facing string).
const VET_APPROVAL_TEXT: Record<Lang, {
  requestTitle: string;
  requestBody: (name: string, regNo: string) => string;
  approvedTitle: string;
  approvedBody: string;
  autoTitle: string;
  autoBody: (name: string, regNo: string) => string;
}> = {
  en: {
    requestTitle: "New veterinarian awaiting approval",
    requestBody: (name, regNo) => `${name} (registration no. ${regNo}) signed up as a veterinarian. Review the request in Approvals.`,
    approvedTitle: "Your veterinarian account is approved",
    approvedBody: "An administrator approved your registration. Welcome to SathSuwā.",
    autoTitle: "Veterinarian verified automatically",
    autoBody: (name, regNo) => `${name} signed up with VCSL registration no. ${regNo}, which matched the Veterinary Council register. The account is active; you can review or deactivate it in Veterinarians.`,
  },
  si: {
    requestTitle: "අනුමැතිය බලාපොරොත්තුවෙන් සිටින නව පශු වෛද්‍යවරයෙක්",
    requestBody: (name, regNo) => `${name} (ලියාපදිංචි අංකය ${regNo}) පශු වෛද්‍යවරයෙකු ලෙස ලියාපදිංචි විය. අනුමැතීන් කොටසේ ඉල්ලීම සමාලෝචනය කරන්න.`,
    approvedTitle: "ඔබගේ පශු වෛද්‍ය ගිණුම අනුමත කර ඇත",
    approvedBody: "පරිපාලකයෙකු ඔබගේ ලියාපදිංචිය අනුමත කළේය. SathSuwā වෙත සාදරයෙන් පිළිගනිමු.",
    autoTitle: "පශු වෛද්‍යවරයා ස්වයංක්‍රීයව තහවුරු විය",
    autoBody: (name, regNo) => `${name} VCSL ලියාපදිංචි අංකය ${regNo} සමඟ ලියාපදිංචි විය, එය පශු වෛද්‍ය සභා ලේඛනයට ගැළපේ. ගිණුම සක්‍රියයි; පශු වෛද්‍යවරු කොටසේ එය සමාලෝචනය කිරීමට හෝ අක්‍රිය කිරීමට හැක.`,
  },
  ta: {
    requestTitle: "ஒப்புதலுக்காக காத்திருக்கும் புதிய கால்நடை மருத்துவர்",
    requestBody: (name, regNo) => `${name} (பதிவு எண் ${regNo}) கால்நடை மருத்துவராக பதிவு செய்துள்ளார். ஒப்புதல்கள் பகுதியில் கோரிக்கையை பரிசீலிக்கவும்.`,
    approvedTitle: "உங்கள் கால்நடை மருத்துவர் கணக்கு அங்கீகரிக்கப்பட்டது",
    approvedBody: "ஒரு நிர்வாகி உங்கள் பதிவை அங்கீகரித்தார். SathSuwā-க்கு வரவேற்கிறோம்.",
    autoTitle: "கால்நடை மருத்துவர் தானாகச் சரிபார்க்கப்பட்டார்",
    autoBody: (name, regNo) => `${name} VCSL பதிவு எண் ${regNo} உடன் பதிவு செய்தார், இது கால்நடை மருத்துவ சபைப் பதிவேட்டுடன் பொருந்தியது. கணக்கு செயலில் உள்ளது; கால்நடை மருத்துவர்கள் பகுதியில் பரிசீலிக்கலாம் அல்லது செயலிழக்கச் செய்யலாம்.`,
  },
};

function langOf(value: string | undefined): Lang {
  return value === "si" || value === "ta" ? value : "en";
}

function normalizeRole(role: string | undefined): SystemRole {
  if (role === "admin") return "admin";
  if (role === "veterinarian" || role === "vet") return "vet";
  return "owner";
}

function httpError(message: string, statusCode: number, code?: string, detail?: string): Error {
  const err = new Error(message);
  (err as Error & { statusCode?: number; code?: string }).statusCode = statusCode;
  if (code) (err as Error & { code?: string }).code = code;
  if (detail) (err as Error & { detail?: string }).detail = detail;
  return err;
}

const JWT_SECRET = process.env.JWT_SECRET || "change-me";
const JWT_EXPIRY = (process.env.JWT_EXPIRY as jwt.SignOptions["expiresIn"]) || "7d";
const SALT_ROUNDS = 10;
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004";
const ADMIN_SERVICE_URL = process.env.ADMIN_SERVICE_URL || "http://localhost:4006";
const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";

async function dispatchNotification(payload: NotificationPayload): Promise<void> {
  try {
    const response = await fetch(`${NOTIFICATION_SERVICE_URL.replace(/\/$/, "")}/api/notifications/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`notification-service responded with ${response.status}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[auth-service] notification dispatch failed: ${message}`);
  }
}

// Queue a self-registered veterinarian in admin-service's approval list.
// Returns the approval id. Throws if admin-service can't be reached: a pending
// account with no approval request could never be approved.
async function requestVetApproval(user: { _id: unknown; displayName: string; email: string; doctorRegistrationNumber?: string; specialization?: string }): Promise<string> {
  const notes = [
    `Email: ${user.email}`,
    `Registration no.: ${user.doctorRegistrationNumber || "-"}`,
    user.specialization ? `Specialization: ${user.specialization}` : "",
  ].filter(Boolean).join(" · ");
  const response = await fetch(`${ADMIN_SERVICE_URL.replace(/\/$/, "")}/api/approvals`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-service-key": SERVICE_KEY },
    body: JSON.stringify({ type: "veterinarian", name: user.displayName, notes, subjectUid: String(user._id) }),
  });
  if (!response.ok) {
    throw new Error(`admin-service responded with ${response.status}`);
  }
  const data = (await response.json()) as { data?: { id?: string } };
  return data.data?.id ?? "";
}

// In-app notification to every active administrator. Best-effort: the
// approval request itself is already queued, so a missed bell is not fatal.
async function notifyAdminsOfVetSignup(user: { _id: unknown; displayName: string; doctorRegistrationNumber?: string }, approvalId: string) {
  try {
    const admins = await UserModel.find({ role: "admin", status: { $nin: ["inactive", "pending", "rejected"] } })
      .select("_id preferredLanguage")
      .lean();
    await Promise.all(admins.map(async (admin) => {
      const text = VET_APPROVAL_TEXT[langOf(admin.preferredLanguage)];
      await fetch(`${NOTIFICATION_SERVICE_URL.replace(/\/$/, "")}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: String(admin._id),
          type: "vet_approval_request",
          title: text.requestTitle,
          body: text.requestBody(user.displayName, user.doctorRegistrationNumber || "-"),
          data: { approvalId, vetUid: String(user._id) },
          dedupeKey: `vet-signup:${String(user._id)}:${String(admin._id)}`,
        }),
      });
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[auth-service] admin notification failed: ${message}`);
  }
}

/** Tell admins (for information) that a vet was verified against VCSL and is active. */
async function notifyAdminsOfAutoVerifiedVet(user: { _id: unknown; displayName: string; doctorRegistrationNumber?: string }) {
  try {
    const admins = await UserModel.find({ role: "admin", status: { $nin: ["inactive", "pending", "rejected"] } })
      .select("_id preferredLanguage")
      .lean();
    await Promise.all(admins.map(async (admin) => {
      const text = VET_APPROVAL_TEXT[langOf(admin.preferredLanguage)];
      await fetch(`${NOTIFICATION_SERVICE_URL.replace(/\/$/, "")}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: String(admin._id),
          type: "vet_auto_verified",
          title: text.autoTitle,
          body: text.autoBody(user.displayName, user.doctorRegistrationNumber || "-"),
          data: { vetUid: String(user._id) },
          dedupeKey: `vet-auto:${String(user._id)}:${String(admin._id)}`,
        }),
      });
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[auth-service] admin notification failed: ${message}`);
  }
}

// The app's own rules (apps/mfe-auth lib/validation.ts), checked again here so
// a request sent around the form can't skip them.
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-zA-Z]{2,}$/;
function checkEmail(email: string) {
  if (!EMAIL_RE.test(email.trim())) throw httpError("Enter a valid email address", 400, "email_invalid");
}
function checkNewPassword(pw: string) {
  if (pw.length < 8 || !/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw)) {
    throw httpError("Use at least 8 characters with a capital letter, a small letter and a number", 400, "password_weak");
  }
}
/** "" stays empty; a local Sri Lankan 07… number becomes +94…; anything else must be +country digits. */
function cleanPhone(raw: string): string {
  const v = raw.replace(/[\s()-]/g, "");
  if (!v) return "";
  const intl = /^0\d{9}$/.test(v) ? `+94${v.slice(1)}` : v;
  if (!/^\+[1-9]\d{7,14}$/.test(intl) || (intl.startsWith("+94") && intl.length !== 12)) {
    throw httpError("Enter a valid phone number", 400, "phone_invalid");
  }
  return intl;
}

const CERT_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export async function register(body: RegisterBody, callerToken?: string) {
  if (!body.email || !body.password || !body.displayName) {
    throw httpError("email, password, and displayName are required", 400);
  }

  const role = normalizeRole(body.role);
  checkEmail(body.email);
  checkNewPassword(body.password);
  if (typeof body.phoneNumber === "string") body.phoneNumber = cleanPhone(body.phoneNumber) || undefined;

  // Two ways to create a veterinarian account:
  //  - an administrator provisions it (admin Bearer token): active at once,
  //    usually with mustChangePassword so the vet picks their own password;
  //  - the vet signs up themselves: the account is created "pending" and can't
  //    sign in until an administrator approves it, so professional
  //    verification still happens before any patient data is reachable.
  let callerRole = "";
  if (callerToken) {
    try {
      callerRole = (jwt.verify(callerToken, JWT_SECRET) as { role?: string }).role ?? "";
    } catch {
      callerRole = "";
    }
  }
  // Administrator accounts come from an existing administrator. Open admin
  // sign-up let anyone become an admin — and then approve their own vet
  // registration, defeating the approval step. The single exception is the
  // very first admin on a fresh install, who has nobody to be created by.
  if (role === "admin" && callerRole !== "admin" && (await UserModel.exists({ role: "admin" }))) {
    throw httpError("Administrator accounts are created by an existing administrator", 403, "admin_signup_forbidden");
  }

  const vetSelfSignup = role === "vet" && callerRole !== "admin";
  if (vetSelfSignup && !body.doctorRegistrationNumber?.trim()) {
    throw httpError("A veterinary registration number is required", 400, "vet_registration_number_required");
  }

  const existing = await UserModel.findOne({ email: body.email.trim().toLowerCase() });
  if (existing) {
    throw httpError("An account with this email already exists", 409, "email_in_use");
  }

  // One account per VCSL registration number: a number already in use (by an
  // active, pending or inactive account) cannot sign up again.
  const regNo = body.doctorRegistrationNumber?.replace(/\D/g, "") || "";
  if (role === "vet" && regNo) {
    const taken = await UserModel.exists({ role: "vet", doctorRegistrationNumber: { $in: [regNo, body.doctorRegistrationNumber?.trim()] }, status: { $ne: "rejected" } });
    if (taken) throw httpError("An account already uses this VCSL registration number", 409, "vcsl_number_in_use");
  }

  // Self sign-up: a number and name that match the VCSL public register
  // activate the account at once; anything else goes to an administrator.
  const registerMatch = vetSelfSignup ? await verifyAgainstRegister(regNo, body.displayName).catch(() => null) : null;
  const certificate = vetSelfSignup && typeof body.vcslCertificate === "string" && body.vcslCertificate.length <= 2_000_000 && CERT_RE.test(body.vcslCertificate)
    ? body.vcslCertificate
    : undefined;

  const passwordHash = await bcrypt.hash(body.password, SALT_ROUNDS);

  const user = await UserModel.create({
    email: body.email.trim().toLowerCase(),
    passwordHash,
    displayName: body.displayName,
    phoneNumber: body.phoneNumber,
    role,
    // A self-registered vet chose their own password; forcing a change only
    // makes sense for credentials an administrator handed out.
    mustChangePassword: vetSelfSignup ? false : Boolean(body.mustChangePassword),
    doctorRegistrationNumber: (role === "vet" ? regNo : body.doctorRegistrationNumber?.trim()) || undefined,
    age: body.age,
    gender: body.gender,
    dateOfBirth: body.dateOfBirth,
    specialization: body.specialization,
    address: body.address,
    photoURL: body.photoURL,
    status: vetSelfSignup && !registerMatch ? "pending" : "active",
    vcslVerified: Boolean(registerMatch),
    vcslVerifiedAt: registerMatch ? new Date() : undefined,
    vcslRegisteredName: registerMatch?.name,
    vcslCertificate: certificate,
  });

  if (vetSelfSignup && registerMatch) {
    await notifyAdminsOfAutoVerifiedVet(user);
    const token = jwt.sign({ uid: user._id, role }, JWT_SECRET, { expiresIn: JWT_EXPIRY });
    return {
      uid: user._id,
      email: user.email,
      displayName: user.displayName,
      role,
      token,
      status: "active" as const,
      vcslVerified: true,
    };
  }

  if (vetSelfSignup) {
    let approvalId: string;
    try {
      approvalId = await requestVetApproval(user);
    } catch (error) {
      // Roll back rather than leave an account nobody can ever approve.
      await UserModel.deleteOne({ _id: user._id });
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[auth-service] could not queue vet approval: ${message}`);
      throw httpError("Registration is temporarily unavailable. Please try again shortly.", 503);
    }
    await notifyAdminsOfVetSignup(user, approvalId);

    // No token: a pending account must not be able to act before approval.
    return {
      uid: user._id,
      email: user.email,
      displayName: user.displayName,
      role,
      status: "pending" as const,
    };
  }

  const token = jwt.sign({ uid: user._id, role }, JWT_SECRET, { expiresIn: JWT_EXPIRY });

  return {
    uid: user._id,
    email: user.email,
    displayName: user.displayName,
    role,
    token,
  };
}

/**
 * Apply an administrator's decision to a self-registered veterinarian.
 * Called by admin-service (service key) when an approval is decided, so the
 * account state and the approval record can't drift apart.
 */
export async function decideVetRegistration(uid: string, decision: "approved" | "rejected", reason?: string) {
  const user = await UserModel.findById(uid);
  if (!user || user.role !== "vet") {
    throw httpError("Veterinarian account not found", 404);
  }
  if (user.status !== "pending") {
    throw httpError(`This registration was already ${user.status === "rejected" ? "rejected" : "decided"}`, 409);
  }
  user.status = decision === "approved" ? "active" : "rejected";
  const note = decision === "rejected" && typeof reason === "string" ? reason.trim().slice(0, 300) : "";
  user.rejectionReason = note || undefined;
  await user.save();

  if (decision === "approved") {
    const text = VET_APPROVAL_TEXT[langOf(user.preferredLanguage)];
    // In-app welcome, waiting for them on first sign-in.
    try {
      await fetch(`${NOTIFICATION_SERVICE_URL.replace(/\/$/, "")}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: String(user._id),
          type: "vet_registration_approved",
          title: text.approvedTitle,
          body: text.approvedBody,
          dedupeKey: `vet-approved:${String(user._id)}`,
        }),
      });
    } catch (error) {
      console.warn(`[auth-service] vet approval notification failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // Email (simulated by notification-service), since a vet waiting on approval
  // can't sign in to see an in-app message.
  await dispatchNotification({
    type: decision === "approved" ? "vet_registration_approved" : "vet_registration_rejected",
    recipientEmail: user.email,
    recipientName: user.displayName,
    subject: decision === "approved"
      ? "Your SathSuwā veterinarian account is approved"
      : "Your SathSuwā veterinarian registration was not approved",
    message: decision === "approved"
      ? "An administrator approved your registration. You can now sign in with the email and password you chose."
      : note
        ? `An administrator could not approve your registration. Reason: ${note}`
        : "An administrator could not approve your registration. Please contact the platform administrator for details.",
  });

  return { uid: String(user._id), status: user.status };
}

export async function login(body: LoginBody) {
  if (!body.email || !body.password) {
    throw httpError("email and password are required", 400);
  }

  const user = await UserModel.findOne({ email: body.email.trim().toLowerCase() });
  if (!user) {
    throw httpError("Invalid email or password", 401, "invalid_credentials");
  }

  const isMatch = await user.comparePassword(body.password);
  if (!isMatch) {
    throw httpError("Invalid email or password", 401, "invalid_credentials");
  }

  // Deactivating an account only changed a field the login path never read, so
  // a vet an admin had removed could still sign in with their old password and
  // still held every access grant they had been given. Checked after the
  // password so the response does not reveal which emails exist.
  if (user.status === "inactive") {
    throw httpError("This account has been deactivated. Please contact an administrator.", 403, "account_inactive");
  }
  // A self-registered veterinarian can't sign in until an administrator has
  // approved the registration.
  if (user.status === "pending") {
    throw httpError("Your veterinarian registration is awaiting administrator approval.", 403, "account_pending");
  }
  if (user.status === "rejected") {
    throw httpError("Your veterinarian registration was not approved. Please contact an administrator.", 403, "account_rejected", user.rejectionReason || undefined);
  }

  const token = jwt.sign({ uid: user._id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRY });
  // Shown as "Last login" on the profile page; a failed save must not block sign-in.
  await UserModel.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } }).catch(() => undefined);

  return {
    uid: user._id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    mustChangePassword: Boolean(user.mustChangePassword),
    token,
  };
}

/**
 * "Continue with Google": sign in the account with that verified email, or create
 * a pet-owner account for a new email. Veterinarian and admin accounts are never
 * created this way (vets need the VCSL / approval sign-up; admins are provisioned),
 * but an existing one may use Google to sign in, with the same status checks as
 * the password login.
 */
export async function googleSignIn(body: { idToken?: unknown; role?: string; preferredLanguage?: string }) {
  const google = await verifyGoogleIdToken(body.idToken);
  let user = await UserModel.findOne({ email: google.email });
  let created = false;

  if (user) {
    if (user.googleSub && user.googleSub !== google.sub) {
      throw httpError("This email is linked to a different Google account.", 401, "google_account_mismatch");
    }
    if (user.status === "inactive") throw httpError("This account has been deactivated. Please contact an administrator.", 403, "account_inactive");
    if (user.status === "pending") throw httpError("Your veterinarian registration is awaiting administrator approval.", 403, "account_pending");
    if (user.status === "rejected") throw httpError("Your veterinarian registration was not approved. Please contact an administrator.", 403, "account_rejected", user.rejectionReason || undefined);
    if (!user.googleSub) await UserModel.updateOne({ _id: user._id }, { $set: { googleSub: google.sub } });
  } else {
    if (normalizeRole(body.role) !== "owner") {
      throw httpError("Veterinarians sign up with the registration form first; then Google sign-in works.", 403, "google_vet_signup");
    }
    // No password was chosen: store a random one nobody knows ("Forgot password" sets a real one).
    user = await UserModel.create({
      email: google.email,
      passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), SALT_ROUNDS),
      displayName: google.name,
      role: "owner",
      status: "active",
      googleSub: google.sub,
      authProvider: "google",
      preferredLanguage: langOf(body.preferredLanguage),
    });
    created = true;
  }

  const token = jwt.sign({ uid: user._id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRY });
  await UserModel.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } }).catch(() => undefined);
  return {
    uid: user._id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    mustChangePassword: Boolean(user.mustChangePassword),
    created,
    token,
  };
}

export async function logout(_uid: string) {
  return true;
}

export async function refreshToken(refreshToken: string) {
  const decoded = jwt.verify(refreshToken, JWT_SECRET) as { uid: string; role: string };
  const token = jwt.sign({ uid: decoded.uid, role: decoded.role }, JWT_SECRET, { expiresIn: JWT_EXPIRY });
  return { token };
}

export async function forgotPassword(email: string) {
  if (!email) {
    throw httpError("email is required", 400);
  }
  // Check if user exists (don't reveal if they do or don't for security)
  const user = await UserModel.findOne({ email: email.trim().toLowerCase() });
  if (user) {
    const resetToken = jwt.sign({ uid: user._id, purpose: "password-reset" }, JWT_SECRET, { expiresIn: "1h" });
    const resetUrl = `${process.env.FRONTEND_BASE_URL || "http://localhost:3001"}/auth/reset-password?token=${encodeURIComponent(resetToken)}`;

    await dispatchNotification({
      type: "password_reset",
      recipientEmail: user.email,
      recipientName: user.displayName,
      subject: "Reset your Companion Disease Risk AI password",
      message: "Use the password reset link to choose a new password. This link expires in 60 minutes.",
      metadata: {
        resetToken,
        resetUrl,
        expiresInMinutes: 60,
      },
    });

    console.log(`[auth-service] Password reset notification prepared for ${email}`);
  }
  // Always return success to prevent email enumeration
  return true;
}

export async function verifyToken(token: string): Promise<Partial<User>> {
  const decoded = jwt.verify(token, JWT_SECRET) as { uid: string; role: string };
  const user = await UserModel.findById(decoded.uid).select("-passwordHash");
  if (!user) {
    throw httpError("User not found", 404);
  }
  return {
    uid: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
    phoneNumber: user.phoneNumber,
    address: user.address,
    photoURL: user.photoURL,
    dateOfBirth: user.dateOfBirth,
    specialization: user.specialization,
    bio: user.bio,
    lastLoginAt: user.lastLoginAt?.toISOString(),
    role: user.role as User["role"],
  };
}

export async function getProfile(token: string): Promise<Partial<User>> {
  return verifyToken(token);
}

export async function updateProfile(token: string, body: UpdateProfileBody): Promise<Partial<User>> {
  const decoded = jwt.verify(token, JWT_SECRET) as { uid: string; role: string };
  const user = await UserModel.findById(decoded.uid);
  if (!user) {
    throw httpError("User not found", 404);
  }

  if (typeof body.displayName === "string") {
    const nextDisplayName = body.displayName.trim();
    if (!nextDisplayName) {
      throw httpError("displayName cannot be empty", 400);
    }
    user.displayName = nextDisplayName;
  }

  if (typeof body.phoneNumber === "string") {
    user.phoneNumber = cleanPhone(body.phoneNumber) || undefined;
  }

  if (typeof body.address === "string") {
    user.address = body.address.trim() || undefined;
  }

  if (typeof body.photoURL === "string") {
    user.photoURL = body.photoURL.trim() || undefined;
  }

  if (typeof body.dateOfBirth === "string") {
    user.dateOfBirth = body.dateOfBirth.trim() || undefined;
  }

  if (typeof body.specialization === "string") {
    user.specialization = body.specialization.trim() || undefined;
  }

  if (typeof body.bio === "string") {
    const bio = body.bio.trim();
    if (bio.length > 500) throw httpError("bio must be 500 characters or fewer", 400, "bio_too_long");
    user.bio = bio || undefined;
  }

  if (typeof body.preferredLanguage === "string" && ["en", "si", "ta"].includes(body.preferredLanguage)) {
    user.preferredLanguage = body.preferredLanguage as "en" | "si" | "ta";
  }

  await user.save();

  return {
    uid: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
    phoneNumber: user.phoneNumber,
    address: user.address,
    photoURL: user.photoURL,
    dateOfBirth: user.dateOfBirth,
    specialization: user.specialization,
    bio: user.bio,
    lastLoginAt: user.lastLoginAt?.toISOString(),
    preferredLanguage: user.preferredLanguage,
    role: user.role as User["role"],
  } as Partial<User> & { preferredLanguage?: string };
}

export async function changePassword(token: string, currentPassword: string, newPassword: string) {
  if (!currentPassword || !newPassword) {
    throw httpError("currentPassword and newPassword are required", 400);
  }
  checkNewPassword(newPassword);
  if (newPassword === currentPassword) throw httpError("Choose a password different from your current one", 400, "password_same");
  const decoded = jwt.verify(token, JWT_SECRET) as { uid: string };
  const user = await UserModel.findById(decoded.uid);
  if (!user) {
    throw httpError("User not found", 404);
  }
  const valid = await user.comparePassword(currentPassword);
  if (!valid) {
    throw httpError("Current password is incorrect", 401, "wrong_current_password");
  }
  user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  user.mustChangePassword = false;
  await user.save();
  return true;
}

// Service-to-service lookup used by the monitoring agent to localize notifications
export async function getUserLanguage(uid: string): Promise<string> {
  const user = await UserModel.findById(uid).select("preferredLanguage").lean();
  return user?.preferredLanguage ?? "en";
}

export async function resetPassword(body: ResetPasswordBody) {
  if (!body.token || !body.password) {
    throw httpError("token and password are required", 400);
  }

  checkNewPassword(body.password);

  const decoded = jwt.verify(body.token, JWT_SECRET) as { uid?: string; purpose?: string };
  if (decoded.purpose !== "password-reset" || !decoded.uid) {
    throw httpError("Invalid or expired reset token", 400);
  }

  const user = await UserModel.findById(decoded.uid);
  if (!user) {
    throw httpError("User not found", 404);
  }

  user.passwordHash = await bcrypt.hash(body.password, SALT_ROUNDS);
  await user.save();

  return true;
}
