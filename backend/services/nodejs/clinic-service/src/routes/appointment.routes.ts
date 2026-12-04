import { Router, type Request } from "express";
import { ClinicReviewModel } from "../models/clinic-review.models";
import { visitHappened } from "./clinic-review.routes";
import { AppointmentModel, ClinicModel, PetAccessGrantModel, SurgeonModel, TimeSlotModel, grantAccessForAppointment } from "../models/clinic.models";
import { sendSms } from "../services/sms";
import { PetStayModel } from "../models/boarding.models";
import { ShopRecommendationModel } from "../models/shop.models";
import { petName } from "../services/reminders";
import { petFor } from "../services/pet-access";
import { notifyCopy, reasonLine, recipientLanguage } from "../services/notify-i18n";

const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";

export const appointmentRouter = Router();

// Identity headers stamped by the api-gateway from a verified JWT
function identity(req: Request): { uid: string; role: string } | null {
  const uid = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  if (typeof uid === "string" && uid) {
    return { uid, role: typeof role === "string" ? role : "owner" };
  }
  return null;
}

/**
 * Surgeon listings belonging to a veterinarian's auth account.
 *
 * A vet may only see and act on appointments booked with their own listing.
 * Appointments were unfiltered for staff, so every vet saw every booking on the
 * platform — including other clinics' — along with the owner's name and phone
 * number, which are resolved for staff callers below.
 *
 * Inquiries already worked this way; appointments were missed.
 */
async function surgeonIdsForVet(uid: string): Promise<string[]> {
  const surgeons = await SurgeonModel.find({ userId: uid }).select("_id").lean();
  return surgeons.map((surgeon) => String(surgeon._id));
}

function mapAppointment(appointment: any) {
  return {
    id: appointment._id.toString(),
    ownerId: appointment.ownerId,
    petId: appointment.petId,
    clinicId: appointment.clinicId,
    surgeonId: appointment.surgeonId,
    slotId: appointment.slotId,
    status: appointment.status,
    notes: appointment.notes,
    cancelReason: appointment.cancelReason || undefined,
    createdAt: appointment.createdAt,
  };
}

async function releaseSlot(slotId: string | undefined) {
  if (!slotId) return;
  const slot = await TimeSlotModel.findById(slotId);
  if (!slot) return;
  slot.isBooked = false;
  await slot.save();
}

const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:4004";
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:4001";

/**
 * Look up owner display names for a set of appointments.
 *
 * Returns an empty map on failure so the appointment list still renders - a
 * missing owner name is a presentation gap, not a reason to fail the request.
 */
export async function resolveOwners(ids: string[]): Promise<Map<string, { name: string; phone: string }>> {
  const result = new Map<string, { name: string; phone: string }>();
  if (!ids.length) return result;
  try {
    const response = await fetch(`${AUTH_SERVICE_URL}/api/auth/users/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-service-key": SERVICE_KEY },
      body: JSON.stringify({ ids }),
    });
    if (!response.ok) return result;
    const body = await response.json() as { data?: Array<{ id: string; name: string; phone: string }> };
    for (const row of body.data ?? []) result.set(row.id, { name: row.name, phone: row.phone });
  } catch (err) {
    console.warn("[clinic-service] owner name lookup failed", err);
  }
  return result;
}

/**
 * Tell the owner when their appointment changes.
 *
 * Cancelling or moving a booking previously updated the record and released the
 * slot but told nobody, so an owner whose vet became unavailable would still
 * travel to the clinic. Fire-and-forget: notification failure must never fail
 * the appointment change itself.
 */
async function notifyOwner(params: {
  ownerId: string;
  appointmentId: string;
  type: "appointment_cancelled" | "appointment_rescheduled";
  reason?: string;
}) {
  if (!params.ownerId) return;
  try {
    // Written in the owner's own language — an English notice about a cancelled
    // appointment is of little use to someone using the app in Sinhala.
    const language = await recipientLanguage(params.ownerId);
    const copy = notifyCopy(params.type, language);
    const title = copy.title;
    const body = params.reason ? `${copy.body}
${reasonLine(language, params.reason)}` : copy.body;
    await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: params.ownerId,
        type: params.type,
        title,
        body,
        urgency: "high",
        // One notice per appointment per transition, so a retry cannot spam.
        dedupeKey: `${params.type}:${params.appointmentId}`,
      }),
    });
  } catch (err) {
    console.warn("[clinic-service] owner notification failed", err);
  }
}

/**
 * Text the owner about their booking (Notify.lk; log-only until configured):
 * pet, doctor, clinic, date and time, in the owner's language. Fire-and-forget.
 */
type SmsKind = "booked" | "confirmed" | "cancelled" | "rescheduled";
const SMS_COPY: Record<"en" | "si" | "ta", Record<SmsKind, string>> = {
  en: {
    booked: "SathSuwa: Booking request received for {pet} with {vet} at {clinic} on {when}. We'll text you when the clinic confirms.",
    confirmed: "SathSuwa: Appointment CONFIRMED for {pet} with {vet} at {clinic} on {when}. Please arrive 10 minutes early.",
    cancelled: "SathSuwa: {pet}'s appointment with {vet} at {clinic} on {when} was cancelled by the clinic.{reason} You can book another time in the app.",
    rescheduled: "SathSuwa: {pet}'s appointment with {vet} at {clinic} is now on {when}.",
  },
  si: {
    booked: "SathSuwa: {clinic} හි {vet} සමඟ {when} ට {pet} සඳහා වෙන්කිරීමේ ඉල්ලීම ලැබුණි. ක්ලිනිකය තහවුරු කළ විට අපි දන්වන්නෙමු.",
    confirmed: "SathSuwa: {clinic} හි {vet} සමඟ {when} ට {pet} ගේ හමුව තහවුරුයි. කරුණාකර විනාඩි 10කට පෙර පැමිණෙන්න.",
    cancelled: "SathSuwa: {clinic} හි {vet} සමඟ {when} ට තිබූ {pet} ගේ හමුව ක්ලිනිකය අවලංගු කළා.{reason} යෙදුමෙන් වෙනත් වේලාවක් වෙන් කරන්න.",
    rescheduled: "SathSuwa: {clinic} හි {vet} සමඟ {pet} ගේ හමුව දැන් {when} ට ය.",
  },
  ta: {
    booked: "SathSuwa: {clinic} இல் {vet} உடன் {when} அன்று {pet}-க்கான முன்பதிவு கோரிக்கை பெறப்பட்டது. கிளினிக் உறுதிப்படுத்தியதும் தெரிவிப்போம்.",
    confirmed: "SathSuwa: {clinic} இல் {vet} உடன் {when} அன்று {pet}-இன் சந்திப்பு உறுதிசெய்யப்பட்டது. 10 நிமிடங்களுக்கு முன் வரவும்.",
    cancelled: "SathSuwa: {clinic} இல் {vet} உடன் {when} அன்று இருந்த {pet}-இன் சந்திப்பை கிளினிக் ரத்து செய்தது.{reason} செயலியில் வேறு நேரத்தைப் பதிவு செய்யலாம்.",
    rescheduled: "SathSuwa: {clinic} இல் {vet} உடன் {pet}-இன் சந்திப்பு இப்போது {when} அன்று.",
  },
};
const SMS_LOCALE = { en: "en-GB", si: "si-LK", ta: "ta-LK" } as const;
const SMS_TIME_ZONE = process.env.CLINIC_TIME_ZONE || "Asia/Colombo";

async function appointmentSms(appointment: { ownerId: string; petId: string; clinicId: string; surgeonId: string; slotId: string; cancelReason?: string }, kind: SmsKind) {
  try {
    const [owners, lang, pet, clinic, surgeon, slot] = await Promise.all([
      resolveOwners([appointment.ownerId]),
      recipientLanguage(appointment.ownerId),
      petName(appointment.petId),
      ClinicModel.findById(appointment.clinicId).select("name").lean().catch(() => null),
      SurgeonModel.findById(appointment.surgeonId).select("name").lean().catch(() => null),
      TimeSlotModel.findById(appointment.slotId).select("datetime").lean().catch(() => null),
    ]);
    const phone = owners.get(appointment.ownerId)?.phone;
    if (!phone || !slot) return;
    const language = lang === "si" || lang === "ta" ? lang : "en";
    const when = new Date(slot.datetime).toLocaleString(SMS_LOCALE[language], {
      timeZone: SMS_TIME_ZONE, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
    }).replace(/\s/g, " ");
    const reason = kind === "cancelled" && appointment.cancelReason ? ` (${appointment.cancelReason.slice(0, 80)})` : "";
    const message = SMS_COPY[language][kind]
      .replace("{pet}", pet || (language === "en" ? "your pet" : language === "si" ? "ඔබේ සුරතලා" : "உங்கள் செல்லப்பிராணி"))
      .replace("{vet}", surgeon?.name || "the vet")
      .replace("{clinic}", clinic?.name || "the clinic")
      .replace("{when}", when)
      .replace("{reason}", reason);
    await sendSms(phone, message);
  } catch (err) {
    console.warn("[clinic-service] booking SMS failed", err);
  }
}

/**
 * In-app (and, when switched on, push) notices for two moments that had none:
 * the owner's visit was confirmed, and a vet got a new booking request. Each
 * names the pet, vet, clinic and time in the recipient's language.
 */
type BookingNotice = "confirmed" | "requested" | "cancelled_by_owner";
const BOOKING_NOTICE: Record<"en" | "si" | "ta", Record<BookingNotice, { title: string; body: string }>> = {
  en: {
    confirmed: { title: "Appointment confirmed", body: "{pet}'s visit with {vet} at {clinic} is confirmed for {when}." },
    requested: { title: "New booking request", body: "{pet} was booked with you at {clinic} for {when}. Please confirm or decline it." },
    cancelled_by_owner: { title: "Visit cancelled by the owner", body: "{pet}'s visit at {clinic} on {when} was cancelled by the owner. The time is free again.{reason}" },
  },
  si: {
    confirmed: { title: "හමුව තහවුරුයි", body: "{clinic} හි {vet} සමඟ {pet} ගේ හමුව {when} ට තහවුරුයි." },
    requested: { title: "නව වෙන්කිරීමේ ඉල්ලීමක්", body: "{clinic} හි {when} ට {pet} ඔබ සමඟ වෙන් කර ඇත. කරුණාකර එය තහවුරු කරන්න හෝ ප්‍රතික්ෂේප කරන්න." },
    cancelled_by_owner: { title: "හිමිකරු හමුව අවලංගු කළා", body: "{clinic} හි {when} ට තිබූ {pet} ගේ හමුව හිමිකරු අවලංගු කළා. එම වේලාව නැවත නිදහස්.{reason}" },
  },
  ta: {
    confirmed: { title: "சந்திப்பு உறுதிசெய்யப்பட்டது", body: "{clinic} இல் {vet} உடன் {pet}-இன் வருகை {when} அன்று உறுதிசெய்யப்பட்டது." },
    requested: { title: "புதிய முன்பதிவு கோரிக்கை", body: "{clinic} இல் {when} அன்று {pet} உங்களிடம் பதிவு செய்யப்பட்டது. உறுதிப்படுத்தவும் அல்லது நிராகரிக்கவும்." },
    cancelled_by_owner: { title: "உரிமையாளர் வருகையை ரத்து செய்தார்", body: "{clinic} இல் {when} அன்று இருந்த {pet}-இன் வருகையை உரிமையாளர் ரத்து செய்தார். அந்த நேரம் மீண்டும் கிடைக்கிறது.{reason}" },
  },
};

async function notifyBooking(appointment: { _id: unknown; ownerId: string; petId: string; clinicId: string; surgeonId: string; slotId: string; cancelReason?: string }, kind: BookingNotice) {
  try {
    const [pet, clinic, surgeon, slot] = await Promise.all([
      petName(appointment.petId),
      ClinicModel.findById(appointment.clinicId).select("name").lean().catch(() => null),
      SurgeonModel.findById(appointment.surgeonId).select("name userId").lean().catch(() => null),
      TimeSlotModel.findById(appointment.slotId).select("datetime").lean().catch(() => null),
    ]);
    // The vet only hears about requests when the clinic listing is linked to their account.
    const recipient = kind === "confirmed" ? appointment.ownerId : (surgeon as { userId?: string } | null)?.userId;
    if (!recipient || !slot) return;
    const lang = await recipientLanguage(recipient);
    const language = lang === "si" || lang === "ta" ? lang : "en";
    const when = new Date(slot.datetime).toLocaleString(SMS_LOCALE[language], {
      timeZone: SMS_TIME_ZONE, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
    }).replace(/\s/g, " ");
    const copy = BOOKING_NOTICE[language][kind];
    const fill = (text: string) => text
      .replace("{pet}", pet || (language === "en" ? "Your pet" : language === "si" ? "ඔබේ සුරතලා" : "உங்கள் செல்லப்பிராணி"))
      .replace("{vet}", surgeon?.name || "the vet")
      .replace("{clinic}", clinic?.name || "the clinic")
      .replace("{when}", when)
      .replace("{reason}", kind === "cancelled_by_owner" && appointment.cancelReason ? ` "${appointment.cancelReason.slice(0, 120)}"` : "");
    await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: recipient,
        type: kind === "confirmed" ? "appointment_confirmed" : kind === "requested" ? "appointment_requested" : "appointment_cancelled_by_owner",
        title: copy.title,
        body: fill(copy.body),
        petId: appointment.petId,
        urgency: "normal",
        dedupeKey: `appointment_${kind}:${String(appointment._id)}:${appointment.slotId}`,
      }),
    });
  } catch (err) {
    console.warn("[clinic-service] booking notice failed", err);
  }
}

async function bookSlot(slotId: string) {
  const slot = await TimeSlotModel.findById(slotId);
  if (!slot) {
    throw new Error("Time slot not found");
  }
  if (slot.isBooked) {
    throw new Error("Time slot already booked");
  }
  // Filtering past slots out of the listing is presentation; this is the rule.
  // Without it a stale page, a cached response or a direct API call could still
  // book yesterday, and reschedule reuses this same path.
  const slotAt = Date.parse(slot.datetime);
  if (!Number.isNaN(slotAt) && slotAt <= Date.now()) {
    throw new Error("Time slot is in the past");
  }
  // Claim the slot in one conditional update. Checking `isBooked` and then
  // saving was two steps, so two owners booking the same time at the same
  // instant could both pass the check; now only one update can match.
  const claimed = await TimeSlotModel.updateOne({ _id: slot._id, isBooked: { $ne: true } }, { $set: { isBooked: true } });
  if (claimed.modifiedCount !== 1) {
    throw new Error("Time slot already booked");
  }
}

// An owner removes a finished visit (past, completed or cancelled) from their own list. The clinic's record,
// the vet's history and any review stay — only the owner's view changes. A visit still to come must be
// cancelled instead (that frees the slot).
appointmentRouter.post("/:appointmentId/remove", async (req, res, next) => {
  try {
    const user = identity(req);
    if (user?.role !== "owner") return res.status(403).json({ success: false, message: "Only the pet's owner can remove a visit" });
    const appointment = await AppointmentModel.findById(req.params.appointmentId).catch(() => null);
    if (!appointment || appointment.ownerId !== user.uid) return res.status(404).json({ success: false, message: "Appointment not found" });
    const slot = await TimeSlotModel.findById(appointment.slotId).select("datetime").lean().catch(() => null);
    const passed = !slot?.datetime || new Date(slot.datetime as unknown as string).getTime() < Date.now();
    if (appointment.status !== "cancelled" && appointment.status !== "completed" && !passed) {
      return res.status(409).json({ success: false, code: "appointment_upcoming", message: "Cancel an upcoming visit instead" });
    }
    appointment.ownerHidden = true;
    await appointment.save();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

appointmentRouter.get("/", async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.ownerId) filter.ownerId = String(req.query.ownerId);
    if (req.query.clinicId) filter.clinicId = String(req.query.clinicId);
    if (req.query.petId) filter.petId = String(req.query.petId);

    // Owners see only their own; vets only bookings made with their own surgeon
    // listing. Fail closed: a vet with no linked listing sees nothing.
    const user = identity(req);
    if (user?.role === "owner") {
      filter.ownerId = user.uid;
      filter.ownerHidden = { $ne: true };
    } else if (user?.role === "vet") {
      const mine = await surgeonIdsForVet(user.uid);
      if (!mine.length) return res.json({ success: true, data: [] });
      filter.surgeonId = { $in: mine };
    }

    const appointments = await AppointmentModel.find(filter).sort({ createdAt: -1 }).lean();
    const rows = appointments.map(mapAppointment);

    // The visit's date and time. Clients used to look it up in the clinic's
    // slot listing, which leaves out past slots — so a past visit showed its
    // slot id where the time belongs.
    const slots = await TimeSlotModel.find({ _id: { $in: rows.map((r) => r.slotId).filter(Boolean) } }).select("datetime").lean().catch(() => []);
    const when = new Map(slots.map((s) => [String(s._id), s.datetime]));
    for (const row of rows) (row as Record<string, unknown>).datetime = when.get(row.slotId) ?? null;

    // Owners: whether each past visit can be reviewed, or already was.
    if (user?.role === "owner") {
      const reviews = await ClinicReviewModel.find({ appointmentId: { $in: rows.map((r) => r.id) } }).select("appointmentId").lean().catch(() => []);
      const reviewed = new Map(reviews.map((r) => [r.appointmentId, String(r._id)]));
      for (const row of rows) {
        const reviewId = reviewed.get(row.id);
        (row as Record<string, unknown>).reviewId = reviewId;
        (row as Record<string, unknown>).canReview = !reviewId && visitHappened(row.status, (row as { datetime?: string | null }).datetime ?? null);
      }
    }

    // Staff need to know who is bringing the animal. Resolved here rather than
    // by the client so a vet only ever sees owners attached to appointments -
    // there is no endpoint they could use to enumerate accounts.
    if (user?.role === "vet" || user?.role === "admin") {
      const owners = await resolveOwners([...new Set(rows.map((r) => r.ownerId).filter(Boolean))]);
      for (const row of rows) {
        const owner = owners.get(row.ownerId);
        if (owner) {
          (row as Record<string, unknown>).ownerName = owner.name;
          (row as Record<string, unknown>).ownerPhone = owner.phone;
        }
      }
    }

    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

appointmentRouter.post("/", async (req, res, next) => {
  try {
    const user = identity(req);
    // Booking gives the vet access to the pet, so it is the owner's to do: a vet
    // booking with their own listing would be granting themselves access.
    if (user?.role === "vet") {
      return res.status(403).json({ success: false, message: "Only the pet's owner can book a visit" });
    }
    let ownerId = String(req.body.ownerId ?? "");
    if (user) {
      const access = await petFor(user, req.body.petId);
      if ("status" in access) return res.status(access.status).json({ success: false, message: access.message, code: "pet_not_allowed" });
      ownerId = access.pet.ownerId;
    }

    // The slot decides the vet and the clinic; a request naming others is refused
    // (it would put the visit, its access grant and its review on the wrong ones).
    const slot = await TimeSlotModel.findById(String(req.body.slotId)).select("surgeonId").lean().catch(() => null);
    if (!slot) return res.status(404).json({ success: false, message: "Time slot not found" });
    const surgeon = await SurgeonModel.findById(slot.surgeonId).select("clinicId").lean().catch(() => null);
    if (String(slot.surgeonId) !== String(req.body.surgeonId) || !surgeon || String(surgeon.clinicId) !== String(req.body.clinicId)) {
      return res.status(400).json({ success: false, message: "This time doesn't belong to that vet and clinic" });
    }

    try {
      await bookSlot(String(req.body.slotId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to book slot";
      return res.status(message === "Time slot not found" ? 404 : 400).json({ success: false, message });
    }

    const appointment = await AppointmentModel.create({
      ownerId,
      petId: req.body.petId,
      clinicId: req.body.clinicId,
      surgeonId: req.body.surgeonId,
      slotId: req.body.slotId,
      // The clinic confirms; an owner's booking always starts as a request.
      status: user?.role === "owner" ? "pending" : req.body.status || "pending",
      notes: req.body.notes || "",
    });

    // Booking is what establishes the vet↔pet relationship. Failing to record
    // it must not fail the booking itself — the appointment is the source of
    // truth and the grant can be rebuilt from it.
    await grantAccessForAppointment({
      petId: appointment.petId,
      ownerId: appointment.ownerId,
      surgeonId: appointment.surgeonId,
      appointmentId: String(appointment._id),
    }).catch((err) => console.warn("[clinic-service] access grant failed", err));

    void appointmentSms(appointment, appointment.status === "confirmed" ? "confirmed" : "booked");
    void notifyBooking(appointment, appointment.status === "confirmed" ? "confirmed" : "requested");

    res.status(201).json({ success: true, data: mapAppointment(appointment) });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/appointments/pet/:petId — clean up after a deleted pet.
 *
 * Releases every slot the pet held, removes its appointments, and revokes its
 * access grants. Without this a deleted pet permanently consumes its booked
 * slots (nobody can ever book them again) and leaves veterinarians holding
 * grants to an animal that no longer exists.
 *
 * Service-key guarded - internal cleanup, not a user action.
 */
appointmentRouter.delete("/pet/:petId", async (req, res, next) => {
  try {
    if (req.headers["x-service-key"] !== SERVICE_KEY) {
      return res.status(403).json({ success: false, message: "Service key required" });
    }
    const { petId } = req.params;
    const appointments = await AppointmentModel.find({ petId }).lean();

    // Release slots first so they return to the pool even if a later step fails.
    for (const appointment of appointments) {
      await releaseSlot(appointment.slotId);
    }
    const removed = await AppointmentModel.deleteMany({ petId });
    const grants = await PetAccessGrantModel.deleteMany({ petId });
    // The pet's logged boarding stays and the vet's shop suggestions for it go too. Reviews of a place or a
    // clinic stay: they describe the place for other owners, not the pet.
    const stays = await PetStayModel.deleteMany({ petId });
    const recommendations = await ShopRecommendationModel.deleteMany({ petId });

    res.json({
      success: true,
      data: {
        slotsReleased: appointments.length,
        appointmentsRemoved: removed.deletedCount ?? 0,
        grantsRevoked: grants.deletedCount ?? 0,
        staysRemoved: stays.deletedCount ?? 0,
        recommendationsRemoved: recommendations.deletedCount ?? 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/appointments/:appointmentId — withdraw a booking outright.
 *
 * An owner cancelling their own booking does not want a cancelled row left in
 * their list; the booking simply should not be there. Releases the slot, then
 * revokes the appointment-based access grant unless the pet still has another
 * live appointment with that same veterinarian - otherwise booking, gaining
 * access and immediately cancelling would leave the vet with permanent access
 * to the animal's records.
 */
appointmentRouter.delete("/:appointmentId", async (req, res, next) => {
  try {
    const appointment = await AppointmentModel.findById(req.params.appointmentId);
    if (!appointment) return res.status(404).json({ success: false, message: "Appointment not found" });

    const user = identity(req);
    if (user?.role === "owner" && appointment.ownerId !== user.uid) {
      return res.status(403).json({ success: false, message: "You can only cancel your own appointments" });
    }
    // Scoping the list alone would be cosmetic — a vet could still remove
    // another clinic's booking by id.
    if (user?.role === "vet") {
      const mine = await surgeonIdsForVet(user.uid);
      if (!mine.includes(String(appointment.surgeonId))) {
        return res.status(403).json({ success: false, message: "This appointment was not booked with you" });
      }
    }

    await releaseSlot(appointment.slotId);
    await AppointmentModel.findByIdAndDelete(appointment._id);
    if (user?.role === "owner" && appointment.status !== "cancelled" && appointment.status !== "completed") {
      void notifyBooking(appointment.toObject(), "cancelled_by_owner");
    }

    const surgeon = await SurgeonModel.findById(appointment.surgeonId).lean();
    const vetUserId = (surgeon as { userId?: string } | null)?.userId;
    if (vetUserId) {
      const stillBooked = await AppointmentModel.countDocuments({
        petId: appointment.petId,
        surgeonId: appointment.surgeonId,
        status: { $ne: "cancelled" },
      });
      if (stillBooked === 0) {
        await PetAccessGrantModel.deleteMany({
          petId: appointment.petId,
          vetUserId,
          source: "appointment",
        });
      }
    }

    res.json({ success: true, message: "Appointment cancelled" });
  } catch (err) {
    next(err);
  }
});

appointmentRouter.patch("/:appointmentId", async (req, res, next) => {
  try {
    const appointment = await AppointmentModel.findById(req.params.appointmentId);
    if (!appointment) return res.status(404).json({ success: false, message: "Appointment not found" });

    const user = identity(req);
    if (user?.role === "owner" && appointment.ownerId !== user.uid) {
      return res.status(403).json({ success: false, message: "You can only modify your own appointments" });
    }
    // Same rule as the list and delete: a vet may only act on their own bookings.
    if (user?.role === "vet") {
      const mine = await surgeonIdsForVet(user.uid);
      if (!mine.includes(String(appointment.surgeonId))) {
        return res.status(403).json({ success: false, message: "This appointment was not booked with you" });
      }
    }

    const previousStatus = appointment.status;
    const nextSlotId = req.body.slotId ? String(req.body.slotId) : appointment.slotId;
    const slotChanged = nextSlotId !== appointment.slotId;
    let nextStatus = req.body.status || appointment.status;

    // Confirming and completing are the clinic's decisions: an owner may move a
    // visit (which makes it a request again) or cancel it, nothing more. Reviews
    // rest on this, since they are only open to visits that happened.
    if (user?.role === "owner") {
      if (previousStatus === "completed") {
        return res.status(403).json({ success: false, message: "A completed visit can't be changed" });
      }
      if (nextStatus !== previousStatus && nextStatus !== "cancelled" && nextStatus !== "pending") {
        return res.status(403).json({ success: false, message: "Only the clinic can confirm or complete a visit" });
      }
      if (slotChanged && nextStatus !== "cancelled") nextStatus = "pending";
    }
    if (slotChanged) {
      const target = await TimeSlotModel.findById(nextSlotId).select("surgeonId").lean().catch(() => null);
      if (target && String(target.surgeonId) !== String(appointment.surgeonId)) {
        return res.status(400).json({ success: false, message: "Choose a time with the same vet" });
      }
    }

    // A request whose time has already passed can only be declined, not
    // confirmed: confirming it would promise a visit that can't happen.
    if (previousStatus === "pending" && nextStatus === "confirmed" && !slotChanged) {
      const slot = await TimeSlotModel.findById(appointment.slotId).select("datetime").lean().catch(() => null);
      const at = slot ? Date.parse(slot.datetime) : NaN;
      if (!Number.isNaN(at) && at < Date.now() - 60 * 60 * 1000) {
        return res.status(400).json({ success: false, message: "This request's time has passed. Decline it instead.", code: "request_expired" });
      }
    }

    if (slotChanged) {
      // Take the new time before letting go of the old one. Releasing first
      // left a moment in which someone else could book the old time, and the
      // rollback then failed silently.
      try {
        await bookSlot(nextSlotId);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to update slot";
        return res.status(message === "Time slot not found" ? 404 : 400).json({ success: false, message });
      }
      if (previousStatus !== "cancelled") await releaseSlot(appointment.slotId);
    } else if (nextStatus === "cancelled") {
      await releaseSlot(appointment.slotId);
    } else if (previousStatus === "cancelled") {
      // Reopening a cancelled visit must win its slot back the same way: the
      // time may have been booked by someone else since it was released.
      try {
        await bookSlot(appointment.slotId);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to update slot";
        return res.status(message === "Time slot not found" ? 404 : 400).json({ success: false, message });
      }
    }

    // The pet, owner, vet and clinic of a booking never change.
    appointment.slotId = nextSlotId;
    appointment.status = nextStatus;
    if (req.body.notes !== undefined) appointment.notes = String(req.body.notes);
    if (nextStatus === "cancelled" && typeof req.body.cancelReason === "string") {
      appointment.cancelReason = req.body.cancelReason.trim().slice(0, 300) || undefined;
    }

    await appointment.save();

    // Notify only when someone other than the owner made the change - an owner
    // cancelling their own booking does not need telling.
    const changedByStaff = user?.role === "vet" || user?.role === "admin";
    if (changedByStaff && nextStatus === "cancelled" && previousStatus !== "cancelled") {
      await notifyOwner({
        ownerId: appointment.ownerId,
        appointmentId: String(appointment._id),
        type: "appointment_cancelled",
        reason: appointment.cancelReason,
      });
    } else if (changedByStaff && slotChanged) {
      await notifyOwner({
        ownerId: appointment.ownerId,
        appointmentId: String(appointment._id),
        type: "appointment_rescheduled",
      });
    }

    // Texts: the clinic confirmed, the clinic cancelled, or the time moved
    // (by either side - a moved visit is worth a written record).
    if (nextStatus === "confirmed" && previousStatus !== "confirmed" && !slotChanged) {
      void appointmentSms(appointment, "confirmed");
      void notifyBooking(appointment, "confirmed");
    }
    else if (changedByStaff && nextStatus === "cancelled" && previousStatus !== "cancelled") void appointmentSms(appointment, "cancelled");
    // The owner cancelled: tell the linked vet, whose day just changed.
    if (user?.role === "owner" && nextStatus === "cancelled" && previousStatus !== "cancelled") void notifyBooking(appointment, "cancelled_by_owner");
    else if (slotChanged && nextStatus !== "cancelled") void appointmentSms(appointment, "rescheduled");

    res.json({ success: true, data: mapAppointment(appointment.toObject()) });
  } catch (err) {
    next(err);
  }
});
