import { ApprovalModel, TicketModel } from "./models/admin.models";

/**
 * Background jobs for admin-service (hourly; AUTO_JOBS=false turns them off):
 *  - remind every active admin when sign-up / clinic requests or support
 *    tickets have waited more than a day (one notice per kind, admin and day,
 *    so it repeats daily only while something is still waiting);
 *  - clear approved / rejected requests from the Approvals list 90 days after
 *    the decision (`hiddenAt`, the record and the audit entry stay).
 */
const HOUR = 3_600_000;
const WAIT_MS = 24 * HOUR;
const CLEAR_AFTER_MS = 90 * 24 * HOUR;

const AUTH_SERVICE_URL = (process.env.AUTH_SERVICE_URL || "http://localhost:4001").replace(/\/$/, "");
const NOTIFICATION_SERVICE_URL = (process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004").replace(/\/$/, "");
const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";

type Lang = "en" | "si" | "ta";
type Kind = "admin_overdue_approvals" | "admin_overdue_tickets";

const COPY: Record<Kind, Record<Lang, { title: string; body: string }>> = {
  admin_overdue_approvals: {
    en: { title: "Requests waiting over a day", body: "{n} sign-up or clinic request(s) have waited more than 24 hours for a decision." },
    si: { title: "දිනකට වැඩි කාලයක් රැඳී ඇති ඉල්ලීම්", body: "ලියාපදිංචි හෝ සායන ඉල්ලීම් {n}ක් පැය 24කට වඩා තීරණයක් සඳහා රැඳී ඇත." },
    ta: { title: "ஒரு நாளுக்கு மேல் காத்திருக்கும் கோரிக்கைகள்", body: "{n} பதிவு அல்லது மருத்துவமனைக் கோரிக்கை(கள்) 24 மணி நேரத்துக்கு மேல் முடிவுக்காகக் காத்திருக்கின்றன." },
  },
  admin_overdue_tickets: {
    en: { title: "Support tickets waiting", body: "{n} support ticket(s) have been open for more than 24 hours without a reply." },
    si: { title: "රැඳී ඇති සහාය ටිකට්", body: "සහාය ටිකට් {n}ක් පැය 24කට වඩා පිළිතුරක් නොමැතිව විවෘතව ඇත." },
    ta: { title: "காத்திருக்கும் உதவிச் சீட்டுகள்", body: "{n} உதவிச் சீட்டு(கள்) 24 மணி நேரத்துக்கு மேல் பதில் இல்லாமல் திறந்துள்ளன." },
  },
};

async function activeAdmins(): Promise<string[]> {
  const res = await fetch(`${AUTH_SERVICE_URL}/api/auth/admins`, { headers: { "x-service-key": SERVICE_KEY } });
  if (!res.ok) return [];
  return ((await res.json()) as { data?: { ids?: string[] } }).data?.ids ?? [];
}

async function languageOf(uid: string): Promise<Lang> {
  try {
    const res = await fetch(`${AUTH_SERVICE_URL}/api/auth/users/${encodeURIComponent(uid)}/language`, { headers: { "x-service-key": SERVICE_KEY } });
    const value = res.ok ? ((await res.json()) as { data?: { language?: string } }).data?.language : undefined;
    return value === "si" || value === "ta" ? value : "en";
  } catch {
    return "en";
  }
}

async function remind(admins: string[], kind: Kind, count: number) {
  if (!count) return;
  const day = new Date().toISOString().slice(0, 10);
  await Promise.all(admins.map(async (adminId) => {
    const copy = COPY[kind][await languageOf(adminId)];
    await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: adminId,
        type: kind,
        title: copy.title,
        body: copy.body.replace("{n}", String(count)),
        data: { count },
        dedupeKey: `${kind}:${adminId}:${day}`,
      }),
    }).catch(() => undefined);
  }));
}

export async function remindOverdueWork() {
  const cutoff = new Date(Date.now() - WAIT_MS);
  const [approvals, tickets] = await Promise.all([
    ApprovalModel.countDocuments({ status: "pending", submittedAt: { $lt: cutoff.toISOString() } }),
    TicketModel.countDocuments({ status: "open", createdAt: { $lt: cutoff } }),
  ]);
  if (!approvals && !tickets) return 0;
  const admins = await activeAdmins();
  await remind(admins, "admin_overdue_approvals", approvals);
  await remind(admins, "admin_overdue_tickets", tickets);
  return approvals + tickets;
}

export async function clearOldDecisions() {
  const cutoff = new Date(Date.now() - CLEAR_AFTER_MS).toISOString();
  const result = await ApprovalModel.updateMany(
    { status: { $in: ["approved", "rejected"] }, hiddenAt: { $exists: false }, decidedAt: { $lt: cutoff } },
    { $set: { hiddenAt: new Date().toISOString() } },
  );
  return result.modifiedCount;
}

async function run() {
  try {
    const waiting = await remindOverdueWork();
    if (waiting) console.log(`[admin-service] reminded admins about ${waiting} item(s) waiting over 24h`);
    const cleared = await clearOldDecisions();
    if (cleared) console.log(`[admin-service] cleared ${cleared} decided request(s) older than 90 days`);
  } catch (err) {
    console.warn("[admin-service] job failed", err);
  }
}

export function startJobs() {
  if (process.env.AUTO_JOBS === "false") return;
  setTimeout(() => void run(), 30_000);
  setInterval(() => void run(), HOUR);
  console.log("[admin-service] background jobs: overdue reminders and 90-day approval clean-up hourly");
}
