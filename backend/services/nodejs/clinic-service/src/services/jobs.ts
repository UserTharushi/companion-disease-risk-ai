import { generateAllSlots } from "./slots";
import { sendAppointmentReminders, sendVisitReviewPrompts } from "./reminders";
import { expireUnpaidOrders, remindWaitingSlips } from "../routes/shop.routes";

/**
 * Background jobs for clinic-service: generate bookable slots from opening
 * hours (every 6 hours) and send appointment reminders (every hour). Both are
 * idempotent, so overlapping or repeated runs are harmless. AUTO_JOBS=false
 * turns them off (e.g. for tests).
 */
const HOUR = 3_600_000;

async function runSlots() {
  try {
    const { added, removed } = await generateAllSlots();
    if (added || removed) console.log(`[clinic-service] slots: ${added} added, ${removed} old unbooked removed`);
  } catch (err) {
    console.warn("[clinic-service] slot job failed", err);
  }
}

async function runReminders() {
  try {
    const sent = await sendAppointmentReminders();
    if (sent) console.log(`[clinic-service] appointment reminders sent: ${sent}`);
    const prompts = await sendVisitReviewPrompts();
    if (prompts) console.log(`[clinic-service] visit review prompts sent: ${prompts}`);
  } catch (err) {
    console.warn("[clinic-service] reminder job failed", err);
  }
}

async function runShop() {
  try {
    const expired = await expireUnpaidOrders();
    if (expired) console.log(`[clinic-service] shop: ${expired} unpaid order(s) cancelled, stock returned`);
    const slips = await remindWaitingSlips();
    if (slips) console.log(`[clinic-service] shop: admins reminded about ${slips} slip(s) waiting over 24h`);
  } catch (err) {
    console.warn("[clinic-service] shop job failed", err);
  }
}

export function startJobs() {
  if (process.env.AUTO_JOBS === "false") return;
  // Give MongoDB and the other services a moment after start-up.
  setTimeout(() => { void runSlots(); void runReminders(); void runShop(); }, 20_000);
  setInterval(() => void runSlots(), 6 * HOUR);
  setInterval(() => void runReminders(), HOUR);
  setInterval(() => void runShop(), HOUR);
  console.log("[clinic-service] background jobs: slots every 6h, reminders and unpaid-order expiry hourly");
}
