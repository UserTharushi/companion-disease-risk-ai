import { AppointmentModel, ClinicModel, SurgeonModel, TimeSlotModel } from "../models/clinic.models";
import { recipientLanguage, type NotifyLanguage } from "./notify-i18n";
import { ClinicReviewModel } from "../models/clinic-review.models";

/**
 * "Your appointment is coming up" reminders.
 *
 * Owners were told when a vet cancelled, but nothing reminded them of a visit
 * that was still on. Each confirmed appointment starting within the next
 * REMIND_HOURS gets one reminder; the dedupeKey makes repeated runs harmless.
 */

const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004";
const PET_SERVICE_URL = process.env.PET_SERVICE_URL || "http://localhost:4002";
const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";
const REMIND_HOURS = Math.max(1, Number(process.env.APPOINTMENT_REMINDER_HOURS) || 24);
const TIME_ZONE = process.env.CLINIC_TIME_ZONE || "Asia/Colombo";

const COPY: Record<NotifyLanguage, { title: string; body: string; withVet: string; fallbackPet: string }> = {
  en: {
    title: "Appointment reminder",
    body: "{pet}'s appointment at {clinic} is on {when}.",
    withVet: " Your vet is {vet}.",
    fallbackPet: "Your pet",
  },
  si: {
    title: "හමුවීම් සිහිකැඳවීම",
    body: "{pet} ගේ {clinic} හි හමුව {when} ට ඇත.",
    withVet: " ඔබේ පශු වෛද්‍යවරයා {vet}.",
    fallbackPet: "ඔබේ සුරතලා",
  },
  ta: {
    title: "சந்திப்பு நினைவூட்டல்",
    body: "{clinic} இல் {pet} இன் சந்திப்பு {when} அன்று உள்ளது.",
    withVet: " உங்கள் மருத்துவர் {vet}.",
    fallbackPet: "உங்கள் செல்லப்பிராணி",
  },
};
const LOCALE: Record<NotifyLanguage, string> = { en: "en-GB", si: "si-LK", ta: "ta-LK" };

export async function petName(petId: string): Promise<string | null> {
  try {
    const res = await fetch(`${PET_SERVICE_URL}/api/pets/${encodeURIComponent(petId)}`, { headers: { "x-service-key": SERVICE_KEY } });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { name?: string } };
    return body.data?.name || null;
  } catch {
    return null;
  }
}

/** Send any reminders that are due. Returns how many were sent. */
export async function sendAppointmentReminders(now = Date.now()): Promise<number> {
  const appointments = await AppointmentModel.find({ status: "confirmed" }).lean();
  if (!appointments.length) return 0;
  const slots = await TimeSlotModel.find({ _id: { $in: appointments.map((a) => a.slotId) } }).lean();
  const slotAt = new Map(slots.map((s) => [String(s._id), Date.parse(s.datetime)]));
  const due = appointments.filter((a) => {
    const at = slotAt.get(a.slotId);
    return at !== undefined && !Number.isNaN(at) && at > now && at <= now + REMIND_HOURS * 3_600_000;
  });

  let sent = 0;
  for (const appt of due) {
    try {
      const [lang, pet, clinic, surgeon] = await Promise.all([
        recipientLanguage(appt.ownerId),
        petName(appt.petId),
        ClinicModel.findById(appt.clinicId).select("name").lean(),
        SurgeonModel.findById(appt.surgeonId).select("name").lean(),
      ]);
      const language: NotifyLanguage = lang === "si" || lang === "ta" ? lang : "en";
      const copy = COPY[language];
      const when = new Date(slotAt.get(appt.slotId)!).toLocaleString(LOCALE[language], {
        timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
      }).replace(/\s/g, " ");
      const body = copy.body
        .replace("{pet}", pet || copy.fallbackPet)
        .replace("{clinic}", clinic?.name || "the clinic")
        .replace("{when}", when) + (surgeon?.name ? copy.withVet.replace("{vet}", surgeon.name) : "");
      const res = await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: appt.ownerId,
          type: "appointment_reminder",
          title: copy.title,
          body,
          petId: appt.petId,
          urgency: "normal",
          // One reminder per appointment, however often the job runs.
          dedupeKey: `appointment_reminder:${String(appt._id)}:${appt.slotId}`,
        }),
      });
      if (res.ok) sent += 1;
    } catch (err) {
      console.warn("[clinic-service] appointment reminder failed", String(appt._id), err);
    }
  }
  return sent;
}

/**
 * "How was the visit?" — once per confirmed appointment, a few hours after it
 * (between REVIEW_PROMPT_AFTER_HOURS and two days later), unless the owner has
 * already reviewed it. Opens the owner's appointments, where the visit has a
 * Rate button. The dedupeKey makes repeated runs harmless.
 */
const REVIEW_PROMPT_AFTER_HOURS = 3;
const REVIEW_COPY: Record<NotifyLanguage, { title: string; body: string; fallbackPet: string }> = {
  en: { title: "How was the visit?", body: "Rate {pet}'s visit to {clinic}. Your review helps other pet owners choose a clinic.", fallbackPet: "your pet" },
  si: { title: "හමුව කෙසේද?", body: "{clinic} වෙත {pet} ගේ හමුව ශ්‍රේණිගත කරන්න. ඔබගේ සමාලෝචනය වෙනත් හිමිකරුවන්ට ක්ලිනිකයක් තෝරා ගැනීමට උදව් වේ.", fallbackPet: "ඔබේ සුරතලා" },
  ta: { title: "சந்திப்பு எப்படி இருந்தது?", body: "{clinic} க்கு {pet} இன் வருகையை மதிப்பிடுங்கள். உங்கள் மதிப்புரை மற்ற உரிமையாளர்களுக்கு கிளினிக்கைத் தேர்வுசெய்ய உதவும்.", fallbackPet: "உங்கள் செல்லப்பிராணி" },
};

export async function sendVisitReviewPrompts(now = Date.now()): Promise<number> {
  const appointments = await AppointmentModel.find({ status: { $in: ["confirmed", "completed"] } }).lean();
  if (!appointments.length) return 0;
  const slots = await TimeSlotModel.find({ _id: { $in: appointments.map((a) => a.slotId) } }).select("datetime").lean();
  const slotAt = new Map(slots.map((s) => [String(s._id), Date.parse(s.datetime)]));
  const due = appointments.filter((a) => {
    const at = slotAt.get(a.slotId);
    return at !== undefined && !Number.isNaN(at) && now - at >= REVIEW_PROMPT_AFTER_HOURS * 3_600_000 && now - at <= 48 * 3_600_000;
  });
  if (!due.length) return 0;
  const reviewed = new Set((await ClinicReviewModel.find({ appointmentId: { $in: due.map((a) => String(a._id)) } }).select("appointmentId").lean()).map((r) => r.appointmentId));

  let sent = 0;
  for (const appt of due) {
    if (reviewed.has(String(appt._id))) continue;
    try {
      const [lang, pet, clinic] = await Promise.all([
        recipientLanguage(appt.ownerId),
        petName(appt.petId),
        ClinicModel.findById(appt.clinicId).select("name").lean(),
      ]);
      const language: NotifyLanguage = lang === "si" || lang === "ta" ? lang : "en";
      const copy = REVIEW_COPY[language];
      const res = await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: appt.ownerId,
          type: "clinic_review_prompt",
          title: copy.title,
          body: copy.body.replace("{pet}", pet || copy.fallbackPet).replace("{clinic}", clinic?.name || "the clinic"),
          petId: appt.petId,
          urgency: "low",
          data: { appointmentId: String(appt._id), clinicId: appt.clinicId },
          dedupeKey: `clinic_review_prompt:${String(appt._id)}`,
        }),
      });
      if (res.ok) sent += 1;
    } catch (err) {
      console.warn("[clinic-service] review prompt failed", String(appt._id), err);
    }
  }
  return sent;
}

/**
 * A doctor's rules changed (a day off, a new break, shorter hours) and a time
 * someone has already booked is no longer inside them. The booking itself is
 * never touched, so the owner is told once to check with the clinic or move
 * the visit, instead of turning up to find the doctor away.
 */
const CONFLICT_COPY: Record<NotifyLanguage, { title: string; body: string; fallbackPet: string }> = {
  en: {
    title: "Please check your visit time",
    body: "{vet} may not be available on {when} at {clinic}, when {pet}'s visit is booked. Please contact the clinic or choose another time in My appointments.",
    fallbackPet: "your pet",
  },
  si: {
    title: "කරුණාකර ඔබේ හමුවීම් වේලාව පරීක්ෂා කරන්න",
    body: "{pet} ගේ හමුව වෙන් කර ඇති {when} දින {clinic} හි {vet} සිටිය නොහැකි විය හැක. කරුණාකර ක්ලිනිකය අමතන්න හෝ මගේ හමුවීම් තුළ වෙනත් වේලාවක් තෝරන්න.",
    fallbackPet: "ඔබේ සුරතලා",
  },
  ta: {
    title: "உங்கள் வருகை நேரத்தைச் சரிபார்க்கவும்",
    body: "{pet} இன் வருகை பதிவு செய்யப்பட்ட {when} அன்று {clinic} இல் {vet} இருக்காமல் போகலாம். கிளினிக்கைத் தொடர்பு கொள்ளவும் அல்லது எனது சந்திப்புகளில் வேறு நேரத்தைத் தேர்ந்தெடுக்கவும்.",
    fallbackPet: "உங்கள் செல்லப்பிராணி",
  },
};

export async function notifyScheduleConflicts(surgeonId: string, slots: Array<{ _id: unknown; datetime: string }>): Promise<number> {
  if (!slots.length) return 0;
  const appointments = await AppointmentModel.find({
    slotId: { $in: slots.map((s) => String(s._id)) },
    status: { $in: ["pending", "confirmed"] },
  }).lean();
  if (!appointments.length) return 0;
  const slotAt = new Map(slots.map((s) => [String(s._id), Date.parse(s.datetime)]));
  const surgeon = await SurgeonModel.findById(surgeonId).select("name").lean();
  let sent = 0;
  for (const appt of appointments) {
    try {
      const [lang, pet, clinic] = await Promise.all([
        recipientLanguage(appt.ownerId),
        petName(appt.petId),
        ClinicModel.findById(appt.clinicId).select("name").lean(),
      ]);
      const language: NotifyLanguage = lang === "si" || lang === "ta" ? lang : "en";
      const copy = CONFLICT_COPY[language];
      const when = new Date(slotAt.get(appt.slotId)!).toLocaleString(LOCALE[language], {
        timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
      }).replace(/\s/g, " ");
      const res = await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: appt.ownerId,
          type: "appointment_schedule_conflict",
          title: copy.title,
          body: copy.body
            .replace("{vet}", surgeon?.name || "The doctor")
            .replace("{when}", when)
            .replace("{clinic}", clinic?.name || "the clinic")
            .replace("{pet}", pet || copy.fallbackPet),
          petId: appt.petId,
          urgency: "high",
          // Once per booking and time, however often the rules are saved.
          dedupeKey: `appointment_schedule_conflict:${String(appt._id)}:${appt.slotId}`,
        }),
      });
      if (res.ok) sent += 1;
    } catch (err) {
      console.warn("[clinic-service] schedule-conflict notice failed", String(appt._id), err);
    }
  }
  return sent;
}
