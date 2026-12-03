import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { factorLabel, symptomLabel, vitalValueLabel } from "../lib/clinical-labels";
import { BioField, PROFILE_FIELD, ProfileDetailsCard, ProfileField, ProfileSummaryCard, openProfileEdit } from "../components/profile/ProfileLayout";
import { PhoneField, formatPhone, isValidPhone, normalizePhone } from "../components/ui/phone-field";
import { OwnerAccountDesk } from "../components/owner/OwnerAccountDesk";
import { nameCaseOnInput } from "../lib/name-case";
import { AnnouncementBanners } from "../components/AnnouncementBanners";
import { NotificationCenter } from "../components/NotificationCenter";
import { PetAvatar } from "../components/PetAvatar";
import {
  EmptyState, FeatureBanner, Panel, Skeleton,
} from "../components/ui/page";
import { PhoneSearch, StatusDot } from "../components/ui/role-phone";
import apptsHeroArt from "../assets/images/vet-appts-hero-d1.webp";
import { HeroCard } from "../components/ui/phone-art-hero";
import { SolidPaw } from "../components/ui/solid-paw";
import apptsEmptyArt from "../assets/images/appts-empty-design.webp";
import vetKeepCat from "../assets/images/vet-keep-cat.webp";
import { LeafBanner, OwnerGreetingBanner, OwnerSidebarCard } from "../components/owner/OwnerDesk";
import { ShieldPaw, VD_CARD, VD_GREEN, VD_NAVY, VD_SUB, VetBackLink, VetCardHead, VetDeskStat, VetNoteCard, VetQuickActions } from "../components/vet/VetDesk";
import { CalendarSync, Lightbulb, MapPin, PhoneCall } from "lucide-react";
import { useIsPhone } from "../lib/use-phone";
import { SortMenu } from "../components/ui/sort-menu";
import { CancelAppointmentDialog } from "../components/CancelAppointmentDialog";
import { getAccessToken, getProfileNameForRole, getVerifiedRole, logout, saveProfileName } from "../lib/session";
import { t, useLanguageStore } from "../lib/language";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { cn } from "../lib/utils";
import { toast } from "../lib/use-toast";
import { initialTab, useTabRoute } from "../lib/use-tab-route";
import { cancelAppointment, deleteInquiry, listAllAppointments, listClinics, updateAppointment, listInquiries, sendInquiryMessage } from "../lib/clinic-api";
import { listAllPets, type BackendPet } from "../lib/pet-api";
import { listVaccinations } from "../lib/vaccination-api";
import { getPrediction, getPredictionHistory, recordVetDiagnosis, type StoredPrediction } from "../lib/prediction-api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { getMyProfile, updateMyProfile } from "../lib/auth-api";
import { VetBoardingPanel } from "../components/boarding/VetBoardingPanel";
import { VetRecommendations } from "../components/shop/Recommendations";
import type { Appointment as BackendAppointment, SurgeonInquiry, VetClinic } from "@companion-ai/shared-types";
import {
  Activity, AlertTriangle, Bell, Calendar, CalendarCheck, Check, ChevronRight, CircleCheck, ClipboardCheck, Clock, FileText, Funnel, Home, Mars, MessageSquare, MoreVertical, PawPrint, Phone, Search, Send, Stethoscope, Syringe, Trash2, User, Venus, X, type LucideIcon,
  Mail, Cat, CalendarClock, CircleX, Dog, FolderOpen, ShieldCheck, NotebookPen, Sparkles, ArrowRight, CalendarDays, Users, HeartPulse, MessageSquareText,
} from "lucide-react";
import { confirmAction, fill } from "../components/ConfirmHost";
import { scrollPageTop } from "../lib/scroll";
import { VetApptsPhone, VetFollowUpsPhone, VetPatientPhone, VetPatientsPhone, VetThreadPhone, type VetFollowUpCard, type VetHistoryItem, type VetPatientCard, type VetPatientStat, type VetPatientTab, type VetReminder } from "../components/vet/VetPhone";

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
type PatientFilter = "all" | "high-risk" | "vaccine-overdue" | "vaccine-due" | "needs-diagnosis";
type SpeciesFilter = "all" | "dog" | "cat";
type MessageTab = "all" | "unread" | "closed";
type FollowUpTab = "all" | "vaccinations" | "checkups" | "other";
type PriorityFilter = "any" | "high" | "medium";

/** Owner messages since the vet last replied — what "unread" means for a thread. */
function unreadCount(inquiry: SurgeonInquiry): number {
  const messages = inquiry.messages ?? [];
  let count = 0;
  for (let i = messages.length - 1; i >= 0 && messages[i].senderRole === "owner"; i -= 1) count += 1;
  return count;
}

/** A pet's photo from pet-service (`photoURL`), or older cached field names. */
function petPhoto(pet: unknown): string | undefined {
  const p = (pet ?? {}) as { photoURL?: string; photoUrl?: string; photoDataUrl?: string };
  return p.photoURL || p.photoUrl || p.photoDataUrl || undefined;
}

interface AppointmentRow {
  id: string;
  petId: string;
  petName: string;
  species: string;
  breed?: string;
  photoUrl?: string;
  clinicName: string;
  surgeonName: string;
  datetime: string | null;
  status: BackendAppointment["status"];
  notes?: string;
  // Attached by clinic-service for staff callers so the vet knows who is
  // bringing the animal; absent for owner callers.
  ownerName?: string;
  ownerPhone?: string;
  /** What the clinic or owner gave as the reason, on a cancelled booking. */
  cancelReason?: string;
}

interface PatientRow {
  id: string;
  petName: string;
  species: string;
  breed: string;
  ageYears: number;
  weightKg?: number;
  ownerId: string;
  sex?: "male" | "female";
  photoUrl?: string;
  vaccineStatus: "up-to-date" | "due-soon" | "overdue" | "none";
  vaccinations: Array<{ name: string; givenAt: string; dueAt: string }>;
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
  // "diagnosis": an AI assessment the vet has not yet recorded a diagnosis for.
  group: "overdue" | "due-soon" | "risk" | "diagnosis";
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

  const [activeSection, setActiveSection] = useState<VetSection>(() => initialTab(VET_SECTIONS, "overview"));
  const isPhone = useIsPhone();
  const [sheetTab, setSheetTab] = useState<"overview" | "record" | "notes">("overview");
  const [appointmentTab, setAppointmentTab] = useState<AppointmentTab>("requests");
  // Phone Appointments: a section shows its first three until View All.

  // Phones: the chosen bookings tab (each lists only its own kind).
  const apptFocus = appointmentTab;
  const setApptFocus = setAppointmentTab;
  const [showAllAttention, setShowAllAttention] = useState(false);
  // Decline / cancel asks first (see setAppointmentStatus).
  const [cancellingAppt, setCancellingAppt] = useState<{ appt: AppointmentRow; mode: "decline" | "cancel" } | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [patientFilter, setPatientFilter] = useState<PatientFilter>("all");
  // Phone My Patients: the stat tile chosen as a filter; phone patient page: its tab.
  const [patientStat, setPatientStat] = useState<VetPatientStat>("all");
  const [patientTab, setPatientTab] = useState<VetPatientTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>("all");
  const [recordsPatient, setRecordsPatient] = useState<PatientRow | null>(null);
  const [messageTab, setMessageTab] = useState<MessageTab>("all");
  const [messageQuery, setMessageQuery] = useState("");
  const [followUpTab, setFollowUpTab] = useState<FollowUpTab>("all");
  // Desktop Follow-ups: the follow-up shown in the detail panel (the first in the list until one is picked).
  const [selectedFollowUpId, setSelectedFollowUpId] = useState<string | null>(null);
  const [followUpQuery, setFollowUpQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("any");
  const threadRef = useRef<HTMLDivElement>(null);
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
  // What the server last returned, so Cancel can put the form back.
  const [savedVetProfile, setSavedVetProfile] = useState<VetProfile | null>(null);
  const [lastLoginAt, setLastLoginAt] = useState<string | undefined>(undefined);
  // Desktop account page: the edit form replaces the section while this is on.
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileErrors, setProfileErrors] = useState<{ name?: string; phone?: string; specialization?: string }>({});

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
        setSavedVetProfile(normalized);
        setLastLoginAt(remote.lastLoginAt);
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
          breed: petById.get(appt.petId)?.breed,
          photoUrl: petPhoto(petById.get(appt.petId)),
          clinicName: clinicById.get(appt.clinicId)?.name ?? "-",
          surgeonName: surgeonById.get(appt.surgeonId)?.name ?? "-",
          datetime: slotById.get(appt.slotId)?.datetime ?? appt.datetime ?? null,
          status: appt.status,
          notes: appt.notes,
          ownerName: (appt as { ownerName?: string }).ownerName,
          ownerPhone: (appt as { ownerPhone?: string }).ownerPhone,
          cancelReason: appt.cancelReason,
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
                disease: latest.predicted_diseases?.[0]?.disease_localized || latest.predicted_diseases?.[0]?.disease || "-",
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
            weightKg: pet.weightKg,
            ownerId: pet.ownerId,
            sex: pet.sex,
            // pet-service sends `photoURL`; the other spellings are older cached shapes.
            photoUrl: petPhoto(pet),
            vaccineStatus,
            vaccinations: vaccinations
              .map((record) => ({ name: record.vaccineName, givenAt: record.administeredAt, dueAt: record.nextDueAt }))
              .sort((a, b) => String(b.givenAt).localeCompare(String(a.givenAt))),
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
      } else if (patient.lastRisk?.predictionId && !patient.lastRisk.vetDiagnosis) {
        rows.push({
          id: `diag-${patient.id}`,
          patientId: patient.id,
          petName: patient.petName,
          species: patient.species,
          group: "diagnosis",
          detail: patient.lastRisk.disease,
          priority: "medium",
        });
      }
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, language]);

  const filteredPatients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const ownerNames = new Map<string, string>();
    for (const appt of appointments) if (appt.ownerName && !ownerNames.has(appt.petId)) ownerNames.set(appt.petId, appt.ownerName);
    return patients.filter((patient) => {
      const matchesQuery = !query
        || patient.petName.toLowerCase().includes(query)
        || patient.breed.toLowerCase().includes(query)
        || patient.species.toLowerCase().includes(query)
        || (ownerNames.get(patient.id) ?? "").toLowerCase().includes(query);
      if (!matchesQuery) return false;
      if (speciesFilter !== "all" && patient.species.toLowerCase() !== speciesFilter) return false;
      if (patientFilter === "high-risk") return patient.lastRisk?.level === "high";
      if (patientFilter === "vaccine-overdue") return patient.vaccineStatus === "overdue";
      // Desktop "Vaccination Due": overdue or due within the next two weeks.
      if (patientFilter === "vaccine-due") return patient.vaccineStatus === "overdue" || patient.vaccineStatus === "due-soon";
      if (patientFilter === "needs-diagnosis") return Boolean(patient.lastRisk?.predictionId && !patient.lastRisk.vetDiagnosis);
      return true;
    });
  }, [patients, appointments, searchQuery, patientFilter, speciesFilter]);

  // Open a thread at its latest message.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [selectedInquiryId, inquiries]);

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
  // "Still ahead": a known time no more than an hour gone. A request or visit
  // whose time has passed (or whose slot is gone) belongs under Past, not in
  // Requests or Upcoming.
  const isAhead = (appt: AppointmentRow) => Boolean(appt.datetime) && new Date(appt.datetime!).getTime() >= now - 60 * 60 * 1000;
  const pendingAppointments = appointments.filter((appt) => appt.status === "pending" && isAhead(appt)).sort(byTime);
  const upcomingAppointments = appointments.filter((appt) => appt.status === "confirmed" && isAhead(appt)).sort(byTime);
  const pastAppointments = appointments
    .filter((appt) => appt.status === "completed" || appt.status === "cancelled"
      || ((appt.status === "confirmed" || appt.status === "pending") && !isAhead(appt)))
    .sort((a, b) => byTime(b, a));
  const highRiskPatients = patients.filter((patient) => patient.lastRisk?.level === "high" && isRecent(patient.lastRisk.at));
  const patientsToReview = patients.filter(
    (patient) => (patient.lastRisk?.level === "high" && isRecent(patient.lastRisk.at)) || patient.vaccineStatus === "overdue",
  );
  // "Needs me" rather than "never answered": an owner follow-up puts an already
  // answered thread back in the queue, which is the point of the thread.
  const openInquiries = inquiries.filter((inq) => inq.status === "awaiting_vet");
  const selectedInquiry = inquiries.find((inq) => inq.id === selectedInquiryId) ?? null;

  // Owner and visits come from this vet's own bookings — nothing wider.
  const ownerNameFor = (petId: string) =>
    appointments.find((a) => a.petId === petId && a.ownerName)?.ownerName
    ?? inquiries.find((i) => i.petId === petId && i.ownerName)?.ownerName;
  const ownerPhoneFor = (petId: string) => appointments.find((a) => a.petId === petId && a.ownerPhone)?.ownerPhone;
  const visitsFor = (petId: string) => appointments.filter((a) => a.petId === petId && a.datetime).sort((a, b) => byTime(b, a));
  const lastVisitFor = (petId: string) => visitsFor(petId).find((a) =>
    a.status === "completed" || (a.status === "confirmed" && new Date(a.datetime ?? 0).getTime() < now));
  const relativeTime = (iso: string) => {
    const days = Math.round((new Date(iso).getTime() - now) / 86_400_000);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    const abs = Math.abs(days);
    if (abs < 7) return rtf.format(days, "day");
    if (abs < 30) return rtf.format(Math.round(days / 7), "week");
    if (abs < 365) return rtf.format(Math.round(days / 30), "month");
    return rtf.format(Math.round(days / 365), "year");
  };
  const speciesWord = (species?: string) => tr((species ?? "").toLowerCase() === "cat" ? "cat" : "dog");
  const petLine = (petId: string, fallbackName: string) => {
    const pet = patients.find((p) => p.id === petId);
    return pet ? `${pet.petName} (${speciesWord(pet.species)}) • ${pet.ageYears} ${tr("ageShort")}` : fallbackName;
  };
  const messageTime = (iso: string) => {
    const d = new Date(iso);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (d >= today) return d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
    if (d >= new Date(today.getTime() - 86_400_000)) return tr("yesterday");
    return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  };
  const bubbleTime = (iso: string) => {
    const d = new Date(iso);
    return new Date().toDateString() === d.toDateString()
      ? d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })
      : d.toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  };
  const openThreadFor = (petId: string) => {
    const thread = inquiries.find((i) => i.petId === petId);
    if (!thread) return;
    setSelectedInquiryId(thread.id);
    setRecordsPatient(null);
    selectTab("messages");
  };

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
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setDeletingAppointmentId(null);
    }
  }

  /**
   * Change a booking's status. Confirm and Complete happen at once with an
   * Undo in the toast (they are everyday and reversible); Decline and Cancel
   * go through CancelAppointmentDialog first, because they release the slot
   * and notify the owner.
   */
  /** Confirm and Complete ask first too; Undo in the toast stays for a slip after that. */
  async function askThenSetStatus(appt: AppointmentRow, status: "confirmed" | "completed") {
    const when = appt.datetime ? new Date(appt.datetime).toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "-";
    const vars = { name: appt.petName, when };
    const ok = await confirmAction(status === "confirmed"
      ? { tone: "success", title: tr("cfConfirmApptTitle"), description: fill(tr("cfConfirmApptDesc"), vars), confirmLabel: tr("confirmAction") }
      : { tone: "primary", title: tr("cfCompleteApptTitle"), description: fill(tr("cfCompleteApptDesc"), vars), confirmLabel: tr("completeAction") });
    if (ok) await setAppointmentStatus(appt.id, status, { undoable: true });
  }

  async function setAppointmentStatus(id: string, status: BackendAppointment["status"], options: { reason?: string; undoable?: boolean } = {}) {
    const before = appointments.find((appt) => appt.id === id);
    try {
      await updateAppointment(id, { status, ...(status === "cancelled" ? { cancelReason: options.reason ?? "" } : {}) });
      setAppointments((prev) => prev.map((appt) => (appt.id === id ? { ...appt, status, ...(status === "cancelled" ? { cancelReason: options.reason ?? "" } : {}) } : appt)));
      const name = before?.petName ?? "";
      if (options.undoable && before) {
        const previous = before.status;
        toast({
          title: tr(status === "confirmed" ? "apptConfirmedToast" : "apptCompletedToast").replace("{pet}", name),
          variant: "success",
          duration: 7000,
          action: { label: tr("undo"), onClick: () => void setAppointmentStatus(id, previous) },
        });
      } else {
        toast({ title: status === "cancelled" ? tr("apptCancelledToast").replace("{pet}", name) : tr("appointmentUpdated"), variant: "success" });
      }
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  async function finishCancelling(reason: string) {
    if (!cancellingAppt) return;
    setCancelBusy(true);
    await setAppointmentStatus(cancellingAppt.appt.id, "cancelled", { reason });
    setCancelBusy(false);
    setCancellingAppt(null);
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
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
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
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setReplyingId(null);
    }
  }

  async function handleSaveProfile() {
    const errors = {
      name: vetProfile.name.trim() ? undefined : tr("pfErrName"),
      phone: !vetProfile.phone.trim() ? tr("pfErrPhone") : isValidPhone(normalizePhone(vetProfile.phone)) ? undefined : tr("errPhoneInvalid"),
      specialization: vetProfile.specialization.trim() ? undefined : tr("pfErrSpec"),
    };
    setProfileErrors(errors);
    if (errors.name || errors.phone || errors.specialization) return;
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
        phoneNumber: normalizePhone(nextProfile.phone),
        specialization: nextProfile.specialization.trim(),
        bio: nextProfile.bio.trim(),
        photoURL: nextProfile.photoDataUrl || "",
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
      setSavedVetProfile(normalizedRemote);
      localStorage.setItem(VET_PROFILE_KEY, JSON.stringify(normalizedRemote));
      saveProfileName(normalizedRemote.name, "veterinarian");
      toast({ title: tr("pfSaved"), variant: "success" });
      setProfileEditing(false);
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
    setRecordsPatient(null);
    selectTab(section);
  }

  function goToAppointments(tab: AppointmentTab) {
    setAppointmentTab(tab);
    handleSelectSection("appointments");
  }

  /** Phones: the patient's own page ("Snowy’s Pet Health Profile.png"); desktop keeps the records dialog. */
  function openPatientPage(patient: PatientRow, tab: VetPatientTab = "overview") {
    setPatientTab(tab);
    setSheetTab(tab === "records" ? "record" : "overview");
    setRecordsPatient(patient);
    if (isPhone) scrollPageTop();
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
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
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
    { id: "overview", label: tr("navOverview"), icon: Home },
    { id: "appointments", label: tr("appointments"), shortLabel: tr("bookingsShort"), icon: Calendar, badge: pendingAppointments.length },
    { id: "patients", label: tr("patients"), icon: PawPrint },
    // Messages before Follow-ups: on phones the first four sections are tabs
    // and an owner waiting on a reply is the more time-sensitive of the two.
    { id: "messages", label: tr("navMessages"), icon: MessageSquare, badge: openInquiries.length },
    { id: "follow-ups", label: tr("navFollowUps"), icon: Activity, badge: followUps.filter((f) => f.priority === "high").length },
    { id: "profile", label: tr("profile"), icon: User },
  ];
  const phonePatient = isPhone ? recordsPatient : null;
  const headerTitle = sidebarItems.find((item) => item.id === activeSection)?.label ?? tr("navOverview");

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
    iso ? new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : "-";
  const formatDateTime = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "-";
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  // One queue of things that need the vet, most urgent first.
  const attentionItems = [
    ...highRiskPatients.map((patient) => ({
      key: `risk-${patient.id}`,
      name: patient.petName, tag: tr("attnHighRisk"), photo: patient.photoUrl,
      icon: AlertTriangle,
      tone: "danger" as const,
      title: `${patient.petName} – ${tr("attnHighRisk")}`,
      detail: patient.lastRisk?.vetDiagnosis || patient.lastRisk?.disease || "",
      pill: tr("highPriority"),
      onClick: () => (isPhone ? openPatientPage(patient) : void openPatientRecord(patient)),
    })),
    ...patients.filter((patient) => patient.vaccineStatus === "overdue").map((patient) => ({
      key: `vax-${patient.id}`,
      name: patient.petName, tag: tr("attnVaccineOverdue"), photo: patient.photoUrl,
      icon: Syringe,
      tone: "danger" as const,
      title: `${patient.petName} – ${tr("attnVaccineOverdue")}`,
      detail: tr("attnVaccineOverdueDesc"),
      pill: tr("highPriority"),
      onClick: () => (isPhone ? openPatientPage(patient) : void openPatientRecord(patient)),
    })),
    // Booking requests are not repeated here: the Booking Requests tile and the Bookings tab carry them.
    ...openInquiries.map((inq) => ({
      key: `inq-${inq.id}`,
      name: inq.petName || "-", tag: tr("attnNewMessage"), photo: patients.find((p) => p.id === inq.petId)?.photoUrl,
      icon: MessageSquare,
      tone: "info" as const,
      title: `${tr("attnNewMessage")} – ${inq.petName || "-"}`,
      detail: (inq.messages?.[inq.messages.length - 1]?.body ?? inq.message ?? "").slice(0, 80),
      pill: tr("replyAction2"),
      onClick: () => openConversation(inq.id),
    })),
  ];

  /**
   * Phone patient page ("Snowy’s Pet Health Profile.png"), built only from what the app records: the risk level of
   * the latest health check (never "Healthy"), vaccination records, this vet's visits and the pet's weight. The
   * design's "Book Appointment" is the health report here (vets don't book for owners) and the camera badge is left
   * out (vets can't change a pet's photo).
   */
  function renderPatientPage(p: PatientRow) {
    const fmtD = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
    const visits = visitsFor(p.id);
    const next = upcomingAppointments.find((a) => a.petId === p.id);
    const lastVisit = lastVisitFor(p.id);
    const phone = ownerPhoneFor(p.id);
    const hasThread = inquiries.some((i) => i.petId === p.id);
    const risk = !p.lastRisk ? { text: tr("d1NotChecked"), tone: "grey" as const }
      : p.lastRisk.level === "high" ? { text: tr("d1RiskHigh"), tone: "red" as const }
        : p.lastRisk.level === "medium" ? { text: tr("d1RiskMedium"), tone: "amber" as const }
          : { text: tr("d1RiskLow"), tone: "green" as const };
    const vaccine = p.vaccineStatus === "overdue" ? { text: tr("d1VaccOverdue"), tone: "red" as const }
      : p.vaccineStatus === "due-soon" ? { text: tr("d1VaccDueSoon"), tone: "amber" as const }
        : p.vaccineStatus === "up-to-date" ? { text: tr("d1VaccUpToDate"), tone: "green" as const }
          : { text: tr("d1VaccNone"), tone: "grey" as const };
    const dated: Array<VetHistoryItem & { at: string }> = [
      ...visits.filter((v) => v.datetime && (v.status === "completed" || (v.status === "confirmed" && new Date(v.datetime).getTime() < now))).map((v) => ({
        key: `v-${v.id}`, at: v.datetime!, date: "", kind: "visit" as const, title: tr("d1HistVisit"), sub: v.notes || v.clinicName,
        pill: v.status === "completed" ? { text: tr("d1PillDone"), tone: "green" as const } : { text: tr("d1StToComplete"), tone: "amber" as const },
      })),
      ...p.vaccinations.filter((v) => v.givenAt).map((v, i) => ({
        key: `x-${i}`, at: v.givenAt, date: "", kind: "vaccine" as const, title: tr("d1HistVacc"), sub: v.name, pill: { text: tr("d1PillDone"), tone: "blue" as const },
      })),
      ...(p.lastRisk ? [{
        key: "check", at: p.lastRisk.at, date: "", kind: "check" as const, title: tr("d1HistCheck"), sub: p.lastRisk.vetDiagnosis || p.lastRisk.disease,
        pill: p.lastRisk.vetDiagnosis ? { text: tr("d1PillDiagnosed"), tone: "green" as const } : { text: tr("d1PillToReview"), tone: "amber" as const },
      }] : []),
    ];
    const history = dated.sort((a, b) => b.at.localeCompare(a.at)).map(({ at, ...h }) => ({ ...h, date: fmtD(at) }));
    // Each vaccine's next due date (from its latest record), then this vet's visits still to come.
    const seen = new Set<string>();
    const reminderRows: Array<VetReminder & { at: number }> = [];
    for (const v of p.vaccinations) {
      if (seen.has(v.name) || !v.dueAt) continue;
      seen.add(v.name);
      const due = new Date(v.dueAt).getTime();
      if (Number.isNaN(due)) continue;
      const days = Math.ceil((due - now) / 86_400_000);
      const text = days < 0 ? fill(tr("d1OverdueBy"), { name: v.name, n: String(-days) }) : days === 0 ? fill(tr("d1DueToday"), { name: v.name })
        : days === 1 ? fill(tr("d1DueTomorrow"), { name: v.name }) : fill(tr("d1DueIn"), { name: v.name, n: String(days) });
      reminderRows.push({ key: `r-${v.name}`, at: due, text, sub: fmtD(v.dueAt), kind: "vaccine", overdue: days < 0 });
    }
    for (const a of upcomingAppointments.filter((x) => x.petId === p.id && x.datetime)) {
      reminderRows.push({ key: `a-${a.id}`, at: new Date(a.datetime!).getTime(), text: fill(tr("d1VisitOn"), { date: formatDateTime(a.datetime) }), sub: a.clinicName, kind: "visit" });
    }
    const reminders = reminderRows.sort((a, b) => a.at - b.at).map(({ at, ...r }) => r);
    const VISIT_TONE = { completed: "green", confirmed: "blue", pending: "amber", cancelled: "red" } as const;
    return (
      <VetPatientPhone
        tr={tr}
        pet={{
          name: p.petName, species: p.species, sex: p.sex, photoUrl: p.photoUrl,
          facts: [p.breed || speciesWord(p.species), `${p.ageYears} ${tr("ageShort")}`].join(" • "),
          breed: p.breed || speciesWord(p.species),
          age: `${p.ageYears} ${tr("ageShort")}`,
          sexText: p.sex === "female" ? tr("female") : p.sex === "male" ? tr("male") : undefined,
          weight: p.weightKg ? `${p.weightKg} kg` : undefined,
          condition: p.lastRisk ? (p.lastRisk.vetDiagnosis || p.lastRisk.disease) : undefined,
          lastCheck: p.lastRisk ? fmtD(p.lastRisk.at) : undefined,
        }}
        owner={ownerNameFor(p.id)}
        risk={risk}
        tab={patientTab}
        onTab={setPatientTab}
        summary={{
          vaccine,
          nextVisit: next?.datetime ? fmtD(next.datetime) : tr("d1NotSet"),
          weight: p.weightKg ? `${p.weightKg} kg` : tr("d1NotSet"),
          lastCheckup: p.lastRisk ? fmtD(p.lastRisk.at) : lastVisit?.datetime ? fmtD(lastVisit.datetime) : tr("d1NotSet"),
        }}
        history={history}
        reminders={reminders}
        visits={visits.map((v) => ({ key: v.id, date: v.datetime ? fmtD(v.datetime) : "-", place: v.clinicName, pill: { text: statusLabel(v.status), tone: VISIT_TONE[v.status] } }))}
        vaccinations={p.vaccinations.map((v, i) => ({ key: `${v.name}-${i}`, name: v.name, given: v.givenAt ? fmtD(v.givenAt) : "-", due: v.dueAt ? fmtD(v.dueAt) : "-" }))}
        onReport={() => void openPatientRecord(p)}
        onAddRecord={p.lastRisk?.predictionId ? () => { void openPatientRecord(p); setDiagnosisEditing(true); } : undefined}
        onContact={phone ? () => { window.location.href = `tel:${phone}`; } : hasThread ? () => openThreadFor(p.id) : undefined}
      />
    );
  }

  // The profile form, shared by the phone profile and the desktop account page (shown there while editing).
  const vetDetailsCard = (
    <ProfileDetailsCard
      loading={profileLoading}
      saving={profileSaving}
      onSave={() => void handleSaveProfile()}
      onCancel={() => { if (savedVetProfile) setVetProfile(savedVetProfile); setProfileErrors({}); }}
      photo={{
        name: displayName,
        value: vetProfile.photoDataUrl || undefined,
        onChange: (dataUrl) => setVetProfile((p) => ({ ...p, photoDataUrl: dataUrl })),
        onClear: () => setVetProfile((p) => ({ ...p, photoDataUrl: "" })),
      }}
    >
      <ProfileField id="pf-name" label={tr("pfFullName")} required error={profileErrors.name}>
        <input id="pf-name" className={PROFILE_FIELD} onInput={nameCaseOnInput} value={vetProfile.name} aria-invalid={profileErrors.name ? true : undefined} onChange={(e) => setVetProfile((p) => ({ ...p, name: e.target.value }))} />
      </ProfileField>
      <ProfileField id="pf-spec" label={tr("pfSpecialization")} required icon={Stethoscope} error={profileErrors.specialization}>
        <input id="pf-spec" className={PROFILE_FIELD} value={vetProfile.specialization} aria-invalid={profileErrors.specialization ? true : undefined} onChange={(e) => setVetProfile((p) => ({ ...p, specialization: e.target.value }))} />
      </ProfileField>
      <ProfileField id="pf-email" label={tr("pfEmail")} required icon={Mail}>
        <input id="pf-email" className={PROFILE_FIELD} value={vetProfile.email} disabled readOnly />
      </ProfileField>
      <ProfileField id="pf-phone" label={tr("pfPhone")} required error={profileErrors.phone}>
        <PhoneField id="pf-phone" value={vetProfile.phone} aria-invalid={profileErrors.phone ? true : undefined} onChange={(v) => setVetProfile((p) => ({ ...p, phone: v }))} />
      </ProfileField>
      <BioField value={vetProfile.bio} onChange={(v) => setVetProfile((p) => ({ ...p, bio: v }))} />
    </ProfileDetailsCard>
  );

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
        // Desktop: the "nn" vet designs use the owner's desktop look (logo in the sidebar, controls floating on the
        // page, the "Healthy Pets" card, the solid green pill on Overview), exactly like the owner's.
        sidebarExtra={<OwnerSidebarCard text={tr("dkSideCard")} />}
        deskTheme
        // Phones ("SathSuwā Veterinary Dashboard.png" / "… Appointments Dashboard.png"): the floating tab bar with
        // Patients as the raised middle button, the header floating over the page, and a round back arrow on Appointments.
        floatingTabs
        featuredId="patients"
        tintHeader={isPhone && (activeSection === "overview" || activeSection === "appointments" || activeSection === "patients" || activeSection === "messages" || activeSection === "follow-ups" || activeSection === "profile" || Boolean(phonePatient))}
        onBack={!isPhone ? undefined
          : phonePatient ? () => { setRecordsPatient(null); scrollPageTop(); }
            : activeSection === "messages" && selectedInquiry ? () => setSelectedInquiryId(null)
              : activeSection !== "overview" ? () => handleSelectSection("overview") : undefined}
      >
        {/* ─── Dashboard (phones: "SathSuwā Veterinary Dashboard.png") ─── */}
        {activeSection === "overview" && isPhone && !phonePatient && (() => {
          const en = language === "en";
          // Attention rows are tinted by their kind, as drawn (the overdue vaccine row is pale pink).
          return (
            <div className="space-y-3.5 animate-in">
              {/* "SathSuwā Veterinarian Dashboard.png": greeting card — the design's art on the right, the greeting, the
                  vet's name and "Your care makes a difference" with the heart and green stroke on the left. */}
              <HeroCard eyebrow={`${greeting},`} title={welcomeName} subtitle={tr("d1CareSub")} heart />
              <AnnouncementBanners />

              {/* Four tinted tiles: icon disc, number, two-line label, coloured bar. */}
              <div className={cn("grid gap-2", en ? "grid-cols-4" : "grid-cols-2")}>
                {([
                  { icon: CalendarDays, card: "from-[#f2fbf6] to-[#e3f5ec]", circle: "bg-[#d8f0e4] text-[#156b55]", bar: "bg-[#156b55]", value: todaysAppointments.length, label: tr("e1TodaysVisits"), onClick: () => goToAppointments("upcoming") },
                  { icon: CalendarClock, card: "from-[#f3f8fe] to-[#e3eefc]", circle: "bg-[#d9e8fb] text-[#2563a8]", bar: "bg-[#3b82f6]", value: pendingAppointments.length, label: tr("e1BookingReqs"), onClick: () => goToAppointments("requests") },
                  { icon: Users, card: "from-[#fffaf2] to-[#fdf0dc]", circle: "bg-[#fde6c4] text-[#d97706]", bar: "bg-[#f59e0b]", value: patientsToReview.length, label: tr("e1ToReview"), onClick: () => handleSelectSection("follow-ups") },
                  { icon: MessageSquare, card: "from-[#f8f5fe] to-[#ece6fc]", circle: "bg-[#e6dcfb] text-[#7c4ddb]", bar: "bg-[#8b5cf6]", value: openInquiries.length, label: tr("e1Awaiting"), onClick: () => handleSelectSection("messages") },
                ] as const).map((t) => (
                  <button key={t.label} type="button" onClick={t.onClick} className={cn("flex min-w-0 flex-col items-center rounded-[18px] border-2 border-white bg-gradient-to-b px-1 pb-2 pt-2.5 text-center shadow-[0_4px_14px_rgba(14,59,67,0.06)] dark:border-border dark:from-surface dark:to-surface", t.card)}>
                    <span className={cn("flex h-9 w-9 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", t.circle)}><t.icon className="h-[18px] w-[18px]" /></span>
                    <span className="mt-1 text-[18px] font-bold leading-tight tabular-nums text-[#13304a] dark:text-accent">{loading ? "…" : t.value}</span>
                    <span className={cn("min-h-[2lh] w-full text-[11.5px] leading-tight text-[#3a5468] dark:text-accent-subtle", en ? "line-clamp-2" : "line-clamp-2")}>{t.label}</span>
                    <span aria-hidden="true" className={cn("mt-1.5 h-[3px] w-9 rounded-full", t.bar)} />
                  </button>
                ))}
              </div>

              {/* Needs your attention: a pink header band (red bell, title, View All), then one row per item — the pet's
                  photo, a red divider, the name, the kind as a tinted pill, one line, and View Details. */}
              <section className="overflow-hidden rounded-[22px] border-2 border-white bg-[#fff8f8] shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border-border dark:bg-surface">
                <div className="flex items-center gap-3 bg-[#fdecef] px-4 py-2.5 dark:bg-danger-light/30">
                  <Bell className="h-[26px] w-[26px] shrink-0 text-[#e03131]" strokeWidth={1.8} />
                  <h3 className={cn("min-w-0 flex-1 font-semibold text-[#13304a] dark:text-accent", en ? "whitespace-nowrap text-[min(4.1vw,16px)]" : "text-[14px]")}>{tr("needsAttention")}</h3>
                  {attentionItems.length > 0 && (
                    <button type="button" onClick={() => (attentionItems.length > 1 ? setShowAllAttention((v) => !v) : handleSelectSection("follow-ups"))} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">
                      <span className={en ? undefined : "sr-only"}>{showAllAttention ? tr("showFewer") : tr("e1ViewAll")}</span><ArrowRight className={cn("h-4 w-4 transition-transform", showAllAttention && "-rotate-90")} />
                    </button>
                  )}
                </div>
                {attentionItems.length === 0 ? (
                  <p className="flex items-center gap-1.5 px-4 py-3 text-[12.5px] text-[#3a5468] dark:text-accent-muted"><Check className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{loading ? tr("loadingData") : tr("allCaughtUp")}</p>
                ) : (
                  <ul className="divide-y divide-[#f6e1e4] dark:divide-border">
                    {(showAllAttention ? attentionItems : attentionItems.slice(0, 1)).map((item) => {
                      const TAG = { danger: "bg-[#fde0e2] text-[#c62828]", primary: "bg-[#e1eefc] text-[#1d5fa0]", info: "bg-[#ece6fd] text-[#6b3fd1]" } as const;
                      const LINE = { danger: "bg-[#f19aa2]", primary: "bg-[#9cc4ee]", info: "bg-[#c4b3f4]" } as const;
                      return (
                        <li key={item.key}>
                          <button type="button" onClick={item.onClick} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
                            <span className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-full bg-[#fff1dc] ring-[3px] ring-[#fbd9c4] dark:bg-surface-secondary dark:ring-border">
                              {item.photo ? <img src={item.photo} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-[#c2410c]"><item.icon className="h-6 w-6" /></span>}
                            </span>
                            <span aria-hidden="true" className={cn("w-[2px] self-stretch rounded-full", LINE[item.tone])} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2">
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[15px] font-bold text-[#13304a] dark:text-accent">{item.name}</span>
                                  <span className={cn("mt-1 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-[2px] text-[11px] font-semibold dark:bg-surface-secondary dark:text-accent", TAG[item.tone])}>
                                    <item.icon className="h-3 w-3 shrink-0" /><span className="min-w-0 leading-tight">{item.tag}</span>
                                  </span>
                                </span>
                                <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-[#3a5468] dark:text-accent-faint" />
                              </span>
                              {item.detail ? <span className="mt-1.5 line-clamp-2 block text-[12px]/[1.35] text-[#3a5468] dark:text-accent-subtle">{item.detail}</span> : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Upcoming Appointments: calendar icon, title, View All; the next confirmed visits as date block | divider |
                  pet, time, clinic | Manage. */}
              <section className="rounded-[22px] border-2 border-white bg-surface px-4 py-3.5 shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border-border">
                <div className="flex items-center gap-3">
                  <CalendarDays className="h-[26px] w-[26px] shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} />
                  <h3 className={cn("min-w-0 flex-1 font-semibold text-[#13304a] dark:text-accent", en ? "whitespace-nowrap text-[min(4.1vw,16px)]" : "text-[14px]")}>{tr("e1Upcoming")}</h3>
                  {upcomingAppointments.length > 0 && (
                    <button type="button" onClick={() => goToAppointments("upcoming")} className="inline-flex min-h-9 shrink-0 items-center gap-1 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">
                      <span className={en ? undefined : "sr-only"}>{tr("e1ViewAll")}</span><ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {upcomingAppointments.length === 0 ? (
                  <p className="mt-2.5 flex items-center gap-1.5 rounded-2xl bg-[#f2faf6] px-3 py-3 text-[12.5px] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted"><CalendarDays className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{loading ? tr("loadingData") : tr("noUpcoming")}</p>
                ) : (
                  <ul className="mt-2.5 space-y-2.5">
                    {upcomingAppointments.slice(0, 2).map((appt) => {
                      const d = new Date(appt.datetime!);
                      return (
                        <li key={appt.id}>
                          <button type="button" onClick={() => goToAppointments("upcoming")} className="flex w-full items-center gap-3 text-left">
                            <span className="flex w-[58px] shrink-0 flex-col items-center rounded-2xl bg-[#e8f6ef] py-1.5 text-[#13304a] dark:bg-primary/10 dark:text-accent">
                              <span className="text-[11px]">{d.toLocaleDateString(locale, { weekday: "short" })}</span>
                              <span className="text-[20px] font-extrabold leading-none tabular-nums">{d.getDate()}</span>
                              <span className="text-[11px]">{d.toLocaleDateString(locale, { month: "short" })}</span>
                            </span>
                            <span aria-hidden="true" className="w-[2px] self-stretch rounded-full bg-[#9fd8bd] dark:bg-primary/40" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] font-semibold text-[#13304a] dark:text-accent">{appt.notes?.trim() ? `${appt.petName} – ${appt.notes.trim()}` : appt.petName}</span>
                              <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#3a5468] dark:text-accent-subtle"><Clock className="h-3.5 w-3.5 shrink-0" />{d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}</span>
                              <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-[#3a5468] dark:text-accent-subtle"><MapPin className="mt-px h-3.5 w-3.5 shrink-0 self-start" /><span className="min-w-0 break-words leading-snug">{appt.clinicName}</span></span>
                            </span>
                            {en
                              ? <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#e3f5ec] px-2.5 text-[11.5px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">{tr("e1Manage")}<ArrowRight className="h-3.5 w-3.5" /></span>
                              : <ChevronRight className="h-5 w-5 shrink-0 text-[#3a5468] dark:text-accent-faint" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Stay organized: stethoscope + paw, a divider, title and line, and a large pale paw; opens the requests. */}
              <button type="button" onClick={() => goToAppointments("requests")} className="relative isolate flex w-full items-center gap-3 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#eaf8f1] to-[#d8f1e5] px-4 py-2.5 text-left shadow-[0_6px_20px_rgba(14,59,67,0.05)] dark:from-surface-tertiary dark:to-surface-tertiary">
                <SolidPaw aria-hidden="true" className="pointer-events-none absolute -bottom-1 right-3 -z-10 h-14 w-14 -rotate-12 text-[#a9dcc3] dark:text-primary/15" />
                <span aria-hidden="true" className="relative flex h-11 w-11 shrink-0 items-center justify-center text-[#156b55] dark:text-primary">
                  <Stethoscope className="h-10 w-10" strokeWidth={1.6} />
                  <SolidPaw className="absolute -right-1 top-0.5 h-4 w-4 text-[#156b55]" />
                </span>
                <span aria-hidden="true" className="w-px self-stretch bg-[#a9dcc3] dark:bg-border" />
                <span className="min-w-0 flex-1 pr-14">
                  <span className="block text-[14px] font-bold text-[#13304a] dark:text-accent">{tr("e1StayTitle")}</span>
                  <span className="mt-0.5 block text-[12px]/[1.3] text-[#3a5468] dark:text-accent-muted">{tr("e1StaySub")}</span>
                </span>
              </button>
            </div>
          );
        })()}

        {/* ─── Dashboard ─── */}
        {activeSection === "overview" && !isPhone && (() => {
          // "SathSuwā Veterinary Dashboard Overview nn.png": greeting banner (the sky of the time of day in the
          // disc), four stat cards, Today's Schedule beside Recent Patients, then Upcoming Follow-ups and the
          // "Keep Pets Healthy" card. Every number and row is this vet's own data.
          const visitAt = (p: PatientRow) => Math.max(new Date(lastVisitFor(p.id)?.datetime ?? 0).getTime(), new Date(p.lastRisk?.at ?? 0).getTime());
          const recent = [...patients].sort((a, b) => visitAt(b) - visitAt(a)).slice(0, 3);
          const recentPill = (p: PatientRow) => {
            if (p.vaccineStatus === "overdue") return { label: tr("vdVaxOverdue"), cls: "bg-[#fde3d3] text-[#c2410c] dark:bg-danger-light dark:text-danger-fg" };
            if (p.vaccineStatus === "due-soon") return { label: tr("vdVaxDue"), cls: "bg-[#fdebd3] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" };
            const lv = p.lastRisk?.level;
            if (lv === "high") return { label: tr("riskHighPill"), cls: "bg-[#fde2e2] text-[#c62828] dark:bg-danger-light dark:text-danger-fg" };
            if (lv === "medium" || lv === "moderate") return { label: tr("riskModeratePill"), cls: "bg-[#fdebd3] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" };
            if (lv === "low") return { label: tr("riskLowPill"), cls: "bg-[#ddf3e9] text-[#156b55] dark:bg-success/15 dark:text-success-fg" };
            return { label: tr("phNotChecked"), cls: "bg-[#eceff1] text-[#6b7a88] dark:bg-surface-tertiary dark:text-accent-subtle" };
          };
          const upper = (text: string) => (language === "en" ? text.charAt(0).toUpperCase() + text.slice(1) : text);
          const shownFollowUps = followUps.slice(0, 2);
          return (
            <div className="space-y-5 animate-in">
              {/* The owner's greeting panel (same art, sun / moon by the hour), so both dashboards open alike. */}
              <OwnerGreetingBanner greeting={greeting} name={welcomeName} subtitle={tr("vdOverviewSub")} />

              <AnnouncementBanners />

              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <VetDeskStat tone="mint" icon={Calendar} value={loading ? "…" : todaysAppointments.length} label={tr("vdStatToday")} hint={tr(todaysAppointments.length ? "vdHintToday" : "vdHintNone")} onClick={() => goToAppointments("upcoming")} />
                <VetDeskStat tone="blue" icon={CalendarCheck} value={loading ? "…" : pendingAppointments.length} label={tr("vdStatRequests")} hint={tr("vdHintRequests")} onClick={() => goToAppointments("requests")} />
                <VetDeskStat tone="amber" icon={PawPrint} value={loading ? "…" : patientsToReview.length} label={tr("vdStatReview")} hint={tr("vdHintReview")} onClick={() => handleSelectSection("follow-ups")} />
                <VetDeskStat tone="violet" icon={MessageSquare} value={loading ? "…" : openInquiries.length} label={tr("vdStatUnread")} hint={tr("vdHintUnread")} onClick={() => handleSelectSection("messages")} />
              </div>

              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.98fr)]">
                <section className={cn(VD_CARD, "flex flex-col p-5")}>
                  <VetCardHead icon={Calendar} title={tr("vdTodaySchedule")} action={tr("viewAll")} onAction={() => goToAppointments("upcoming")} />
                  {todaysAppointments.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center py-3 text-center">
                      <img src={apptsEmptyArt} alt="" aria-hidden="true" className="h-[120px] w-auto select-none dark:opacity-80" />
                      <p className={cn("mt-2 text-[17px] font-semibold", VD_NAVY)}>{loading ? tr("loadingData") : tr("vdNoToday")}</p>
                      {!loading && <p className={cn("mt-1 text-[14px]", VD_SUB)}>{tr("vdNoTodayDesc")}</p>}
                      <button type="button" onClick={() => goToAppointments("upcoming")} className="mt-4 inline-flex min-h-[44px] items-center gap-2.5 rounded-full bg-[#156b55] px-6 text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(17,96,74,0.22)] hover:brightness-110 dark:bg-primary dark:text-primary-fg">
                        <Calendar className="h-5 w-5" />{tr("vtViewSchedule")}
                      </button>
                    </div>
                  ) : (
                    <ul className="mt-4 divide-y divide-[#edf2f0] dark:divide-border">
                      {todaysAppointments.slice(0, 4).map((appt) => {
                        const patient = patients.find((p) => p.id === appt.petId);
                        return (
                          <li key={appt.id} className="flex items-center gap-3.5 py-3">
                            <span className="w-[74px] shrink-0 text-[15px] font-semibold tabular-nums text-[#156b55] dark:text-primary">{formatTime(appt.datetime)}</span>
                            <PetAvatar name={appt.petName} species={appt.species} photoUrl={appt.photoUrl ?? patient?.photoUrl} size="md" className="h-12 w-12 rounded-full" />
                            <div className="min-w-0 flex-1">
                              <p className={cn("truncate text-[16px] font-semibold", VD_NAVY)}>{appt.petName}</p>
                              <p className={cn("truncate text-[13.5px]", VD_SUB)}>{appt.notes || appt.ownerName || appt.clinicName}</p>
                            </div>
                            <span className={cn("shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold", APPT_PILL[appt.status])}>{statusLabel(appt.status)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className={cn(VD_CARD, "p-5")}>
                  <VetCardHead icon={PawPrint} title={tr("vdRecentPatients")} action={tr("viewAll")} onAction={() => handleSelectSection("patients")} />
                  {recent.length === 0 ? (
                    <p className={cn("mt-6 text-[14px]", VD_SUB)}>{loading ? tr("loadingData") : tr("vdNoRecent")}</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#edf2f0] dark:divide-border">
                      {recent.map((p) => {
                        const pill = recentPill(p);
                        return (
                          <li key={p.id}>
                            <button type="button" onClick={() => void openPatientRecord(p)} className="flex w-full items-center gap-4 py-3 text-left">
                              <PetAvatar name={p.petName} species={p.species} photoUrl={p.photoUrl} size="lg" className="h-[62px] w-[62px] rounded-full" />
                              <span className="min-w-0 flex-1">
                                <span className={cn("block truncate text-[16px] font-semibold", VD_NAVY)}>{p.petName}</span>
                                <span className={cn("block truncate text-[14px]", VD_SUB)}>{[p.breed || speciesWord(p.species), `${p.ageYears} ${tr("ageShort")}`].join(" • ")}</span>
                              </span>
                              <span className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13.5px] font-medium", pill.cls)}>{pill.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className={cn(VD_CARD, "p-5")}>
                  <VetCardHead icon={Bell} title={tr("vdUpcomingFollowUps")} action={tr("viewAll")} onAction={() => handleSelectSection("follow-ups")} />
                  {shownFollowUps.length === 0 ? (
                    <p className={cn("mt-4 text-[14px]", VD_SUB)}>{loading ? tr("loadingData") : tr("vdNoFollowUps")}</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-[#edf2f0] dark:divide-border">
                      {shownFollowUps.map((row) => {
                        const p = patients.find((x) => x.id === row.patientId);
                        const due = row.group === "overdue" || row.group === "due-soon" ? p?.nextVaccine?.dueAt : undefined;
                        return (
                          <li key={row.id}>
                            <button type="button" onClick={() => { if (p) void openPatientRecord(p); }} className="flex w-full items-center gap-4 py-3 text-left">
                              <PetAvatar name={row.petName} species={row.species} photoUrl={p?.photoUrl} size="lg" className="h-[60px] w-[60px] rounded-full" />
                              <span className="min-w-0 flex-1">
                                <span className={cn("block truncate text-[16px] font-semibold", VD_NAVY)}>{row.petName}</span>
                                <span className={cn("block truncate text-[14px]", VD_SUB)}>{[tr(FOLLOW_UP_KIND[row.group].label), due ? formatDate(due) : row.detail].filter(Boolean).join(" • ")}</span>
                              </span>
                              {due ? <span className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13.5px] font-medium", row.group === "overdue" ? "bg-[#fde3d3] text-[#c2410c] dark:bg-danger-light dark:text-danger-fg" : "bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>{upper(relativeTime(due))}</span> : null}
                              <ChevronRight className="h-5 w-5 shrink-0 text-[#3a5468] dark:text-accent-subtle" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className="relative isolate flex min-h-[150px] items-center overflow-hidden rounded-[22px] bg-gradient-to-r from-[#e4f6ed] to-[#d2f0e1] dark:from-surface-tertiary dark:to-surface-tertiary">
                  <img src={vetKeepCat} alt="" aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-auto max-w-none select-none dark:opacity-60" />
                  <div className="flex max-w-[64%] items-center gap-5 py-5 pl-5">
                    <span className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-full bg-white/60 dark:bg-primary/10"><ShieldPaw className="h-12 w-12" /></span>
                    <div className="min-w-0">
                      <h3 className={cn("text-[clamp(17px,1.3vw,21px)]/[1.25] font-semibold", VD_NAVY)}>{tr("vdKeepTitle")}</h3>
                      <p className="mt-1 text-[14px] text-[#13304a] dark:text-accent-muted">{tr("vdKeepSub")}</p>
                      <button type="button" onClick={() => navigate("/auth/info")} className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#156b55] px-5 text-[14px] font-semibold text-white hover:brightness-110 dark:bg-primary dark:text-primary-fg">
                        {tr("dkLearnMore")}<ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          );
        })()}

        {/* ─── Appointments (phones: "SathSuwā Vet Appointment Dashboard.png") ─── */}
        {activeSection === "appointments" && isPhone && !phonePatient && (() => {
          // Each tab lists only its own kind (owner, Dec 1).
          const lists: Record<AppointmentTab, AppointmentRow[]> = {
            requests: pendingAppointments,
            upcoming: upcomingAppointments,
            past: pastAppointments.filter((a) => a.status !== "cancelled"),
            cancelled: appointments.filter((a) => a.status === "cancelled").sort((a, b) => byTime(b, a)),
          };
          const byId = new Map(appointments.map((a) => [a.id, a]));
          const petOf = (id: string) => patients.find((p) => p.id === byId.get(id)?.petId);
          const empty: Record<AppointmentTab, string> = { requests: "noRequests", upcoming: "noUpcoming", past: "noPast", cancelled: "noCancelledShort" };
          return (
            <VetApptsPhone
              tr={tr}
              locale={locale}
              focus={apptFocus}
              onFocus={(key) => setApptFocus(key)}
              lists={lists}
              loading={loading}
              emptyArt={apptsEmptyArt}
              emptyTitle={(key) => tr(empty[key])}
              emptySub={(key) => tr(`vdEmptySub_${key}`)}
              onAccept={(id) => { const appt = byId.get(id); if (appt) void askThenSetStatus(appt, "confirmed"); }}
              onDecline={(id) => { const appt = byId.get(id); if (appt) setCancellingAppt({ appt, mode: "decline" }); }}
              onOpen={(id) => {
                const patient = petOf(id);
                if (!patient) return undefined;
                // View Report (a completed visit): the health report; View Details: the patient's page.
                return byId.get(id)?.status === "completed" ? () => void openPatientRecord(patient) : () => openPatientPage(patient);
              }}
              onComplete={(id) => { const appt = byId.get(id); if (appt) void askThenSetStatus(appt, "completed"); }}
              renderMenu={(id, tab) => {
                const appt = byId.get(id);
                if (!appt || !(appt.ownerPhone || tab === "upcoming" || tab === "cancelled")) return null;
                const patient = petOf(id);
                return (
                  <ApptMenu
                    tr={tr}
                    phone={appt.ownerPhone}
                    onRecord={patient && tab === "cancelled" ? () => void openPatientRecord(patient) : undefined}
                    onComplete={tab === "upcoming" ? () => void askThenSetStatus(appt, "completed") : undefined}
                    onCancel={tab === "upcoming" ? () => setCancellingAppt({ appt, mode: "cancel" }) : undefined}
                    onDelete={tab === "cancelled" ? () => setDeletingAppointment(appt) : undefined}
                  />
                );
              }}
            />
          );
        })()}

        {/* ─── Patient page (phones: "Snowy’s Pet Health Profile.png"), opened from any section ─── */}
        {phonePatient && renderPatientPage(phonePatient)}
        {activeSection === "appointments" && !isPhone && (() => {
          // "SathSuwā Veterinary Appointments Dashboard nn.png": Back, banner, one bar of four tabs, then the four
          // sections in order. Each visit shows the status of its own section (Pending in Requests, Upcoming in
          // Upcoming, Completed / To complete / Request expired in Past, Cancelled in Cancelled). The chosen tab's
          // Only the chosen tab's section is shown (owner: Upcoming must list upcoming visits only).
          const lists: Record<AppointmentTab, AppointmentRow[]> = {
            requests: pendingAppointments,
            upcoming: upcomingAppointments,
            past: pastAppointments.filter((a) => a.status !== "cancelled"),
            cancelled: appointments.filter((a) => a.status === "cancelled").sort((a, b) => byTime(b, a)),
          };
          const TABS: Array<[AppointmentTab, LucideIcon]> = [["requests", Calendar], ["upcoming", Clock], ["past", CircleCheck], ["cancelled", CircleX]];
          const empty: Record<AppointmentTab, string> = { requests: "noRequests", upcoming: "noUpcoming", past: "noPast", cancelled: "noCancelledShort" };
          const pick = (tab: AppointmentTab) => setAppointmentTab(tab);
          const statusOf = (appt: AppointmentRow, tab: AppointmentTab): { key: string; icon: LucideIcon; cls: string } => {
            if (tab === "requests") return { key: "vdSt_pending", icon: Clock, cls: "bg-[#fdebd3] text-[#c26a0a] dark:bg-warning/15 dark:text-warning-fg" };
            if (tab === "upcoming") return { key: "vdSt_upcoming", icon: CalendarCheck, cls: "bg-[#ddf3e9] text-[#156b55] dark:bg-success/15 dark:text-success-fg" };
            if (tab === "cancelled") return { key: "vdSt_cancelled", icon: X, cls: "bg-[#fde2e2] text-[#c62828] dark:bg-danger-light dark:text-danger-fg" };
            if (appt.status === "completed") return { key: "vdSt_completed", icon: Check, cls: "bg-[#ddf3e9] text-[#156b55] dark:bg-success/15 dark:text-success-fg" };
            if (appt.status === "confirmed") return { key: "vdSt_toComplete", icon: Clock, cls: "bg-[#fdebd3] text-[#c26a0a] dark:bg-warning/15 dark:text-warning-fg" };
            return { key: "requestExpired", icon: Clock, cls: "bg-[#eceff1] text-[#6b7a88] dark:bg-surface-tertiary dark:text-accent-subtle" };
          };
          const outlineBtn = "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border-[1.5px] border-[#cfe2db] bg-surface px-5 text-[15px] font-medium text-[#13304a] transition-colors hover:bg-[#f2faf6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-border dark:text-accent dark:hover:bg-surface-tertiary";
          return (
            <div className="animate-in">
              <VetBackLink label={tr("back")} onClick={() => handleSelectSection("overview")} />
              {/* Desktop banners on every vet page are the Overview's own picture (leaves, dog and cat) with the page's name. */}
              <LeafBanner icon={<CalendarCheck className="h-[34px] w-[34px]" strokeWidth={1.8} />} title={tr("appointments")} subtitle={tr("vdApptSub")} />

              <div role="tablist" aria-label={tr("appointments")} className="mt-5 flex gap-1 rounded-full bg-[#dff3e8] p-1.5 dark:border dark:border-border dark:bg-surface">
                {TABS.map(([key, Icon], i) => {
                  const on = appointmentTab === key;
                  return (
                    <div key={key} className="flex min-w-0 flex-1 items-center">
                      {i > 0 && !on && appointmentTab !== TABS[i - 1][0] ? <span aria-hidden="true" className="h-7 w-px shrink-0 bg-[#e3ece9] dark:bg-border" /> : null}
                      <button type="button" role="tab" aria-selected={on} onClick={() => pick(key)}
                        className={cn("relative flex min-h-[50px] min-w-0 flex-1 items-center justify-center gap-2.5 rounded-full px-3 py-1.5 text-center font-medium transition-colors",
                          language === "en" ? "text-[clamp(13.5px,0.98vw,16px)]" : "text-[13px]/[1.3]",
                          on ? "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg" : cn("hover:bg-[#cdebdb] dark:hover:bg-surface-tertiary", VD_NAVY))}>
                        <Icon className={cn("h-5 w-5 shrink-0 max-[1279px]:hidden", !on && "text-[#3a5468] dark:text-accent-subtle")} strokeWidth={1.9} />
                        <span className="min-w-0">{tr(`vdTab_${key}`)}</span>
                        <span className={cn("flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full px-1.5 text-[12.5px] font-bold tabular-nums", on ? "bg-white text-[#156b55]" : "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg")}>{lists[key].length}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_330px]">
                <div className="min-w-0 space-y-5">
                  {TABS.filter(([tab]) => tab === appointmentTab).map(([tab]) => {
                    const all = lists[tab];
                    const rows = all;
                    return (
                      <section key={tab} id={`vd-appts-${tab}`} className={cn(VD_GREEN, "rounded-[24px] p-5")}>
                        <div className="flex items-center gap-3.5">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg">
                            {(() => { const Icon = TABS.find(([k]) => k === tab)![1]; return <Icon className="h-6 w-6" strokeWidth={2} />; })()}
                          </span>
                          <div className="min-w-0"><VetCardHead title={`${tr(`vdTab_${tab}`)} (${all.length})`} sub={tr(`vdSub_${tab}`)} /></div>
                        </div>
                        {all.length === 0 ? (
                          loading ? (
                            <div className="mt-4 space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-[92px] rounded-[18px]" />)}</div>
                          ) : (
                            <div className="mt-4 flex flex-col items-center rounded-[20px] bg-surface/80 px-6 py-8 text-center dark:bg-surface-secondary">
                              <img src={apptsEmptyArt} alt="" aria-hidden="true" className="h-[132px] w-auto select-none dark:opacity-80" />
                              <p className={cn("mt-3 text-[18px] font-semibold", VD_NAVY)}>{tr(empty[tab])}</p>
                              <p className={cn("mt-1 max-w-[440px] text-[14px]/[1.45]", VD_SUB)}>{tr(`vdEmptySub_${tab}`)}</p>
                            </div>
                          )
                        ) : (
                          <ul className="mt-4 space-y-3">
                            {rows.map((appt) => {
                              const patient = patients.find((p) => p.id === appt.petId);
                              const st = statusOf(appt, tab);
                              const breed = appt.breed || patient?.breed;
                              return (
                                <li key={appt.id} className="grid items-center gap-x-5 gap-y-3 rounded-[18px] bg-surface px-4 py-3 shadow-[0_3px_12px_rgba(14,59,67,0.05)] dark:border dark:border-border 2xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_auto] grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                                  <div className="flex min-w-0 items-center gap-4">
                                    <PetAvatar name={appt.petName} species={appt.species} photoUrl={appt.photoUrl ?? patient?.photoUrl} size="lg" className="h-[68px] w-[76px] shrink-0 rounded-[16px]" />
                                    <div className="min-w-0">
                                      <p className={cn("flex items-center gap-2 text-[17px] font-semibold", VD_NAVY)}><SolidPaw className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="truncate">{appt.petName}</span></p>
                                      <p className={cn("mt-0.5 truncate text-[14px]", VD_SUB)}>{[breed || speciesWord(patient?.species ?? appt.species), patient ? `${patient.ageYears} ${tr("ageShort")}` : null].filter(Boolean).join(" • ")}</p>
                                      {appt.ownerName ? <p className={cn("flex items-center gap-1.5 truncate text-[13px]", VD_SUB)}><User className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{appt.ownerName}</span></p> : null}
                                    </div>
                                  </div>
                                  <div className="min-w-0 border-l border-[#e3ece9] pl-5 dark:border-border">
                                    <p className={cn("flex items-center gap-2.5 text-[15px]", VD_NAVY)}><Calendar className="h-[18px] w-[18px] shrink-0 text-[#3a5468] dark:text-accent-subtle" />{appt.datetime ? `${formatDate(appt.datetime)} • ${formatTime(appt.datetime)}` : tr("timeNotSet")}</p>
                                    <p className={cn("mt-1 line-clamp-2 pl-[28px] text-[14px]", VD_SUB)}>{appt.notes || tr("noReasonGiven")}</p>
                                  </div>
                                  <div className="col-span-2 flex flex-wrap items-center justify-end gap-2.5 2xl:col-span-1">
                                    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] font-medium", st.cls)}><st.icon className="h-4 w-4" strokeWidth={2.2} />{tr(st.key)}</span>
                                    {tab === "requests" ? (
                                      <>
                                        <button type="button" onClick={() => void askThenSetStatus(appt, "confirmed")} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#156b55] px-5 text-[15px] font-semibold text-white hover:brightness-110 dark:bg-primary dark:text-primary-fg"><Check className="h-4 w-4" strokeWidth={2.6} />{tr("vdAccept")}</button>
                                        <button type="button" onClick={() => setCancellingAppt({ appt, mode: "decline" })} className="inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] border-[#f0a3a3] bg-surface px-5 text-[15px] font-medium text-[#d32f2f] hover:bg-[#fdf0f0] dark:border-danger/40 dark:text-danger-fg dark:hover:bg-danger-light"><X className="h-4 w-4" strokeWidth={2.4} />{tr("declineAction")}</button>
                                      </>
                                    ) : tab === "past" && appt.status === "confirmed" ? (
                                      <button type="button" onClick={() => void askThenSetStatus(appt, "completed")} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#156b55] px-5 text-[15px] font-semibold text-white hover:brightness-110 dark:bg-primary dark:text-primary-fg"><CircleCheck className="h-4 w-4" />{tr("completeAction")}</button>
                                    ) : (
                                      <button type="button" disabled={!patient} onClick={() => patient && void openPatientRecord(patient)} className={outlineBtn}>{tr("vdViewDetails")}<ArrowRight className="h-4 w-4" /></button>
                                    )}
                                    <ApptMenu
                                      tr={tr}
                                      phone={appt.ownerPhone}
                                      onRecord={patient ? () => openPatientRecord(patient) : undefined}
                                      onComplete={tab === "upcoming" ? () => void askThenSetStatus(appt, "completed") : undefined}
                                      onCancel={appt.status === "confirmed" ? () => setCancellingAppt({ appt, mode: "cancel" }) : undefined}
                                      onDelete={appt.status === "cancelled" ? () => setDeletingAppointment(appt) : undefined}
                                    />
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </section>
                    );
                  })}
                </div>

                <aside className="space-y-5">
                  <VetQuickActions
                    title={tr("dkQuickActions")}
                    items={[
                      { icon: PawPrint, title: tr("vdQaPatients"), sub: tr("vdQaPatientsSub"), onClick: () => handleSelectSection("patients") },
                      { icon: Activity, title: tr("vdQaFollow"), sub: tr("vdQaFollowSub"), onClick: () => handleSelectSection("follow-ups") },
                      { icon: MessageSquare, title: tr("vdQaMessages"), sub: tr("vdQaMessagesSub"), onClick: () => handleSelectSection("messages") },
                    ]}
                  />
                  <VetNoteCard icon={Stethoscope} title={tr("vdAvailTitle")}>{tr("availabilityNote")}</VetNoteCard>
                </aside>
              </div>
            </div>
          );
        })()}

        {/* ─── Patients (phones: "SathSuwā Veterinary Patients Dashboard.png") ─── */}
        {activeSection === "patients" && isPhone && !phonePatient && (() => {
          const upcomingIds = new Set(upcomingAppointments.map((a) => a.petId));
          const recentRisk = (p: PatientRow) => Boolean(p.lastRisk && (p.lastRisk.level === "high" || p.lastRisk.level === "medium") && isRecent(p.lastRisk.at));
          const attention = (p: PatientRow) => recentRisk(p) || p.vaccineStatus === "overdue";
          const newRecord = (p: PatientRow) => Boolean(p.lastRisk && isRecent(p.lastRisk.at));
          const stats = {
            all: patients.length,
            upcoming: patients.filter((p) => upcomingIds.has(p.id)).length,
            attention: patients.filter(attention).length,
            "new-records": patients.filter(newRecord).length,
          };
          const list = filteredPatients.filter((p) => (patientStat === "upcoming" ? upcomingIds.has(p.id)
            : patientStat === "attention" ? attention(p) : patientStat === "new-records" ? newRecord(p) : true));
          const short = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
          const rows: VetPatientCard[] = list.map((p) => {
            const next = upcomingAppointments.find((a) => a.petId === p.id);
            const last = lastVisitFor(p.id);
            return {
              id: p.id,
              name: p.petName,
              species: p.species,
              sex: p.sex,
              photoUrl: p.photoUrl,
              facts: [p.breed || speciesWord(p.species), `${p.ageYears} ${tr("ageShort")}`].join(" • "),
              owner: ownerNameFor(p.id),
              status: recentRisk(p) ? "attention" : p.vaccineStatus === "overdue" || p.vaccineStatus === "due-soon" ? "vaccine" : p.lastRisk?.predictionId && !p.lastRisk.vetDiagnosis ? "diagnosis" : "care",
              dateLabel: next?.datetime ? fill(tr("d1NextVisitOn"), { date: short(next.datetime) }) : last?.datetime ? fill(tr("d1LastVisitOn"), { date: short(last.datetime) }) : undefined,
            };
          });
          const menuValue: PatientFilter | "dog" | "cat" = speciesFilter !== "all" ? speciesFilter : patientFilter;
          return (
            <VetPatientsPhone
              tr={tr}
              stats={stats}
              stat={patientStat}
              onStat={setPatientStat}
              query={searchQuery}
              onQuery={setSearchQuery}
              filterMenu={(
                <SortMenu<PatientFilter | "dog" | "cat">
                  label={tr("filterLabel")}
                  value={menuValue}
                  onChange={(key) => {
                    if (key === "dog" || key === "cat") { setSpeciesFilter(key); setPatientFilter("all"); } else { setSpeciesFilter("all"); setPatientFilter(key); }
                  }}
                  triggerIcon={Funnel}
                  options={[
                    { key: "all", icon: PawPrint, label: tr("d1FilterAll") },
                    { key: "dog", icon: Dog, label: tr("d1Dogs") },
                    { key: "cat", icon: Cat, label: tr("d1Cats") },
                    { key: "high-risk", icon: AlertTriangle, label: tr("filterHighRisk") },
                    { key: "vaccine-due", icon: Syringe, label: tr("d1VaccDue") },
                    { key: "needs-diagnosis", icon: HeartPulse, label: tr("filterNeedsDiagnosis") },
                  ]}
                  className="shrink-0 [&>span]:sr-only [&_button]:h-12 [&_button]:min-w-[6.5rem] [&_button]:max-w-[9.5rem] [&_button]:gap-1.5 [&_button]:rounded-full [&_button]:border-transparent [&_button]:bg-surface [&_button]:px-4 [&_button]:text-[14px] [&_button]:shadow-[0_4px_14px_rgba(14,59,67,0.07)] dark:[&_button]:border-border"
                />
              )}
              rows={rows}
              loading={loading}
              emptyTitle={patients.length === 0 ? tr("noPatients") : tr("noMatches")}
              emptySub={patients.length === 0 ? tr("noPatientsDesc") : tr("noMatchesDesc")}
              onOpen={(id) => { const p = patients.find((x) => x.id === id); if (p) openPatientPage(p); }}
              renderMenu={(id) => {
                const patient = patients.find((x) => x.id === id);
                if (!patient) return null;
                const phone = ownerPhoneFor(id);
                const hasThread = inquiries.some((i) => i.petId === id);
                const needsDiagnosis = Boolean(patient.lastRisk?.predictionId && !patient.lastRisk.vetDiagnosis);
                return (
                  <KebabMenu
                    label={tr("moreActions")}
                    items={[
                      { icon: FileText, label: tr("viewDetails"), onSelect: () => void openPatientRecord(patient) },
                      { icon: Calendar, label: tr("viewRecords"), onSelect: () => openPatientPage(patient, "records") },
                      hasThread ? { icon: MessageSquare, label: tr("messageOwner"), onSelect: () => openThreadFor(id) } : null,
                      phone ? { icon: Phone, label: tr("callOwner"), href: `tel:${phone}` } : null,
                      needsDiagnosis ? { icon: ClipboardCheck, label: tr("saveDiagnosis"), onSelect: () => void openPatientRecord(patient) } : null,
                    ]}
                  />
                );
              }}
            />
          );
        })()}

        {/* ─── Patients ─── */}
        {activeSection === "patients" && !isPhone && (() => {
          // "Modern Veterinary Patient Dashboard nn.png": banner, search + Filter, chips with counts, two cards a row
          // (photo, name + sex, facts, owner | last visit | next due, recent health notes, View Details / View Records / ⋮)
          // and on the right Patient Summary and Quick Actions. No "Add Patient": vets see pets through access
          // grants, they don't create them.
          const vaxDue = patients.filter((p) => p.vaccineStatus === "overdue" || p.vaccineStatus === "due-soon").length;
          const chips: Array<[PatientFilter, string, number]> = [
            ["all", tr("filterAll"), patients.length],
            ["high-risk", tr("vdHighRisk"), patients.filter((p) => p.lastRisk?.level === "high").length],
            ["vaccine-due", tr("vdFilterVaxDue"), vaxDue],
            ["needs-diagnosis", tr("vdNeedsDiagnosis"), patients.filter((p) => p.lastRisk?.predictionId && !p.lastRisk.vetDiagnosis).length],
          ];
          const shortDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
          const fact = (icon: LucideIcon, label: string, value: ReactNode) => {
            const Icon = icon;
            return (
              <div className="flex min-w-0 items-center gap-2.5">
                <Icon className="h-5 w-5 shrink-0 text-[#3a5468] dark:text-accent-subtle" strokeWidth={1.8} />
                <div className="min-w-0"><dt className={cn("text-[12.5px]", VD_SUB)}>{label}</dt><dd className={cn("truncate text-[14px] font-medium", VD_NAVY)}>{value}</dd></div>
              </div>
            );
          };
          return (
            <div className="space-y-5 animate-in">
              <LeafBanner icon={<SolidPaw className="h-[34px] w-[34px]" />} title={tr("vdPatientsTitle")} subtitle={tr("patientsSubtitleNew")} />

              <div className="flex items-center gap-3">
                <div className="relative min-w-0 flex-1">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#3a5468] dark:text-accent-subtle" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr("searchPatientsPlaceholder")}
                    aria-label={tr("searchPatientsPlaceholder")}
                    className="h-[52px] w-full rounded-full border border-[#e3ece9] bg-surface pl-14 pr-5 text-[15px] text-accent shadow-[0_3px_12px_rgba(14,59,67,0.04)] placeholder:text-[#7b8a96] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-border"
                  />
                </div>
                <FilterMenu
                  label={tr("filterLabel")}
                  value={speciesFilter}
                  onChange={setSpeciesFilter}
                  options={[{ key: "all", label: tr("speciesAll") }, { key: "dog", label: tr("speciesDogs") }, { key: "cat", label: tr("speciesCats") }]}
                />
              </div>

              {/* Owner-style coloured tiles that also filter the list (they replace the plain chips). */}
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                {chips.map(([key, label, n], i) => (
                  <VetDeskStat
                    key={key}
                    tone={(["mint", "amber", "blue", "violet"] as const)[i]}
                    icon={[PawPrint, AlertTriangle, Syringe, ClipboardCheck][i]}
                    value={loading ? "…" : n}
                    label={label}
                    active={patientFilter === key}
                    onClick={() => setPatientFilter(key)}
                  />
                ))}
              </div>

              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0">
                  {filteredPatients.length === 0 ? (
                    <Panel>
                      {patients.length === 0
                        ? <EmptyState icon={PawPrint} title={loading ? tr("loadingData") : tr("noPatients")} description={loading ? undefined : tr("noPatientsDesc")} />
                        : <EmptyState icon={PawPrint} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
                    </Panel>
                  ) : (
                    <div className="grid gap-5 min-[1500px]:grid-cols-2">
                      {filteredPatients.map((patient) => {
                        const diagnosed = Boolean(patient.lastRisk?.vetDiagnosis);
                        const needsDiagnosis = Boolean(patient.lastRisk?.predictionId && !diagnosed);
                        const owner = ownerNameFor(patient.id);
                        const lastVisit = lastVisitFor(patient.id);
                        const phone = ownerPhoneFor(patient.id);
                        const hasThread = inquiries.some((i) => i.petId === patient.id);
                        const SexIcon = patient.sex === "female" ? Venus : patient.sex === "male" ? Mars : null;
                        return (
                          <article key={patient.id} className={cn(VD_GREEN, "flex flex-col p-4 2xl:p-5")}>
                            <div className="flex gap-4">
                              <button type="button" onClick={() => openPatientRecord(patient)} aria-label={`${tr("viewDetails")}: ${patient.petName}`} className="shrink-0 rounded-[16px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                                <PetAvatar name={patient.petName} species={patient.species} photoUrl={patient.photoUrl} size="lg" className="h-[104px] w-[112px] rounded-[16px]" />
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className={cn("flex min-w-0 items-center gap-2 pt-1 text-[19px] font-semibold", VD_NAVY)}>
                                    <span className="truncate">{patient.petName}</span>
                                    {SexIcon ? <SexIcon aria-label={tr(patient.sex === "female" ? "female" : "male")} className={cn("h-5 w-5 shrink-0", patient.sex === "female" ? "text-[#a35bd6]" : "text-[#2f80c8]")} strokeWidth={2.2} /> : null}
                                  </h3>
                                  <span title={tr("patientActiveHint")} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#e3f5ec] px-3 py-1 text-[13px] font-medium text-[#156b55] dark:bg-success/15 dark:text-success-fg">
                                    <span className="h-2 w-2 rounded-full bg-[#1b9a62]" />{tr("patientActive")}
                                  </span>
                                </div>
                                <p className={cn("mt-0.5 truncate text-[14px]", VD_SUB)}>
                                  {[patient.breed || speciesWord(patient.species), `${patient.ageYears} ${tr("ageShort")}`, patient.sex ? tr(patient.sex) : null].filter(Boolean).join(" • ")}
                                </p>
                                <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-2.5">
                                  {fact(User, tr("owner"), owner ?? "-")}
                                  <div className="space-y-2.5 border-l border-[#e3ece9] pl-4 dark:border-border">
                                    {fact(Calendar, tr("lastVisitLabel"), lastVisit?.datetime ? relativeTime(lastVisit.datetime) : tr("noVisitsYet"))}
                                    {patient.nextVaccine ? fact(HeartPulse, tr("vdNextDue"), `${patient.nextVaccine.name} · ${shortDate(patient.nextVaccine.dueAt)}`) : null}
                                  </div>
                                </dl>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openPatientRecord(patient)}
                              className="group mt-4 flex items-center gap-3 rounded-[16px] bg-surface/85 px-3.5 py-3 text-left transition-colors hover:bg-surface dark:bg-surface-secondary dark:hover:bg-surface-tertiary"
                            >
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-[#156b55] shadow-xs dark:text-primary"><Stethoscope className="h-5 w-5" /></span>
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="text-[14px] font-semibold text-[#156b55] dark:text-primary">{tr("recentHealthNotes")}</span>
                                  {needsDiagnosis ? <span className="rounded-full bg-[#fdebd3] px-2.5 py-0.5 text-[12.5px] font-medium text-[#c26a0a] dark:bg-warning/15 dark:text-warning-fg">{tr("filterNeedsDiagnosis")}</span> : null}
                                  {diagnosed ? <span className="rounded-full bg-[#ddf3e9] px-2.5 py-0.5 text-[12.5px] font-medium text-[#156b55] dark:bg-success/15 dark:text-success-fg">{tr("diagnosisRecorded")}</span> : null}
                                </span>
                                <span className={cn("block truncate text-[13.5px]", VD_SUB)}>
                                  {patient.lastRisk ? (patient.lastRisk.vetDiagnosis || patient.lastRisk.disease) : tr("noAssessmentYet")}
                                </span>
                              </span>
                              <ChevronRight className="h-5 w-5 shrink-0 text-[#3a5468] group-hover:text-primary dark:text-accent-subtle" />
                            </button>
                            <div className="mt-4 flex items-center gap-2.5">
                              <button type="button" onClick={() => openPatientRecord(patient)} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#156b55] px-4 text-[15px] font-semibold text-white hover:brightness-110 dark:bg-primary dark:text-primary-fg"><FileText className="h-[18px] w-[18px]" />{tr("vdViewDetails")}</button>
                              <button type="button" onClick={() => setRecordsPatient(patient)} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-surface px-4 text-[15px] font-medium text-[#13304a] hover:bg-[#f6fbf8] dark:bg-surface-secondary dark:text-accent dark:hover:bg-surface-tertiary"><FolderOpen className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("vdViewRecords")}</button>
                              <KebabMenu
                                label={tr("moreActions")}
                                items={[
                                  hasThread ? { icon: MessageSquare, label: tr("messageOwner"), onSelect: () => openThreadFor(patient.id) } : null,
                                  phone ? { icon: Phone, label: tr("callOwner"), href: `tel:${phone}` } : null,
                                  needsDiagnosis ? { icon: ClipboardCheck, label: tr("saveDiagnosis"), onSelect: () => void openPatientRecord(patient) } : null,
                                ]}
                              />
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                <aside className="space-y-5">
                  <VetQuickActions
                    title={tr("dkQuickActions")}
                    items={[
                      { icon: CalendarDays, title: tr("vdQaAppts"), sub: tr("vdQaApptsSub"), onClick: () => handleSelectSection("appointments") },
                      { icon: Activity, title: tr("vdQaFollow"), sub: tr("vdQaFollowSub"), onClick: () => handleSelectSection("follow-ups") },
                      { icon: MessageSquare, title: tr("vdQaMessages"), sub: tr("vdQaMessagesSub"), onClick: () => handleSelectSection("messages") },
                    ]}
                  />
                  <VetNoteCard icon={ShieldCheck}>{tr("vdPriority")}</VetNoteCard>
                </aside>
              </div>
            </div>
          );
        })()}

        {/* ─── Follow-ups ─── */}
        {activeSection === "follow-ups" && !phonePatient && (() => {
          const inTab = (row: FollowUpRow) =>
            followUpTab === "all"
            || (followUpTab === "vaccinations" && (row.group === "overdue" || row.group === "due-soon"))
            || (followUpTab === "checkups" && row.group === "risk")
            || (followUpTab === "other" && row.group === "diagnosis");
          const q = followUpQuery.trim().toLowerCase();
          const rows = followUps
            .filter((row) => priorityFilter === "any" || row.priority === priorityFilter)
            .filter((row) => !q || `${row.petName} ${ownerNameFor(row.patientId) ?? ""} ${row.detail} ${tr(FOLLOW_UP_KIND[row.group].label)}`.toLowerCase().includes(q))
            .sort((a, b) => (a.priority === b.priority ? 0 : a.priority === "high" ? -1 : 1));
          const count = (tab: FollowUpTab) => followUps.filter((row) => {
            if (tab === "vaccinations") return row.group === "overdue" || row.group === "due-soon";
            if (tab === "checkups") return row.group === "risk";
            if (tab === "other") return row.group === "diagnosis";
            return true;
          }).length;
          const visible = rows.filter(inTab);
          if (isPhone) {
            // "SathSuwā Pet Follow-Up Dashboard.png": banner, chips with counts, one card per follow-up, "Stay on track!".
            const cards: VetFollowUpCard[] = followUps.filter(inTab)
              .sort((x, y) => (x.priority === y.priority ? 0 : x.priority === "high" ? -1 : 1))
              .map((row) => {
                const patient = patients.find((p) => p.id === row.patientId);
                const vaccine = row.group === "overdue" || row.group === "due-soon";
                const iso = vaccine ? patient?.nextVaccine?.dueAt : patient?.lastRisk?.at;
                return {
                  id: row.id,
                  name: row.petName,
                  species: patient?.species ?? row.species,
                  sex: patient?.sex,
                  photoUrl: patient?.photoUrl,
                  kind: row.group === "overdue" ? "vaccine-overdue" : row.group === "due-soon" ? "vaccine-due" : row.group === "risk" ? "check" : "diagnosis",
                  date: iso ? new Date(iso).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : undefined,
                  detail: vaccine ? (patient?.nextVaccine?.name ?? row.detail) : row.detail,
                  priority: row.priority,
                };
              });
            return (
              <VetFollowUpsPhone
                tr={tr}
                tab={followUpTab}
                onTab={setFollowUpTab}
                counts={{ all: count("all"), vaccinations: count("vaccinations"), checkups: count("checkups"), other: count("other") }}
                rows={cards}
                loading={loading}
                onOpen={(id) => {
                  const row = followUps.find((r) => r.id === id);
                  const patient = row ? patients.find((p) => p.id === row.patientId) : undefined;
                  return patient ? () => void openPatientRecord(patient) : undefined;
                }}
              />
            );
          }
          // Desktop: "Mint Pet Clinic Follow-Ups Dashboard mn.png" — banner, tabs + search + filter, the list on the
          // left and the chosen follow-up on the right. Follow-ups are derived from real data (vaccine due dates,
          // recent health checks, diagnoses not yet recorded), so the actions open the record where the vet
          // records the vaccine or diagnosis; there is no "mark completed" or reminder the app could keep.
          const chosen = visible.find((row) => row.id === selectedFollowUpId) ?? visible[0];
          const chosenPatient = chosen ? patients.find((p) => p.id === chosen.patientId) : undefined;
          const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
          const isVaccine = (row: FollowUpRow) => row.group === "overdue" || row.group === "due-soon";
          const rowDate = (row: FollowUpRow) => {
            const patient = patients.find((p) => p.id === row.patientId);
            if (isVaccine(row)) return patient?.nextVaccine?.dueAt ? `${tr("mnFuDue")}: ${fmtDate(patient.nextVaccine.dueAt)}` : "";
            return patient?.lastRisk?.at ? `${tr("mnFuChecked")}: ${fmtDate(patient.lastRisk.at)}` : "";
          };
          const pill = (row: FollowUpRow) =>
            row.group === "overdue" ? { text: tr("mnFuOverdue"), cls: "bg-[#fde4e4] text-[#b42323]", dot: "bg-[#dc2626]" }
            : row.group === "due-soon" ? { text: tr("mnFuDueSoon"), cls: "bg-[#fdf0d8] text-[#a65c06]", dot: "bg-[#f59e0b]" }
            : row.group === "diagnosis" ? { text: tr("mnFuNeedsDiagnosis"), cls: "bg-[#ece7fd] text-[#5b3fc4]", dot: "bg-[#7c5ce6]" }
            : row.priority === "high" ? { text: tr("mnFuHighRisk"), cls: "bg-[#fde4e4] text-[#b42323]", dot: "bg-[#dc2626]" }
            : { text: tr("mnFuModerateRisk"), cls: "bg-[#fdf0d8] text-[#a65c06]", dot: "bg-[#f59e0b]" };
          const SexIcon = ({ sex }: { sex?: string }) => sex === "female"
            ? <Venus aria-label={tr("female")} className="h-[18px] w-[18px] shrink-0 text-[#c2418f]" strokeWidth={2.4} />
            : sex === "male" ? <Mars aria-label={tr("male")} className="h-[18px] w-[18px] shrink-0 text-[#2a64b8]" strokeWidth={2.4} /> : null;
          const tabIcon: Record<FollowUpTab, LucideIcon> = { all: Activity, vaccinations: Syringe, checkups: Stethoscope, other: ClipboardCheck };
          const actionLabel = (row: FollowUpRow) => tr(isVaccine(row) ? "mnFuActVaccine" : row.group === "diagnosis" ? "mnFuActDiagnosis" : "mnFuActCheck");
          const chosenPhone = chosen ? ownerPhoneFor(chosen.patientId) : undefined;
          const chosenOwner = chosen ? ownerNameFor(chosen.patientId) : undefined;
          return (
            <div className="space-y-5 animate-in lg:pt-2">
              <LeafBanner icon={<CalendarSync className="h-[34px] w-[34px]" strokeWidth={1.8} />} title={tr("navFollowUps")} subtitle={tr("followUpsSubtitleNew")} />
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap gap-2.5">
                  {(["all", "vaccinations", "checkups", "other"] as FollowUpTab[]).map((key) => {
                    const on = followUpTab === key;
                    const Icon = tabIcon[key];
                    const label = tr(key === "all" ? "filterAll" : key === "vaccinations" ? "fuTabVaccinations" : key === "checkups" ? "fuTabCheckups" : "fuTabOther");
                    return (
                      <button key={key} type="button" aria-pressed={on} onClick={() => setFollowUpTab(key)} className={cn("inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-semibold transition-colors", on ? "bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.25)] dark:bg-primary dark:text-primary-fg" : "bg-surface text-[#13304a] shadow-[0_2px_10px_rgba(14,59,67,0.06)] hover:bg-[#eef8f3] dark:border dark:border-border dark:text-accent")}>
                        {key !== "all" && <Icon className={cn("h-[18px] w-[18px]", on ? "text-white" : "text-[#156b55] dark:text-primary")} />}
                        {label}
                        <span className={cn("flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums", on ? "bg-white/20" : "bg-[#eef3f1] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle")}>{count(key)}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="ml-auto flex min-w-[280px] flex-1 items-center gap-2.5 xl:max-w-[520px]">
                  <PillSearch value={followUpQuery} onChange={setFollowUpQuery} placeholder={tr("searchFollowUpsPh")} className="w-full lg:w-full lg:flex-1" />
                  <FilterMenu
                    label={tr("filterLabel")}
                    value={priorityFilter}
                    onChange={setPriorityFilter}
                    options={[{ key: "any", label: tr("priorityAny") }, { key: "high", label: tr("priorityHigh") }, { key: "medium", label: tr("priorityMedium") }]}
                  />
                </div>
              </div>
              {visible.length === 0 ? (
                <section className="rounded-[22px] bg-surface px-6 py-12 text-center shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border">
                  {loading ? <p className="text-sm text-accent-subtle">{tr("loadingData")}</p> : (
                    <>
                      <FollowUpsIllustration />
                      <p className="mt-4 text-lg font-bold text-[#13304a] dark:text-accent">{followUps.length && (q || priorityFilter !== "any") ? tr("noMatches") : tr("noFollowUps")}</p>
                      <p className="mx-auto mt-1 max-w-md text-sm text-accent-subtle">{followUps.length && (q || priorityFilter !== "any") ? tr("noMatchesDesc") : tr("noFollowUpsDesc")}</p>
                    </>
                  )}
                </section>
              ) : (
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
                  <div className="space-y-3">
                    <ul className="space-y-3">
                      {visible.map((row) => {
                        const patient = patients.find((p) => p.id === row.patientId);
                        const on = chosen?.id === row.id;
                        const st = pill(row);
                        return (
                          <li key={row.id}>
                            <button type="button" onClick={() => setSelectedFollowUpId(row.id)} aria-pressed={on} className={cn("relative flex w-full items-center gap-4 rounded-[20px] bg-surface p-3.5 text-left shadow-[0_6px_22px_rgba(14,59,67,0.06)] transition-colors dark:border dark:border-border", on ? "bg-[#f1faf6] ring-1 ring-[#156b55]/45 before:absolute before:inset-y-3 before:left-0 before:w-1 before:rounded-r-full before:bg-[#156b55] dark:bg-primary/10" : "hover:bg-[#f7fbf9]")}>
                              <PetAvatar name={row.petName} species={patient?.species ?? row.species} photoUrl={patient?.photoUrl} size="lg" className="h-[82px] w-[82px] shrink-0 rounded-2xl" />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-start justify-between gap-2">
                                  <span className="flex min-w-0 items-center gap-1.5 text-[18px] font-bold text-[#13304a] dark:text-accent"><span className="truncate">{row.petName}</span><SexIcon sex={patient?.sex} /></span>
                                  <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium", st.cls, "dark:bg-surface-secondary dark:text-accent")}><span className={cn("h-2 w-2 rounded-full", st.dot)} />{st.text}</span>
                                </span>
                                <span className="mt-0.5 block truncate text-[14px] text-[#3a5468] dark:text-accent-subtle">{tr(FOLLOW_UP_KIND[row.group].label)} · {row.detail.split(" · ")[0]}</span>
                                {rowDate(row) ? <span className="mt-1.5 flex items-center gap-1.5 text-[13.5px] text-[#3a5468] dark:text-accent-subtle"><CalendarDays className="h-4 w-4 shrink-0" />{rowDate(row)}</span> : null}
                              </span>
                              <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-subtle" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex items-center gap-4 rounded-[20px] bg-gradient-to-r from-[#eef9f4] to-[#e1f4eb] px-4 py-3.5 dark:from-surface-tertiary dark:to-surface-tertiary">
                      <Lightbulb className="h-8 w-8 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.6} />
                      <p className="min-w-0 text-[13.5px]/[1.45] text-[#13304a] dark:text-accent-muted"><span className="block font-semibold text-[#13304a] dark:text-accent">{tr("mnFuTipTitle")}</span>{tr("mnFuTip")}</p>
                    </div>
                  </div>
                  {chosen && (() => {
                    const st = pill(chosen);
                    const kind = FOLLOW_UP_KIND[chosen.group];
                    const dateIso = isVaccine(chosen) ? chosenPatient?.nextVaccine?.dueAt : chosenPatient?.lastRisk?.at;
                    return (
                      <section className="rounded-[22px] bg-surface p-5 shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border xl:sticky xl:top-4 2xl:p-6">
                        <div className="flex items-center gap-4">
                          <PetAvatar name={chosen.petName} species={chosenPatient?.species ?? chosen.species} photoUrl={chosenPatient?.photoUrl} size="lg" className="h-[96px] w-[110px] shrink-0 rounded-2xl" />
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 text-[24px] font-bold text-[#13304a] dark:text-accent"><span className="truncate">{chosen.petName}</span><SexIcon sex={chosenPatient?.sex} /></p>
                            <p className="mt-0.5 text-[15px] text-[#3a5468] dark:text-accent-subtle">{[chosenPatient?.breed, chosenPatient ? `${chosenPatient.ageYears} ${tr("mnYrs")}` : "", chosenPatient?.sex ? tr(chosenPatient.sex) : ""].filter(Boolean).join(" • ")}</p>
                          </div>
                          <span className={cn("inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-[13px] font-medium", st.cls, "dark:bg-surface-secondary dark:text-accent")}><span className={cn("h-2 w-2 rounded-full", st.dot)} />{st.text}</span>
                        </div>
                        <div className="mt-5 flex items-center gap-4 rounded-[18px] bg-gradient-to-r from-[#eef9f4] to-[#e1f4eb] px-5 py-4 dark:from-surface-tertiary dark:to-surface-tertiary">
                          <kind.icon className="h-10 w-10 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.5} />
                          <div className="min-w-0">
                            <p className="text-[17px] font-bold text-[#13304a] dark:text-accent">{tr(kind.label)}</p>
                            <p className="mt-0.5 text-[14px] text-[#13304a] dark:text-accent-muted">{chosen.detail.split(" · ")[0]}</p>
                          </div>
                        </div>
                        <dl className="mt-5 grid gap-4 sm:grid-cols-3">
                          {[
                            { icon: CalendarDays, label: tr(isVaccine(chosen) ? "mnFuDueDate" : "mnFuCheckDate"), value: dateIso ? fmtDate(dateIso) : "—" },
                            { icon: User, label: tr("owner"), value: chosenOwner || "—" },
                            { icon: PhoneCall, label: tr("mnFuContact"), value: chosenPhone || "—" },
                          ].map((f) => (
                            <div key={f.label} className="flex min-w-0 items-start gap-3">
                              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f4ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><f.icon className="h-5 w-5" /></span>
                              <span className="min-w-0">
                                <dt className="text-[13px] text-[#3a5468] dark:text-accent-subtle">{f.label}</dt>
                                <dd className="truncate text-[15px] font-medium text-[#13304a] dark:text-accent">{f.value}</dd>
                              </span>
                            </div>
                          ))}
                        </dl>
                        <div className="mt-6 flex flex-wrap gap-3">
                          <button type="button" disabled={!chosenPatient} onClick={() => chosenPatient && void openPatientRecord(chosenPatient)} className="inline-flex h-12 min-w-[200px] flex-1 items-center justify-center gap-2 rounded-full bg-[#156b55] px-6 text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(21,107,85,0.25)] hover:bg-[#0f5545] disabled:bg-surface-tertiary disabled:text-accent-faint dark:bg-primary dark:text-primary-fg">
                            <FileText className="h-5 w-5" />{actionLabel(chosen)}
                          </button>
                          {chosenPhone ? (
                            <a href={`tel:${chosenPhone}`} className="inline-flex h-12 min-w-[180px] flex-1 items-center justify-center gap-2 rounded-full border border-[#156b55] px-6 text-[15px] font-semibold text-[#156b55] hover:bg-[#eef8f3] dark:border-primary dark:text-primary">
                              <PhoneCall className="h-5 w-5" />{tr("mnFuCallOwner")}
                            </a>
                          ) : null}
                        </div>
                      </section>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })()}

        {/* ─── Messages ─── */}
        {activeSection === "messages" && !phonePatient && (() => {
          const q = messageQuery.trim().toLowerCase();
          const inTab = (inq: SurgeonInquiry) =>
            messageTab === "all" || (messageTab === "unread" ? inq.status === "awaiting_vet" : inq.status === "closed");
          const list = inquiries
            .filter(inTab)
            .filter((inq) => !q || `${inq.petName} ${inq.ownerName ?? ""}`.toLowerCase().includes(q));
          const selectedPatient = selectedInquiry ? patients.find((p) => p.id === selectedInquiry.petId) : undefined;
          const statusTone = (status: SurgeonInquiry["status"]) =>
            status === "awaiting_vet" ? "text-[#b45309] dark:text-warning-fg" : status === "answered" ? "text-[#156b55] dark:text-success-fg" : "text-accent-faint";
          if (isPhone) {
            return (
              <div className="space-y-3 animate-in">
                {!selectedInquiry && <HeroCard title={tr("navMessages")} subtitle={tr("messagesSubtitleNew")} />}
                {!selectedInquiry ? (
                  <>
                    {/* One white segmented bar: All / ● Unread / Closed, the active one solid green (design). */}
                    <div role="tablist" className="flex items-stretch rounded-full border border-[#e3ece9] bg-surface p-1 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border">
                      {([
                        { key: "all" as const, icon: MessageSquareText, label: `${tr("filterAll")} (${inquiries.length})`, dot: false },
                        { key: "unread" as const, icon: Mail, label: `${tr("msgTabUnread")} (${inquiries.filter((i) => i.status === "awaiting_vet").length})`, dot: inquiries.some((i) => i.status === "awaiting_vet") },
                        { key: "closed" as const, icon: CircleCheck, label: tr("msgTabClosed") + (inquiries.some((i) => i.status === "closed") ? ` (${inquiries.filter((i) => i.status === "closed").length})` : ""), dot: false },
                      ]).map((t, i, all) => {
                        const on = messageTab === t.key;
                        const nextOn = i < all.length - 1 && messageTab === all[i + 1].key;
                        return (
                          <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => setMessageTab(t.key)} className={cn("relative flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-1.5 text-[13px] transition-colors", on ? "bg-[#156b55] font-medium text-white dark:bg-primary" : "text-[#13304a] dark:text-accent", !on && !nextOn && i < all.length - 1 && "after:absolute after:right-0 after:top-1/2 after:h-6 after:-translate-y-1/2 after:border-r after:border-[#e3ece9] dark:after:border-border")}>
                            <t.icon className={cn("h-[18px] w-[18px] shrink-0 max-[399px]:hidden", on ? "text-white" : "text-[#156b55] dark:text-primary")} />
                            {t.dot && !on ? <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#156b55]" /> : null}
                            <span className="truncate">{t.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <PhoneSearch value={messageQuery} onChange={setMessageQuery} placeholder={tr("searchMessagesPh")} />
                    {list.length === 0 ? (
                      <Panel><EmptyState icon={MessageSquare} title={loading ? tr("loadingData") : inquiries.length ? tr("noMatches") : tr("noInquiriesYet")} /></Panel>
                    ) : (
                      <ul className="space-y-2.5">
                        {list.map((inq) => {
                          const last = inq.messages?.[inq.messages.length - 1];
                          const unread = unreadCount(inq);
                          const pet = patients.find((p) => p.id === inq.petId);
                          return (
                            <li key={inq.id} className="rounded-[18px] border border-[#e8f0ed] bg-surface shadow-[0_4px_14px_rgba(14,59,67,0.05)] dark:border-border">
                              <button
                                type="button"
                                onClick={() => setSelectedInquiryId(inq.id)}
                                className="flex w-full items-center gap-2.5 p-2.5 text-left"
                              >
                                <span className="relative shrink-0 rounded-full bg-[#e3f5ec] p-[3px] dark:bg-primary/15">
                                  <PetAvatar name={inq.petName || "?"} species={pet?.species} photoUrl={pet?.photoUrl} size="lg" className="h-[52px] w-[52px] rounded-full" />
                                  {unread > 0 && <span aria-hidden="true" className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#156b55] dark:border-surface" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-baseline justify-between gap-2">
                                    <span className="truncate text-[14.5px] font-bold text-[#0d2a4a] dark:text-accent">{inq.ownerName || inq.petName || "-"}</span>
                                    <span className="shrink-0 text-xs text-[#3a5468] dark:text-accent-faint">{messageTime(last?.createdAt ?? inq.createdAt)}</span>
                                  </span>
                                  <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-[#3a5468] dark:text-accent-subtle"><PawPrint className="h-4 w-4 shrink-0 fill-current text-[#156b55] dark:text-primary" /><span className="truncate">{petLine(inq.petId, inq.petName)}</span></span>
                                  <span className="mt-1 flex items-center gap-2">
                                    <span className={cn("min-w-0 flex-1 truncate rounded-full bg-[#eef2f6] px-2.5 py-1 text-[12.5px] dark:bg-surface-secondary", unread ? "font-medium text-[#0d2a4a] dark:text-accent" : "text-[#3a5468] dark:text-accent-subtle")}>{last?.body ?? inq.message}</span>
                                    {unread > 0
                                      ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e3f5ec] px-2 py-0.5 text-xs text-[#156b55] dark:bg-primary/15 dark:text-primary"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#156b55]" />{tr("msgTabUnread")}</span>
                                      : <ChevronRight className="h-5 w-5 shrink-0 text-[#3a5468] dark:text-accent-faint" />}
                                  </span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </>
                ) : (
                  // "Friendly Vet Chat Interface (1).png": owner card with View Pet, day pills, bubbles with photos,
                  // the two shortcuts and the message box. No online state, read ticks or attachments (the app has none).
                  <VetThreadPhone
                    tr={tr}
                    locale={locale}
                    threadRef={threadRef}
                    pet={{
                      name: selectedInquiry.petName || "-",
                      species: selectedPatient?.species,
                      photoUrl: selectedPatient?.photoUrl,
                      facts: selectedPatient ? `${speciesWord(selectedPatient.species)} • ${selectedPatient.ageYears} ${tr("ageShort")}` : petLine(selectedInquiry.petId, selectedInquiry.petName),
                    }}
                    owner={selectedInquiry.ownerName || selectedInquiry.petName || "-"}
                    vetPhoto={vetProfile.photoDataUrl || undefined}
                    vetName={displayName}
                    messages={(selectedInquiry.messages ?? []).map((m) => ({ body: m.body, createdAt: m.createdAt, mine: m.senderRole === "vet" }))}
                    closed={selectedInquiry.status === "closed"}
                    closedNote={tr("threadClosedVet")}
                    remaining={selectedInquiry.remainingMessages}
                    reply={replyByInquiry[selectedInquiry.id] || ""}
                    onReply={(text) => setReplyByInquiry((prev) => ({ ...prev, [selectedInquiry.id]: text }))}
                    onSend={() => void handleReplyInquiry(selectedInquiry.id)}
                    sending={replyingId === selectedInquiry.id}
                    onViewPet={selectedPatient ? () => openPatientPage(selectedPatient) : undefined}
                    onSuggest={() => setReplyByInquiry((prev) => ({ ...prev, [selectedInquiry.id]: fill(tr("d1SuggestText"), { pet: selectedInquiry.petName || "" }) }))}
                    onRecord={selectedPatient ? () => void openPatientRecord(selectedPatient) : undefined}
                    onClear={() => setClearingInquiry(selectedInquiry)}
                  />
                )}
              </div>
            );
          }
          // Desktop: "SathSuwā Veterinary Messages Dashboard nm.png" — banner, then the conversation list and the
          // open thread side by side. Call shows only when the owner gave a phone number; the design's video call,
          // attachments, emoji and read ticks are left out (the app has none of them).
          const shownThread = selectedInquiry ?? list[0];
          const shownPatient = shownThread ? patients.find((p) => p.id === shownThread.petId) : undefined;
          const shownPhone = shownThread ? ownerPhoneFor(shownThread.petId) : undefined;
          const tabCount = { all: inquiries.length, unread: inquiries.filter((i) => i.status === "awaiting_vet").length, closed: inquiries.filter((i) => i.status === "closed").length };
          return (
            <div className="space-y-5 animate-in lg:pt-2">
              <LeafBanner icon={<MessageSquareText className="h-[34px] w-[34px]" strokeWidth={1.8} />} title={tr("navMessages")} subtitle={tr("messagesSubtitleNew")} />
              {inquiries.length === 0 ? (
                <section className="rounded-[22px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border"><EmptyState icon={MessageSquare} title={loading ? tr("loadingData") : tr("noInquiriesYet")} /></section>
              ) : (
                <div className="grid gap-0 overflow-hidden rounded-[22px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border lg:h-[calc(100dvh-15.5rem)] lg:min-h-[520px] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.1fr)]">
                  <section className="flex min-h-0 flex-col border-r border-[#e8f0ed] dark:border-border">
                    <div className="flex flex-wrap items-center gap-2 p-4">
                      {(["all", "unread", "closed"] as const).map((key) => {
                        const on = messageTab === key;
                        return (
                          <button key={key} type="button" aria-pressed={on} onClick={() => setMessageTab(key)} className={cn("inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors", on ? "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg" : "border border-[#e3ece9] bg-surface text-[#13304a] hover:bg-[#eef8f3] dark:border-border dark:text-accent")}>
                            {tr(key === "all" ? "filterAll" : key === "unread" ? "msgTabUnread" : "msgTabClosed")}
                            <span className={cn("flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums", on ? "bg-white/20" : "bg-[#eef3f1] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle")}>{tabCount[key]}</span>
                          </button>
                        );
                      })}
                      <PillSearch value={messageQuery} onChange={setMessageQuery} placeholder={tr("searchMessagesPh")} className="min-w-[180px] flex-1 lg:w-auto lg:flex-1" />
                    </div>
                    {list.length === 0 ? (
                      <EmptyState className="flex-1" icon={MessageSquare} title={tr("noMatches")} />
                    ) : (
                      <ul className="min-h-0 flex-1 overflow-y-auto">
                        {list.map((inq) => {
                          const last = inq.messages?.[inq.messages.length - 1];
                          const active = inq.id === shownThread?.id;
                          const unread = unreadCount(inq);
                          const pet = patients.find((p) => p.id === inq.petId);
                          return (
                            <li key={inq.id} className="border-t border-[#eef3f1] dark:border-border">
                              <button type="button" onClick={() => setSelectedInquiryId(inq.id)} className={cn("relative flex w-full items-center gap-4 px-5 py-4 text-left transition-colors", active ? "bg-[#eaf7f1] before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-[#156b55] dark:bg-primary/10" : "hover:bg-[#f7fbf9] dark:hover:bg-surface-secondary")}>
                                <PetAvatar name={inq.petName || "?"} species={pet?.species} photoUrl={pet?.photoUrl} size="lg" className="h-[62px] w-[62px] shrink-0 rounded-full" />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-baseline justify-between gap-2">
                                    <span className="truncate text-[16px] font-semibold text-[#13304a] dark:text-accent">{inq.ownerName || inq.petName || "-"}</span>
                                    <span className="shrink-0 text-[13px] text-[#3a5468] dark:text-accent-faint">{messageTime(last?.createdAt ?? inq.createdAt)}</span>
                                  </span>
                                  <span className="block truncate text-[13px] text-[#3a5468] dark:text-accent-subtle">{petLine(inq.petId, inq.petName)}</span>
                                  <span className="mt-0.5 flex items-center gap-2">
                                    <span className={cn("min-w-0 flex-1 truncate text-[14px]", unread ? "font-medium text-[#13304a] dark:text-accent" : "text-[#3a5468] dark:text-accent-subtle")}>{last?.body ?? inq.message}</span>
                                    {unread > 0 && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#156b55] px-1.5 text-xs font-bold text-white dark:bg-primary dark:text-primary-fg">{unread}</span>}
                                  </span>
                                </span>
                                <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>

                  <section className="flex min-h-[460px] flex-col lg:min-h-0">
                    {!shownThread ? (
                      <EmptyState className="flex-1" icon={MessageSquare} title={tr("selectConversation")} description={tr("selectConversationDesc")} />
                    ) : (
                      <>
                        <div className="flex items-center gap-4 border-b border-[#e8f0ed] px-5 py-4 dark:border-border">
                          <PetAvatar name={shownThread.petName || "?"} species={shownPatient?.species} photoUrl={shownPatient?.photoUrl} size="lg" className="h-[58px] w-[58px] shrink-0 rounded-full" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[19px] font-semibold text-[#13304a] dark:text-accent">{shownThread.ownerName || shownThread.petName || "-"}</p>
                            <p className="flex min-w-0 items-center gap-2 text-[14px] text-[#3a5468] dark:text-accent-subtle">
                              <span className="truncate">{tr("owner")} • {petLine(shownThread.petId, shownThread.petName)}</span>
                              <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium", statusTone(shownThread.status))}><span className="h-1.5 w-1.5 rounded-full bg-current" />{inquiryStatusLabel(shownThread.status)}</span>
                            </p>
                          </div>
                          {shownPhone ? (
                            <a href={`tel:${shownPhone}`} aria-label={tr("mnFuCallOwner")} title={tr("mnFuCallOwner")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e3f4ec] text-[#156b55] hover:bg-[#d4efe3] dark:bg-primary/15 dark:text-primary"><PhoneCall className="h-5 w-5" /></a>
                          ) : null}
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e3ece9] dark:border-border">
                            <KebabMenu
                              label={tr("moreActions")}
                              items={[
                                shownPatient ? { icon: FileText, label: tr("viewPatientRecord"), onSelect: () => void openPatientRecord(shownPatient) } : null,
                                { icon: Trash2, label: tr("clearAction"), danger: true, onSelect: () => setClearingInquiry(shownThread), disabled: clearingInquiryId === shownThread.id },
                              ]}
                            />
                          </span>
                        </div>

                        {/* The whole exchange, so a follow-up is read in context. */}
                        <div ref={threadRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
                          {(shownThread.messages ?? []).map((msg, index) => {
                            const mine = msg.senderRole === "vet";
                            return (
                              <div key={index} className={cn("flex items-end gap-3", mine && "justify-end")}>
                                {!mine && <PetAvatar name={shownThread.petName || "?"} species={shownPatient?.species} photoUrl={shownPatient?.photoUrl} size="sm" className="h-10 w-10 shrink-0 rounded-full" />}
                                <div className={cn("max-w-[74%] rounded-[18px] px-4 pb-2 pt-3 text-[14.5px] leading-relaxed shadow-[0_1px_3px_rgba(14,59,67,0.06)]", mine ? "rounded-br-md bg-[#dcf2e8] text-[#13304a] dark:bg-primary/20 dark:text-accent" : "rounded-bl-md bg-[#f1f4f6] text-[#13304a] dark:bg-surface-secondary dark:text-accent")}>
                                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{msg.body}</p>
                                  <p className="mt-1 text-right text-xs text-[#3a5468] dark:text-accent-faint">
                                    <span className="sr-only">{mine ? tr("threadYouLabel") : tr("threadOwnerLabel")} · </span>{bubbleTime(msg.createdAt)}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {shownThread.status === "closed" ? (
                          <p className="border-t border-[#e8f0ed] px-5 py-4 text-sm text-accent-subtle dark:border-border">{tr("threadClosedVet")}</p>
                        ) : (
                          <form className="border-t border-[#e8f0ed] px-5 py-4 dark:border-border" onSubmit={(event) => { event.preventDefault(); void handleReplyInquiry(shownThread.id); }}>
                            <div className="flex items-center gap-3">
                              <textarea
                                rows={1}
                                aria-label={tr("replyPlaceholder")}
                                className="max-h-32 min-h-[50px] flex-1 resize-none rounded-full border border-[#e3ece9] bg-surface px-5 py-3.5 text-[14.5px] text-accent outline-none transition placeholder:text-accent-faint focus:border-[#156b55] focus:ring-2 focus:ring-[#156b55]/20 dark:border-border"
                                placeholder={tr("typeMessagePh")}
                                value={replyByInquiry[shownThread.id] || ""}
                                onChange={(e) => setReplyByInquiry((prev) => ({ ...prev, [shownThread.id]: e.target.value }))}
                                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void handleReplyInquiry(shownThread.id); } }}
                              />
                              <button type="submit" className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.3)] hover:bg-[#0f5545] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary dark:text-primary-fg" disabled={!(replyByInquiry[shownThread.id] || "").trim() || replyingId === shownThread.id} aria-label={tr("replyAction")}>
                                <Send className="h-5 w-5" />
                              </button>
                            </div>
                            <p className="mt-2 px-2 text-xs text-accent-faint">{shownThread.remainingMessages} {tr("messagesRemaining")}</p>
                          </form>
                        )}
                      </>
                    )}
                  </section>
                </div>
              )}
            </div>
          );
        })()}

        {/* ─── Profile ─── */}
        {/* Desktop: the owner's "My Account" page (banner, profile card with counts and a section menu, the chosen
            section on the right); editing opens the same form. Phones keep the profile card layout. */}
        {activeSection === "profile" && !phonePatient && !isPhone && (
          <OwnerAccountDesk
            tr={tr}
            locale={locale}
            name={welcomeName}
            photoUrl={vetProfile.photoDataUrl || undefined}
            roleLabel={(savedVetProfile ?? vetProfile).specialization || tr("veterinarian")}
            email={vetProfile.email}
            phone={(savedVetProfile ?? vetProfile).phone}
            dateOfBirth=""
            address=""
            lastLoginAt={lastLoginAt}
            title={tr("pfVetTitle")}
            subtitle={tr("pfVetSub")}
            details={[
              [tr("dacFullName"), (savedVetProfile ?? vetProfile).name],
              [tr("pfSpecialization"), (savedVetProfile ?? vetProfile).specialization],
              [tr("dacEmail"), vetProfile.email],
              [tr("dacPhone"), (savedVetProfile ?? vetProfile).phone ? formatPhone((savedVetProfile ?? vetProfile).phone) : ""],
              [tr("j1Bio"), (savedVetProfile ?? vetProfile).bio],
            ]}
            statIcons={[PawPrint, Calendar, MessageSquare]}
            stats={[
              [patients.length, tr("patients"), () => handleSelectSection("patients")],
              [appointments.length, tr("appointments"), () => handleSelectSection("appointments")],
              [inquiries.length, tr("navMessages"), () => handleSelectSection("messages")],
            ]}
            help={false}
            extra={<VetBoardingPanel />}
            editing={profileEditing}
            editForm={vetDetailsCard}
            onEdit={() => setProfileEditing(true)}
            onCloseEdit={() => { if (savedVetProfile) setVetProfile(savedVetProfile); setProfileErrors({}); setProfileEditing(false); }}
            onEditPhoto={() => { setProfileEditing(true); window.setTimeout(() => openProfileEdit(true), 60); }}
            onLogout={() => setConfirmingSignOut(true)}
          />
        )}
        {activeSection === "profile" && !phonePatient && isPhone && (
          <div className="animate-in space-y-5">
            <div className="max-lg:hidden"><FeatureBanner icon={Stethoscope} title={tr("pfVetTitle")} subtitle={tr("pfVetSub")} /></div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)]">
              <ProfileSummaryCard
                onSignOut={() => setConfirmingSignOut(true)}
                name={welcomeName}
                photoUrl={vetProfile.photoDataUrl || undefined}
                roleLabel={(savedVetProfile ?? vetProfile).specialization || tr("veterinarian")}
                roleIcon={Stethoscope}
                stats={[[patients.length, tr("patients")], [appointments.length, tr("appointments")], [inquiries.length, tr("navMessages")]]}
                statIcons={[PawPrint, Calendar, MessageSquare]}
                statActions={[() => handleSelectSection("patients"), () => handleSelectSection("appointments"), () => handleSelectSection("messages")]}
                tagline={tr("phVetTagline")}
                footer={{ title: tr("phPfFootOwnerT"), text: tr("phPfFootOwnerS") }}
                phoneHero={{ art: apptsHeroArt, clear: 0.45, ratio: 0.458, card: true }}
                underHeader
                email={vetProfile.email}
                phone={(savedVetProfile ?? vetProfile).phone}
                lastLoginAt={lastLoginAt}
              />
              {vetDetailsCard}
            </div>
            {/* Phones: no "Boarding at your clinic" card on the profile (owner asked); desktop keeps it. */}
          </div>
        )}
      </AppShell>

      <CancelAppointmentDialog
        open={Boolean(cancellingAppt)}
        withReason
        busy={cancelBusy}
        title={tr(cancellingAppt?.mode === "cancel" ? "cancelApptTitle" : "declineApptTitle").replace("{pet}", cancellingAppt?.appt.petName ?? "")}
        description={tr(cancellingAppt?.appt.datetime ? "cancelApptDesc" : "cancelApptDescNoTime")
          .replace("{when}", cancellingAppt?.appt.datetime ? formatDateTime(cancellingAppt.appt.datetime) : "")
          .replace("{owner}", cancellingAppt?.appt.ownerName || tr("theOwner"))}
        confirmLabel={tr(cancellingAppt?.mode === "cancel" ? "cancelAppointment" : "declineAppointment")}
        onConfirm={(reason) => void finishCancelling(reason)}
        onClose={() => setCancellingAppt(null)}
      />

      {/* Records: this vet's visits with the pet and its vaccination history. */}
      <Dialog open={Boolean(recordsPatient) && !isPhone} onOpenChange={(open) => { if (!open) setRecordsPatient(null); }}>
        <DialogContent className="max-w-xl max-sm:p-4">
          {recordsPatient && isPhone && (() => {
            const rp = recordsPatient;
            const visits = visitsFor(rp.id);
            const latest = visits[0];
            const vb = vaccineBadge(rp.vaccineStatus);
            const given = rp.nextVaccine ? rp.vaccinations.find((v) => v.name === rp.nextVaccine?.name) : undefined;
            const SexIcon = rp.sex === "female" ? Venus : rp.sex === "male" ? Mars : null;
            const notes = visits.filter((v) => v.notes);
            const tabs: Array<[typeof sheetTab, string, LucideIcon]> = [["overview", tr("navOverview"), Calendar], ["record", tr("phTabHealthRecord"), FileText], ["notes", tr("phTabNotes"), NotebookPen]];
            const heading = (Icon: LucideIcon, text: string) => <h4 className="mb-1.5 mt-3 flex items-center gap-2 text-[14.5px] font-bold text-[#13304a] dark:text-accent"><Icon className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{text}</h4>;
            const row = "flex items-center justify-between gap-3 rounded-xl border border-[#e3efea] bg-[#f6fbf9] px-3 py-2.5 dark:border-border dark:bg-surface-secondary";
            return (
              <>
                <DialogHeader className="sr-only">
                  <DialogTitle>{rp.petName}</DialogTitle>
                  <DialogDescription>{tr("recordsDesc")}</DialogDescription>
                </DialogHeader>
                <div className="flex items-start gap-3 pr-8">
                  <PetAvatar name={rp.petName} species={rp.species} photoUrl={rp.photoUrl} size="lg" className="h-[72px] w-[72px] rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[18px] font-bold text-[#13304a] dark:text-accent">
                      <span className="truncate">{rp.petName}</span>
                      {SexIcon ? <SexIcon className={cn("h-4 w-4 shrink-0", rp.sex === "female" ? "text-[#d6458f]" : "text-[#2f80c8]")} /> : null}
                    </p>
                    <p className="truncate text-xs text-accent-subtle">{[`${rp.ageYears} ${tr("ageShort")}`, rp.breed || speciesWord(rp.species), rp.sex ? tr(rp.sex) : null].filter(Boolean).join(" • ")}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", vb.variant === "success" ? "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg" : vb.variant === "danger" ? "bg-danger-light text-danger-fg" : vb.variant === "warning" ? "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" : "bg-surface-secondary text-accent-subtle")}>
                        <Syringe className="h-3 w-3" />{vb.label}
                      </span>
                      <StatusDot className="bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg">{tr("patientActive")}</StatusDot>
                    </div>
                  </div>
                </div>
                <div role="tablist" className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-[#eef6f3] p-1 dark:bg-surface-secondary">
                  {tabs.map(([key, label, Icon]) => (
                    <button key={key} type="button" role="tab" aria-selected={sheetTab === key} onClick={() => setSheetTab(key)} className={cn("flex min-h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-1 text-center text-xs font-semibold leading-tight", sheetTab === key ? "bg-[#156b55] text-white shadow-sm dark:bg-primary" : "text-accent-subtle")}>
                      <Icon className="h-4 w-4 shrink-0" /><span className="min-w-0">{label}</span>
                    </button>
                  ))}
                </div>
                <div className="text-sm">
                  {sheetTab === "overview" && (
                    <>
                      {heading(Calendar, tr("visitsHeading"))}
                      {latest ? (
                        <div className={row}>
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold text-[#13304a] dark:text-accent">{latest.datetime ? formatDate(latest.datetime) : "-"}</p>
                            <p className="truncate text-xs text-accent-subtle">{latest.clinicName}</p>
                          </div>
                          <StatusDot className={APPT_PILL[latest.status]}>{statusLabel(latest.status)}</StatusDot>
                        </div>
                      ) : <p className={cn(row, "text-accent-subtle")}>{tr("noVisitsYet")}</p>}
                      {heading(Syringe, tr("vaccinationsHeading"))}
                      {rp.nextVaccine ? (
                        <div className={row}>
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-[#13304a] dark:text-accent">{rp.nextVaccine.name}</p>
                            <p className="text-xs text-accent-subtle">{tr("givenOn").replace("{date}", given?.givenAt ? formatDate(given.givenAt) : "-")}</p>
                          </div>
                          <p className="shrink-0 text-right text-xs text-accent-subtle">{tr("nextDue")}<br /><span className="font-semibold text-[#156b55] dark:text-primary">{formatDate(rp.nextVaccine.dueAt)}</span></p>
                        </div>
                      ) : <p className={cn(row, "text-accent-subtle")}>{tr("noVaccineRecords")}</p>}
                      {heading(FileText, tr("recentHealthNotes"))}
                      {rp.lastRisk ? (
                        <button type="button" onClick={() => { setRecordsPatient(null); void openPatientRecord(rp); }} className={cn(row, "w-full text-left")}>
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-[#156b55] shadow-xs dark:text-primary"><Stethoscope className="h-[18px] w-[18px]" /></span>
                            <span className="min-w-0">
                              <span className="block truncate text-[14px] font-semibold text-[#13304a] dark:text-accent">{rp.lastRisk.vetDiagnosis || rp.lastRisk.disease}</span>
                              <span className="block text-xs text-accent-subtle">{tr("phAssessed").replace("{when}", relativeTime(rp.lastRisk.at))}</span>
                            </span>
                          </span>
                          {rp.lastRisk.predictionId && !rp.lastRisk.vetDiagnosis
                            ? <StatusDot className="bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg">{tr("filterNeedsDiagnosis")}</StatusDot>
                            : null}
                        </button>
                      ) : <p className={cn(row, "text-accent-subtle")}>{tr("noAssessmentYet")}</p>}
                    </>
                  )}
                  {sheetTab === "record" && (
                    <>
                      {heading(Calendar, tr("visitsHeading"))}
                      {visits.length === 0 ? <p className={cn(row, "text-accent-subtle")}>{tr("noVisitsYet")}</p> : (
                        <ul className="space-y-1.5">
                          {visits.map((visit) => (
                            <li key={visit.id} className={row}>
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-semibold text-accent">{visit.datetime ? formatDate(visit.datetime) : "-"}</p>
                                <p className="truncate text-xs text-accent-subtle">{visit.clinicName}</p>
                              </div>
                              <StatusDot className={APPT_PILL[visit.status]}>{statusLabel(visit.status)}</StatusDot>
                            </li>
                          ))}
                        </ul>
                      )}
                      {heading(Syringe, tr("vaccinationsHeading"))}
                      {rp.vaccinations.length === 0 ? <p className={cn(row, "text-accent-subtle")}>{tr("noVaccineRecords")}</p> : (
                        <ul className="space-y-1.5">
                          {rp.vaccinations.map((v, index) => (
                            <li key={`${v.name}-${index}`} className={row}>
                              <div className="min-w-0">
                                <p className="truncate text-[13.5px] font-semibold text-accent">{v.name}</p>
                                <p className="text-xs text-accent-subtle">{tr("givenOn").replace("{date}", v.givenAt ? formatDate(v.givenAt) : "-")}</p>
                              </div>
                              <p className="shrink-0 text-right text-xs text-accent-subtle">{tr("nextDue")}<br /><span className="font-semibold text-accent">{v.dueAt ? formatDate(v.dueAt) : "-"}</span></p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                  {sheetTab === "notes" && (
                    <>
                      {heading(NotebookPen, tr("phTabNotes"))}
                      {notes.length === 0 ? <p className={cn(row, "text-accent-subtle")}>{tr("phNoVisitNotes")}</p> : (
                        <ul className="space-y-1.5">
                          {notes.map((visit) => (
                            <li key={visit.id} className="rounded-xl border border-[#e3efea] bg-[#f6fbf9] px-3 py-2.5 dark:border-border dark:bg-surface-secondary">
                              <p className="text-xs font-semibold text-accent-subtle">{visit.datetime ? formatDate(visit.datetime) : "-"} · {visit.clinicName}</p>
                              <p className="mt-0.5 text-[13.5px] text-accent">“{visit.notes}”</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
                <Button className="mt-4 h-11 w-full rounded-full" onClick={() => { setRecordsPatient(null); void openPatientRecord(rp); }}><FileText />{tr("phViewFullDetails")}<ChevronRight /></Button>
              </>
            );
          })()}
          {recordsPatient && !isPhone && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4">
                  <PetAvatar name={recordsPatient.petName} species={recordsPatient.species} photoUrl={recordsPatient.photoUrl} size="lg" />
                  <div className="min-w-0">
                    <DialogTitle>{recordsPatient.petName}</DialogTitle>
                    <DialogDescription>{tr("recordsDesc")}</DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="mt-5 space-y-5 text-sm">
                <section>
                  <h4 className="mb-2 flex items-center gap-2 font-semibold text-accent"><Calendar className="h-4 w-4 text-primary" />{tr("visitsHeading")}</h4>
                  {visitsFor(recordsPatient.id).length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-4 text-center text-accent-subtle">{tr("noVisitsYet")}</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-xl border border-border">
                      {visitsFor(recordsPatient.id).map((visit) => (
                        <li key={visit.id} className="flex items-start justify-between gap-3 px-4 py-3">
                          <div className="min-w-0">
                            <p className="font-medium text-accent">{visit.datetime ? formatDate(visit.datetime) : "-"}</p>
                            <p className="truncate text-xs text-accent-subtle">{visit.clinicName}</p>
                            {visit.notes ? <p className="mt-1 text-xs italic text-accent-muted">“{visit.notes}”</p> : null}
                          </div>
                          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", APPT_PILL[visit.status])}>{statusLabel(visit.status)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <h4 className="mb-2 flex items-center gap-2 font-semibold text-accent"><Syringe className="h-4 w-4 text-primary" />{tr("vaccinationsHeading")}</h4>
                  {recordsPatient.vaccinations.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-4 text-center text-accent-subtle">{tr("noVaccineRecords")}</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-xl border border-border">
                      {recordsPatient.vaccinations.map((v, index) => (
                        <li key={`${v.name}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-accent">{v.name}</p>
                            <p className="text-xs text-accent-subtle">{tr("givenOn").replace("{date}", v.givenAt ? formatDate(v.givenAt) : "-")}</p>
                          </div>
                          <p className="shrink-0 text-right text-xs text-accent-subtle">{tr("nextDue")}<br /><span className="font-medium text-accent">{v.dueAt ? formatDate(v.dueAt) : "-"}</span></p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <div className="flex justify-end">
                  <Button onClick={() => { const p = recordsPatient; setRecordsPatient(null); void openPatientRecord(p); }}><FileText />{tr("viewDetails")}</Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Patient record: vaccination, full AI assessment, and the diagnosis form. */}
      <Dialog open={Boolean(openPatient)} onOpenChange={(open) => { if (!open) { setOpenPatient(null); setViewedAssessment(null); } }}>
        <DialogContent className="max-w-2xl">
          {openPatient && (
            <>
              <DialogHeader className={cn(isPhone && "sr-only")}>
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

              {isPhone && (() => {
                const op = openPatient;
                const SexIcon = op.sex === "female" ? Venus : op.sex === "male" ? Mars : null;
                const vb = vaccineBadge(op.vaccineStatus);
                return (
                  <div className="space-y-3">
                    {/* Pet card: photo | name + sex, then breed (in full), age · sex and owner as icon rows. */}
                    <section className="relative isolate flex items-center gap-3 overflow-hidden rounded-[20px] bg-gradient-to-r from-[#f3faf7] to-[#e1f3ea] p-3 pr-9 dark:from-surface dark:to-surface-secondary">
                      <PetAvatar name={op.petName} species={op.species} photoUrl={op.photoUrl} size="lg" className="h-[84px] w-[84px] shrink-0 rounded-[18px]" />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-[18px]/[1.2] font-bold text-[#13304a] dark:text-accent">
                          <span className="min-w-0 break-words">{op.petName}</span>
                          {SexIcon ? <SexIcon className={cn("h-4 w-4 shrink-0", op.sex === "female" ? "text-[#d6458f]" : "text-[#2f80c8]")} /> : null}
                        </p>
                        <p className="mt-1 flex items-start gap-1.5 text-[12.5px]/[1.35] text-[#3a5468] dark:text-accent-subtle">
                          {op.species.toLowerCase() === "cat" ? <Cat className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /> : <Dog className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />}
                          <span className="min-w-0 break-words">{op.breed || speciesWord(op.species)}</span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-[#3a5468] dark:text-accent-subtle">
                          <CalendarDays className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />
                          <span>{[`${op.ageYears} ${tr("ageShort")}`, op.sex ? tr(op.sex) : null, op.weightKg ? `${op.weightKg} kg` : null].filter(Boolean).join(" · ")}</span>
                        </p>
                        {ownerNameFor(op.id) ? <p className="mt-0.5 flex items-start gap-1.5 text-[12.5px]/[1.35] text-[#3a5468] dark:text-accent-subtle"><User className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="min-w-0 break-words">{ownerNameFor(op.id)}</span></p> : null}
                      </div>
                    </section>
                    <section className="flex items-center gap-3 rounded-2xl border border-[#e3efea] p-3 dark:border-border">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Syringe className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-accent-subtle">{tr("nextVaccine")}</p>
                        <p className="truncate text-[15px] font-bold text-[#13304a] dark:text-accent">{op.nextVaccine ? op.nextVaccine.name : tr("noVaccineRecords")}</p>
                        {op.nextVaccine ? <p className="flex items-center gap-1 text-xs text-accent-subtle"><Calendar className="h-3.5 w-3.5" />{formatDate(op.nextVaccine.dueAt)}</p> : null}
                      </div>
                      <Badge variant={vb.variant}>{vb.label}</Badge>
                    </section>
                  </div>
                );
              })()}

              <div className="mt-6 space-y-6 text-sm max-sm:mt-3 max-sm:flex max-sm:flex-col max-sm:gap-4 max-sm:space-y-0">
                {/* Vaccination */}
                <div className={cn("flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4", isPhone && "hidden")}>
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

                {/* Phones: the AI assessment first, shop suggestions last. */}
                <div className="max-sm:order-last"><VetRecommendations petId={openPatient.id} petName={openPatient.petName} species={openPatient.species} /></div>

                {/* AI assessment */}
                <section>
                  <h4 className="mb-3 flex items-center gap-2 font-semibold text-accent max-sm:mb-2 max-sm:text-[15px] max-sm:font-bold max-sm:text-[#13304a] max-sm:dark:text-accent"><Sparkles className="hidden h-5 w-5 text-[#156b55] max-sm:block dark:text-primary" />{tr("latestAssessment")}</h4>
                  {!openPatient.lastRisk?.predictionId ? (
                    <p className="rounded-xl border border-dashed border-border p-4 text-center text-accent-subtle">{tr("noAssessmentYet")}</p>
                  ) : assessmentLoading || !viewedAssessment ? (
                    <p className="text-accent-subtle">{tr("loadingData")}</p>
                  ) : (
                    <div className="space-y-5 rounded-xl border border-border p-4 max-sm:space-y-4 max-sm:rounded-2xl max-sm:p-3">
                      <div className="flex flex-wrap items-center gap-3 max-sm:gap-2 max-sm:rounded-xl max-sm:bg-[#f3f9f7] max-sm:px-2.5 max-sm:py-2 max-sm:dark:bg-surface-secondary">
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
                                <div className="mt-1 h-1.5 rounded-full bg-surface-tertiary max-sm:h-2"><div className="h-full rounded-full bg-primary max-sm:bg-[#156b55]" style={{ width: `${pct}%` }} /></div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {viewedAssessment.payload && (
                        <div>
                          <p className="mb-2 text-xs font-semibold text-accent-faint">{tr("ownerReported")}</p>
                          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-accent-muted max-sm:gap-x-3 max-sm:gap-y-2">
                            {[
                              [tr("appetite"), viewedAssessment.payload.appetite_level],
                              [tr("activity"), viewedAssessment.payload.activity_level],
                              [tr("vomiting"), viewedAssessment.payload.vomiting_frequency],
                              [tr("diarrhoea"), viewedAssessment.payload.diarrhea_level],
                              [tr("urination"), viewedAssessment.payload.urine_frequency],
                            ].map(([label, value]) => (
                              <div key={label} className="flex justify-between gap-2 max-sm:flex-col max-sm:justify-start max-sm:gap-0.5 max-sm:rounded-xl max-sm:bg-[#f6fbf9] max-sm:px-2.5 max-sm:py-2 max-sm:dark:bg-surface-secondary"><dt className="text-accent-subtle max-sm:text-xs">{label}</dt><dd className="flex items-center gap-1.5 font-medium text-accent"><span aria-hidden="true" className={cn("hidden h-2 w-2 shrink-0 rounded-full max-sm:block", ["normal", "none", ""].includes(String(value ?? "")) ? "bg-[#2bb673]" : "bg-[#f0a33a]")} />{vitalValueLabel(value, language)}</dd></div>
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
              {clearingInquiry.petName || "-"}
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

const APPT_PILL: Record<BackendAppointment["status"], string> = {
  pending: "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg",
  confirmed: "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg",
  completed: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  cancelled: "bg-danger-light text-danger-fg",
};

/** The ⋮ menu on an appointment row. */
function ApptMenu({ tr, phone, onRecord, onComplete, onCancel, onDelete }: {
  tr: (k: string) => string; phone?: string; onRecord?: () => void; onComplete?: () => void; onCancel?: () => void; onDelete?: () => void;
}) {
  if (!phone && !onRecord && !onComplete && !onCancel && !onDelete) return null;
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
          {onComplete && <DropdownMenu.Item onSelect={onComplete} className={cn(item, "text-accent")}><CircleCheck className="h-4 w-4 text-primary" />{tr("completeAction")}</DropdownMenu.Item>}
          {onCancel && <DropdownMenu.Item onSelect={onCancel} className={cn(item, "text-danger-fg data-[highlighted]:bg-danger-light")}><X className="h-4 w-4" />{tr("cancelAppointment")}</DropdownMenu.Item>}
          {onDelete && <DropdownMenu.Item onSelect={onDelete} className={cn(item, "text-danger-fg data-[highlighted]:bg-danger-light")}><Trash2 className="h-4 w-4" />{tr("delete")}</DropdownMenu.Item>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const FOLLOW_UP_KIND: Record<FollowUpRow["group"], { label: string; icon: LucideIcon; tone: string }> = {
  overdue: { label: "fuVaccineOverdue", icon: Syringe, tone: "bg-danger-light text-danger-fg" },
  "due-soon": { label: "fuVaccineDue", icon: Syringe, tone: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg" },
  risk: { label: "fuCheckup", icon: Stethoscope, tone: "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" },
  diagnosis: { label: "fuDiagnosis", icon: ClipboardCheck, tone: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary" },
};

function PillSearch({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative min-w-0 flex-1 lg:w-80 lg:flex-none", className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-[13px] text-accent shadow-xs placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
    </div>
  );
}

/** "Filter" pill opening a single-choice menu; a dot shows when it is narrowing the list. */
function FilterMenu<K extends string>({ label, value, options, onChange }: {
  label: string; value: K; options: Array<{ key: K; label: string }>; onChange: (key: K) => void;
}) {
  const active = value !== options[0].key;
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className={cn(
        "relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full border bg-surface px-4 text-[13px] font-semibold shadow-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary",
        active ? "border-primary text-primary" : "border-border text-[#13304a] hover:border-primary/40 dark:text-accent",
      )}>
        <Funnel className="h-4 w-4" />{label}
        {active && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-[200px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          <DropdownMenu.RadioGroup value={value} onValueChange={(v) => onChange(v as K)}>
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.key}
                value={option.key}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[13px] text-accent outline-none data-[highlighted]:bg-surface-secondary data-[state=checked]:font-semibold data-[state=checked]:text-primary"
              >
                {option.label}
                <DropdownMenu.ItemIndicator><Check className="h-4 w-4" /></DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

type KebabItem = { icon: LucideIcon; label: string; onSelect?: () => void; href?: string; danger?: boolean; disabled?: boolean };

/** A ⋮ menu built from a list; null entries are skipped, and no entries means no button. */
function KebabMenu({ label, items }: { label: string; items: Array<KebabItem | null> }) {
  const shown = items.filter((x): x is KebabItem => Boolean(x));
  if (!shown.length) return null;
  const base = "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] outline-none data-[highlighted]:bg-surface-secondary data-[disabled]:pointer-events-none data-[disabled]:opacity-50";
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={label} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border text-accent-subtle outline-none hover:bg-surface-secondary focus-visible:ring-2 focus-visible:ring-primary">
        <MoreVertical className="h-5 w-5" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[200px] rounded-xl border border-border bg-surface p-1.5 shadow-lg">
          {shown.map((item) => {
            const cls = cn(base, item.danger ? "text-danger-fg data-[highlighted]:bg-danger-light" : "text-accent");
            const icon = <item.icon className={cn("h-4 w-4", !item.danger && "text-primary")} />;
            return item.href
              ? <DropdownMenu.Item key={item.label} asChild className={cls}><a href={item.href}>{icon}{item.label}</a></DropdownMenu.Item>
              : <DropdownMenu.Item key={item.label} disabled={item.disabled} onSelect={item.onSelect} className={cls}>{icon}{item.label}</DropdownMenu.Item>;
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Clipboard with a paw and a shield tick — the follow-ups empty state. */
function FollowUpsIllustration() {
  return (
    <svg viewBox="0 0 240 170" aria-hidden="true" className="mx-auto h-36 w-auto sm:h-40">
      <ellipse cx="122" cy="94" rx="80" ry="66" className="fill-[#e3f3ee] dark:fill-[#17342f]" />
      <g className="fill-[#b9dfd3] dark:fill-[#2b5a51]">
        <circle cx="42" cy="104" r="6" /><circle cx="33" cy="94" r="3" /><circle cx="40" cy="89" r="3" /><circle cx="48" cy="91" r="3" />
        <circle cx="206" cy="80" r="5.5" /><circle cx="199" cy="71" r="2.8" /><circle cx="206" cy="67" r="2.8" /><circle cx="213" cy="70" r="2.8" />
        <circle cx="60" cy="60" r="4.5" /><circle cx="54" cy="53" r="2.3" /><circle cx="60" cy="50" r="2.3" /><circle cx="66" cy="53" r="2.3" />
      </g>
      <path d="M188 30c-3-6-12-4-11 3 1 5 11 11 11 11s10-6 11-11c1-7-8-9-11-3z" className="fill-none stroke-[#b9dfd3] dark:stroke-[#2b5a51]" strokeWidth="3" />
      <rect x="82" y="40" width="76" height="98" rx="11" className="fill-white dark:fill-[#10211e] stroke-[#156b55]" strokeWidth="5" />
      <rect x="102" y="29" width="36" height="20" rx="7" className="fill-[#156b55]" />
      <circle cx="120" cy="33" r="4" className="fill-white dark:fill-[#10211e]" />
      <g className="fill-[#156b55]">
        <ellipse cx="120" cy="77" rx="8.5" ry="7.5" /><circle cx="109" cy="66" r="3.6" /><circle cx="116" cy="61" r="3.6" /><circle cx="124" cy="61" r="3.6" /><circle cx="131" cy="66" r="3.6" />
      </g>
      <g className="fill-[#9fd4c5] dark:fill-[#2b5a51]">
        <rect x="97" y="96" width="46" height="5" rx="2.5" /><rect x="97" y="108" width="34" height="5" rx="2.5" /><rect x="97" y="120" width="40" height="5" rx="2.5" />
      </g>
      <path d="M160 100l24 8.5v17c0 16-10.5 26.5-24 33-13.5-6.5-24-17-24-33v-17z" className="fill-[#156b55]" />
      <path d="M149 129l8 8 14-15" className="fill-none stroke-white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
