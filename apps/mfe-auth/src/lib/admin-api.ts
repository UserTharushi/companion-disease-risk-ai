import { getAccessToken } from "./session";
import { API_BASE_URL } from "./api-base";


export type ApprovalItem = {
  id: string;
  type: "clinic" | "veterinarian";
  name: string;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
  submittedBy?: string;
  decidedBy?: string;
  decidedAt?: string;
  notes?: string;
  // Set for a veterinarian's self sign-up: the auth-service account to review.
  subjectUid?: string;
  /** The admin's reason for a rejection, as sent to the applicant. */
  decisionNote?: string;
};

/** Shop help categories (what owners pick) first; the platform ones are older tickets. */
export const SHOP_TICKET_CATEGORIES = ["order_delivery", "product", "payment", "general"] as const;
export type TicketCategory = (typeof SHOP_TICKET_CATEGORIES)[number] | "booking" | "clinic" | "billing" | "abuse";

export type Ticket = {
  id: string;
  /** "ST-001" */
  number: string;
  category: TicketCategory;
  subject: string;
  priority: "low" | "medium" | "high";
  status: "open" | "in-progress" | "resolved";
  raisedBy: string;
  contactPhone?: string;
  contactEmail?: string;
  orderNumber?: string;
  body?: string;
  /** The conversation after the first message, oldest first. */
  replies?: Array<{ by: "admin" | "owner"; text: string; at: string }>;
  resolvedAt?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type AuditEntry = {
  id: string;
  action: string;
  target: string;
  at: string;
  actorUid?: string;
  actorRole?: string;
};

type ApiResponse<T> = { success: boolean; data: T; message?: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
    ...init,
  });
  const body = await response.json();
  if (!response.ok || body?.success === false) {
    throw new Error(body?.message || "Request failed");
  }
  return (body as ApiResponse<T>).data;
}

export async function listApprovals(status?: string): Promise<ApprovalItem[]> {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : "";
  return request<ApprovalItem[]>(`/api/approvals${suffix}`);
}

export async function submitApproval(input: {
  type: "clinic" | "veterinarian";
  name: string;
  notes?: string;
}): Promise<ApprovalItem> {
  return request<ApprovalItem>("/api/approvals", { method: "POST", body: JSON.stringify(input) });
}

export async function decideApproval(id: string, status: "approved" | "rejected", reason?: string): Promise<ApprovalItem> {
  return request<ApprovalItem>(`/api/approvals/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(reason ? { status, reason } : { status }),
  });
}

/** Clear every decided request from the list at once. */
export async function clearDecidedApprovals(): Promise<number> {
  const data = await request<{ cleared: number }>("/api/approvals/decided", { method: "DELETE" });
  return data.cleared;
}

export async function listTickets(status?: string): Promise<Ticket[]> {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : "";
  return request<Ticket[]>(`/api/tickets${suffix}`);
}

export async function raiseTicket(input: {
  category: Ticket["category"];
  subject: string;
  priority?: Ticket["priority"];
  raisedBy?: string;
  contactPhone?: string;
  contactEmail?: string;
  orderNumber?: string;
  language?: string;
  body?: string;
}): Promise<Ticket> {
  return request<Ticket>("/api/tickets", { method: "POST", body: JSON.stringify(input) });
}

/** The signed-in owner's own help requests. */
/** Add a message to a help request (the shop team, or the owner who raised it). */
export async function replyToTicket(id: string, text: string): Promise<Ticket> {
  return request<Ticket>(`/api/tickets/${encodeURIComponent(id)}/replies`, { method: "POST", body: JSON.stringify({ text }) });
}

export async function listMyTickets(): Promise<Ticket[]> {
  return request<Ticket[]>("/api/tickets/mine");
}

export async function updateTicketStatus(id: string, status: Ticket["status"]): Promise<Ticket> {
  return request<Ticket>(`/api/tickets/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function updateTicketPriority(id: string, priority: Ticket["priority"]): Promise<Ticket> {
  return request<Ticket>(`/api/tickets/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ priority }),
  });
}

/**
 * Platform announcements. Readable by any authenticated user (each sees only
 * those addressed to their role); created and withdrawn by admins.
 */
export type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: "all" | "owner" | "vet";
  severity: "info" | "warning";
  active: boolean;
  publishedAt: string;
  expiresAt?: string;
  /** Optional picture (resized JPEG data URL). */
  photo?: string;
  /** Machine translations for Sinhala / Tamil readers (added in the background after publishing). */
  translations?: Partial<Record<"si" | "ta", { title: string; body: string }>>;
};

export async function listAnnouncements(includeInactive = false): Promise<Announcement[]> {
  return request<Announcement[]>(`/api/announcements${includeInactive ? "?all=true" : ""}`);
}

export async function createAnnouncement(input: {
  title?: string;
  body: string;
  audience?: Announcement["audience"];
  severity?: Announcement["severity"];
  /** ISO date the announcement stops showing. */
  expiresAt?: string;
  photo?: string;
}): Promise<Announcement> {
  return request<Announcement>("/api/announcements", { method: "POST", body: JSON.stringify(input) });
}

/** Withdraw rather than delete, so the publication record survives. */
export async function setAnnouncementActive(id: string, active: boolean): Promise<Announcement> {
  return request<Announcement>(`/api/announcements/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ active }),
  });
}

/** Delete for good (the audit trail keeps the admin's "deleted" entry). */
export async function deleteAnnouncement(id: string): Promise<void> {
  await request<{ id: string }>(`/api/announcements/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function listAudit(limit = 50): Promise<AuditEntry[]> {
  return request<AuditEntry[]>(`/api/audit?limit=${limit}`);
}

/** Append-only: the service exposes no update or delete for audit entries. */
export async function recordAudit(action: string, target: string): Promise<AuditEntry> {
  return request<AuditEntry>("/api/audit", { method: "POST", body: JSON.stringify({ action, target }) });
}
