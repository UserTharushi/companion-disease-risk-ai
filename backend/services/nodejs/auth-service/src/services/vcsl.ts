import { Schema, model } from "mongoose";

/**
 * A local copy of the Veterinary Council of Sri Lanka (VCSL) public register,
 * used to verify veterinarians at sign-up without an administrator.
 *
 * VCSL is the statutory register (Veterinary Surgeons and Practitioners Act
 * No. 46 of 1956); only VCSL-registered vets may practise. It publishes the
 * register at https://www.slvetcouncil.org/members (name, qualification and
 * registration number, 25 per page) but offers no API, so the pages are read
 * politely — one request every few seconds — once a week.
 *
 * Limitation, by design stated rather than hidden: the register is public, so
 * a match proves the registration number belongs to a vet of that name, not
 * that the person signing up is that vet. Hence one account per number, an
 * optional certificate photo, and admins can still deactivate the account.
 */

const BASE = process.env.VCSL_REGISTER_URL || "https://www.slvetcouncil.org/members";
const PAGE_DELAY_MS = Math.max(500, Number(process.env.VCSL_PAGE_DELAY_MS) || 3000);
const SYNC_EVERY_MS = 7 * 24 * 3_600_000;
const MAX_PAGES = 200;

export interface VcslRegistrant {
  regNo: string;
  name: string;
  qualification: string;
  syncedAt: Date;
}

const registrantSchema = new Schema<VcslRegistrant>(
  {
    regNo: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    qualification: { type: String, default: "" },
    syncedAt: { type: Date, required: true },
  },
  { collection: "vcsl_registrants" },
);
export const VcslRegistrantModel = model<VcslRegistrant>("VcslRegistrant", registrantSchema);

const syncSchema = new Schema<{ _id: string; lastSyncAt?: Date; lastCount?: number; lastError?: string; running?: boolean }>(
  { _id: String, lastSyncAt: Date, lastCount: Number, lastError: String, running: Boolean },
  { collection: "vcsl_sync" },
);
const VcslSyncModel = model("VcslSync", syncSchema);

const decode = (s: string) => s
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/\s+/g, " ").trim();

/** Members on one register page. Each card: <h4>Name</h4> Qualification<br> Reg. No: 123 */
export function parseRegisterPage(html: string): Array<{ regNo: string; name: string; qualification: string }> {
  const out: Array<{ regNo: string; name: string; qualification: string }> = [];
  const re = /<h4[^>]*>([\s\S]*?)<\/h4>([\s\S]*?)Reg\.?\s*No\.?\s*:?\s*(\d+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const name = decode(m[1]);
    if (name) out.push({ name, qualification: decode(m[2]), regNo: m[3] });
  }
  return out;
}

function lastPage(html: string): number {
  const pages = [...html.matchAll(/members\/index\/page\/(\d+)/g)].map((x) => Number(x[1]));
  return Math.min(MAX_PAGES, Math.max(1, ...pages));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One page, retried: the site answers the odd request with a 500 that works a moment later. */
async function fetchPage(page: number): Promise<string> {
  const url = page === 1 ? BASE : `${BASE.replace(/\/$/, "")}/index/page/${page}`;
  let lastError: Error = new Error("unreachable");
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "SathSuwa-VetVerification/1.0 (academic project; weekly register check)" } });
      if (res.ok) return await res.text();
      lastError = new Error(`VCSL register returned ${res.status} for page ${page}`);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
    if (attempt < 3) await sleep(attempt * 10_000);
  }
  throw lastError;
}

/** Read the whole register and replace the local copy. Safe to call while one is running (it no-ops). */
export async function syncVcslRegister(): Promise<{ count: number } | { skipped: true }> {
  const lock = await VcslSyncModel.findOneAndUpdate(
    { _id: "vcsl", running: { $ne: true } },
    { $set: { running: true } },
    { upsert: true, new: true },
  ).catch(() => null);
  if (!lock) return { skipped: true };
  try {
    const first = await fetchPage(1);
    const total = lastPage(first);
    const rows = parseRegisterPage(first);
    for (let page = 2; page <= total; page += 1) {
      await sleep(PAGE_DELAY_MS);
      rows.push(...parseRegisterPage(await fetchPage(page)));
    }
    // A broken page layout must not wipe a good copy.
    if (rows.length < 50) throw new Error(`Only ${rows.length} entries read; keeping the previous copy`);
    const now = new Date();
    await VcslRegistrantModel.bulkWrite(rows.map((r) => ({
      updateOne: { filter: { regNo: r.regNo }, update: { $set: { ...r, syncedAt: now } }, upsert: true },
    })));
    // Drop anyone no longer on the register.
    await VcslRegistrantModel.deleteMany({ syncedAt: { $lt: now } });
    await VcslSyncModel.updateOne({ _id: "vcsl" }, { $set: { lastSyncAt: now, lastCount: rows.length, lastError: "", running: false } });
    console.log(`[auth-service] VCSL register synced: ${rows.length} vets`);
    return { count: rows.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await VcslSyncModel.updateOne({ _id: "vcsl" }, { $set: { lastError: message, running: false } });
    console.warn(`[auth-service] VCSL register sync failed: ${message}`);
    throw err;
  }
}

export async function vcslStatus() {
  const [state, count] = await Promise.all([VcslSyncModel.findById("vcsl").lean(), VcslRegistrantModel.countDocuments()]);
  return { lastSyncAt: state?.lastSyncAt ?? null, count, lastError: state?.lastError || null, running: Boolean(state?.running) };
}

// ── Name matching ────────────────────────────────────────────────────────

const TITLES = new Set(["dr", "doctor", "prof", "mr", "mrs", "ms", "miss", "rev", "vet"]);
const tokens = (name: string) => name
  .toLowerCase()
  .normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z\s.]/g, " ")
  .replace(/\./g, " ")
  .split(/\s+/)
  .filter((t) => t && !TITLES.has(t));

/**
 * Does the name typed at sign-up fit the register entry? Every full word typed
 * must appear in the registered name, every initial must start one of its
 * words, and at least one full word must match — so "A. M. Mukthar",
 * "Mukthar Zamana" and "Dr Zamana Mukthar" all fit "Zamana Amanie Mohammed
 * Mukthar Mukthar", but "Mukthar Silva" does not.
 */
export function namesMatch(entered: string, registered: string): boolean {
  const reg = tokens(registered);
  const typed = tokens(entered);
  if (!typed.length || !reg.length) return false;
  const words = typed.filter((t) => t.length > 1);
  const initials = typed.filter((t) => t.length === 1);
  if (!words.length) return false;
  return words.every((w) => reg.includes(w)) && initials.every((i) => reg.some((r) => r.startsWith(i)));
}

/** Registry entry for a number if the typed name fits it; null otherwise. */
export async function verifyAgainstRegister(regNo: string, name: string): Promise<VcslRegistrant | null> {
  const clean = String(regNo).replace(/\D/g, "");
  if (!clean) return null;
  const entry = await VcslRegistrantModel.findOne({ regNo: clean }).lean();
  return entry && namesMatch(name, entry.name) ? entry : null;
}

/**
 * Live check for the sign-up form. Returns only a status, never the registered
 * name: the name typed by the person is the identity check, so the register's
 * name must not be handed out for a number. The qualification is returned only
 * on a full match, to prefill "Specialization".
 */
export async function checkRegistration(regNo: string, name: string, taken: boolean): Promise<{ status: "match" | "name_mismatch" | "not_found" | "in_use"; qualification?: string }> {
  const clean = String(regNo).replace(/\D/g, "");
  if (!clean) return { status: "not_found" };
  if (taken) return { status: "in_use" };
  const entry = await VcslRegistrantModel.findOne({ regNo: clean }).lean();
  if (!entry) return { status: "not_found" };
  if (!namesMatch(name, entry.name)) return { status: "name_mismatch" };
  return { status: "match", qualification: entry.qualification || undefined };
}

/** Weekly sync; also on start-up when the copy is missing or stale. VCSL_SYNC=false disables. */
export function startVcslSync() {
  if (process.env.VCSL_SYNC === "false") return;
  const due = async () => {
    const state = await VcslSyncModel.findById("vcsl").lean().catch(() => null);
    const count = await VcslRegistrantModel.estimatedDocumentCount().catch(() => 0);
    const stale = !state?.lastSyncAt || Date.now() - new Date(state.lastSyncAt).getTime() > SYNC_EVERY_MS;
    if (stale || count === 0) await syncVcslRegister().catch(() => undefined);
  };
  // Clear a lock left by a restart mid-sync, then check.
  void VcslSyncModel.updateOne({ _id: "vcsl" }, { $set: { running: false } }).catch(() => undefined)
    .then(() => setTimeout(() => void due(), 15_000));
  setInterval(() => void due(), 12 * 3_600_000);
}
