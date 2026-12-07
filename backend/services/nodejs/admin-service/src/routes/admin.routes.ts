import { Router, type Request, type Response, type NextFunction } from "express";
import {
  ANNOUNCEMENT_PHOTO_MAX,
  AnnouncementModel,
  type AnnouncementDocument,
  ApprovalModel,
  AuditModel,
  TICKET_CATEGORIES,
  TicketModel,
  nextTicketNumber,
  toAnnouncement,
  toApproval,
  toAudit,
  toTicket,
  effectiveExpiry,
} from "../models/admin.models";

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:4001";
const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004";
const AGENT_SERVICE_URL = (process.env.AGENT_SERVICE_URL || "http://localhost:8002").replace(/\/$/, "");

/**
 * Sinhala / Tamil copies of an announcement (admins write in one language; readers see theirs).
 * Runs in the background after publishing, and again (at most hourly) for an announcement that
 * still has none, so a slow or unavailable AI service never blocks the admin or the dashboards.
 */
const translating = new Set<string>();
async function translateAnnouncement(doc: AnnouncementDocument): Promise<void> {
  const id = String(doc._id);
  if (translating.has(id)) return;
  translating.add(id);
  try {
    await AnnouncementModel.updateOne({ _id: doc._id }, { $set: { translationTriedAt: new Date().toISOString() } });
    const res = await fetch(`${AGENT_SERVICE_URL}/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-service-key": SERVICE_KEY },
      // The default "Announcement" title is shown as the translated label instead.
      body: JSON.stringify({ title: doc.title === "Announcement" ? "" : doc.title, body: doc.body }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return;
    const json = (await res.json()) as { data?: AnnouncementDocument["translations"] };
    if (json.data && (json.data.si || json.data.ta)) {
      await AnnouncementModel.updateOne({ _id: doc._id }, { $set: { translations: json.data } });
    }
  } catch {
    /* AI service unreachable: the original text is shown; retried later */
  } finally {
    translating.delete(id);
  }
}

function needsTranslation(doc: AnnouncementDocument): boolean {
  if (doc.translations && (doc.translations.si || doc.translations.ta)) return false;
  if (!doc.translationTriedAt) return true;
  return Date.now() - new Date(doc.translationTriedAt).getTime() > 60 * 60 * 1000;
}

export const approvalRouter = Router();
export const ticketRouter = Router();
export const auditRouter = Router();
export const announcementRouter = Router();

// Identity headers stamped by the api-gateway from a verified JWT.
function identity(req: Request): { uid: string; role: string } | null {
  const uid = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  if (typeof uid === "string" && uid) {
    return { uid, role: typeof role === "string" ? role : "owner" };
  }
  return null;
}

// Matches clinic-service's requireStaff convention: reject a role that is
// present and wrong, pass through when no header exists so the stack still
// works with AUTH_ENFORCE=false in local dev.
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const role = req.headers["x-user-role"];
  if (typeof role === "string" && role !== "admin") {
    return res.status(403).json({ success: false, message: "Admin role required" });
  }
  next();
}

// ── Approvals ────────────────────────────────────────────
// GET /api/approvals?status=pending
approvalRouter.get("/", requireAdmin, async (req, res, next) => {
  try {
    const query: Record<string, unknown> = { hiddenAt: { $exists: false } };
    if (typeof req.query.status === "string" && req.query.status) {
      query.status = req.query.status;
    }
    const docs = await ApprovalModel.find(query).sort({ submittedAt: -1 }).limit(200);
    res.json({ success: true, data: docs.map(toApproval) });
  } catch (err) {
    next(err);
  }
});

// POST /api/approvals — a vet sign-up waiting for an admin. Clinics and boarding
// places are added by admins themselves, so there are no clinic requests any more
// ("clinic" stays in the model only so older rows still read).
approvalRouter.post("/", async (req, res, next) => {
  try {
    const { type, name, notes } = req.body ?? {};
    if (type !== "veterinarian") {
      return res.status(400).json({ success: false, message: "type must be 'veterinarian'" });
    }
    if (!name || typeof name !== "string") {
      return res.status(400).json({ success: false, message: "name is required" });
    }
    // Only auth-service (service key) may tie a request to an account: deciding
    // such a request changes that account's status.
    const fromService = req.headers["x-service-key"] === SERVICE_KEY;
    const subjectUid = fromService && typeof req.body?.subjectUid === "string" ? req.body.subjectUid : undefined;
    const doc = await ApprovalModel.create({
      type,
      name: name.trim(),
      notes,
      submittedAt: new Date().toISOString(),
      status: "pending",
      submittedBy: identity(req)?.uid ?? subjectUid,
      subjectUid,
    });
    res.status(201).json({ success: true, data: toApproval(doc) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/approvals/:id — record the decision.
approvalRouter.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    // Optional reason for a rejection; passed on to the vet and kept with the request.
    const reason = status === "rejected" && typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    if (status !== "approved" && status !== "rejected") {
      return res.status(400).json({ success: false, message: "status must be 'approved' or 'rejected'" });
    }
    const who = identity(req);
    const existing = await ApprovalModel.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Approval not found" });

    // A veterinarian's sign-up: apply the decision to their account first, and
    // only record it here once that succeeded — otherwise the queue could say
    // "approved" while the vet still can't sign in.
    if (existing.type === "veterinarian" && existing.subjectUid) {
      if (existing.status !== "pending") {
        return res.status(409).json({ success: false, message: `This registration was already ${existing.status}` });
      }
      try {
        const response = await fetch(
          `${AUTH_SERVICE_URL.replace(/\/$/, "")}/api/auth/users/${encodeURIComponent(existing.subjectUid)}/registration-decision`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-service-key": SERVICE_KEY },
            body: JSON.stringify({ decision: status, reason }),
          }
        );
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { message?: string };
          return res.status(response.status === 404 || response.status === 409 ? response.status : 502).json({
            success: false,
            message: body.message || "Could not update the veterinarian's account",
          });
        }
      } catch {
        return res.status(502).json({ success: false, message: "Account service is unreachable; the decision was not saved" });
      }
    }

    existing.status = status;
    existing.decidedBy = who?.uid;
    existing.decidedAt = new Date().toISOString();
    if (reason) existing.decisionNote = reason;
    await existing.save();
    res.json({ success: true, data: toApproval(existing) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/approvals/decided — clear every decided request from the list.
approvalRouter.delete("/decided", requireAdmin, async (_req, res, next) => {
  try {
    const result = await ApprovalModel.updateMany(
      { status: { $in: ["approved", "rejected"] }, hiddenAt: { $exists: false } },
      { $set: { hiddenAt: new Date().toISOString() } }
    );
    res.json({ success: true, data: { cleared: result.modifiedCount } });
  } catch (err) {
    next(err);
  }
});

// ── Support tickets ──────────────────────────────────────
ticketRouter.get("/", requireAdmin, async (req, res, next) => {
  try {
    const query: Record<string, unknown> = {};
    if (typeof req.query.status === "string" && req.query.status) {
      query.status = req.query.status;
    }
    const docs = await TicketModel.find(query).sort({ createdAt: -1 }).limit(200);
    res.json({ success: true, data: docs.map(toTicket) });
  } catch (err) {
    next(err);
  }
});

// GET /api/tickets/mine — the caller's own tickets (owner "Help requests").
ticketRouter.get("/mine", async (req, res, next) => {
  try {
    const who = identity(req);
    if (!who) return res.status(401).json({ success: false, message: "Sign in to see your requests" });
    const docs = await TicketModel.find({ raisedByUid: who.uid }).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: docs.map(toTicket) });
  } catch (err) {
    next(err);
  }
});

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// POST /api/tickets — raised by owners or vets, so no admin guard here.
ticketRouter.post("/", async (req, res, next) => {
  try {
    const { category, priority } = req.body ?? {};
    if (!TICKET_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, message: `category must be one of ${TICKET_CATEGORIES.join(", ")}`, code: "bad_category" });
    }
    const subject = clean(req.body?.subject, 120);
    if (subject.length < 3) {
      return res.status(400).json({ success: false, message: "Add a short subject", code: "subject_required" });
    }
    const who = identity(req);
    const doc = await TicketModel.create({
      number: await nextTicketNumber(),
      category,
      subject,
      priority: ["low", "medium", "high"].includes(priority) ? priority : "medium",
      status: "open",
      raisedBy: clean(req.body?.raisedBy, 80) || who?.uid || "unknown",
      raisedByUid: who?.uid,
      contactPhone: clean(req.body?.contactPhone, 40) || undefined,
      contactEmail: clean(req.body?.contactEmail, 120) || undefined,
      orderNumber: clean(req.body?.orderNumber, 20) || undefined,
      language: ["en", "si", "ta"].includes(req.body?.language) ? req.body.language : "en",
      body: clean(req.body?.body, 1500) || undefined,
    });
    res.status(201).json({ success: true, data: toTicket(doc) });
  } catch (err) {
    next(err);
  }
});

const TICKET_NOTICE: Record<string, Record<"en" | "si" | "ta", { title: string; body: string }>> = {
  "in-progress": {
    en: { title: "We're looking into your request", body: "Your help request {n} is now being handled." },
    si: { title: "ඔබේ ඉල්ලීම සලකා බලමින් සිටී", body: "ඔබේ උදව් ඉල්ලීම {n} දැන් කටයුතු කරමින් පවතී." },
    ta: { title: "உங்கள் கோரிக்கையைப் பார்க்கிறோம்", body: "உங்கள் உதவிக் கோரிக்கை {n} இப்போது கையாளப்படுகிறது." },
  },
  resolved: {
    en: { title: "Your request is resolved", body: "Your help request {n} has been marked as resolved." },
    si: { title: "ඔබේ ඉල්ලීම විසඳා ඇත", body: "ඔබේ උදව් ඉල්ලීම {n} විසඳූ ලෙස සලකුණු කර ඇත." },
    ta: { title: "உங்கள் கோரிக்கை தீர்க்கப்பட்டது", body: "உங்கள் உதவிக் கோரிக்கை {n} தீர்க்கப்பட்டதாகக் குறிக்கப்பட்டுள்ளது." },
  },
};

async function notifyTicketOwner(ticket: ReturnType<typeof toTicket> & { raisedByUid?: string; language?: string }) {
  const copy = TICKET_NOTICE[ticket.status];
  if (!copy || !ticket.raisedByUid) return;
  const lang = (["en", "si", "ta"].includes(ticket.language ?? "") ? ticket.language : "en") as "en" | "si" | "ta";
  try {
    await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: ticket.raisedByUid,
        type: `ticket_${ticket.status.replace("-", "_")}`,
        title: copy[lang].title,
        body: copy[lang].body.replace("{n}", `#${ticket.number}`),
        data: { ticketId: ticket.id },
        dedupeKey: `ticket:${ticket.id}:${ticket.status}`,
      }),
    });
  } catch (err) {
    console.warn("[admin-service] ticket notification failed", err);
  }
}

/** A help request is a bounded conversation, not an open chat. */
const MAX_TICKET_MESSAGES = 20;

const REPLY_NOTICE: Record<"en" | "si" | "ta", { title: string; body: string }> = {
  en: { title: "The shop team replied", body: "There is a new reply on your help request {n}." },
  si: { title: "සාප්පු කණ්ඩායම පිළිතුරු දුන්නා", body: "ඔබේ උදව් ඉල්ලීම {n} ට නව පිළිතුරක් ඇත." },
  ta: { title: "கடைக் குழு பதிலளித்தது", body: "உங்கள் உதவிக் கோரிக்கை {n} க்கு புதிய பதில் உள்ளது." },
};

// POST /api/tickets/:id/replies — the shop team (admin) or the owner who raised it adds a message.
// An admin reply on an open request moves it to in progress and tells the owner; an owner reply on a
// resolved request reopens it, so it comes back to the queue.
ticketRouter.post("/:id/replies", async (req, res, next) => {
  try {
    const who = identity(req);
    if (!who) return res.status(401).json({ success: false, message: "Sign in to reply" });
    if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({ success: false, message: "Invalid id" });
    const doc = await TicketModel.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Ticket not found" });
    const isAdmin = who.role === "admin";
    if (!isAdmin && doc.raisedByUid !== who.uid) return res.status(403).json({ success: false, message: "Not your request" });
    const text = clean(req.body?.text, 1000);
    if (!text) return res.status(400).json({ success: false, message: "Write a message", code: "reply_required" });
    const replies = doc.replies ?? [];
    if (replies.length + 1 >= MAX_TICKET_MESSAGES) {
      return res.status(409).json({ success: false, message: "This conversation is full; start a new request", code: "ticket_thread_full" });
    }
    replies.push({ by: isAdmin ? "admin" : "owner", text, at: new Date() });
    doc.replies = replies;
    if (isAdmin && doc.status === "open") doc.status = "in-progress";
    if (!isAdmin && doc.status === "resolved") { doc.status = "open"; doc.resolvedAt = undefined; }
    doc.markModified("replies");
    await doc.save();
    if (isAdmin && doc.raisedByUid) {
      const lang = (["en", "si", "ta"].includes(doc.language ?? "") ? doc.language : "en") as "en" | "si" | "ta";
      const ticket = toTicket(doc);
      await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: doc.raisedByUid,
          type: "ticket_reply",
          title: REPLY_NOTICE[lang].title,
          body: REPLY_NOTICE[lang].body.replace("{n}", `#${ticket.number}`),
          data: { ticketId: ticket.id },
          dedupeKey: `ticket:${ticket.id}:reply:${replies.length}`,
        }),
      }).catch(() => undefined);
    }
    res.status(201).json({ success: true, data: toTicket(doc) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tickets/:id — change status (open / in-progress / resolved) and/or priority.
ticketRouter.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    const { status, priority } = req.body ?? {};
    const update: Record<string, unknown> = {};
    if (status !== undefined) {
      if (!["open", "in-progress", "resolved"].includes(status)) {
        return res.status(400).json({ success: false, message: "status must be open, in-progress or resolved" });
      }
      update.status = status;
      update.resolvedAt = status === "resolved" ? new Date().toISOString() : undefined;
    }
    if (priority !== undefined) {
      if (!["low", "medium", "high"].includes(priority)) {
        return res.status(400).json({ success: false, message: "priority must be low, medium or high" });
      }
      update.priority = priority;
    }
    if (!Object.keys(update).length) return res.status(400).json({ success: false, message: "Nothing to change" });
    const before = await TicketModel.findById(req.params.id);
    if (!before) return res.status(404).json({ success: false, message: "Ticket not found" });
    const doc = await TicketModel.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!doc) return res.status(404).json({ success: false, message: "Ticket not found" });
    if (status !== undefined && status !== before.status) {
      await notifyTicketOwner({ ...toTicket(doc), raisedByUid: doc.raisedByUid, language: doc.language });
    }
    res.json({ success: true, data: toTicket(doc) });
  } catch (err) {
    next(err);
  }
});

// ── Announcements ────────────────────────────────────────
/**
 * GET /api/announcements
 *
 * Readable by any authenticated user; each caller receives only the
 * announcements addressed to them. Admins may pass ?all=true to see the full
 * history including withdrawn ones, for management.
 */
announcementRouter.get("/", async (req, res, next) => {
  try {
    const user = identity(req);
    const wantsAll = req.query.all === "true" && user?.role === "admin";
    const filter: Record<string, unknown> = {};

    if (!wantsAll) {
      filter.active = true;
      // "owner" is the system role for a pet owner.
      const audience = user?.role === "vet" ? "vet" : "owner";
      filter.audience = { $in: ["all", audience] };
    }

    const docs = await AnnouncementModel.find(filter).sort({ publishedAt: -1 }).limit(50);
    const now = new Date().toISOString();
    const rows = docs
      .map(toAnnouncement)
      // expiresAt is always set (see effectiveExpiry), so nothing lingers.
      .filter((a) => wantsAll || a.expiresAt > now);
    for (const doc of docs) {
      if (doc.active && effectiveExpiry(doc) > now && needsTranslation(doc)) void translateAnnouncement(doc);
    }
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

announcementRouter.post("/", requireAdmin, async (req, res, next) => {
  try {
    const { title, body, audience, severity, expiresAt, photo } = req.body ?? {};
    // Optional photo: an image data URL the browser has already resized.
    if (photo !== undefined && photo !== null && photo !== "" &&
        (typeof photo !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(photo) || photo.length > ANNOUNCEMENT_PHOTO_MAX)) {
      return res.status(400).json({ success: false, message: "photo must be a JPEG, PNG or WebP image under 300 KB", code: "announcement_photo_invalid" });
    }
    if (!body || typeof body !== "string" || !body.trim()) {
      return res.status(400).json({ success: false, message: "body is required" });
    }
    if (String(body).trim().length > 500 || (title && String(title).trim().length > 100)) {
      return res.status(400).json({ success: false, message: "title must be 100 characters or fewer and body 500 or fewer" });
    }
    // An end date must be a real date in the future; without one the
    // announcement gets the default lifetime (effectiveExpiry).
    let expiry: string | undefined;
    if (expiresAt) {
      const parsed = new Date(String(expiresAt));
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        return res.status(400).json({ success: false, message: "expiresAt must be a future date" });
      }
      expiry = parsed.toISOString();
    }
    const publishedAt = new Date().toISOString();
    const doc = await AnnouncementModel.create({
      title: (title && String(title).trim()) || "Announcement",
      body: String(body).trim(),
      audience: ["all", "owner", "vet"].includes(audience) ? audience : "all",
      severity: severity === "warning" ? "warning" : "info",
      active: true,
      createdBy: identity(req)?.uid,
      publishedAt,
      expiresAt: expiry ?? effectiveExpiry({ publishedAt }),
      photo: typeof photo === "string" && photo ? photo : undefined,
    });
    void translateAnnouncement(doc);
    res.status(201).json({ success: true, data: toAnnouncement(doc) });
  } catch (err) {
    next(err);
  }
});

// Withdraw rather than delete, so the publication record survives.
announcementRouter.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    const update: Record<string, unknown> = {};
    if (req.body?.active !== undefined) update.active = Boolean(req.body.active);
    if (req.body?.title !== undefined) update.title = String(req.body.title);
    if (req.body?.body !== undefined) update.body = String(req.body.body);
    const doc = await AnnouncementModel.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!doc) return res.status(404).json({ success: false, message: "Announcement not found" });
    res.json({ success: true, data: toAnnouncement(doc) });
  } catch (err) {
    next(err);
  }
});

// Delete for good (owner, Dec 4: admins can delete an announcement, not only withdraw it). The admin's own
// "deleted announcement" audit entry is written by the front end like every other admin action.
announcementRouter.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!/^[a-f0-9]{24}$/i.test(String(req.params.id))) return res.status(404).json({ success: false, message: "Announcement not found" });
    const doc = await AnnouncementModel.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Announcement not found" });
    res.json({ success: true, data: { id: String(doc._id) } });
  } catch (err) {
    next(err);
  }
});

// ── Audit trail (append-only) ────────────────────────────
auditRouter.get("/", requireAdmin, async (req, res, next) => {
  try {
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 50, 200));
    const docs = await AuditModel.find({}).sort({ at: -1 }).limit(limit);
    res.json({ success: true, data: docs.map(toAudit) });
  } catch (err) {
    next(err);
  }
});

auditRouter.post("/", requireAdmin, async (req, res, next) => {
  try {
    const { action, target } = req.body ?? {};
    if (!action || typeof action !== "string") {
      return res.status(400).json({ success: false, message: "action is required" });
    }
    const who = identity(req);
    const doc = await AuditModel.create({
      action: action.trim(),
      target: typeof target === "string" ? target.trim() : "",
      at: new Date().toISOString(),
      actorUid: who?.uid,
      actorRole: who?.role,
    });
    res.status(201).json({ success: true, data: toAudit(doc) });
  } catch (err) {
    next(err);
  }
});
