import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { factorLabel, symptomLabel, vitalValueLabel } from "../lib/clinical-labels";
import { PhotoPicker } from "../components/PhotoPicker";
import { AnnouncementBanners } from "../components/AnnouncementBanners";
import { NotificationCenter } from "../components/NotificationCenter";
import { PetAvatar } from "../components/PetAvatar";
import {
  EmptyState, FilterChips, HeroBanner, Panel, ProfileCover, SearchInput, SectionHeader, timeOfDayIcon,
} from "../components/ui/page";
import { SortMenu } from "../components/ui/sort-menu";
import { getAccessToken, getProfileNameForRole, getVerifiedRole, logout, saveProfileName } from "../lib/session";
import { t, useLanguageStore } from "../lib/language";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { cn } from "../lib/utils";
import { toast } from "../lib/use-toast";
import { useTabRoute } from "../lib/use-tab-route";
import { cancelAppointment, deleteInquiry, listAllAppointments, listClinics, updateAppointment, listInquiries, sendInquiryMessage } from "../lib/clinic-api";
import { listAllPets, type BackendPet } from "../lib/pet-api";
import { listVaccinations } from "../lib/vaccination-api";
import { getPrediction, getPredictionHistory, recordVetDiagnosis, type StoredPrediction } from "../lib/prediction-api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { getMyProfile, updateMyProfile } from "../lib/auth-api";
import { VetBoardingPanel } from "../components/boarding/VetBoardingPanel";
import type { Appointment as BackendAppointment, SurgeonInquiry, VetClinic } from "@companion-ai/shared-types";
import {
  Activity, AlertTriangle, ArrowLeft, Bell, Calendar, CalendarCheck, Check, ChevronRight, CircleCheck, ClipboardCheck, Clock, FileText, Inbox, Info, LayoutDashboard, MessageSquare, MoreVertical, PawPrint, Phone, Search, Send, Stethoscope, Syringe, Trash2, User, X, type LucideIcon,
} from "lucide-react";

const VET_PROFILE_KEY = "companion_ai_vet_profile";

/**
 * Veterinarian workspace.
 *
 *   Dashboard     today's visits + one "needs your attention" queue
 *   Appointments  Requests / Upcoming / Past, with confirm / complete / cancel
 *   Patients      searchable, filterable; a patient opens their full record
 *                 (AI assessment + diagnosis form together, so a diagnosis is
 *                 never recorded without seeing what the AI based its call on)
 *   Follow-ups    vaccinations and recent risk grouped by urgency
 *   Messages      owner inquiries as conversations
 *   Profile       the vet's own details
 */
const VET_SECTIONS = ["overview", "appointments", "patients", "follow-ups", "messages", "profile"] as const;
type VetSection = (typeof VET_SECTIONS)[number];

type AppointmentTab = "requests" | "upcoming" | "past" | "cancelled";
type PatientFilter = "all" | "high-risk" | "vaccine-overdue" | "needs-diagnosis";

interface AppointmentRow {
  id: string;
  petId: string;
  petName: string;
  species: string;
  clinicName: string;
  surgeonName: string;
  datetime: string | null;
  status: BackendAppointment["status"];
  notes?: string;
  // Attached by clinic-service for staff callers so the vet knows who is
  // bringing the animal; absent for owner callers.
  ownerName?: string;
  ownerPhone?: string;
}

interface PatientRow {
  id: string;
  petName: string;
  species: string;
  breed: string;
  ageYears: number;
  ownerId: string;
  photoUrl?: string;
  vaccineStatus: "up-to-date" | "due-soon" | "overdue" | "none";
  nextVaccine?: { name: string; dueAt: string } | null;
  lastRisk?: {
    level: string;
    disease: string;
    at: string;
    predictionId?: string;
    predictedDisease?: string; // raw (unlocalized) top-1 disease, for the AI-vs-actual record
    vetDiagnosis?: string; // confirmed diagnosis once recorded
  } | null;
}

interface FollowUpRow {
  id: string;
  patientId: string;
  petName: string;
  species: string;
  group: "overdue" | "due-soon" | "risk";
  detail: string;
  priority: "medium" | "high";
}

interface VetProfile {
  name: string;
  email: string;
  phone: string;
  specialization: string;
  bio: string;
  photoDataUrl: string;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const DUE_SOON_MS = 14 * 24 * 60 * 60 * 1000;
const RISK_RECENT_MS = 14 * 24 * 60 * 60 * 1000;
const ENRICH_LIMIT = 30;

function isRecent(iso: string) {
  return Date.now() - new Date(iso).getTime() < RISK_RECENT_MS;
}

export function VeterinarianDashboardPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const role = getVerifiedRole();
  const defaultVetName = getProfileNameForRole("veterinarian", tr("unnamedVet"));

  const [activeSection, setActiveSection] = useState<VetSection>("overview");
  const [appointmentTab, setAppointmentTab] = useState<AppointmentTab>("requests");
  const [apptQuery, setApptQuery] = useState("");
  const [apptWhen, setApptWhen] = useState<"any" | "today" | "week">("any");
  const [showAllAttention, setShowAllAttention] = useState(false);
  const [patientFilter, setPatientFilter] = useState<PatientFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // ── Live data ──
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [inquiries, setInquiries] = useState<SurgeonInquiry[]>([]);
  const [selectedInquiryId, setSelectedInquiryId] = useState<string | null>(null);
  const [openPatient, setOpenPatient] = useState<PatientRow | null>(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [deletingAppointment, setDeletingAppointment] = useState<AppointmentRow | null>(null);
  const [deletingAppointmentId, setDeletingAppointmentId] = useState<string | null>(null);
  const [clearingInquiry, setClearingInquiry] = useState<SurgeonInquiry | null>(null);
  const [clearingInquiryId, setClearingInquiryId] = useState<string | null>(null);
  const [viewedAssessment, setViewedAssessment] = useState<StoredPrediction | null>(null);
  const [assessmentLoading, setAssessmentLoading] = useState(false);
  const [replyByInquiry, setReplyByInquiry] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);

  // Record-diagnosis state (vet confirms the actual diagnosis for a patient's
  // latest AI assessment — feeds the AI-vs-actual continuous-learning loop)
  const [diagnosisEditing, setDiagnosisEditing] = useState(false);
  const [diagnosisText, setDiagnosisText] = useState("");
  const [diagnosisNotes, setDiagnosisNotes] = useState("");
  const [diagnosisSaving, setDiagnosisSaving] = useState(false);

  const [vetProfile, setVetProfile] = useState<VetProfile>(() => {
    const stored = loadJson<Partial<VetProfile> | null>(VET_PROFILE_KEY, null);
    return {
      name: stored?.name ?? defaultVetName,
      email: stored?.email ?? "",
      phone: stored?.phone ?? "",
      specialization: stored?.specialization ?? "",
      bio: stored?.bio ?? "",
      photoDataUrl: stored?.photoDataUrl ?? "",
    };
  });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  // Section lives in the URL so the PWA's back gesture walks sections rather
  // than dropping the vet out of the dashboard entirely.
  const { selectTab } = useTabRoute<VetSection>({
    basePath: "/vet-dashboard",
    tabs: VET_SECTIONS,
    defaultTab: "overview",
    activeTab: activeSection,
    setActiveTab: setActiveSection,
  });

  // The server (auth-service User record) is the source of truth for the vet's
  // profile — admin provisions the account with real details. localStorage is
  // only a render cache so the header/avatar paint instantly on reload.
  useEffect(() => {
    let active = true;
    const token = getAccessToken();
    if (!token) return;

    setProfileLoading(true);
    getMyProfile(token)
      .then((remote) => {
        if (!active) return;
        const normalized: VetProfile = {
          name: remote.displayName || defaultVetName,
          email: remote.email || "",
          phone: remote.phoneNumber || "",
          specialization: remote.specialization || "",
          bio: remote.bio || "",
          photoDataUrl: remote.photoURL || "",
        };
        setVetProfile(normalized);
        localStorage.setItem(VET_PROFILE_KEY, JSON.stringify(normalized));
        saveProfileName(normalized.name, "veterinarian");
      })
      .catch((err: Error) => {
        if (!active) return;
        toast({ title: tr("failedLoadProfile"), description: err.message, variant: "error" });
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadLiveData() {
    setLoading(true);
    try {
      const [appts, clinics, pets, inqs] = await Promise.all([
        listAllAppointments().catch(() => [] as BackendAppointment[]),
        listClinics().catch(() => [] as VetClinic[]),
        listAllPets().catch(() => [] as BackendPet[]),
        listInquiries().catch(() => [] as SurgeonInquiry[]),
      ]);
      setInquiries(inqs);

      const clinicById = new Map(clinics.map((clinic) => [clinic.id, clinic]));
      const surgeonById = new Map(clinics.flatMap((clinic) => clinic.surgeons.map((surgeon) => [surgeon.id, surgeon] as const)));
      const slotById = new Map(
        clinics.flatMap((clinic) => clinic.surgeons.flatMap((surgeon) => (surgeon.availableSlots ?? []).map((slot) => [slot.id, slot] as const))),
      );
      const petById = new Map(pets.map((pet) => [pet.id, pet]));

      setAppointments(
        appts.map((appt) => ({
          id: appt.id,
          petId: appt.petId,
          // Never fall back to the raw id — that surfaced a 24-character
          // ObjectId where the animal's name belongs. The pet is missing only
          // when there is no active access grant for it, so say that instead.
          petName: petById.get(appt.petId)?.name ?? tr("petNameUnavailable"),
          species: petById.get(appt.petId)?.species ?? "",
          clinicName: clinicById.get(appt.clinicId)?.name ?? "—",
          surgeonName: surgeonById.get(appt.surgeonId)?.name ?? "—",
          datetime: slotById.get(appt.slotId)?.datetime ?? null,
          status: appt.status,
          notes: appt.notes,
          ownerName: (appt as { ownerName?: string }).ownerName,
          ownerPhone: (appt as { ownerPhone?: string }).ownerPhone,
        })),
      );

      // Patient enrichment: vaccination status + last AI assessment (capped)
      const targets = pets.slice(0, ENRICH_LIMIT);
      const enriched = await Promise.all(
        targets.map(async (pet) => {
          const [vaccinations, history] = await Promise.all([
            listVaccinations(pet.id).catch(() => []),
            getPredictionHistory(pet.id, 1).catch(() => []),
          ]);
          const now = Date.now();
          let vaccineStatus: PatientRow["vaccineStatus"] = vaccinations.length ? "up-to-date" : "none";
          let nextVaccine: PatientRow["nextVaccine"] = null;
          for (const record of vaccinations) {
            const due = new Date(record.nextDueAt).getTime();
            if (Number.isNaN(due)) continue;
            if (!nextVaccine || due < new Date(nextVaccine.dueAt).getTime()) {
              nextVaccine = { name: record.vaccineName, dueAt: record.nextDueAt };
            }
            if (due < now) vaccineStatus = "overdue";
            else if (due < now + DUE_SOON_MS && vaccineStatus !== "overdue") vaccineStatus = "due-soon";
          }
          const latest = history[0];
          const lastRisk = latest
            ? {
                level: latest.risk_level,
                disease: latest.predicted_diseases?.[0]?.disease_localized || latest.predicted_diseases?.[0]?.disease || "—",
                at: latest.created_at,
                predictionId: latest.id,
                predictedDisease: latest.predicted_diseases?.[0]?.disease || "",
                vetDiagnosis: (latest as { vet_diagnosis?: string }).vet_diagnosis || "",
              }
            : null;
          return {
            id: pet.id,
            petName: pet.name,
            species: pet.species,
            breed: pet.breed,
            ageYears: pet.ageYears,
            ownerId: pet.ownerId,
            photoUrl: (pet as { photoUrl?: string; photoDataUrl?: string }).photoUrl || (pet as { photoDataUrl?: string }).photoDataUrl,
            vaccineStatus,
            nextVaccine,
            lastRisk,
          } satisfies PatientRow;
        }),
      );
      setPatients(enriched);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (role === "veterinarian") void loadLiveData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const followUps: FollowUpRow[] = useMemo(() => {
    const rows: FollowUpRow[] = [];
    for (const patient of patients) {
      if (patient.vaccineStatus === "overdue" && patient.nextVaccine) {
        rows.push({
          id: `vacc-${patient.id}`,
          patientId: patient.id,
          petName: patient.petName,
          species: patient.species,
          group: "overdue",
          detail: `${patient.nextVaccine.name} · ${new Date(patient.nextVaccine.dueAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`,
          priority: "high",
        });
      } else if (patient.vaccineStatus === "due-soon" && patient.nextVaccine) {
        rows.push({
          id: `vacc-${patient.id}`,
          patientId: patient.id,
          petName: patient.petName,
          species: patient.species,
          group: "due-soon",
          detail: `${patient.nextVaccine.name} · ${new Date(patient.nextVaccine.dueAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`,
          priority: "medium",
        });
      }
      if (patient.lastRisk && (patient.lastRisk.level === "high" || patient.lastRisk.level === "medium") && isRecent(patient.lastRisk.at)) {
        rows.push({
          id: `risk-${patient.id}`,
          patientId: patient.id,
          petName: patient.petName,
          species: patient.species,
          group: "risk",
          detail: patient.lastRisk.disease,
          priority: patient.lastRisk.level === "high" ? "high" : "medium",
        });
      }
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, language]);

  const filteredPatients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return patients.filter((patient) => {
      const matchesQuery = !query
        || patient.petName.toLowerCase().includes(query)
        || patient.breed.toLowerCase().includes(query)
        || patient.species.toLowerCase().includes(query);
      if (!matchesQuery) return false;
      if (patientFilter === "high-risk") return patient.lastRisk?.level === "high";
      if (patientFilter === "vaccine-overdue") return patient.vaccineStatus === "overdue";
      if (patientFilter === "needs-diagnosis") return Boolean(patient.lastRisk?.predictionId && !patient.lastRisk.vetDiagnosis);
      return true;
    });
  }, [patients, searchQuery, patientFilter]);

  if (role !== "veterinarian") {
    navigate("/pets");
    return null;
  }

  const displayName = vetProfile.name.trim() || defaultVetName;
  // Apply the "Dr." honorific only in English; other languages show the
  // admin-entered name as-is (avoids awkward mixed-script prefixing).
  const welcomeName = language === "en" && !/^dr\.?\s/i.test(displayName) ? `Dr. ${displayName}` : displayName;

  // ── Derived views ──
  const now = Date.now();
  const todayKey = new Date().toDateString();
  const byTime = (a: AppointmentRow, b: AppointmentRow) =>
    new Date(a.datetime ?? 0).getTime() - new Date(b.datetime ?? 0).getTime();
  const todaysAppointments = appointments
    .filter((appt) => appt.datetime && new Date(appt.datetime).toDateString() === todayKey && appt.status !== "cancelled")
    .sort(byTime);
  const pendingAppointments = appointments.filter((appt) => appt.status === "pending").sort(byTime);
  const upcomingAppointments = appointments
    .filter((appt) => appt.status === "confirmed" && (!appt.datetime || new Date(appt.datetime).getTime() >= now - 60 * 60 * 1000))
    .sort(byTime);
  const pastAppointments = appointments
    .filter((appt) => appt.status === "completed" || appt.status === "cancelled"
      || (appt.status === "confirmed" && appt.datetime && new Date(appt.datetime).getTime() < now - 60 * 60 * 1000))
    .sort((a, b) => byTime(b, a));
  const highRiskPatients = patients.filter((patient) => patient.lastRisk?.level === "high" && isRecent(patient.lastRisk.at));
  const patientsToReview = patients.filter(
    (patient) => (patient.lastRisk?.level === "high" && isRecent(patient.lastRisk.at)) || patient.vaccineStatus === "overdue",
  );
  // "Needs me" rather than "never answered": an owner follow-up puts an already
  // answered thread back in the queue, which is the point of the thread.
  const openInquiries = inquiries.filter((inq) => inq.status === "awaiting_vet");
  const selectedInquiry = inquiries.find((inq) => inq.id === selectedInquiryId) ?? null;

  const hour = new Date().getHours();
  const greeting = tr(hour < 12 ? "goodMorning" : hour < 17 ? "goodAfternoon" : "goodEvening");

  /**
   * Clear a cancelled booking off the list for good.
   *
   * Only offered for cancelled rows — a live booking should be cancelled first
   * so the owner sees the status change, never deleted out from under them.
   * The slot was already released on cancellation; this just drops the record.
   */
  async function deleteCancelledAppointment(appt: AppointmentRow) {
    setDeletingAppointmentId(appt.id);
    try {
      await cancelAppointment(appt.id);
      setAppointments((prev) => prev.filter((row) => row.id !== appt.id));
      setDeletingAppointment(null);
      toast({ title: tr("bookingRemoved"), variant: "success" });
    } catch (err) {
      toast({ title: (err as Error).message || tr("actionFailed"), variant: "error" });
    } finally {
      setDeletingAppointmentId(null);
    }
  }

  async function setAppointmentStatus(id: string, status: BackendAppointment["status"]) {
    try {
      await updateAppointment(id, { status });
      setAppointments((prev) => prev.map((appt) => (appt.id === id ? { ...appt, status } : appt)));
      toast({ title: tr("appointmentUpdated"), variant: "success" });
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  /** Clear a thread out of the queue — the service checks it was addressed here. */
  async function clearInquiry(inq: SurgeonInquiry) {
    setClearingInquiryId(inq.id);
    try {
      await deleteInquiry(inq.id);
      setInquiries((prev) => prev.filter((row) => row.id !== inq.id));
      if (selectedInquiryId === inq.id) setSelectedInquiryId(null);
      setClearingInquiry(null);
      toast({ title: tr("inquiryCleared"), variant: "success" });
    } catch (err) {
      toast({ title: (err as Error).message || tr("actionFailed"), variant: "error" });
    } finally {
      setClearingInquiryId(null);
    }
  }

  async function handleReplyInquiry(id: string) {
    const reply = (replyByInquiry[id] || "").trim();
    if (!reply) return;
    setReplyingId(id);
    try {
      const updated = await sendInquiryMessage(id, reply);
      setInquiries((prev) => prev.map((inq) => (inq.id === id ? updated : inq)));
      setReplyByInquiry((prev) => ({ ...prev, [id]: "" }));
      toast({ title: tr("replySent"), variant: "success" });
    } catch (err) {
      toast({ title: (err as Error).message || tr("actionFailed"), variant: "error" });
    } finally {
      setReplyingId(null);
    }
  }

  async function handleSaveProfile() {
    const normalizedName = vetProfile.name.trim() || defaultVetName;
    const nextProfile: VetProfile = { ...vetProfile, name: normalizedName };

    const token = getAccessToken();
    if (!token) {
      setVetProfile(nextProfile);
      localStorage.setItem(VET_PROFILE_KEY, JSON.stringify(nextProfile));
      saveProfileName(normalizedName, "veterinarian");
      toast({ title: tr("profileSaved"), variant: "success" });
      return;
    }

    try {
      setProfileSaving(true);
      const updated = await updateMyProfile(token, {
        displayName: normalizedName,
        phoneNumber: nextProfile.phone.trim() || undefined,
        specialization: nextProfile.specialization.trim() || undefined,
        bio: nextProfile.bio.trim() || undefined,
        photoURL: nextProfile.photoDataUrl || undefined,
      });
      const normalizedRemote: VetProfile = {
        name: updated.displayName || normalizedName,
        email: updated.email || nextProfile.email,
        phone: updated.phoneNumber || "",
        specialization: updated.specialization || "",
        bio: updated.bio || "",
        photoDataUrl: updated.photoURL || "",
      };
      setVetProfile(normalizedRemote);
      localStorage.setItem(VET_PROFILE_KEY, JSON.stringify(normalizedRemote));
      saveProfileName(normalizedRemote.name, "veterinarian");
      toast({ title: tr("profileSaved"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message, variant: "error" });
    } finally {
      setProfileSaving(false);
    }
  }

  // Confirm first — a vet mid-triage should not lose the queue to a stray tap.
  function performLogout() {
    logout();
    navigate("/auth/login", { replace: true });
  }

  function handleSelectSection(section: VetSection) {
    selectTab(section);
  }

  function goToAppointments(tab: AppointmentTab) {
    setAppointmentTab(tab);
    handleSelectSection("appointments");
  }

  function openConversation(id: string) {
    setSelectedInquiryId(id);
    handleSelectSection("messages");
  }

  /**
   * Open a patient's record: vaccination status, the full AI assessment behind
   * their summary line, and the diagnosis form.
   *
   * The vet is asked to confirm or contradict the prediction - and their
   * diagnosis feeds the AI-vs-vet agreement metric. Confirming a prediction
   * whose reasoning you cannot see is not a meaningful check, so conditions,
   * reported symptoms, contributing factors and ontology links are all here.
   */
  async function openPatientRecord(patient: PatientRow) {
    setOpenPatient(patient);
    setViewedAssessment(null);
    setDiagnosisEditing(false);
    setDiagnosisText(patient.lastRisk?.vetDiagnosis || "");
    setDiagnosisNotes("");
    const predictionId = patient.lastRisk?.predictionId;
    if (!predictionId) return;
    setAssessmentLoading(true);
    try {
      setViewedAssessment(await getPrediction(predictionId));
    } catch (err) {
      toast({ title: (err as Error).message || tr("actionFailed"), variant: "error" });
    } finally {
      setAssessmentLoading(false);
    }
  }

  async function saveDiagnosis(patient: PatientRow) {
    const predictionId = patient.lastRisk?.predictionId;
    if (!predictionId || !diagnosisText.trim()) return;
    setDiagnosisSaving(true);
    try {
      await recordVetDiagnosis(predictionId, { diagnosis: diagnosisText.trim(), notes: diagnosisNotes.trim() });
      const update = (p: PatientRow): PatientRow =>
        p.id === patient.id && p.lastRisk ? { ...p, lastRisk: { ...p.lastRisk, vetDiagnosis: diagnosisText.trim() } } : p;
      setPatients((prev) => prev.map(update));
      setOpenPatient((prev) => (prev ? update(prev) : prev));
      setDiagnosisEditing(false);
      toast({ title: tr("diagnosisSaved"), variant: "success" });
    } catch {
      toast({ title: tr("diagnosisError"), variant: "error" });
    } finally {
      setDiagnosisSaving(false);
    }
  }

  const sidebarItems: Array<{ id: VetSection; label: string; shortLabel?: string; icon: typeof User; badge?: number }> = [
    { id: "overview", label: tr("navOverview"), icon: LayoutDashboard },
    { id: "appointments", label: tr("appointments"), shortLabel: tr("bookingsShort"), icon: Calendar, badge: pendingAppointments.length },
    { id: "patients", label: tr("patients"), icon: PawPrint },
    // Messages before Follow-ups: on phones the first four sections are tabs
    // and an owner waiting on a reply is the more time-sensitive of the two.
    { id: "messages", label: tr("navMessages"), icon: MessageSquare, badge: openInquiries.length },
    { id: "follow-ups", label: tr("navFollowUps"), icon: Activity, badge: followUps.filter((f) => f.priority === "high").length },
    { id: "profile", label: tr("profile"), icon: User },
  ];
  const headerTitle = sidebarItems.find((item) => item.id === activeSection)?.label ?? tr("navOverview");

  const statusVariant = (status: BackendAppointment["status"]) =>
    status === "confirmed" ? "success" : status === "cancelled" ? "danger" : status === "completed" ? "info" : "warning";
  const inquiryStatusLabel = (status: SurgeonInquiry["status"]) =>
    status === "awaiting_vet" ? tr("statusAwaitingVet") : status === "answered" ? tr("statusAnswered") : tr("statusClosed");
  const vaccineBadge = (status: PatientRow["vaccineStatus"]) =>
    status === "overdue"
      ? { variant: "danger" as const, label: tr("overdueStatus") }
      : status === "due-soon"
        ? { variant: "warning" as const, label: tr("dueSoonStatus") }
        : status === "up-to-date"
          ? { variant: "success" as const, label: tr("upToDate") }
          : { variant: "outline" as const, label: tr("noVaccineRecords") };
  const riskBadge = (level: string) => (level === "high" ? "danger" : level === "medium" ? "warning" : "success");
  // Localize backend enum values so nothing renders as raw English in si/ta.
  const statusLabel = (status: BackendAppointment["status"]) =>
    tr(`status${status.charAt(0).toUpperCase()}${status.slice(1)}`);
  const levelLabel = (level: string) =>
    level === "high" ? tr("levelHigh") : level === "medium" ? tr("levelMedium") : tr("levelLow");
  const formatTime = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : "—";
  const formatDateTime = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  // One queue of things that need the vet, most urgent first.
  const attentionItems = [
    ...highRiskPatients.map((patient) => ({
      key: `risk-${patient.id}`,
      icon: AlertTriangle,
      tone: "danger" as const,
      title: `${patient.petName} – ${tr("attnHighRisk")}`,
      detail: patient.lastRisk?.vetDiagnosis || patient.lastRisk?.disease || "",
      pill: tr("highPriority"),
      onClick: () => openPatientRecord(patient),
    })),
    ...patients.filter((patient) => patient.vaccineStatus === "overdue").map((patient) => ({
      key: `vax-${patient.id}`,
      icon: Syringe,
      tone: "danger" as const,
      title: `${patient.petName} – ${tr("attnVaccineOverdue")}`,
      detail: tr("attnVaccineOverdueDesc"),
      pill: tr("highPriority"),
      onClick: () => openPatientRecord(patient),
    })),
    ...pendingAppointments.map((appt) => ({
      key: `appt-${appt.id}`,
      icon: CalendarCheck,
      tone: "primary" as const,
      title: `${tr("attnBookingRequest")} – ${appt.petName}`,
      detail: appt.datetime ? tr("attnBookingRequestDesc").replace("{date}", formatDateTime(appt.datetime)) : tr("hintNeedConfirm"),
      pill: tr("needsConfirmationPill"),
      onClick: () => goToAppointments("requests"),
    })),
    ...openInquiries.map((inq) => ({
      key: `inq-${inq.id}`,
      icon: MessageSquare,
      tone: "info" as const,
      title: `${tr("attnNewMessage")} – ${inq.petName || "—"}`,
      detail: (inq.messages?.[inq.messages.length - 1]?.body ?? inq.message ?? "").slice(0, 80),
      pill: tr("replyAction2"),
      onClick: () => openConversation(inq.id),
    })),
  ];
  const followUpGroups: Array<{ key: FollowUpRow["group"]; label: string; icon: typeof Syringe; tone: string }> = [
    { key: "overdue", label: tr("groupOverdue"), icon: Syringe, tone: "bg-danger-light text-danger-fg" },
    { key: "risk", label: tr("groupRiskReview"), icon: AlertTriangle, tone: "bg-warning-light text-warning-fg" },
    { key: "due-soon", label: tr("groupDueSoon"), icon: Syringe, tone: "bg-info-light text-info-fg" },
  ];

  return (
    <>
      <AppShell
        navItems={sidebarItems}
        activeId={activeSection}
        onNavigate={handleSelectSection}
        title={headerTitle}
        user={{ name: welcomeName, roleLabel: tr("veterinarian"), photoUrl: vetProfile.photoDataUrl || undefined }}
        onOpenProfile={() => handleSelectSection("profile")}
        onSignOut={() => setConfirmingSignOut(true)}
        headerActions={<NotificationCenter />}
      >
        {/* ─── Dashboard ─── */}
        {activeSection === "overview" && (() => {
          const tod = timeOfDayIcon(hour);
          const shownAttention = showAllAttention ? attentionItems : attentionItems.slice(0, 3);
          return (
            <div className="space-y-5 animate-in">
              <HeroBanner
                icon={tod.icon}
                iconClassName={tod.className}
                eyebrow={new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
                title={`${greeting}, ${welcomeName}`}
                subtitle={tr("vetDashSubtitleClinic")}
              />

              <AnnouncementBanners />

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                <VetStat tone="mint" icon={Calendar} value={loading ? "…" : todaysAppointments.length} label={tr("statTodayVisits")} hint={todaysAppointments.length ? undefined : tr("hintNoneScheduled")} onClick={() => goToAppointments("upcoming")} />
                <VetStat tone="blue" icon={CalendarCheck} value={loading ? "…" : pendingAppointments.length} label={tr("statBookingRequests")} hint={tr("hintNeedConfirm")} onClick={() => goToAppointments("requests")} />
                <VetStat tone="amber" icon={AlertTriangle} value={loading ? "…" : patientsToReview.length} label={tr("statPatientsToReview")} hint={tr("hintHighRiskOrOverdue")} onClick={() => handleSelectSection("follow-ups")} />
                <VetStat tone="violet" icon={MessageSquare} value={loading ? "…" : openInquiries.length} label={tr("statAwaitingReply")} hint={openInquiries.length ? undefined : tr("hintNoUnread")} onClick={() => handleSelectSection("messages")} />
              </div>

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
                  <div className="flex items-start gap-3">
                    <Bell className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
                    <div>
                      <h3 className="text-[17px] font-bold text-[#0e3b43] dark:text-accent">{tr("needsAttention")}</h3>
                      <p className="text-[13px] text-accent-subtle">{tr("needsAttentionDesc")}</p>
                    </div>
                  </div>
                  {attentionItems.length === 0 ? (
                    <EmptyState icon={Check} title={loading ? tr("loadingData") : tr("allCaughtUp")} description={loading ? undefined : tr("allCaughtUpDesc")} />
                  ) : (
                    <>
                      <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
                        {shownAttention.map((item) => {
                          const look = ATTENTION_TONE[item.tone];
                          return (
                            <li key={item.key}>
                              <button type="button" onClick={item.onClick} className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-surface-secondary sm:gap-3.5 sm:px-4">
                                <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", look.icon)}><item.icon className="h-5 w-5" /></span>
                                <span className="min-w-0 flex-1">
                                  <span className={cn("block truncate text-[14px] font-semibold", look.title)}>{item.title}</span>
                                  <span className="block truncate text-xs text-accent-subtle">{item.detail}</span>
                                </span>
                                <span className={cn("hidden shrink-0 rounded-full px-3 py-1 text-xs font-semibold sm:inline", look.pill)}>{item.pill}</span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                      {attentionItems.length > 3 && (
                        <button type="button" onClick={() => setShowAllAttention((v) => !v)} className="mt-3 inline-flex items-center gap-1 py-2 text-[13px] font-semibold text-primary hover:underline">
                          {showAllAttention ? tr("showFewer") : `${tr("viewAll")} (${attentionItems.length})`}<ChevronRight className="h-4 w-4" />
                        </button>
                      )}
                    </>
                  )}
                </section>

                <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2.5 text-[17px] font-bold text-[#0e3b43] dark:text-accent"><Calendar className="h-6 w-6 text-primary" />{tr("todaysSchedule")}</h3>
                    <button type="button" onClick={() => goToAppointments("upcoming")} className="inline-flex items-center gap-1 py-2 text-[13px] font-semibold text-primary hover:underline">{tr("viewAll")}<ChevronRight className="h-4 w-4" /></button>
                  </div>
                  {todaysAppointments.length === 0 ? (
                    <EmptyState icon={Calendar} title={loading ? tr("loadingData") : tr("noAppointmentsToday")} description={loading ? undefined : tr("noTodayDesc")} />
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {todaysAppointments.map((appt) => {
                        const patient = patients.find((p) => p.id === appt.petId);
                        return (
                          <li key={appt.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
                            <span className="w-16 shrink-0 text-[13px] font-semibold tabular-nums text-primary">{formatTime(appt.datetime)}</span>
                            <PetAvatar name={appt.petName} species={appt.species} photoUrl={patient?.photoUrl} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[14px] font-semibold text-accent">{appt.petName}</p>
                              <p className="truncate text-xs text-accent-subtle">{appt.ownerName || appt.clinicName}</p>
                            </div>
                            <Badge variant={statusVariant(appt.status)}>{statusLabel(appt.status)}</Badge>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          );
        })()}

        {/* ─── Appointments ─── */}
        {activeSection === "appointments" && (() => {
          const completed = appointments.filter((a) => a.status === "completed");
          const cancelled = appointments.filter((a) => a.status === "cancelled").sort((a, b) => byTime(b, a));
          const past = pastAppointments.filter((a) => a.status !== "cancelled");
          const confirmedToday = todaysAppointments.filter((a) => a.status === "confirmed");
          const base = appointmentTab === "requests" ? pendingAppointments : appointmentTab === "upcoming" ? upcomingAppointments : appointmentTab === "cancelled" ? cancelled : past;
          const q = apptQuery.trim().toLowerCase();
          const inRange = (iso: string | null) => {
            if (apptWhen === "any" || !iso) return apptWhen === "any";
            const d = new Date(iso); const start = new Date(); start.setHours(0, 0, 0, 0);
            const end = new Date(start); end.setDate(end.getDate() + (apptWhen === "today" ? 1 : 7));
            return apptWhen === "today" ? d >= start && d < end : d >= new Date(start.getTime() - 6 * 86400000) && d < end;
          };
          const rows = base
            .filter((a) => !q || `${a.petName} ${a.ownerName ?? ""} ${a.notes ?? ""}`.toLowerCase().includes(q))
            .filter((a) => inRange(a.datetime));
          const heading = {
            requests: ["pendingRequestsTitle", "pendingRequestsDesc"],
            upcoming: ["upcomingVisitsTitle", "upcomingVisitsDesc"],
            past: ["pastVisitsTitle", "pastVisitsDesc"],
            cancelled: ["cancelledTitle", "cancelledDesc"],
          }[appointmentTab];
          return (
            <div className="space-y-5 animate-in">
              <HeroBanner icon={Calendar} title={tr("appointments")} subtitle={tr("appointmentsSubtitleNew")} />

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                <VetStat big tone="amber" icon={Clock} value={pendingAppointments.length} label={tr("statPendingRequests")} onClick={() => setAppointmentTab("requests")} />
                <VetStat big tone="mint" icon={CalendarCheck} value={confirmedToday.length} label={tr("statConfirmedToday")} onClick={() => setAppointmentTab("upcoming")} />
                <VetStat big tone="blue" icon={Calendar} value={upcomingAppointments.length} label={tr("statUpcomingVisits")} onClick={() => setAppointmentTab("upcoming")} />
                <VetStat big tone="violet" icon={CircleCheck} value={completed.length} label={tr("statCompleted")} onClick={() => setAppointmentTab("past")} />
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0 lg:pb-0">
                  {([
                    ["requests", tr("tabRequests"), pendingAppointments.length],
                    ["upcoming", tr("tabUpcoming"), upcomingAppointments.length],
                    ["past", tr("tabPast"), past.length],
                    ["cancelled", tr("tabCancelled"), cancelled.length],
                  ] as const).map(([key, label, count]) => {
                    const active = appointmentTab === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setAppointmentTab(key)}
                        className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors", active ? "border-primary bg-primary text-primary-fg shadow-sm" : "border-border bg-surface text-[#0e3b43] hover:border-primary/40 dark:text-accent")}
                      >
                        {label}
                        <span className={cn("min-w-[22px] rounded-full px-1.5 text-center text-xs tabular-nums", active ? "bg-white/25" : "bg-surface-secondary text-accent-subtle")}>{count}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative min-w-0 flex-1 lg:w-80 lg:flex-none">
                    <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
                    <input
                      type="search"
                      value={apptQuery}
                      onChange={(e) => setApptQuery(e.target.value)}
                      placeholder={tr("searchApptsPh")}
                      aria-label={tr("searchApptsPh")}
                      className="h-10 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-[13px] text-accent shadow-xs placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <SortMenu<"any" | "today" | "week">
                    label={tr("filterLabel")}
                    value={apptWhen}
                    onChange={setApptWhen}
                    options={[
                      { key: "any", icon: Calendar, label: tr("filterAnyTime") },
                      { key: "today", icon: Clock, label: tr("filterToday") },
                      { key: "week", icon: CalendarCheck, label: tr("filterThisWeek"), hint: tr("filterThisWeekHint") },
                    ]}
                    className="[&>span]:sr-only"
                  />
                </div>
              </div>

              <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
                <h3 className="text-[17px] font-bold text-[#0e3b43] dark:text-accent">{tr(heading[0])}</h3>
                <p className="text-[13px] text-accent-subtle">{tr(heading[1])}</p>
                {rows.length === 0 ? (
                  appointmentTab === "requests" && !q && apptWhen === "any"
                    ? <EmptyState icon={Inbox} title={loading ? tr("loadingData") : tr("noRequests")} description={loading ? undefined : tr("noRequestsDesc")} />
                    : <EmptyState icon={Calendar} title={loading ? tr("loadingData") : q || apptWhen !== "any" ? tr("noMatches") : tr(appointmentTab === "upcoming" ? "noUpcoming" : appointmentTab === "cancelled" ? "noCancelled" : "noPast")} />
                ) : (
                  <ul className="mt-4 space-y-3">
                    {rows.map((appt) => {
                      const patient = patients.find((p) => p.id === appt.petId);
                      const isCat = (patient?.species ?? appt.species).toLowerCase() === "cat";
                      return (
                        <li key={appt.id} className="grid gap-3 rounded-xl border border-border p-3 sm:p-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_10.5rem_17rem] lg:items-center lg:gap-4">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <PetAvatar name={appt.petName} species={appt.species} photoUrl={patient?.photoUrl} size="lg" className="h-16 w-16 rounded-xl" />
                            <div className="min-w-0">
                              <p className="truncate text-[15px] font-bold text-[#0e3b43] dark:text-accent">{appt.petName}</p>
                              <p className="flex items-center gap-1.5 truncate text-xs text-accent-subtle"><PawPrint className="h-3.5 w-3.5 shrink-0 fill-current text-primary" />{tr(isCat ? "cat" : "dog")}{patient?.breed ? ` • ${patient.breed}` : ""}</p>
                              {appt.ownerName && (
                                <p className="flex items-center gap-1.5 text-xs text-accent-subtle">
                                  <User className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{tr("ownerLabel")}: {appt.ownerName}</span>
                                </p>
                              )}
                              {appt.ownerPhone && (
                                <a href={`tel:${appt.ownerPhone}`} className="flex w-fit items-center gap-1.5 text-xs text-primary hover:underline"><Phone className="h-3.5 w-3.5 shrink-0" />{appt.ownerPhone}</a>
                              )}
                            </div>
                          </div>
                          <div className="min-w-0 space-y-1 text-[13px] text-accent-muted">
                            <p className="flex items-center gap-2"><Calendar className="h-4 w-4 shrink-0 text-accent-faint" />{appt.datetime ? `${formatDate(appt.datetime)} • ${formatTime(appt.datetime)}` : tr("timeNotSet")}</p>
                            <p className="flex items-start gap-2"><Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-accent-faint" /><span className="line-clamp-2">{tr("reasonLabel")}: {appt.notes || tr("noReasonGiven")}</span></p>
                          </div>
                          <span className={cn("w-fit rounded-full px-3 py-1 text-xs font-semibold", APPT_PILL[appt.status])}>{appt.status === "pending" ? tr("pendingConfirmation") : statusLabel(appt.status)}</span>
                          <div className="flex items-center gap-2 lg:justify-end">
                            {appt.status === "pending" && (
                              <>
                                <Button onClick={() => setAppointmentStatus(appt.id, "confirmed")} className="h-9 flex-1 rounded-full px-5 lg:flex-none"><Check />{tr("confirmAction")}</Button>
                                <Button variant="outline" onClick={() => setAppointmentStatus(appt.id, "cancelled")} className="h-9 flex-1 rounded-full border-danger/40 px-4 text-danger-fg hover:bg-danger-light lg:flex-none"><X />{tr("declineAction")}</Button>
                              </>
                            )}
                            {appt.status === "confirmed" && <Button variant="outline" onClick={() => setAppointmentStatus(appt.id, "completed")} className="h-9 rounded-full border-primary/50 px-4 text-primary hover:bg-primary/5"><CircleCheck />{tr("completeAction")}</Button>}
                            <ApptMenu
                              tr={tr}
                              phone={appt.ownerPhone}
                              onRecord={patient ? () => openPatientRecord(patient) : undefined}
                              onCancel={appt.status === "confirmed" ? () => setAppointmentStatus(appt.id, "cancelled") : undefined}
                              onDelete={appt.status === "cancelled" ? () => setDeletingAppointment(appt) : undefined}
                            />
                            {!appt.ownerPhone && !patient && appt.status !== "confirmed" && appt.status !== "cancelled" && <span aria-hidden="true" className="hidden h-9 w-9 shrink-0 lg:block" />}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#eef6f4] px-4 py-3 text-xs leading-relaxed text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{tr("availabilityNote")}
                </p>
              </section>
            </div>
          );
        })()}

        {/* ─── Patients ─── */}
        {activeSection === "patients" && (
          <div className="animate-in">
            <SectionHeader icon={PawPrint}
              title={tr("patients")}
              subtitle={tr("patientsSubtitle")}
              action={<SearchInput value={searchQuery} onChange={setSearchQuery} placeholder={tr("searchPatientsPlaceholder")} className="w-full sm:w-72" />}
            />
            <div className="mb-4">
              <FilterChips
                value={patientFilter}
                onChange={setPatientFilter}
                options={[
                  { value: "all", label: tr("filterAll"), count: patients.length },
                  { value: "high-risk", label: tr("filterHighRisk"), count: patients.filter((p) => p.lastRisk?.level === "high").length },
                  { value: "vaccine-overdue", label: tr("filterVaccineOverdue"), count: patients.filter((p) => p.vaccineStatus === "overdue").length },
                  { value: "needs-diagnosis", label: tr("filterNeedsDiagnosis"), count: patients.filter((p) => p.lastRisk?.predictionId && !p.lastRisk.vetDiagnosis).length },
                ]}
              />
            </div>
            {filteredPatients.length === 0 ? (
              <Panel>
                {patients.length === 0
                  ? <EmptyState icon={PawPrint} title={loading ? tr("loadingData") : tr("noPatients")} description={loading ? undefined : tr("noPatientsDesc")} />
                  : <EmptyState icon={PawPrint} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
              </Panel>
            ) : (
              <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
                {filteredPatients.map((patient) => {
                  const vaccine = vaccineBadge(patient.vaccineStatus);
                  const diagnosed = Boolean(patient.lastRisk?.vetDiagnosis);
                  return (
                    <button
                      key={patient.id}
                      type="button"
                      onClick={() => openPatientRecord(patient)}
                      className="group flex flex-col rounded-2xl border border-border bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-md"
                    >
                      <span className="flex items-start gap-3.5">
                        <PetAvatar name={patient.petName} species={patient.species} photoUrl={patient.photoUrl} size="lg" className="h-16 w-16 rounded-2xl" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-base font-bold text-accent">{patient.petName}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint group-hover:text-primary" />
                          </span>
                          <span className="block truncate text-sm text-accent-subtle">{patient.breed || patient.species} • {patient.ageYears} {tr("ageShort")}</span>
                          <span className="mt-2 flex flex-wrap gap-1.5">
                            {patient.lastRisk ? <Badge variant={riskBadge(patient.lastRisk.level)}>{levelLabel(patient.lastRisk.level)}</Badge> : null}
                            <Badge variant={vaccine.variant}><Syringe />{vaccine.label}</Badge>
                          </span>
                        </span>
                      </span>
                      <span className="mt-4 flex items-center gap-3 rounded-xl bg-surface-secondary px-3 py-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Stethoscope className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-accent">
                            {patient.lastRisk ? (patient.lastRisk.vetDiagnosis || patient.lastRisk.disease) : tr("noAssessmentYet")}
                          </span>
                          {patient.lastRisk ? (
                            <span className={cn("block text-xs font-medium", diagnosed ? "text-success-fg" : "text-[#b45309]")}>
                              {diagnosed ? tr("diagnosisRecorded") : tr("filterNeedsDiagnosis")}
                            </span>
                          ) : null}
                        </span>
                        {diagnosed ? <Check className="h-4 w-4 shrink-0 text-success" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ─── Follow-ups ─── */}
        {activeSection === "follow-ups" && (
          <div className="animate-in">
            <SectionHeader icon={Activity} title={tr("navFollowUps")} subtitle={tr("followUpsSubtitle")} />
            {followUps.length === 0 ? (
              <Panel><EmptyState icon={Check} title={loading ? tr("loadingData") : tr("noFollowUps")} /></Panel>
            ) : (
              <div className="space-y-6">
                {followUpGroups.map((group) => {
                  const rows = followUps.filter((row) => row.group === group.key);
                  if (rows.length === 0) return null;
                  return (
                    <Panel key={group.key} title={<span className="flex items-center gap-2">{group.label}<Badge>{rows.length}</Badge></span>}>
                      <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
                        {rows.map((row) => {
                          const patient = patients.find((p) => p.id === row.patientId);
                          return (
                            <li key={row.id}>
                              <button
                                type="button"
                                disabled={!patient}
                                onClick={() => patient && openPatientRecord(patient)}
                                className="group flex w-full items-center gap-3.5 rounded-2xl border border-border bg-surface p-3.5 text-left transition-all hover:border-primary/40 hover:shadow-sm"
                              >
                                <span className="relative shrink-0">
                                  <PetAvatar name={row.petName} species={patient?.species} photoUrl={patient?.photoUrl} size="md" />
                                  <span className={cn("absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full ring-2 ring-surface", group.tone)}>
                                    <group.icon className="h-3.5 w-3.5" />
                                  </span>
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-bold text-accent">{row.petName}</span>
                                  <span className="block truncate text-sm text-accent-subtle">{row.detail}</span>
                                </span>
                                <Badge variant={row.priority === "high" ? "danger" : "warning"}>{levelLabel(row.priority)}</Badge>
                                <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint group-hover:text-primary" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </Panel>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ─── Messages ─── */}
        {activeSection === "messages" && (
          <div className="animate-in">
            <SectionHeader icon={MessageSquare} title={tr("navMessages")} subtitle={tr("messagesSubtitle")} />
            {inquiries.length === 0 ? (
              <Panel><EmptyState icon={MessageSquare} title={loading ? tr("loadingData") : tr("noInquiriesYet")} /></Panel>
            ) : (
              <div className="grid overflow-hidden rounded-2xl border border-border bg-surface shadow-xs lg:h-[calc(100dvh-15rem)] lg:min-h-[480px] lg:grid-cols-[320px_minmax(0,1fr)]">
                {/* Conversation list — hidden on phones while a thread is open */}
                <ul className={cn("divide-y divide-border overflow-y-auto border-border lg:border-r", selectedInquiry && "hidden lg:block")}>
                  {inquiries.map((inq) => {
                    const last = inq.messages?.[inq.messages.length - 1];
                    const active = inq.id === selectedInquiryId;
                    return (
                      <li key={inq.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedInquiryId(inq.id)}
                          className={cn("flex w-full gap-3 px-4 py-3.5 text-left transition-colors", active ? "bg-primary/10" : "hover:bg-surface-secondary")}
                        >
                          <PetAvatar name={inq.petName || "?"} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className={cn("truncate text-sm", inq.status === "awaiting_vet" ? "font-semibold text-accent" : "font-medium text-accent-muted")}>{inq.petName || "—"}</span>
                              <span className="shrink-0 text-xs text-accent-faint">{new Date(last?.createdAt ?? inq.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>
                            </span>
                            <span className="mt-0.5 block truncate text-sm text-accent-subtle">{last?.body ?? inq.message}</span>
                            {inq.status === "awaiting_vet" && <Badge variant="warning" className="mt-1.5">{inquiryStatusLabel(inq.status)}</Badge>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {/* Thread */}
                <div className={cn("flex min-h-[420px] flex-col", !selectedInquiry && "hidden lg:flex")}>
                  {!selectedInquiry ? (
                    <EmptyState className="flex-1" icon={MessageSquare} title={tr("selectConversation")} description={tr("selectConversationDesc")} />
                  ) : (
                    <>
                      <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
                        <button type="button" onClick={() => setSelectedInquiryId(null)} className="-ml-1 rounded-lg p-1.5 text-accent-subtle hover:bg-surface-tertiary lg:hidden" aria-label={tr("goBack")}>
                          <ArrowLeft className="h-5 w-5" />
                        </button>
                        <PetAvatar name={selectedInquiry.petName || "?"} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-accent">{selectedInquiry.petName || "—"}</p>
                          <p className="truncate text-sm text-accent-subtle">{selectedInquiry.clinicName}</p>
                        </div>
                        <Badge variant={selectedInquiry.status === "awaiting_vet" ? "warning" : selectedInquiry.status === "answered" ? "success" : "default"}>
                          {inquiryStatusLabel(selectedInquiry.status)}
                        </Badge>
                        <Button
                          size="sm"
                          variant="dangerGhost"
                          onClick={() => setClearingInquiry(selectedInquiry)}
                          disabled={clearingInquiryId === selectedInquiry.id}
                          aria-label={tr("clearAction")}
                        >
                          <Trash2 />
                        </Button>
                      </div>

                      {/* The whole exchange, so a follow-up is read in context. */}
                      <div className="flex-1 space-y-3 overflow-y-auto bg-surface-secondary px-5 py-5">
                        {(selectedInquiry.messages ?? []).map((msg, index) => {
                          const mine = msg.senderRole === "vet";
                          return (
                            <div key={index} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                              <div className={cn(
                                "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-xs",
                                mine ? "rounded-br-md bg-primary text-primary-fg" : "rounded-bl-md border border-border bg-surface text-accent",
                              )}>
                                <p className="whitespace-pre-wrap">{msg.body}</p>
                                <p className={cn("mt-1 text-xs", mine ? "text-primary-fg/80" : "text-accent-faint")}>
                                  {mine ? tr("threadYouLabel") : tr("threadOwnerLabel")} · {new Date(msg.createdAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {selectedInquiry.status === "closed" ? (
                        <p className="border-t border-border px-5 py-4 text-sm text-accent-subtle">{tr("threadClosedVet")}</p>
                      ) : (
                        <form
                          className="border-t border-border p-4"
                          onSubmit={(event) => { event.preventDefault(); void handleReplyInquiry(selectedInquiry.id); }}
                        >
                          <div className="flex items-end gap-2">
                            <textarea
                              rows={2}
                              className="min-h-[44px] flex-1 resize-none rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-accent outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                              placeholder={tr("replyPlaceholder")}
                              value={replyByInquiry[selectedInquiry.id] || ""}
                              onChange={(e) => setReplyByInquiry((prev) => ({ ...prev, [selectedInquiry.id]: e.target.value }))}
                              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void handleReplyInquiry(selectedInquiry.id); } }}
                            />
                            <Button type="submit" size="lg" disabled={!(replyByInquiry[selectedInquiry.id] || "").trim() || replyingId === selectedInquiry.id} aria-label={tr("replyAction")}>
                              <Send />
                            </Button>
                          </div>
                          <p className="mt-2 text-xs text-accent-faint">{selectedInquiry.remainingMessages} {tr("messagesRemaining")}</p>
                        </form>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── Profile ─── */}
        {activeSection === "profile" && (
          <div className="animate-in">
            <SectionHeader icon={Stethoscope} title={tr("doctorDetails")} subtitle={tr("profileSubtitle")} />
            <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
              <ProfileCover
                avatar={
                  <PhotoPicker
                    name={displayName}
                    value={vetProfile.photoDataUrl}
                    onChange={(dataUrl) => setVetProfile((p) => ({ ...p, photoDataUrl: dataUrl }))}
                    onClear={() => setVetProfile((p) => ({ ...p, photoDataUrl: "" }))}
                  />
                }
                name={welcomeName}
                role={vetProfile.specialization || tr("veterinarian")}
                roleIcon={Stethoscope}
                stats={[[patients.length, tr("patients")], [appointments.length, tr("appointments")], [inquiries.length, tr("navMessages")]]}
              >
                {vetProfile.bio ? <p className="mt-4 text-center text-sm text-accent-muted">{vetProfile.bio}</p> : null}
              </ProfileCover>

              <Panel title={tr("updateProfessionalDetails")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label>{tr("fullName")}</Label><Input value={vetProfile.name} onChange={(e) => setVetProfile((p) => ({ ...p, name: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>{tr("specialization")}</Label><Input value={vetProfile.specialization} onChange={(e) => setVetProfile((p) => ({ ...p, specialization: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>{tr("email")}</Label><Input type="email" value={vetProfile.email} readOnly disabled /></div>
                  <div className="space-y-1.5"><Label>{tr("phone")}</Label><Input value={vetProfile.phone} onChange={(e) => setVetProfile((p) => ({ ...p, phone: e.target.value }))} /></div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>{tr("bio")}</Label>
                    <textarea
                      value={vetProfile.bio}
                      onChange={(e) => setVetProfile((p) => ({ ...p, bio: e.target.value }))}
                      placeholder={tr("briefSummaryPlaceholder")}
                      className="h-24 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-accent outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div className="mt-6 flex justify-end border-t border-border pt-5">
                  <Button onClick={handleSaveProfile} disabled={profileSaving || profileLoading}>
                    <Check />{profileSaving ? tr("loadingData") : tr("saveProfile")}
                  </Button>
                </div>
              </Panel>
            </div>
            <div className="mt-6"><VetBoardingPanel /></div>
          </div>
        )}
      </AppShell>

      {/* Patient record: vaccination, full AI assessment, and the diagnosis form. */}
      <Dialog open={Boolean(openPatient)} onOpenChange={(open) => { if (!open) { setOpenPatient(null); setViewedAssessment(null); } }}>
        <DialogContent className="max-w-2xl">
          {openPatient && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4">
                  <PetAvatar name={openPatient.petName} species={openPatient.species} photoUrl={openPatient.photoUrl} size="lg" />
                  <div className="min-w-0">
                    <DialogTitle>{openPatient.petName}</DialogTitle>
                    <DialogDescription>
                      {tr("patientRecord")} · {openPatient.breed || openPatient.species} · {openPatient.ageYears} {tr("ageShort")}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="mt-6 space-y-6 text-sm">
                {/* Vaccination */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-info-light text-info-fg"><Syringe className="h-[18px] w-[18px]" /></span>
                    <div>
                      <p className="text-xs font-medium text-accent-faint">{tr("nextVaccine")}</p>
                      <p className="font-medium text-accent">
                        {openPatient.nextVaccine ? `${openPatient.nextVaccine.name} · ${formatDate(openPatient.nextVaccine.dueAt)}` : tr("noVaccineRecords")}
                      </p>
                    </div>
                  </div>
                  <Badge variant={vaccineBadge(openPatient.vaccineStatus).variant}>{vaccineBadge(openPatient.vaccineStatus).label}</Badge>
                </div>

                {/* AI assessment */}
                <section>
                  <h4 className="mb-3 font-semibold text-accent">{tr("latestAssessment")}</h4>
                  {!openPatient.lastRisk?.predictionId ? (
                    <p className="rounded-xl border border-dashed border-border p-4 text-center text-accent-subtle">{tr("noAssessmentYet")}</p>
                  ) : assessmentLoading || !viewedAssessment ? (
                    <p className="text-accent-subtle">{tr("loadingData")}</p>
                  ) : (
                    <div className="space-y-5 rounded-xl border border-border p-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <Badge variant={riskBadge(viewedAssessment.risk_level)}>{levelLabel(viewedAssessment.risk_level)}</Badge>
                        <span className="text-accent-subtle">{tr("confidence")}: <strong className="text-accent">{Math.round((viewedAssessment.confidence_score ?? 0) * 100)}%</strong></span>
                        {viewedAssessment.created_at ? <span className="text-accent-faint">· {formatDate(viewedAssessment.created_at)}</span> : null}
                      </div>

                      <div>
                        <p className="mb-2 text-xs font-semibold text-accent-faint">{tr("predictedConditions")}</p>
                        <div className="space-y-2">
                          {(viewedAssessment.predicted_diseases ?? []).map((d) => {
                            const pct = Math.round((d.probability ?? 0) * 100);
                            return (
                              <div key={d.disease}>
                                <div className="flex items-center justify-between">
                                  <span className="text-accent">{d.disease_localized || d.disease}</span>
                                  <span className="tabular-nums text-accent-subtle">{pct}%</span>
                                </div>
                                <div className="mt-1 h-1.5 rounded-full bg-surface-tertiary"><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {viewedAssessment.payload && (
                        <div>
                          <p className="mb-2 text-xs font-semibold text-accent-faint">{tr("ownerReported")}</p>
                          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-accent-muted">
                            {[
                              [tr("appetite"), viewedAssessment.payload.appetite_level],
                              [tr("activity"), viewedAssessment.payload.activity_level],
                              [tr("vomiting"), viewedAssessment.payload.vomiting_frequency],
                              [tr("diarrhoea"), viewedAssessment.payload.diarrhea_level],
                              [tr("urination"), viewedAssessment.payload.urine_frequency],
                            ].map(([label, value]) => (
                              <div key={label} className="flex justify-between gap-2"><dt className="text-accent-subtle">{label}</dt><dd className="font-medium text-accent">{vitalValueLabel(value, language)}</dd></div>
                            ))}
                          </dl>
                          {(viewedAssessment.payload.symptoms ?? []).length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {(viewedAssessment.payload.symptoms ?? []).map((symptom) => <Badge key={symptom} variant="info">{symptomLabel(symptom, language)}</Badge>)}
                            </div>
                          )}
                          {viewedAssessment.payload.notes && <p className="mt-3 italic text-accent-subtle">“{viewedAssessment.payload.notes}”</p>}
                        </div>
                      )}

                      {(viewedAssessment.top_features ?? []).length > 0 && (
                        <div>
                          <p className="mb-2 text-xs font-semibold text-accent-faint">{tr("influencingFactors")}</p>
                          <ul className="list-inside list-disc space-y-1 text-accent-muted">
                            {(viewedAssessment.top_features ?? []).filter((f) => !f.field || String(f.value ?? "").trim()).slice(0, 5).map((f, i) => (
                              <li key={`${f.field ?? ""}-${f.feature}-${i}`}>{factorLabel(f, language)}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {(viewedAssessment.ontology_links ?? []).length > 0 && (
                        <details className="rounded-lg bg-surface-secondary p-3">
                          <summary className="cursor-pointer text-xs font-semibold text-accent-subtle">{tr("knowledgeBaseLinks")}</summary>
                          <ul className="mt-2 space-y-1 text-accent-muted">
                            {(viewedAssessment.ontology_links ?? []).slice(0, 6).map((l, i) => (
                              <li key={`${l.symptom}-${l.disease}-${i}`}>{l.symptom_localized || l.symptom} → {l.disease_localized || l.disease}</li>
                            ))}
                          </ul>
                        </details>
                      )}

                      <p className="border-t border-border pt-3 text-xs text-accent-faint">{viewedAssessment.disclaimer}</p>
                    </div>
                  )}
                </section>

                {/* Diagnosis */}
                {openPatient.lastRisk?.predictionId && (
                  <section className="rounded-xl bg-surface-secondary p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-semibold text-accent">{tr("actualDiagnosis")}</h4>
                        <p className="mt-0.5 text-xs text-accent-subtle">{tr("diagnosisHelp")}</p>
                      </div>
                      {openPatient.lastRisk.vetDiagnosis && !diagnosisEditing && (
                        <Button size="sm" variant="secondary" onClick={() => setDiagnosisEditing(true)}>{tr("edit")}</Button>
                      )}
                    </div>
                    {openPatient.lastRisk.vetDiagnosis && !diagnosisEditing ? (
                      <p className="mt-3 flex items-center gap-2 font-medium text-accent">
                        <ClipboardCheck className="h-4 w-4 text-success" />{openPatient.lastRisk.vetDiagnosis}
                      </p>
                    ) : (
                      <div className="mt-3 space-y-3">
                        <p className="text-accent-subtle">{tr("aiPredicted")}: <span className="font-medium text-accent">{openPatient.lastRisk.disease}</span></p>
                        <div className="space-y-1.5"><Label>{tr("actualDiagnosis")}</Label><Input value={diagnosisText} onChange={(e) => setDiagnosisText(e.target.value)} /></div>
                        <div className="space-y-1.5"><Label>{tr("diagnosisNotes")}</Label><Input value={diagnosisNotes} onChange={(e) => setDiagnosisNotes(e.target.value)} /></div>
                        <div className="flex justify-end gap-2">
                          {diagnosisEditing && <Button variant="secondary" onClick={() => setDiagnosisEditing(false)}>{tr("cancel")}</Button>}
                          <Button disabled={diagnosisSaving || !diagnosisText.trim()} onClick={() => saveDiagnosis(openPatient)}>
                            <Check />{diagnosisSaving ? tr("loadingData") : tr("saveDiagnosis")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Clearing a thread removes it for the owner too, so it asks first. */}
      <Dialog open={Boolean(clearingInquiry)} onOpenChange={(open) => { if (!open) setClearingInquiry(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("clearInquiryTitle")}</DialogTitle>
            <DialogDescription>{tr("clearInquiryBody")}</DialogDescription>
          </DialogHeader>
          {clearingInquiry ? (
            <p className="mt-2 text-sm text-accent-subtle">
              {clearingInquiry.petName || "—"}
              {clearingInquiry.clinicName ? ` · ${clearingInquiry.clinicName}` : ""}
            </p>
          ) : null}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setClearingInquiry(null)}>{tr("cancel")}</Button>
            <Button variant="danger" onClick={() => { if (clearingInquiry) void clearInquiry(clearingInquiry); }} disabled={clearingInquiryId === clearingInquiry?.id}>
              {tr("clearAction")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Removing a booking is not recoverable, so it asks first and names the
          animal being removed. */}
      <Dialog open={Boolean(deletingAppointment)} onOpenChange={(open) => { if (!open) setDeletingAppointment(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("deleteBookingTitle")}</DialogTitle>
            <DialogDescription>{tr("deleteBookingBody")}</DialogDescription>
          </DialogHeader>
          {deletingAppointment ? (
            <p className="mt-2 text-sm text-accent-subtle">
              {deletingAppointment.petName} &middot; {deletingAppointment.surgeonName}
              {deletingAppointment.datetime ? ` · ${formatDateTime(deletingAppointment.datetime)}` : ""}
            </p>
          ) : null}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeletingAppointment(null)}>{tr("cancel")}</Button>
            <Button variant="danger" onClick={() => { if (deletingAppointment) void deleteCancelledAppointment(deletingAppointment); }} disabled={deletingAppointmentId === deletingAppointment?.id}>
              {tr("delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sign out asks first rather than firing on the click. */}
      <Dialog open={confirmingSignOut} onOpenChange={setConfirmingSignOut}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("signOutConfirmTitle")}</DialogTitle>
            <DialogDescription>{tr("signOutConfirmBody")}</DialogDescription>
          </DialogHeader>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmingSignOut(false)}>{tr("cancel")}</Button>
            <Button onClick={performLogout}>{tr("signOut")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

const STAT_TONE = {
  mint: { icon: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg", value: "text-[#17734f] dark:text-success-fg" },
  blue: { icon: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg", value: "text-[#1d6fb0] dark:text-info-fg" },
  amber: { icon: "bg-[#fde9c8] text-[#c2700c] dark:bg-warning/15 dark:text-warning-fg", value: "text-[#c2700c] dark:text-warning-fg" },
  violet: { icon: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary", value: "text-[#6c4fd6] dark:text-primary" },
} as const;

/** Stat card from the vet designs: tinted round icon, number, label, optional hint and chevron. */
function VetStat({ tone, icon: Icon, value, label, hint, onClick, big }: {
  tone: keyof typeof STAT_TONE; icon: LucideIcon; value: ReactNode; label: string; hint?: string; onClick?: () => void; big?: boolean;
}) {
  const t = STAT_TONE[tone];
  return (
    <button type="button" onClick={onClick} className="group flex h-full w-full items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-left shadow-xs transition-shadow hover:shadow-md sm:gap-4 sm:p-4">
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full sm:h-14 sm:w-14", t.icon)}><Icon className="h-5 w-5 sm:h-7 sm:w-7" /></span>
      <span className="min-w-0 flex-1">
        {big ? (
          <>
            <span className="block text-[13px] leading-snug text-[#0e3b43] dark:text-accent">{label}</span>
            <span className={cn("block text-2xl font-bold leading-tight tabular-nums", t.value)}>{value}</span>
          </>
        ) : (
          <>
            <span className="block text-2xl font-bold leading-tight tabular-nums text-[#0e3b43] dark:text-accent">{value}</span>
            <span className="block text-[13px] leading-snug text-[#0e3b43] dark:text-accent">{label}</span>
            {hint && <span className="mt-0.5 hidden text-xs text-accent-subtle sm:block">{hint}</span>}
          </>
        )}
      </span>
      {onClick && <ChevronRight className="hidden h-5 w-5 shrink-0 text-accent-faint group-hover:text-primary sm:block" />}
    </button>
  );
}

const ATTENTION_TONE = {
  danger: { icon: "bg-danger-light text-danger-fg", title: "text-danger-fg", pill: "bg-danger-light text-danger-fg" },
  primary: { icon: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg", title: "text-[#0e3b43] dark:text-accent", pill: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg" },
  info: { icon: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary", title: "text-[#6c4fd6] dark:text-primary", pill: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary" },
} as const;

const APPT_PILL: Record<BackendAppointment["status"], string> = {
  pending: "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg",
  confirmed: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg",
  completed: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  cancelled: "bg-danger-light text-danger-fg",
};

/** The ⋮ menu on an appointment row. */
function ApptMenu({ tr, phone, onRecord, onCancel, onDelete }: {
  tr: (k: string) => string; phone?: string; onRecord?: () => void; onCancel?: () => void; onDelete?: () => void;
}) {
  if (!phone && !onRecord && !onCancel && !onDelete) return null;
  const item = "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] outline-none data-[highlighted]:bg-surface-secondary";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={tr("moreActions")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-accent-subtle outline-none hover:bg-surface-secondary focus-visible:ring-2 focus-visible:ring-primary">
        <MoreVertical className="h-5 w-5" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[190px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          {onRecord && <DropdownMenu.Item onSelect={onRecord} className={cn(item, "text-accent")}><FileText className="h-4 w-4 text-primary" />{tr("viewPatientRecord")}</DropdownMenu.Item>}
          {phone && <DropdownMenu.Item asChild className={cn(item, "text-accent")}><a href={`tel:${phone}`}><Phone className="h-4 w-4 text-primary" />{tr("callOwner")}</a></DropdownMenu.Item>}
          {onCancel && <DropdownMenu.Item onSelect={onCancel} className={cn(item, "text-danger-fg data-[highlighted]:bg-danger-light")}><X className="h-4 w-4" />{tr("cancelAppointment")}</DropdownMenu.Item>}
          {onDelete && <DropdownMenu.Item onSelect={onDelete} className={cn(item, "text-danger-fg data-[highlighted]:bg-danger-light")}><Trash2 className="h-4 w-4" />{tr("delete")}</DropdownMenu.Item>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
