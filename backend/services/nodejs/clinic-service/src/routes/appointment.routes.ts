import { Router, type Request } from "express";
import { AppointmentModel, PetAccessGrantModel, SurgeonModel, TimeSlotModel, grantAccessForAppointment } from "../models/clinic.models";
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
  slot.isBooked = true;
  await slot.save();
}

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
    try {
      await bookSlot(String(req.body.slotId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to book slot";
      return res.status(message === "Time slot not found" ? 404 : 400).json({ success: false, message });
    }

    const user = identity(req);
    const appointment = await AppointmentModel.create({
      ownerId: user?.role === "owner" ? user.uid : req.body.ownerId,
      petId: req.body.petId,
      clinicId: req.body.clinicId,
      surgeonId: req.body.surgeonId,
      slotId: req.body.slotId,
      status: req.body.status || "pending",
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

    res.json({
      success: true,
      data: {
        slotsReleased: appointments.length,
        appointmentsRemoved: removed.deletedCount ?? 0,
        grantsRevoked: grants.deletedCount ?? 0,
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
    const nextStatus = req.body.status || appointment.status;
    const slotChanged = nextSlotId !== appointment.slotId;

    if (slotChanged) {
      await releaseSlot(appointment.slotId);
      try {
        await bookSlot(nextSlotId);
      } catch (error) {
        await bookSlot(appointment.slotId).catch(() => undefined);
        const message = error instanceof Error ? error.message : "Unable to update slot";
        return res.status(message === "Time slot not found" ? 404 : 400).json({ success: false, message });
      }
    } else if (nextStatus === "cancelled") {
      await releaseSlot(appointment.slotId);
    } else {
      const currentSlot = await TimeSlotModel.findById(appointment.slotId);
      if (currentSlot && !currentSlot.isBooked) {
        currentSlot.isBooked = true;
        await currentSlot.save();
      }
    }

    if (req.body.ownerId !== undefined) appointment.ownerId = String(req.body.ownerId);
    if (req.body.petId !== undefined) appointment.petId = String(req.body.petId);
    if (req.body.clinicId !== undefined) appointment.clinicId = String(req.body.clinicId);
    if (req.body.surgeonId !== undefined) appointment.surgeonId = String(req.body.surgeonId);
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

    res.json({ success: true, data: mapAppointment(appointment.toObject()) });
  } catch (err) {
    next(err);
  }
});
