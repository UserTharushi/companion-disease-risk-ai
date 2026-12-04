import { Router } from "express";
import { checkRegistration, syncVcslRegister, vcslStatus } from "../services/vcsl";
import { googleClientId } from "../services/google";
import { register, login, googleLogin, logout, refreshToken, verifyToken, forgotPassword, getProfile, updateProfile, resetPassword, changePassword } from "../controllers/auth.controller";
import { decideVetRegistration, getUserLanguage } from "../services/auth.service";
import { UserModel } from "../models/user.model";

export const authRouter = Router();

// UI role names -> stored role. Mirrors normalizeRole in auth.service (not
// exported there); keep the two in step.
function toSystemRole(role: string): "owner" | "vet" | "admin" | null {
  if (role === "admin") return "admin";
  if (role === "veterinarian" || role === "vet") return "vet";
  if (role === "pet-owner" || role === "owner") return "owner";
  return null;
}

const CLINIC_SERVICE_URL = process.env.CLINIC_SERVICE_URL || "http://localhost:4003";

/**
 * Withdraw a veterinarian's access to every pet they were granted.
 *
 * Deactivating or deleting an account used to leave its access grants standing,
 * so the account still carried permission to read those animals' records.
 * Fire-and-forget: the account change itself must not fail because clinic
 * service is briefly unreachable, and the grant registry fails closed anyway.
 */
async function revokeVetAccess(uid: string) {
  try {
    const serviceKey = process.env.SERVICE_KEY || "internal-dev-key";
    await fetch(`${CLINIC_SERVICE_URL}/api/access-grants/revoke-vet/${encodeURIComponent(uid)}`, {
      method: "POST",
      headers: { "x-service-key": serviceKey },
    });
  } catch (err) {
    console.warn("[auth-service] could not revoke vet access grants", err);
  }
}

// Shape the admin roster expects. Never include passwordHash.
function toManagedUser(user: Record<string, any>) {
  return {
    id: String(user._id),
    doctorRegistrationNumber: user.doctorRegistrationNumber || "",
    name: user.displayName || "",
    age: user.age || "",
    email: user.email || "",
    phone: user.phoneNumber || "",
    gender: user.gender || "",
    dateOfBirth: user.dateOfBirth || "",
    specialization: user.specialization || "",
    address: user.address || "",
    photoDataUrl: user.photoURL || "",
    vcslVerified: Boolean(user.vcslVerified),
    vcslVerifiedAt: user.vcslVerifiedAt ? new Date(user.vcslVerifiedAt).toISOString() : undefined,
    vcslRegisteredName: user.vcslRegisteredName || undefined,
    hasVcslCertificate: Boolean(user.vcslCertificate),
    status: ["pending", "inactive", "rejected"].includes(user.status) ? user.status : "active",
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString(),
  };
}

authRouter.post("/register",        register);
authRouter.post("/login",           login);
// "Continue with Google": the client ID the sign-in page needs (public), then the sign-in itself.
authRouter.get("/google/config",    (_req, res) => res.json({ success: true, data: { clientId: googleClientId() } }));
authRouter.post("/google",          googleLogin);
authRouter.post("/logout",          logout);
authRouter.post("/refresh-token",   refreshToken);
authRouter.get("/verify",           verifyToken);
authRouter.post("/forgot-password", forgotPassword);
authRouter.post("/reset-password", resetPassword);
authRouter.get("/profile",          getProfile);
authRouter.patch("/profile",        updateProfile);
authRouter.post("/change-password", changePassword);

/**
 * POST /api/auth/users/resolve — service-to-service name lookup.
 *
 * clinic-service uses this to attach owner names to appointments so a
 * veterinarian knows who is bringing the animal. Deliberately NOT exposed to
 * vets directly: routing it through clinic-service means a vet only ever sees
 * owners attached to their own appointments and cannot enumerate accounts.
 * Returns display name and phone only - no email, address or date of birth.
 */
authRouter.post("/users/resolve", async (req, res) => {
  const serviceKey = process.env.SERVICE_KEY || "internal-dev-key";
  if (req.headers["x-service-key"] !== serviceKey) {
    return res.status(403).json({ success: false, message: "Service key required" });
  }
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 200) : [];
  if (!ids.length) return res.json({ success: true, data: [] });
  try {
    const users = await UserModel.find({ _id: { $in: ids } })
      .select("displayName phoneNumber")
      .lean();
    res.json({
      success: true,
      data: users.map((u) => ({
        id: String(u._id),
        name: u.displayName || "",
        phone: u.phoneNumber || "",
      })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Veterinarian directory, readable by any authenticated user. Owners need to
// pick a vet to share a pet with, but must not see the admin roster: this
// returns name and specialization only — no email, phone, address or DOB.
authRouter.get("/vets/directory", async (_req, res) => {
  try {
    // Only approved, active vets: a pending sign-up must not be offered to owners.
    const vets = await UserModel.find({ role: "vet", status: { $nin: ["inactive", "pending", "rejected"] } })
      .sort({ displayName: 1 })
      .limit(200)
      .lean();
    res.json({
      success: true,
      data: vets.map((vet) => ({
        id: String(vet._id),
        name: vet.displayName || "",
        specialization: vet.specialization || "",
      })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Profile photos of the vets linked to clinic listings, so owners can see who
// they are booking with. Asked for by id (the surgeons on screen) rather than
// added to the directory, because photos are data URLs and the directory
// would grow with every vet. Photo only — same visibility rules as the
// directory: active vets, nothing for pending/rejected/inactive accounts.
authRouter.get("/vets/photos", async (req, res) => {
  const ids = String(req.query.ids ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[a-f0-9]{24}$/i.test(id))
    .slice(0, 50);
  if (!ids.length) return res.json({ success: true, data: [] });
  try {
    const vets = await UserModel.find({
      _id: { $in: ids },
      role: "vet",
      status: { $nin: ["inactive", "pending", "rejected"] },
      photoURL: { $exists: true, $ne: "" },
    })
      .select("photoURL")
      .lean();
    res.set("Cache-Control", "private, max-age=300");
    res.json({ success: true, data: vets.map((vet) => ({ id: String(vet._id), photoURL: vet.photoURL })) });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// VCSL register copy: status for admins, and a manual refresh.
function adminOnly(req: import("express").Request, res: import("express").Response): boolean {
  if (req.headers["x-user-role"] !== "admin") {
    res.status(403).json({ success: false, message: "Admin role required" });
    return false;
  }
  return true;
}
// Public, rate-limited at the gateway: sign-up feedback before the form is sent.
authRouter.post("/vcsl/check", async (req, res) => {
  const regNo = String(req.body?.regNo ?? "").slice(0, 20);
  const name = String(req.body?.name ?? "").slice(0, 120);
  const clean = regNo.replace(/\D/g, "");
  const taken = clean ? Boolean(await UserModel.exists({ role: "vet", doctorRegistrationNumber: { $in: [clean, regNo.trim()] }, status: { $ne: "rejected" } })) : false;
  res.json({ success: true, data: await checkRegistration(regNo, name, taken) });
});

authRouter.get("/vcsl/status", async (req, res) => {
  if (!adminOnly(req, res)) return;
  res.json({ success: true, data: await vcslStatus() });
});
authRouter.post("/vcsl/sync", async (req, res) => {
  if (!adminOnly(req, res)) return;
  // Runs in the background (it takes a few minutes, one page every few seconds).
  void syncVcslRegister().catch(() => undefined);
  res.status(202).json({ success: true, data: await vcslStatus() });
});
// A vet's VCSL certificate photo, for the admin to compare with the register.
authRouter.get("/users/:uid/vcsl-certificate", async (req, res) => {
  if (!adminOnly(req, res)) return;
  const user = await UserModel.findById(req.params.uid).select("vcslCertificate").lean().catch(() => null);
  if (!user?.vcslCertificate) return res.status(404).json({ success: false, message: "No certificate uploaded" });
  res.json({ success: true, data: { image: user.vcslCertificate } });
});

// Admin roster: list accounts by role (used for the managed-veterinarian list,
// which previously lived only in the admin's localStorage).
authRouter.get("/users", async (req, res) => {
  if (req.headers["x-user-role"] && req.headers["x-user-role"] !== "admin") {
    return res.status(403).json({ success: false, message: "Admin role required" });
  }
  try {
    const query: Record<string, unknown> = {};
    const role = typeof req.query.role === "string" ? toSystemRole(req.query.role) : null;
    if (role) query.role = role;
    const users = await UserModel.find(query).sort({ createdAt: -1 }).limit(500).lean();
    res.json({ success: true, data: users.map(toManagedUser) });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Admin edits a managed account (vet details, activate/deactivate).
authRouter.patch("/users/:uid", async (req, res) => {
  if (req.headers["x-user-role"] && req.headers["x-user-role"] !== "admin") {
    return res.status(403).json({ success: false, message: "Admin role required" });
  }
  const allowed = [
    "displayName", "phoneNumber", "address", "photoURL", "dateOfBirth",
    "specialization", "doctorRegistrationNumber", "age", "gender", "status",
  ] as const;
  const update: Record<string, unknown> = {};
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) update[key] = req.body[key];
  }
  if (update.status !== undefined && update.status !== "active" && update.status !== "inactive") {
    return res.status(400).json({ success: false, message: "status must be 'active' or 'inactive'" });
  }
  try {
    // A self-registered vet is approved or rejected through the approval
    // queue only, so the decision is recorded there; a plain status edit
    // would activate the account with no approval on file.
    if (update.status !== undefined) {
      const current = await UserModel.findById(req.params.uid).select("status").lean();
      if (current && (current.status === "pending" || current.status === "rejected")) {
        return res.status(409).json({ success: false, message: "Decide this registration from the Approvals queue" });
      }
    }
    const user = await UserModel.findByIdAndUpdate(req.params.uid, update, { new: true }).lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    // Deactivating a vet has to take their record access with it, or the
    // account keeps reading patient data it can no longer be booked for.
    if (update.status === "inactive" && user.role === "vet") {
      await revokeVetAccess(req.params.uid);
    }

    res.json({ success: true, data: toManagedUser(user) });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

// Admin removes a managed account outright.
// Safe for the research loop: a vet's confirmed diagnosis is stored as text on
// the prediction document, and feedback_summary() joins on that text, never on
// vet_id — so agreement metrics survive the account being deleted.
authRouter.delete("/users/:uid", async (req, res) => {
  if (req.headers["x-user-role"] && req.headers["x-user-role"] !== "admin") {
    return res.status(403).json({ success: false, message: "Admin role required" });
  }
  if (req.headers["x-user-id"] === req.params.uid) {
    return res.status(400).json({ success: false, message: "You cannot delete your own account" });
  }
  try {
    const user = await UserModel.findByIdAndDelete(req.params.uid).lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    if (user.role === "vet") await revokeVetAccess(req.params.uid);
    res.json({ success: true, message: "Account deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

/**
 * POST /api/auth/users/:uid/registration-decision — service-to-service only.
 *
 * admin-service calls this when an administrator approves or rejects a
 * veterinarian's sign-up, before it records the decision. Service-key guarded
 * (not reachable with a user token) so the approval record is the one place
 * the decision is made.
 */
authRouter.post("/users/:uid/registration-decision", async (req, res) => {
  const serviceKey = process.env.SERVICE_KEY || "internal-dev-key";
  if (req.headers["x-service-key"] !== serviceKey) {
    return res.status(403).json({ success: false, message: "Service key required" });
  }
  const decision = req.body?.decision;
  if (decision !== "approved" && decision !== "rejected") {
    return res.status(400).json({ success: false, message: "decision must be 'approved' or 'rejected'" });
  }
  try {
    const result = await decideVetRegistration(req.params.uid, decision, typeof req.body?.reason === "string" ? req.body.reason : undefined);
    res.json({ success: true, data: result });
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode || 500;
    res.status(status).json({ success: false, message: (err as Error).message });
  }
});

// Service-to-service: the ids of every active administrator (clinic-service tells them when a shop item runs low).
authRouter.get("/admins", async (req, res) => {
  const serviceKey = process.env.SERVICE_KEY || "internal-dev-key";
  if (req.headers["x-service-key"] !== serviceKey) {
    return res.status(403).json({ success: false, message: "Service key required" });
  }
  const admins = await UserModel.find({ role: "admin", status: { $nin: ["inactive", "pending", "rejected"] } }).select("_id").lean().catch(() => []);
  res.json({ success: true, data: { ids: admins.map((a) => String(a._id)) } });
});

// Service-to-service: monitoring agent looks up a user's language preference
authRouter.get("/users/:uid/language", async (req, res) => {
  const serviceKey = process.env.SERVICE_KEY || "internal-dev-key";
  if (req.headers["x-service-key"] !== serviceKey) {
    return res.status(403).json({ success: false, message: "Service key required" });
  }
  try {
    const language = await getUserLanguage(req.params.uid);
    res.json({ success: true, data: { language } });
  } catch {
    res.json({ success: true, data: { language: "en" } });
  }
});
