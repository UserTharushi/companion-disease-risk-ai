import { Schema, model, Document } from "mongoose";

// Platform-administration domain: registration approvals, support tickets and
// an append-only audit trail. These three lived in the admin's localStorage,
// so they never survived a different browser and could not be reviewed by a
// second administrator.

export interface ApprovalDocument extends Document {
  type: "clinic" | "veterinarian";
  name: string;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
  submittedBy?: string;
  decidedBy?: string;
  decidedAt?: string;
  notes?: string;
  // The auth-service account this request is about — set for a veterinarian's
  // self sign-up, whose account stays pending until this approval is decided.
  subjectUid?: string;
  // Set when an admin clears a decided request from the list. The record is
  // kept (and the decision stays in the audit trail); it just isn't listed.
  hiddenAt?: string;
  /** The admin's reason for a rejection, as sent to the applicant. */
  decisionNote?: string;
}

const ApprovalSchema = new Schema<ApprovalDocument>(
  {
    type:        { type: String, required: true, enum: ["clinic", "veterinarian"] },
    name:        { type: String, required: true },
    submittedAt: { type: String, required: true },
    status:      { type: String, required: true, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    submittedBy: { type: String },
    subjectUid:  { type: String, index: true },
    decidedBy:   { type: String },
    decidedAt:   { type: String },
    notes:       { type: String },
    hiddenAt:    { type: String },
    decisionNote: { type: String },
  },
  { timestamps: true }
);

export const ApprovalModel = model<ApprovalDocument>("Approval", ApprovalSchema);

export function toApproval(doc: ApprovalDocument) {
  return {
    id: String(doc._id),
    type: doc.type,
    name: doc.name,
    submittedAt: doc.submittedAt,
    status: doc.status,
    submittedBy: doc.submittedBy,
    decidedBy: doc.decidedBy,
    decidedAt: doc.decidedAt,
    notes: doc.notes,
    subjectUid: doc.subjectUid,
    decisionNote: doc.decisionNote,
  };
}

/** Platform categories (older tickets) and the shop help categories owners pick from. */
export const TICKET_CATEGORIES = ["order_delivery", "product", "payment", "general", "booking", "clinic", "billing", "abuse"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export interface TicketDocument extends Document {
  /** Human number shown to admins and owners: "ST-001", "ST-002"… */
  number?: string;
  category: TicketCategory;
  subject: string;
  priority: "low" | "medium" | "high";
  status: "open" | "in-progress" | "resolved";
  raisedBy: string;
  raisedByUid?: string;
  /** How to reach the customer, copied from their profile when the ticket is raised. */
  contactPhone?: string;
  contactEmail?: string;
  /** The shop order the ticket is about, when there is one. */
  orderNumber?: string;
  /** Language for the notifications the owner receives about this ticket. */
  language?: string;
  body?: string;
  /** The conversation after the first message: shop team and owner, oldest first. */
  replies?: Array<{ by: "admin" | "owner"; text: string; at: Date }>;
  resolvedAt?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const TicketSchema = new Schema<TicketDocument>(
  {
    number:       { type: String, index: true },
    category:     { type: String, required: true, enum: TICKET_CATEGORIES },
    subject:      { type: String, required: true },
    priority:     { type: String, required: true, enum: ["low", "medium", "high"], default: "medium" },
    status:       { type: String, required: true, enum: ["open", "in-progress", "resolved"], default: "open", index: true },
    raisedBy:     { type: String, required: true },
    raisedByUid:  { type: String, index: true },
    contactPhone: { type: String, maxlength: 40 },
    contactEmail: { type: String, maxlength: 120 },
    orderNumber:  { type: String, maxlength: 20 },
    language:     { type: String, maxlength: 4 },
    body:         { type: String, maxlength: 1500 },
    replies:      {
      type: [new Schema({ by: { type: String, enum: ["admin", "owner"], required: true }, text: { type: String, required: true, maxlength: 1000 }, at: { type: Date, required: true } }, { _id: false })],
      default: [],
    },
    resolvedAt:   { type: String },
  },
  { timestamps: true }
);

export const TicketModel = model<TicketDocument>("SupportTicket", TicketSchema);

/** Sequence for ticket numbers (one document per counter). */
const CounterModel = model<{ _id: string; seq: number }>(
  "AdminCounter",
  new Schema<{ _id: string; seq: number }>({ _id: { type: String }, seq: { type: Number, default: 0 } }),
  "admin_counters",
);

export async function nextTicketNumber(): Promise<string> {
  const counter = await CounterModel.findOneAndUpdate({ _id: "ticket" }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return `ST-${String(counter!.seq).padStart(3, "0")}`;
}

export function toTicket(doc: TicketDocument) {
  return {
    id: String(doc._id),
    // Tickets raised before numbering existed fall back to a short id.
    number: doc.number ?? `ST-${String(doc._id).slice(-4).toUpperCase()}`,
    category: doc.category,
    subject: doc.subject,
    priority: doc.priority,
    status: doc.status,
    raisedBy: doc.raisedBy,
    contactPhone: doc.contactPhone,
    contactEmail: doc.contactEmail,
    orderNumber: doc.orderNumber,
    body: doc.body,
    replies: (doc.replies ?? []).map((r) => ({ by: r.by, text: r.text, at: r.at })),
    resolvedAt: doc.resolvedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Platform announcements shown to users on their dashboard.
 *
 * Held as a single record with an audience, rather than fanned out to one
 * notification per user: an announcement is a broadcast, so duplicating it
 * across every account would make editing or withdrawing it impossible.
 * Deactivating sets active=false rather than deleting, so what was published
 * and when stays answerable.
 */
export interface AnnouncementDocument extends Document {
  title: string;
  body: string;
  audience: "all" | "owner" | "vet";
  severity: "info" | "warning";
  active: boolean;
  createdBy?: string;
  publishedAt: string;
  expiresAt?: string;
  /** Optional picture: a browser-resized JPEG data URL (see ANNOUNCEMENT_PHOTO_MAX). */
  photo?: string;
  /** Machine translations for readers using Sinhala / Tamil (agent-service /translate). */
  translations?: Partial<Record<"si" | "ta", { title: string; body: string }>>;
  /** Last time a translation was attempted, so a failing one is retried at most hourly. */
  translationTriedAt?: string;
}

const AnnouncementSchema = new Schema<AnnouncementDocument>(
  {
    title:       { type: String, required: true },
    body:        { type: String, required: true },
    audience:    { type: String, required: true, enum: ["all", "owner", "vet"], default: "all", index: true },
    severity:    { type: String, required: true, enum: ["info", "warning"], default: "info" },
    active:      { type: Boolean, required: true, default: true, index: true },
    createdBy:   { type: String },
    publishedAt: { type: String, required: true },
    expiresAt:   { type: String },
    photo:       { type: String },
    translations: { type: Schema.Types.Mixed },
    translationTriedAt: { type: String },
  },
  { timestamps: true }
);

/** Longest accepted photo data URL (~300 KB of JPEG; the admin form sends ~800 px). */
export const ANNOUNCEMENT_PHOTO_MAX = 400_000;

export const AnnouncementModel = model<AnnouncementDocument>("Announcement", AnnouncementSchema);

/**
 * Announcements are time-bound: one without an explicit end date expires this
 * many days after publishing. Before this, an undated notice ("Dr. X is in on
 * 5 August") stayed on every dashboard indefinitely, long after the event.
 */
export const DEFAULT_ANNOUNCEMENT_DAYS = 30;

/** When the announcement stops showing: its own end date, or the default. */
export function effectiveExpiry(doc: { publishedAt: string; expiresAt?: string }): string {
  if (doc.expiresAt) return doc.expiresAt;
  const published = new Date(doc.publishedAt).getTime();
  return new Date(published + DEFAULT_ANNOUNCEMENT_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function toAnnouncement(doc: AnnouncementDocument) {
  return {
    id: String(doc._id),
    title: doc.title,
    body: doc.body,
    audience: doc.audience,
    severity: doc.severity,
    active: doc.active,
    createdBy: doc.createdBy,
    publishedAt: doc.publishedAt,
    expiresAt: effectiveExpiry(doc),
    photo: doc.photo || undefined,
    translations: doc.translations || undefined,
  };
}

export interface AuditDocument extends Document {
  action: string;
  target: string;
  at: string;
  actorUid?: string;
  actorRole?: string;
}

// Append-only by design: the routes expose no update or delete. An audit trail
// an administrator can edit is not an audit trail.
const AuditSchema = new Schema<AuditDocument>(
  {
    action:    { type: String, required: true },
    target:    { type: String, required: true },
    at:        { type: String, required: true, index: true },
    actorUid:  { type: String },
    actorRole: { type: String },
  },
  { timestamps: true }
);

export const AuditModel = model<AuditDocument>("AuditEntry", AuditSchema);

export function toAudit(doc: AuditDocument) {
  return {
    id: String(doc._id),
    action: doc.action,
    target: doc.target,
    at: doc.at,
    actorUid: doc.actorUid,
    actorRole: doc.actorRole,
  };
}
