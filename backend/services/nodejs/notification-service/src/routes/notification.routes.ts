import { Router, type Request } from "express";
import { isValidObjectId } from "mongoose";
import { NotificationModel, toNotification } from "../models/notification.model";
import { PushSubscriptionModel } from "../models/push.model";
import { pushEnabled, pushNotification, vapidPublicKey } from "../services/push";

export const notificationRouter = Router();

// Identity headers are stamped by the api-gateway from a verified JWT.
// Everyone, whatever their role, only touches their own notifications,
// regardless of query params.
function scopedUserId(req: Request, requested: string): string {
  return callerUid(req) ?? requested;
}

// The signed-in user behind a request that came through the gateway; null for a
// call from another service.
function callerUid(req: Request): string | null {
  const uid = req.headers["x-user-id"];
  return typeof uid === "string" && uid ? uid : null;
}

// POST /api/notifications — create (idempotent via dedupeKey)
notificationRouter.post("/", async (req, res, next) => {
  try {
    // Only the services write notices: a user must not be able to send one to anybody.
    if (callerUid(req)) return res.status(403).json({ success: false, message: "Not allowed" });
    const { userId, type, title, body } = req.body ?? {};
    if (!userId || !type || !title || !body) {
      return res.status(400).json({
        success: false,
        message: "userId, type, title, and body are required",
      });
    }

    const dedupeKey = req.body.dedupeKey ? String(req.body.dedupeKey) : undefined;
    if (dedupeKey) {
      const existing = await NotificationModel.findOne({ dedupeKey });
      if (existing) {
        return res.json({ success: true, data: toNotification(existing), deduplicated: true });
      }
    }

    const doc = await NotificationModel.create({
      userId: String(userId),
      type: String(type),
      title: String(title),
      body: String(body),
      data: req.body.data,
      petId: req.body.petId ? String(req.body.petId) : undefined,
      urgency: req.body.urgency ? String(req.body.urgency) : undefined,
      dedupeKey,
    });
    const created = toNotification(doc);
    // Also to the user's phone/computer when they turned push on (new notices only, never dedupe hits).
    void pushNotification({ ...created, data: created.data }).catch(() => 0);
    res.status(201).json({ success: true, data: created });
  } catch (err: unknown) {
    // Duplicate dedupeKey race — treat as deduplicated
    if (typeof err === "object" && err !== null && (err as { code?: number }).code === 11000) {
      return res.json({ success: true, deduplicated: true });
    }
    next(err);
  }
});

// ── Web Push (free browser push) ───────────────────────────────────────────
function signedInUser(req: Request): string | null {
  const uid = req.headers["x-user-id"];
  return typeof uid === "string" && uid ? uid : null;
}

// GET /api/notifications/push/key — the VAPID public key browsers subscribe with.
notificationRouter.get("/push/key", (_req, res) => {
  res.json({ success: true, data: { enabled: pushEnabled, publicKey: vapidPublicKey } });
});

// POST /api/notifications/push/subscriptions — this device wants push for the signed-in user.
notificationRouter.post("/push/subscriptions", async (req, res, next) => {
  try {
    const userId = signedInUser(req);
    if (!userId) return res.status(401).json({ success: false, message: "Sign in required" });
    const sub = req.body?.subscription ?? {};
    const endpoint = typeof sub.endpoint === "string" ? sub.endpoint : "";
    const p256dh = typeof sub.keys?.p256dh === "string" ? sub.keys.p256dh : "";
    const auth = typeof sub.keys?.auth === "string" ? sub.keys.auth : "";
    if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) {
      return res.status(400).json({ success: false, message: "Invalid push subscription" });
    }
    // One row per device; signing in as someone else on it moves the device to them.
    await PushSubscriptionModel.findOneAndUpdate(
      { endpoint },
      { userId, endpoint, p256dh, auth, userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300) },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/notifications/push/subscriptions — turn push off on this device.
notificationRouter.delete("/push/subscriptions", async (req, res, next) => {
  try {
    const userId = signedInUser(req);
    if (!userId) return res.status(401).json({ success: false, message: "Sign in required" });
    const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : "";
    await PushSubscriptionModel.deleteOne({ endpoint, userId });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/notifications?userId=&unreadOnly=&limit=
notificationRouter.get("/", async (req, res, next) => {
  try {
    const userId = scopedUserId(req, req.query.userId ? String(req.query.userId) : "");
    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }
    const query: Record<string, unknown> = { userId };
    if (String(req.query.unreadOnly) === "true") {
      query.read = false;
    }
    const limit = Math.min(Math.max(Number(req.query.limit ?? 50), 1), 200);
    const docs = await NotificationModel.find(query).sort({ createdAt: -1 }).limit(limit);
    const unreadCount = await NotificationModel.countDocuments({ userId, read: false });
    res.json({ success: true, data: docs.map(toNotification), meta: { unreadCount } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/notifications/read-all  { userId }
notificationRouter.patch("/read-all", async (req, res, next) => {
  try {
    const userId = scopedUserId(req, req.body?.userId ? String(req.body.userId) : "");
    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }
    const result = await NotificationModel.updateMany({ userId, read: false }, { read: true });
    res.json({ success: true, data: { modified: result.modifiedCount } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/notifications/:id/read
notificationRouter.patch("/:id/read", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    const existing = await NotificationModel.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    const uid = callerUid(req);
    if (uid && existing.userId !== uid) {
      return res.status(403).json({ success: false, message: "You can only modify your own notifications" });
    }
    const doc = await NotificationModel.findByIdAndUpdate(id, { read: true }, { new: true });
    if (!doc) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    res.json({ success: true, data: toNotification(doc) });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/send — legacy alias used by auth-service (password reset).
// Persists when possible and logs; response shape kept identical.
notificationRouter.post("/send", async (req, res) => {
  // An admin hands a new vet their sign-in details this way; other users may not.
  if (callerUid(req) && req.headers["x-user-role"] !== "admin") {
    return res.status(403).json({ success: false, message: "Not allowed" });
  }
  const { type, recipientEmail, subject, message, metadata } = req.body ?? {};

  if (!type || !recipientEmail || !subject || !message) {
    return res.status(400).json({
      success: false,
      message: "type, recipientEmail, subject, and message are required",
    });
  }

  console.log(`[notification-service] ${type} notification queued for ${recipientEmail}`);
  console.log(`[notification-service] subject: ${subject}`);
  console.log(`[notification-service] message: ${message}`);
  if (metadata) {
    console.log(`[notification-service] metadata: ${JSON.stringify(metadata)}`);
  }

  try {
    await NotificationModel.create({
      userId: String(recipientEmail),
      type: String(type),
      title: String(subject),
      body: String(message),
    });
  } catch {
    // Mongo unavailable — still accept, matching previous log-only behavior
  }

  res.json({
    success: true,
    message: "Notification accepted",
    data: { type, recipientEmail, subject },
  });
});
