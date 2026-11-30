import { CalendarCheck, CircleCheck, Clock, X, type LucideIcon } from "lucide-react";

export type ApptGroup = "upcoming" | "past" | "cancelled";

/**
 * The status a visit shows in its own section ("SathSuwā Veterinary Appointments nn.png"): Upcoming in Upcoming
 * (a request the clinic hasn't confirmed yet adds `waiting`), Reviewed / Visited in Past — or Not confirmed for a
 * request whose time passed without the clinic confirming it — and Cancelled in Cancelled.
 */
export function sectionStatus(a: { status: string; reviewId?: string }, group: ApptGroup): {
  key: string; icon: LucideIcon; cls: string; waiting?: boolean;
} {
  if (group === "cancelled") return { key: "oaSt_cancelled", icon: X, cls: RED };
  if (group === "past") {
    if (a.reviewId) return { key: "crReviewed", icon: CircleCheck, cls: GREEN };
    return a.status === "completed" || a.status === "confirmed"
      ? { key: "oaSt_visited", icon: CircleCheck, cls: GREY }
      : { key: "oaSt_notConfirmed", icon: Clock, cls: GREY };
  }
  return { key: "oaF_upcoming", icon: CalendarCheck, cls: GREEN, waiting: a.status === "pending" };
}

const GREEN = "bg-[#dff5ee] text-[#156b55] dark:bg-success/15 dark:text-success-fg";
const GREY = "bg-[#eceff1] text-[#6b7a88] dark:bg-surface-tertiary dark:text-accent-subtle";
const RED = "bg-[#fde8e8] text-[#c62828] dark:bg-danger-light dark:text-danger-fg";

/** The town at the end of an address ("…, Kurunagala"), for the clinic's second line. */
export function townOf(address?: string) {
  const parts = (address ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1 && /^sri lanka$/i.test(parts[parts.length - 1])) parts.pop();
  return parts.length > 1 ? parts[parts.length - 1] : "";
}
