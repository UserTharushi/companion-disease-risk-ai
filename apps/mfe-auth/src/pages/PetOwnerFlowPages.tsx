import { useCallback, useEffect, useState, type ReactNode } from "react";
import { OfflineBanner, useDocumentTitle } from "../components/AppStatus";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ClinicRatingLine, ClinicReviewsSection } from "../components/ClinicReviews";
import { AlertTriangle, ArrowLeft, ArrowRight, Plus, ThumbsDown, ThumbsUp, Calendar, Camera, Check, Loader2, Mail, MapPin, Pencil, Phone, Share2, Stethoscope, Trash2, Upload } from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Label } from "../components/ui/label";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { t, useLanguageStore } from "../lib/language";
import { getOwnerId, listOwnerPets, updateOwnerPet, type BackendPet } from "../lib/pet-api";
import { createAppointment, getClinic, listAppointments, listClinics } from "../lib/clinic-api";
import { PhotoViewer, PlaceCover } from "../components/boarding/BoardingUI";
import { submitPrediction, getPrediction, getPredictionHistory, submitPredictionFeedback, type PredictionHistoryItem, type PredictionResult } from "../lib/prediction-api";
import { PetRecommendations } from "../components/shop/Recommendations";
import { analyzeCase, getRecommendations, type AgentResponse } from "../lib/agent-api";
import { createVaccination, deleteVaccination, listVaccinations, updateVaccination, type VaccinationRecord } from "../lib/vaccination-api";
import {
  listAccessGrants,
  listVetDirectory,
  revokeAccessGrant,
  shareWithVet,
  type AccessGrant,
  type VetDirectoryEntry,
} from "../lib/access-api";
import { toast } from "../lib/use-toast";
import { Disclaimer } from "../components/Disclaimer";
import { PetAvatar } from "../components/PetAvatar";
import { factorLabel, symptomLabel } from "../lib/clinical-labels";
import { cn } from "../lib/utils";
import { VetAvatar, useVetPhotos } from "../components/VetAvatar";
import { OpeningHoursTable } from "../components/OpeningHours";
import { SelectField } from "../components/ui/select-field";
import { DateField } from "../components/ui/date-field";
import { BookingConfirmDialog } from "../components/BookingConfirmDialog";
import { SlotPicker } from "../components/SlotPicker";
import { addMonths, monthsUntilNext } from "../lib/vaccine-schedule";
import { RISK } from "../components/owner/PetsGrid";
import { relativeDay } from "../components/owner/OwnerOverview";
import { BannerDecor, FeatureBanner, Skeleton } from "../components/ui/page";
import { PushPrompt } from "../components/PushControls";
import { conditionInfo } from "../lib/condition-info";
import { HealthTrend } from "../components/owner/HealthTrend";
import { CalendarCheck, ChevronDown, Download, FileText, Info, Minus, Target } from "lucide-react";
import { CalendarClock, Droplet, Droplets, Footprints, GlassWater, HeartPulse, ListChecks, NotebookPen, Soup, Waves } from "lucide-react";
import { Activity, BellPlus, CalendarDays, MessageCircle, CalendarPlus, Cat, ChevronRight, ClipboardList, Clock, Dog, Heart, Home, Lightbulb, Mars, PawPrint, Scale, ShieldCheck, ShieldPlus, Syringe, Venus, Zap, type LucideIcon } from "lucide-react";
import type { OpeningHours } from "../lib/opening-hours";
import type { Appointment, VetClinic } from "@companion-ai/shared-types";
import { confirmAction, fill } from "../components/ConfirmHost";

type Pet = {
  id: string;
  name: string;
  species: string;
  breed: string;
  age: string;
  sex?: string;
  neutered?: boolean;
  notes?: string;
  weightKg: string;
  photoDataUrl?: string;
  vaccinationName?: string;
  vaccinationDate?: string;
  vaccinationFrequency?: string;
  nextVaccinationDate?: string;
};

type Surgeon = {
  id: string;
  /** Linked veterinarian account, used to show their profile photo. */
  userId?: string;
  name: string;
  specialization: string;
  qualifications: string[];
  slots: string[];
  slotRecords?: Array<{ id: string; label: string; datetime: string }>;
};

type Clinic = {
  id: string;
  name: string;
  address: string;
  phone: string;
  email?: string;
  specializations: string[];
  isOpen: boolean;
  latitude?: number;
  longitude?: number;
  openingHours?: OpeningHours | null;
  ratingAvg?: number;
  ratingCount?: number;
  surgeons: Surgeon[];
};

type BookingSummary = {
  petId: string;
  petName: string;
  clinicId: string;
  clinicName: string;
  surgeonName: string;
  slot: string;
};

const PETS_KEY = "companion_ai_pet_owner_pets";
const LAST_BOOKING_KEY = "companion_ai_last_booking";
const LAST_SYMPTOM_KEY = "companion_ai_last_symptom_submission";

const headerClass = "sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur";
const cardClass = "rounded-2xl border border-border bg-surface shadow-xs";
const cardClassP4 = `${cardClass} p-4`;
const cardClassP5 = `${cardClass} p-5`;
const cardClassP6 = `${cardClass} p-6`;
const selectClass = "h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-accent shadow-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";
const textAreaClass = "w-full rounded-xl border border-border-strong bg-surface px-4 py-3 text-sm text-accent shadow-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"

function formatSlotLabel(datetime: string) {
  const value = new Date(datetime);
  if (Number.isNaN(value.getTime())) {
    return datetime;
  }

  // Date included: with two weeks of slots, "Mon 8:00 AM" alone matched two days.
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

function mapClinicDirectory(clinics: Awaited<ReturnType<typeof listClinics>>): Clinic[] {
  return clinics.map((clinic) => ({
    id: clinic.id,
    name: clinic.name,
    address: clinic.address,
    phone: clinic.phone,
    email: clinic.email,
    openingHours: clinic.openingHours ?? null,
    ratingAvg: clinic.ratingAvg,
    ratingCount: clinic.ratingCount,
    specializations: clinic.specializations ?? [],
    isOpen: clinic.isOpen,
    latitude: clinic.latitude,
    longitude: clinic.longitude,
    surgeons: clinic.surgeons.map((surgeon) => ({
      id: surgeon.id,
      userId: surgeon.userId,
      name: surgeon.name,
      specialization: surgeon.specialization,
      qualifications: surgeon.qualifications ?? [],
      slots: surgeon.availableSlots.filter((slot) => !slot.isBooked).map((slot) => formatSlotLabel(slot.datetime)),
      slotRecords: surgeon.availableSlots.filter((slot) => !slot.isBooked).map((slot) => ({ id: slot.id, label: formatSlotLabel(slot.datetime), datetime: slot.datetime })),
    })),
  }));
}

function useClinicDirectory() {
  const [directory, setDirectory] = useState<Clinic[]>([]);

  useEffect(() => {
    let active = true;

    listClinics()
      .then((items) => {
        if (!active || items.length === 0) {
          return;
        }

        setDirectory(mapClinicDirectory(items));
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  return directory;
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function removeLegacySeedPets(pets: Pet[]): Pet[] {
  return pets.filter(
    (pet) =>
      !(
        (pet.id === "pet-1" && pet.name === "Buddy") ||
        (pet.id === "pet-2" && pet.name === "Luna")
      )
  );
}

function readPets(): Pet[] {
  return removeLegacySeedPets(safeRead<Pet[]>(PETS_KEY, []));
}

function toPetRecord(pet: BackendPet): Pet {
  const normalizedId = pet.id || pet._id;
  if (!normalizedId) {
    throw new Error("Pet id is missing from backend response");
  }

  return {
    id: normalizedId,
    name: pet.name,
    species: pet.species === "cat" ? "Cat" : "Dog",
    breed: pet.breed,
    age: String(pet.ageYears),
    sex: pet.sex,
    neutered: pet.neutered,
    notes: pet.notes,
    weightKg: String(pet.weightKg),
    photoDataUrl: pet.photoURL,
    vaccinationName: pet.vaccinationName,
    vaccinationDate: pet.vaccinationDate,
    vaccinationFrequency: pet.vaccinationFrequency,
    nextVaccinationDate: pet.nextVaccinationDate,
  };
}

function useFlowPets() {
  const [pets, setPets] = useState<Pet[]>(() => readPets());

  useEffect(() => {
    let active = true;
    const localPets = readPets();
    if (localPets.length > 0) {
      setPets(localPets);
    }

    listOwnerPets(getOwnerId())
      .then((items) => {
        if (!active || items.length === 0) return;
        const mapped = removeLegacySeedPets(items.map(toPetRecord));
        setPets(mapped);
        localStorage.setItem(PETS_KEY, JSON.stringify(mapped));
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  return pets;
}

function pickText(language: string, en: string, si: string, ta: string) {
  return language === "si" ? si : language === "ta" ? ta : en;
}

function EmptyPetState({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);

  return (
    <PageShell title={title}>
      <section className={`${cardClassP6} text-center`}>
        <h2 className="text-2xl font-semibold text-accent">{tr("noPetsYet")}</h2>
        <p className="mt-2 text-sm text-accent-subtle">{message}</p>
        <Button size="xl" className="mt-5" onClick={() => navigate("/pets/create")}>
          {tr("addPet")}
        </Button>
      </section>
    </PageShell>
  );
}

function PageShell({ title, rightAction, children }: { title: string; rightAction?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  useDocumentTitle(title);
  // Same desktop type scale as the dashboards (html.app-shell in index.css).
  useEffect(() => {
    document.documentElement.classList.add("app-shell");
    return () => document.documentElement.classList.remove("app-shell");
  }, []);

  // Stand-alone flow pages (symptom report, result, booking): a focused frame
  // with just a way back, the page title and the language — the switchers used
  // to crowd the header and overflow it at phone width.
  return (
    <div className="min-h-screen w-full bg-surface-secondary">
      <header className={headerClass}>
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label={t(language, "goBack")}
            className="-ml-2 rounded-lg p-2 text-accent-subtle transition-colors hover:bg-surface-tertiary hover:text-accent"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-accent sm:text-lg">{title}</h1>
          <div className="flex shrink-0 items-center gap-2">
            {rightAction}
            <span className="hidden sm:inline-flex"><LanguageSwitcher compact /></span>
          </div>
        </div>
      </header>
      <OfflineBanner />
      <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}

type PetProfilePageProps = {
  embedded?: boolean;
  petIdOverride?: string;
  onBack?: () => void;
};

/**
 * The vaccination the owner typed on the "add pet" form lives on the pet
 * document, not in vaccination-service. The history list shows it as a single
 * placeholder row under this id so the pet does not look unvaccinated.
 *
 * It is not a real record, so edit and delete cannot go to /api/vaccinations
 * with it: editing promotes it into a real record, deleting clears the fields
 * on the pet. Both are handled explicitly below.
 */
const LEGACY_VACCINE_ID = "v1";

export function PetProfilePage({ embedded = false, petIdOverride, onBack }: PetProfilePageProps = {}) {
  const { petId } = useParams();
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const pets = useFlowPets();
  const resolvedPetId = petIdOverride ?? petId;
  const pet = pets.find((p) => p.id === resolvedPetId) ?? pets[0];

  const [vaccineRecords, setVaccineRecords] = useState<VaccinationRecord[]>([]);
  const [showAddVaccine, setShowAddVaccine] = useState(false);
  const [newVaccine, setNewVaccine] = useState({ vaccineName: "", administeredAt: "", nextDueAt: "" });
  // Next due date suggested from the vaccine and the date given; it keeps
  // following those two until the owner types their own date.
  type VaccineDraft = { vaccineName: string; administeredAt: string; nextDueAt: string };
  const suggestedDue = (v: VaccineDraft) => (v.administeredAt ? addMonths(v.administeredAt, monthsUntilNext(v.vaccineName)) : "");
  const withAutoDue = (prev: VaccineDraft, patch: Partial<VaccineDraft>): VaccineDraft => {
    const next = { ...prev, ...patch };
    return !prev.nextDueAt || prev.nextDueAt === suggestedDue(prev) ? { ...next, nextDueAt: suggestedDue(next) } : next;
  };
  const dueHint = (v: VaccineDraft) => (v.nextDueAt && v.nextDueAt === suggestedDue(v)
    ? <p className="mt-1 text-xs text-accent-subtle">{tr("autoDueHint").replace("{n}", String(monthsUntilNext(v.vaccineName)))}</p>
    : null);
  const [savingVaccine, setSavingVaccine] = useState(false);
  const [editingVaccineId, setEditingVaccineId] = useState<string | null>(null);
  const [editVaccineDraft, setEditVaccineDraft] = useState({ vaccineName: "", administeredAt: "", nextDueAt: "" });
  // The cached pet list this page reads from is not re-fetched after clearing
  // the legacy fields, so drop the placeholder locally too.
  const [legacyVaccineCleared, setLegacyVaccineCleared] = useState(false);

  const pickLang = (en: string, si: string, ta: string) =>
    (language === "si" ? si : language === "ta" ? ta : en);

  // Who can see this pet's health records, and why.
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [vetDirectory, setVetDirectory] = useState<VetDirectoryEntry[]>([]);
  const [shareVetId, setShareVetId] = useState("");
  const [sharingBusy, setSharingBusy] = useState(false);

  const currentPetId = pet?.id ?? "";
  useEffect(() => {
    if (!currentPetId) return;
    let active = true;
    listVaccinations(currentPetId)
      .then((records) => { if (active) setVaccineRecords(records); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [currentPetId]);

  const refreshGrants = useCallback(async () => {
    if (!currentPetId) return;
    const [rows, directory] = await Promise.all([
      listAccessGrants(currentPetId).catch(() => [] as AccessGrant[]),
      listVetDirectory().catch(() => [] as VetDirectoryEntry[]),
    ]);
    setGrants(rows.filter((grant) => grant.active));
    setVetDirectory(directory);
  }, [currentPetId]);

  useEffect(() => { void refreshGrants(); }, [refreshGrants]);

  // This pet's AI health checks (the "Health history" list and the stats).
  const [history, setHistory] = useState<PredictionHistoryItem[] | null>(null);
  const [profileSearch] = useSearchParams();
  const [profileTab, setProfileTab] = useState<ProfileTab>(() => {
    const asked = profileSearch.get("section") as ProfileTab | null;
    return asked && ["overview", "records", "vaccinations", "appointments", "sharing"].includes(asked) ? asked : "overview";
  });
  // The pet's appointments, with clinics to name them and find slot times.
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [apptClinics, setApptClinics] = useState<VetClinic[]>([]);
  useEffect(() => {
    let active = true;
    Promise.all([listAppointments(getOwnerId()).catch(() => [] as Appointment[]), listClinics().catch(() => [] as VetClinic[])])
      .then(([rows, clinics]) => { if (active) { setAppointments(rows); setApptClinics(clinics); } });
    return () => { active = false; };
  }, []);
  // Quick note, saved on the pet record.
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [savedNote, setSavedNote] = useState<{ petId: string; text: string } | null>(null);
  useEffect(() => {
    if (!currentPetId) return;
    let active = true;
    setHistory(null);
    getPredictionHistory(currentPetId, 50)
      .then((rows) => { if (active) setHistory([...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))); })
      .catch(() => { if (active) setHistory([]); });
    return () => { active = false; };
  }, [currentPetId]);

  const vetPhotos = useVetPhotos(grants.map((grant) => grant.vetUserId));
  const vetName = (vetUserId: string) =>
    vetDirectory.find((vet) => vet.id === vetUserId)?.name || vetUserId;

  async function handleShare() {
    if (!shareVetId || !currentPetId) return;
    setSharingBusy(true);
    try {
      await shareWithVet(currentPetId, shareVetId);
      setShareVetId("");
      await refreshGrants();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setSharingBusy(false);
    }
  }

  async function handleRevoke(grantId: string, vet: string) {
    if (!(await confirmAction({ tone: "danger", title: fill(tr("cfRevokeTitle"), { name: vet }), description: tr("cfRevokeDesc"), confirmLabel: tr("cfRevokeLabel") }))) return;
    try {
      await revokeAccessGrant(grantId);
      await refreshGrants();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    }
  }

  if (!pet) {
    return (
      <EmptyPetState
        title={tr("petProfileTitle")}
        message={language === "si" ? "සුරතල් පැතිකඩක් බැලීමට පෙර සුරතලෙකු එක් කරන්න." : language === "ta" ? "செல்லப்பிராணி சுயவிவரத்தைப் பார்க்க முன்னர் ஒரு செல்லப்பிராணியைச் சேர்க்கவும்." : "Add a pet before viewing profile details."}
      />
    );
  }

  const petNotes = savedNote?.petId === pet.id ? savedNote.text : pet.notes;

  async function saveNote() {
    setSavingNote(true);
    try {
      const text = noteDraft.trim();
      await updateOwnerPet(pet.id, { notes: text });
      setSavedNote({ petId: pet.id, text });
      setEditingNote(false);
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setSavingNote(false);
    }
  }

  async function saveVaccineRecord() {
    if (!newVaccine.vaccineName || !newVaccine.administeredAt || !newVaccine.nextDueAt) {
      toast({ title: language === "si" ? "සියලු ක්ෂේත්‍ර පුරවන්න" : language === "ta" ? "அனைத்து புலங்களையும் நிரப்பவும்" : "Fill all fields", variant: "error" });
      return;
    }
    setSavingVaccine(true);
    try {
      const created = await createVaccination({
        petId: pet.id,
        vaccineName: newVaccine.vaccineName,
        administeredAt: new Date(newVaccine.administeredAt).toISOString(),
        nextDueAt: new Date(newVaccine.nextDueAt).toISOString(),
      });
      setVaccineRecords((prev) => [created, ...prev]);
      setNewVaccine({ vaccineName: "", administeredAt: "", nextDueAt: "" });
      setShowAddVaccine(false);
      toast({ title: language === "si" ? "එන්නත් වාර්තාව සුරකින ලදී" : language === "ta" ? "தடுப்பூசி பதிவு சேமிக்கப்பட்டது" : "Vaccination record saved", variant: "success" });
    } catch {
      toast({ title: language === "si" ? "සුරැකීම අසාර්ථකයි" : language === "ta" ? "சேமிக்க முடியவில்லை" : "Could not save record", variant: "error" });
    } finally {
      setSavingVaccine(false);
    }
  }

  function startVaccineEdit(recordId: string) {
    // The placeholder row has no server record behind it — seed the draft from
    // the pet document instead, and let save create the real record.
    if (recordId === LEGACY_VACCINE_ID) {
      setEditVaccineDraft({
        vaccineName: pet.vaccinationName ?? "",
        administeredAt: (pet.vaccinationDate ?? "").slice(0, 10),
        nextDueAt: (pet.nextVaccinationDate ?? "").slice(0, 10),
      });
      setEditingVaccineId(recordId);
      return;
    }
    const record = vaccineRecords.find((r) => r.id === recordId);
    if (!record) return;
    setEditVaccineDraft({
      vaccineName: record.vaccineName,
      // The date fields need YYYY-MM-DD, not the stored ISO timestamp.
      administeredAt: record.administeredAt.slice(0, 10),
      nextDueAt: record.nextDueAt.slice(0, 10),
    });
    setEditingVaccineId(recordId);
  }

  async function saveVaccineEdit(recordId: string) {
    if (!editVaccineDraft.vaccineName.trim() || !editVaccineDraft.administeredAt || !editVaccineDraft.nextDueAt) {
      toast({ title: pickLang("Please complete all fields", "සියලු ක්ෂේත්‍ර සම්පූර්ණ කරන්න", "அனைத்து புலங்களையும் நிரப்பவும்"), variant: "error" });
      return;
    }
    setSavingVaccine(true);
    try {
      const fields = {
        vaccineName: editVaccineDraft.vaccineName.trim(),
        administeredAt: new Date(editVaccineDraft.administeredAt).toISOString(),
        nextDueAt: new Date(editVaccineDraft.nextDueAt).toISOString(),
      };
      // Editing the placeholder promotes it into a real record. Once one
      // exists the placeholder is no longer rendered, so it is not duplicated.
      if (recordId === LEGACY_VACCINE_ID) {
        const created = await createVaccination({ petId: pet.id, ...fields });
        setVaccineRecords((prev) => [created, ...prev]);
        setEditingVaccineId(null);
        return;
      }
      const updated = await updateVaccination(recordId, fields);
      setVaccineRecords((prev) => prev.map((r) => (r.id === recordId ? updated : r)));
      setEditingVaccineId(null);
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setSavingVaccine(false);
    }
  }

  async function removeVaccineRecord(recordId: string, name: string) {
    if (!(await confirmAction({ tone: "danger", title: fill(tr("cfDeleteVaccineTitle"), { name }), description: tr("cfDeleteVaccineDesc"), confirmLabel: tr("delete") }))) return;
    try {
      // Nothing exists in vaccination-service for the placeholder — clearing the
      // fields on the pet is what actually removes it.
      if (recordId === LEGACY_VACCINE_ID) {
        await updateOwnerPet(pet.id, {
          vaccinationName: "",
          vaccinationDate: "",
          vaccinationFrequency: "",
          nextVaccinationDate: "",
        });
        setLegacyVaccineCleared(true);
        return;
      }
      await deleteVaccination(recordId);
      setVaccineRecords((prev) => prev.filter((r) => r.id !== recordId));
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    }
  }

  const vaccineHistory = vaccineRecords.length
    ? vaccineRecords.map((record) => ({
        id: record.id,
        name: record.vaccineName,
        date: new Date(record.administeredAt).toLocaleDateString(),
        freq: `${language === "si" ? "ඊළඟ" : language === "ta" ? "அடுத்தது" : "Next"}: ${new Date(record.nextDueAt).toLocaleDateString()}`,
        status: new Date(record.nextDueAt).getTime() < Date.now() + 14 * 24 * 60 * 60 * 1000 ? ("due" as const) : ("active" as const),
      }))
    : pet.vaccinationName && !legacyVaccineCleared
      ? [{ id: LEGACY_VACCINE_ID, name: pet.vaccinationName, date: pet.vaccinationDate || "Not provided", freq: pet.vaccinationFrequency || "Annual", status: pet.nextVaccinationDate ? "due" as const : "active" as const }]
      : [];


  const checks = (history ?? []).map((item) => ({
    id: item.id,
    title: item.predicted_diseases?.[0]?.disease_localized || item.predicted_diseases?.[0]?.disease || tr("healthAssessment"),
    risk: (item.risk_level === "medium" ? "moderate" : item.risk_level) as "low" | "moderate" | "high",
    createdAt: item.created_at,
    confidence: item.confidence_score ?? 0,
    diseases: (item.predicted_diseases ?? []).slice(0, 3).map((d) => ({ name: d.disease_localized || d.disease, p: d.probability ?? 0 })),
  }));
  const latest = checks[0];
  const latestRisk = latest ? RISK[latest.risk] : null;
  const isCat = String(pet.species).toLowerCase() === "cat";
  const SpeciesIcon = isCat ? Cat : Dog;
  const isFemale = pet.sex === "female";
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  // Stored timestamps may lack a zone; they are UTC.
  const asUtc = (iso: string) => (/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  const fmtDate = (iso: string) => new Date(asUtc(iso)).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const fmtTime = (iso: string) => new Date(asUtc(iso)).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, " ");
  const named = (key: string) => tr(key).replace("{pet}", pet.name);
  const startCheck = () => navigate(`/pets/symptoms/${pet.id}`);
  const openReport = (checkId: string) => navigate(`/pets/prediction/${pet.id}?prediction=${encodeURIComponent(checkId)}`);
  const goTab = (tab: ProfileTab) => { setProfileTab(tab); document.getElementById("pet-profile-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  // Vaccinations still to come (or overdue), soonest first.
  const upcomingVaccines = vaccineRecords
    .filter((r) => r.nextDueAt)
    .map((r) => ({ id: r.id, name: r.vaccineName, due: r.nextDueAt, overdue: new Date(r.nextDueAt).getTime() < Date.now() }))
    .sort((a, b) => a.due.localeCompare(b.due));
  if (!vaccineRecords.length && pet.nextVaccinationDate && !legacyVaccineCleared) {
    upcomingVaccines.push({ id: LEGACY_VACCINE_ID, name: pet.vaccinationName || tr("vaccinationsTitle"), due: pet.nextVaccinationDate, overdue: new Date(pet.nextVaccinationDate).getTime() < Date.now() });
  }

  // This pet's appointments, with the slot time where the clinic still lists it.
  const petAppointments = (appointments ?? [])
    .filter((a) => a.petId === pet.id)
    .map((a) => {
      const clinic = apptClinics.find((c) => c.id === a.clinicId);
      const surgeon = clinic?.surgeons.find((s) => s.id === a.surgeonId);
      const slot = surgeon?.availableSlots.find((s) => s.id === a.slotId);
      return { ...a, clinicName: clinic?.name ?? "-", surgeonName: surgeon?.name ?? "", at: slot?.datetime };
    })
    .sort((a, b) => (b.at ?? b.createdAt).localeCompare(a.at ?? a.createdAt));
  const nextAppointment = petAppointments
    .filter((a) => a.status !== "cancelled" && a.at && new Date(a.at).getTime() > Date.now())
    .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""))[0];

  const tabs: Array<{ key: ProfileTab; icon: LucideIcon; label: string }> = [
    { key: "overview", icon: Home, label: tr("tabOverview") },
    { key: "records", icon: ClipboardList, label: tr("tabHealthRecords") },
    { key: "vaccinations", icon: Syringe, label: tr("vaccinationsTitle") },
    { key: "appointments", icon: Calendar, label: tr("appointments") },
    { key: "sharing", icon: ShieldCheck, label: tr("tabSharing") },
  ];

  const card = "rounded-[20px] border border-[#e3efea] bg-surface p-5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border";
  const heading = "flex items-center gap-2.5 text-lg font-bold text-[#0e3b43] dark:text-accent";
  const sub = "mt-0.5 text-[13px] text-accent-subtle";

  const vaccineList = (
    <div className="space-y-2.5">
      {vaccineHistory.length === 0 && !showAddVaccine && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#cfe6fb] text-[#1d4f7a] dark:bg-info/15 dark:text-info-fg"><Syringe className="h-5 w-5" /></span>
          <p className="min-w-0 flex-1 text-sm text-accent-subtle">{pickLang("No vaccination records yet. Add the first record to enable smart reminders.", "එන්නත් වාර්තා නොමැත. පළමු වාර්තාව එක් කරන්න.", "தடுப்பூசி பதிவுகள் இல்லை. முதல் பதிவைச் சேர்க்கவும்.")}</p>
        </div>
      )}
      {vaccineHistory.map((v) => (
        <article key={v.id} className="rounded-xl border border-border bg-surface p-3">
          {editingVaccineId === v.id ? (
            // Records were previously add-only: a mistyped date could not be
            // corrected, and a wrong next-due date drives the reminder logic.
            <div className="space-y-3">
              <div>
                <Label className="text-sm">{pickLang("Vaccine name", "එන්නතේ නම", "தடுப்பூசி பெயர்")}</Label>
                <input className={`mt-1 ${selectClass}`} value={editVaccineDraft.vaccineName} onChange={(e) => setEditVaccineDraft((d) => withAutoDue(d, { vaccineName: e.target.value }))} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-sm">{pickLang("Date administered", "ලබා දුන් දිනය", "வழங்கிய தேதி")}</Label>
                  <DateField className="mt-1" max={new Date().toISOString().slice(0, 10)} value={editVaccineDraft.administeredAt} onChange={(val) => setEditVaccineDraft((d) => withAutoDue(d, { administeredAt: val }))} />
                </div>
                <div>
                  <Label className="text-sm">{pickLang("Next due date", "ඊළඟ නියමිත දිනය", "அடுத்த தேதி")}</Label>
                  <DateField className="mt-1" min={editVaccineDraft.administeredAt || undefined} value={editVaccineDraft.nextDueAt} onChange={(val) => setEditVaccineDraft((d) => ({ ...d, nextDueAt: val }))} />
                  {dueHint(editVaccineDraft)}
                </div>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => saveVaccineEdit(v.id)} disabled={savingVaccine}>{pickLang("Save", "සුරකින්න", "சேமி")}</Button>
                <Button className="flex-1" variant="secondary" onClick={() => setEditingVaccineId(null)}>{pickLang("Cancel", "අවලංගු කරන්න", "ரத்து")}</Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#cfe6fb] text-[#1d4f7a] dark:bg-info/15 dark:text-info-fg"><Syringe className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{v.name}</p>
                <p className="truncate text-xs text-accent-subtle">{v.date} • {v.freq}</p>
              </div>
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", v.status === "active" ? "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg" : "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg")}>
                {v.status === "active" ? pickLang("Active", "සක්‍රියයි", "செயலில்") : pickLang("Due soon", "ඉක්මනින්", "விரைவில்")}
              </span>
              <button onClick={() => startVaccineEdit(v.id)} className="rounded-full p-2 text-accent-subtle transition hover:bg-surface-secondary hover:text-primary" aria-label={pickLang("Edit", "සංස්කරණය", "திருத்து")}><Pencil className="h-4 w-4" /></button>
              <button onClick={() => removeVaccineRecord(v.id, v.name)} className="rounded-full p-2 text-danger-fg transition hover:bg-danger-light" aria-label={pickLang("Delete", "මකන්න", "நீக்கு")}><Trash2 className="h-4 w-4" /></button>
            </div>
          )}
        </article>
      ))}
    </div>
  );

  const addVaccineForm = showAddVaccine && (
    <div className="mb-4 rounded-2xl border border-primary/30 bg-primary/[0.05] p-4">
      <Label className="text-sm">{pickLang("Vaccine name", "එන්නතේ නම", "தடுப்பூசி பெயர்")}</Label>
      <input className={`mt-1 ${selectClass}`} value={newVaccine.vaccineName} onChange={(e) => setNewVaccine((v) => withAutoDue(v, { vaccineName: e.target.value }))} placeholder={tr("egRabiesVaccine")} list="vaccine-name-options" />
      <datalist id="vaccine-name-options">
        {["Rabies Vaccine", "DHPP Vaccine", "Leptospirosis Vaccine", "Bordetella Vaccine", "FVRCP Vaccine", "FeLV Vaccine", "Deworming Treatment", "Flea & Tick Prevention"].map((name) => <option key={name} value={name} />)}
      </datalist>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-sm">{pickLang("Date administered", "ලබා දුන් දිනය", "வழங்கிய தேதி")}</Label>
          <DateField className="mt-1" max={new Date().toISOString().slice(0, 10)} value={newVaccine.administeredAt} onChange={(val) => setNewVaccine((v) => withAutoDue(v, { administeredAt: val }))} />
        </div>
        <div>
          <Label className="text-sm">{pickLang("Next due date", "ඊළඟ නියමිත දිනය", "அடுத்த தேதி")}</Label>
          <DateField className="mt-1" min={newVaccine.administeredAt || undefined} value={newVaccine.nextDueAt} onChange={(val) => setNewVaccine((v) => ({ ...v, nextDueAt: val }))} />
          {dueHint(newVaccine)}
        </div>
      </div>
      <Button className="mt-3 w-full" onClick={saveVaccineRecord} disabled={savingVaccine}>
        {savingVaccine ? pickLang("Saving...", "සුරකිමින්...", "சேமிக்கிறது...") : pickLang("Save record", "වාර්තාව සුරකින්න", "பதிவைச் சேமி")}
      </Button>
    </div>
  );

  // ── Overview figures (only what the app really knows) ──
  const overdueVaccines = upcomingVaccines.filter((v) => v.overdue);
  const nextVaccine = upcomingVaccines.find((v) => !v.overdue);
  const vaccineState = overdueVaccines.length ? "overdue" : upcomingVaccines.length || vaccineRecords.length ? "ok" : "none";
  // Recent records: health checks and vaccinations together, newest first.
  const recentRecords = [
    ...checks.map((c) => ({ id: `c-${c.id}`, kind: "check" as const, title: c.title, at: c.createdAt, risk: c.risk, open: () => openReport(c.id) })),
    ...vaccineRecords.map((r) => ({ id: `v-${r.id}`, kind: "vaccine" as const, title: r.vaccineName, at: r.administeredAt, risk: null, open: () => goTab("vaccinations") })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
  const ageText = pet.age ? `${pet.age} ${tr("yearsWord")}` : "";

  const content = (
    <div className="space-y-5">
      {/* ═══ Hero (full width) ═══ */}
      <section className="relative isolate overflow-hidden rounded-[20px] border border-[#e3efea] bg-gradient-to-r from-surface via-surface to-[#e9f6f0] p-4 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border dark:to-surface-secondary sm:p-5">
        <BannerDecor shapesOnly />
        <PawPrint aria-hidden="true" className="absolute right-[30%] top-8 -z-10 hidden h-8 w-8 rotate-12 fill-current text-primary/[0.10] md:block" />
        <PawPrint aria-hidden="true" className="absolute bottom-10 right-[22%] -z-10 hidden h-7 w-7 -rotate-12 fill-current text-primary/[0.10] md:block" />
        <Heart aria-hidden="true" className="absolute right-[10%] top-[45%] -z-10 hidden h-7 w-7 text-primary/[0.14] md:block" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="h-32 w-full shrink-0 overflow-hidden rounded-2xl shadow-sm sm:h-[140px] sm:w-[180px]">
            {pet.photoDataUrl ? (
              <img src={pet.photoDataUrl} alt={pet.name} className="h-full w-full object-cover" />
            ) : (
              <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}>
                <SpeciesIcon className="h-16 w-16" strokeWidth={1.5} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h2 className="flex items-center gap-2 text-[26px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[30px]/[1.2]">
                <span className="truncate">{pet.name}</span>
                <button type="button" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} aria-label={tr("editProfile")} className="rounded-full p-2 text-[#0e3b43] transition-colors hover:bg-surface-secondary hover:text-primary dark:text-accent"><Pencil className="h-4 w-4" /></button>
              </h2>
              <Button variant="secondary" size="sm" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} className="hidden h-10 shrink-0 rounded-full px-4 sm:inline-flex"><Pencil />{tr("editProfile")}</Button>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[15px] text-[#0e3b43] dark:text-accent">
              <span className="inline-flex items-center gap-1.5"><SpeciesIcon className="h-[18px] w-[18px]" strokeWidth={1.7} />{tr(isCat ? "cat" : "dog")}</span>
              {pet.sex ? <span className="inline-flex items-center gap-1.5">{isFemale ? <Venus className="h-[18px] w-[18px]" strokeWidth={1.7} /> : <Mars className="h-[18px] w-[18px]" strokeWidth={1.7} />}{isFemale ? tr("female") : tr("male")}</span> : null}
              {ageText ? <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.7} />{ageText}</span> : null}
              {pet.weightKg ? <span className="inline-flex items-center gap-1.5"><Scale className="h-[18px] w-[18px]" strokeWidth={1.7} />{pet.weightKg} kg</span> : null}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {latestRisk ? (
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium", latestRisk.cls)}><latestRisk.icon className="h-4 w-4" />{tr(latestRisk.key)}</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-tertiary px-3.5 py-1.5 text-[13px] font-medium text-accent-muted"><Clock className="h-4 w-4" />{tr("notCheckedYet")}</span>
              )}
              {pet.breed ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4f1] px-3.5 py-1.5 text-[13px] font-medium text-[#0e3b43] dark:bg-surface-secondary dark:text-accent-muted"><PawPrint className="h-4 w-4" />{pet.breed}</span> : null}
              {pet.neutered ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4f1] px-3.5 py-1.5 text-[13px] font-medium text-[#0e3b43] dark:bg-surface-secondary dark:text-accent-muted"><ShieldCheck className="h-4 w-4" />{isFemale ? tr("spayed") : tr("neuteredLabel")}</span> : null}
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* ═══ Main column ═══ */}
        <div className="min-w-0 space-y-5">
          {/* Tabs */}
          <div id="pet-profile-tabs" role="tablist" aria-label={pet.name} className="flex gap-1 overflow-x-auto rounded-2xl border border-[#e3efea] bg-surface px-2 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border">
            {tabs.map((tab) => {
              const active = profileTab === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setProfileTab(tab.key)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 border-b-[3px] px-3.5 py-4 text-[15px] transition-colors sm:px-5",
                    active ? "border-[#1b6f5e] font-semibold text-[#1b6f5e] dark:border-primary dark:text-primary" : "border-transparent text-[#0e3b43] hover:text-primary dark:text-accent-muted",
                  )}
                >
                  <tab.icon className="h-[18px] w-[18px]" />{tab.label}
                </button>
              );
            })}
          </div>

          {/* ── Overview ── */}
          {profileTab === "overview" && (
            <div className="space-y-5">
              <section className={card}>
                <div className="flex items-start gap-3">
                  <Heart className="mt-0.5 h-6 w-6 text-[#1b6f5e] dark:text-primary" strokeWidth={1.8} />
                  <div>
                    <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{tr("psHealthStatus")}</h3>
                    <p className={sub}>{tr("psAtGlance")}</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <StatusTile
                    tone="mint"
                    icon={latest ? Check : Clock}
                    label={tr("psHealthCheck")}
                    value={latest ? tr("nCompleted").replace("{n}", String(checks.length)) : tr("notCheckedYet")}
                    note={latest ? tr("psLastCheck").replace("{date}", fmtDate(latest.createdAt)) : tr("psNoCheckYetNote")}
                  />
                  <StatusTile
                    tone={latest?.risk === "high" ? "red" : "amber"}
                    icon={AlertTriangle}
                    label={tr("riskLevel")}
                    value={latestRisk ? tr(`riskWord_${latest!.risk}`) : tr("notCheckedYet")}
                    note={tr("psBasedOnAi")}
                  />
                  <StatusTile
                    tone="blue"
                    icon={Syringe}
                    label={tr("vaccinationsTitle")}
                    value={tr(vaccineState === "overdue" ? "psVaccOverdue" : vaccineState === "ok" ? "psVaccUpToDate" : "psVaccNone")}
                    note={nextVaccine ? tr("psNextDue").replace("{date}", fmtDate(nextVaccine.due)) : overdueVaccines[0] ? overdueVaccines[0].name : tr("psAddFirstVaccine")}
                  />
                  <StatusTile
                    tone="violet"
                    icon={CalendarDays}
                    label={tr("nextAppointment")}
                    value={nextAppointment?.at ? fmtDate(nextAppointment.at) : tr("psNoneBooked")}
                    note={nextAppointment?.clinicName ?? tr("bookVetDesc")}
                  />
                </div>
              </section>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                {/* Latest health check */}
                <section className={card}>
                  <div className="flex items-start gap-3">
                    <Stethoscope className="mt-0.5 h-6 w-6 text-[#1b6f5e] dark:text-primary" strokeWidth={1.8} />
                    <div>
                      <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{tr("latestHealthCheck")}</h3>
                      <p className={sub}>{latest ? `${tr("psLastCheck").replace("{date}", fmtDate(latest.createdAt))} • ${relativeDay(latest.createdAt, locale)}` : named("noChecksForPet")}</p>
                    </div>
                  </div>
                  {history === null ? (
                    <Skeleton className="mt-4 h-40 rounded-xl" />
                  ) : !latest ? (
                    <Button className="mt-4 rounded-full" onClick={startCheck}><Activity />{tr("startHealthCheck")}</Button>
                  ) : (
                    <>
                      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
                        <div className={cn("flex items-center gap-3 rounded-xl p-4", latest.risk === "high" ? "bg-danger-light" : latest.risk === "moderate" ? "bg-[#fff6e8] dark:bg-warning/10" : "bg-[#eef8f4] dark:bg-success/10")}>
                          {latestRisk ? <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", latestRisk.cls)}><latestRisk.icon className="h-6 w-6" /></span> : null}
                          <div className="min-w-0">
                            <p className="text-xs text-accent-subtle">{tr("possibleCondition")}</p>
                            <p className="truncate text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{latest.title}</p>
                            <p className="text-xs text-accent-subtle">{latestRisk ? tr(latestRisk.key) : ""}</p>
                          </div>
                        </div>
                        <div className="rounded-xl border border-[#e3efea] p-3.5 dark:border-border">
                          <p className="text-[13px] font-semibold text-[#0e3b43] dark:text-accent">{tr("top3Conditions")}</p>
                          <ul className="mt-2 space-y-1.5">
                            {latest.diseases.map((d) => (
                              <li key={d.name} className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-2 text-[13px]">
                                <span className="truncate text-accent">{d.name}</span>
                                <span className="text-right font-semibold tabular-nums text-[#1b6f5e] dark:text-primary">{Math.round(d.p * 100)}%</span>
                              </li>
                            ))}
                          </ul>
                          <p className="mt-2 text-xs text-accent-subtle">{tr("confidenceScore")}: <span className="font-semibold text-accent">{Math.round(latest.confidence * 100)}%</span></p>
                        </div>
                      </div>
                      <Button variant="secondary" className="mt-4 h-11 w-full rounded-full" onClick={() => openReport(latest.id)}><ClipboardList />{tr("psViewDetailedReport")}<ChevronRight /></Button>
                    </>
                  )}
                </section>

                {/* Recent health records */}
                <section className={card}>
                  <div className="flex items-start gap-3">
                    <ClipboardList className="mt-0.5 h-6 w-6 text-[#1b6f5e] dark:text-primary" strokeWidth={1.8} />
                    <div>
                      <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{tr("psRecentRecords")}</h3>
                      <p className={sub}>{tr("psLatestUpdates")}</p>
                    </div>
                  </div>
                  {history === null ? (
                    <div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
                  ) : recentRecords.length === 0 ? (
                    <p className="mt-4 rounded-xl bg-surface-secondary px-4 py-3 text-sm text-accent-subtle">{tr("psNoRecordsYet")}</p>
                  ) : (
                    <ul className="mt-4 space-y-2">
                      {recentRecords.map((r) => {
                        const look = r.risk ? RISK[r.risk] : null;
                        return (
                          <li key={r.id}>
                            <button type="button" onClick={r.open} className="flex w-full items-center gap-3 rounded-xl border border-[#e3efea] px-3 py-2.5 text-left transition-colors hover:border-primary/40 dark:border-border">
                              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", r.kind === "vaccine" ? "bg-[#e3eefc] text-[#2f62b8] dark:bg-info/15 dark:text-info-fg" : "bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary")}>
                                {r.kind === "vaccine" ? <Syringe className="h-4 w-4" /> : <Stethoscope className="h-4 w-4" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[14px] font-medium text-[#0e3b43] dark:text-accent">{r.kind === "vaccine" ? `${tr("psVaccination")} (${r.title})` : r.title}</span>
                                <span className="block text-xs text-accent-subtle">{fmtDate(r.at)}</span>
                              </span>
                              {look ? (
                                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", look.cls)}>{tr(look.key)}</span>
                              ) : (
                                <span className="shrink-0 rounded-full bg-[#e3eefc] px-2.5 py-1 text-xs font-medium text-[#2f62b8] dark:bg-info/15 dark:text-info-fg">{tr("psGiven")}</span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <button type="button" onClick={() => goTab("records")} className="mt-3 inline-flex min-h-[40px] items-center gap-1 py-2 text-sm font-medium text-[#1b6f5e] hover:underline dark:text-primary">{tr("psViewAllRecords")}<ChevronRight className="h-4 w-4" /></button>
                </section>
              </div>

              {history === null ? (
                <Skeleton className="h-64 rounded-[20px]" />
              ) : (
                <HealthTrend history={history} language={language} locale={locale} petName={pet.name} onOpen={openReport} onCheck={startCheck} cardClass={card} />
              )}
            </div>
          )}

          {/* ── Health records ── */}
          {profileTab === "records" && (
            <section className={card}>
              <h3 className={heading}><ClipboardList className="h-5 w-5 text-primary" />{tr("petHealthHistory")}</h3>
              <p className={sub}>{tr("petHealthHistoryDesc")}</p>
              {history === null ? (
                <div className="mt-4 space-y-3">{[0, 1].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-tertiary" />)}</div>
              ) : checks.length === 0 ? (
                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border p-4">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary"><Activity className="h-5 w-5" /></span>
                  <p className="min-w-0 flex-1 text-sm text-accent-subtle">{tr("noChecksForPet")}</p>
                  <Button size="sm" onClick={startCheck}><Activity />{tr("startHealthCheck")}</Button>
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {checks.map((check) => {
                    const look = RISK[check.risk];
                    return (
                      <li key={check.id}>
                        <button type="button" onClick={() => openReport(check.id)} className="group flex w-full items-center gap-3.5 rounded-xl border border-border bg-surface p-3 text-left transition-all hover:border-primary/40 hover:shadow-sm">
                          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", look.cls)}><look.icon className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{check.title}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-accent-subtle">
                              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-accent-faint" />{fmtDate(check.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{relativeDay(check.createdAt, locale)}</span>
                            </span>
                          </span>
                          <span className={cn("hidden rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex", look.cls)}>{tr(look.key)}</span>
                          <ChevronRight className="h-5 w-5 shrink-0 text-accent-faint group-hover:text-primary" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* ── Vaccinations ── */}
          {profileTab === "vaccinations" && (
            <section className={card}>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 className={heading}><Syringe className="h-5 w-5 text-primary" />{tr("vaccinationsTitle")}</h3>
                <Button size="sm" variant={showAddVaccine ? "secondary" : "tertiary"} onClick={() => setShowAddVaccine((v) => !v)}>
                  {showAddVaccine ? pickLang("Cancel", "අවලංගු කරන්න", "ரத்து") : <><Plus />{pickLang("Add record", "වාර්තාවක් එක් කරන්න", "பதிவு சேர்")}</>}
                </Button>
              </div>
              {addVaccineForm}
              {vaccineList}
            </section>
          )}

          {/* ── Appointments ── */}
          {profileTab === "appointments" && (
            <section className={card}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className={heading}><Calendar className="h-5 w-5 text-primary" />{tr("appointments")}</h3>
                <Button size="sm" variant="tertiary" onClick={() => navigate("/pets?tab=clinics")}><Plus />{tr("bookVetAppointment")}</Button>
              </div>
              {appointments === null ? (
                <div className="mt-4 h-16 animate-pulse rounded-xl bg-surface-tertiary" />
              ) : petAppointments.length === 0 ? (
                <p className="mt-4 rounded-xl bg-surface-secondary px-4 py-3 text-sm text-accent-subtle">{named("noAppointmentsForPet")}</p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {petAppointments.map((a) => (
                    <li key={a.id} className="flex items-center gap-3.5 rounded-xl border border-border p-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e1dcfe] text-[#4c3fa8] dark:bg-primary/10 dark:text-primary"><Calendar className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{a.clinicName}</span>
                        <span className="block truncate text-xs text-accent-subtle">
                          {[a.surgeonName, a.at ? `${fmtDate(a.at)} · ${fmtTime(a.at)}` : tr("bookedOn").replace("{date}", fmtDate(a.createdAt))].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <Badge variant={a.status === "confirmed" ? "success" : a.status === "cancelled" ? "danger" : a.status === "completed" ? "info" : "warning"}>{tr(`apptStatus_${a.status}`)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* ── Sharing ── owner-controlled; appointment grants are listed but
              belong to a booking, so they are ended by cancelling it. */}
          {profileTab === "sharing" && (
            <section className={card}>
              <h3 className={heading}><ShieldCheck className="h-5 w-5 text-primary" />{pickLang("Who can see these records", "මෙම වාර්තා දැකිය හැක්කේ කාටද", "இந்தப் பதிவுகளை யார் பார்க்கலாம்")}</h3>
              <p className={sub}>{tr("sharedRecordsDesc")}</p>
              <div className="mt-4 space-y-2">
                {grants.length === 0 ? (
                  <p className="rounded-xl bg-surface-secondary px-4 py-3 text-sm text-accent-subtle">{pickLang("Not shared with anyone.", "කිසිවෙකු සමඟ බෙදාගෙන නැත.", "யாருடனும் பகிரப்படவில்லை.")}</p>
                ) : (
                  grants.map((grant) => (
                    <div key={grant.id} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5">
                      <VetAvatar name={vetName(grant.vetUserId)} photoUrl={vetPhotos.get(grant.vetUserId) || undefined} className="h-10 w-10" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-accent">{vetName(grant.vetUserId)}</p>
                        <p className="text-xs text-accent-subtle">{grant.source === "appointment" ? pickLang("via appointment", "හමුවීම හරහා", "சந்திப்பு வழியாக") : pickLang("shared by you", "ඔබ විසින් බෙදාගත්", "நீங்கள் பகிர்ந்தது")}</p>
                      </div>
                      {grant.source === "owner_consent" ? (
                        <Button size="sm" variant="dangerOutline" onClick={() => void handleRevoke(grant.id, vetName(grant.vetUserId))}>{pickLang("Revoke", "අවලංගු කරන්න", "நீக்கு")}</Button>
                      ) : (
                        <Badge variant="info">{pickLang("Appointment", "හමුවීම", "சந்திப்பு")}</Badge>
                      )}
                    </div>
                  ))
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <SelectField
                  className="min-w-0 flex-1"
                  triggerClassName="rounded-full"
                  aria-label={pickLang("Select a veterinarian…", "පශු වෛද්‍යවරයෙකු තෝරන්න…", "கால்நடை மருத்துவரைத் தேர்ந்தெடுக்கவும்…")}
                  placeholder={pickLang("Select a veterinarian…", "පශු වෛද්‍යවරයෙකු තෝරන්න…", "கால்நடை மருத்துவரைத் தேர்ந்தெடுக்கவும்…")}
                  value={shareVetId}
                  onValueChange={setShareVetId}
                  options={vetDirectory.filter((vet) => !grants.some((grant) => grant.vetUserId === vet.id)).map((vet) => ({ value: vet.id, label: vet.name, hint: vet.specialization || undefined, icon: Stethoscope }))}
                />
                <Button onClick={handleShare} disabled={!shareVetId || sharingBusy} className="h-9 rounded-full"><Share2 />{pickLang("Share", "බෙදාගන්න", "பகிர்")}</Button>
              </div>
            </section>
          )}
        </div>

        {/* ═══ Right column ═══ */}
        <aside className="space-y-5">
          <section className={card}>
            <h3 className="flex items-center gap-2.5 text-lg font-semibold text-[#0e3b43] dark:text-accent"><Zap className="h-5 w-5 text-[#1b6f5e] dark:text-primary" />{tr("quickActions")}</h3>
            <div className="mt-3 space-y-2.5">
              <ProfileAction highlight icon={ShieldPlus} title={tr("runAiCheck")} body={named("runAiCheckDesc")} onClick={startCheck} />
              <ProfileAction icon={CalendarPlus} title={tr("bookVetAppointment")} body={tr("bookVetDesc")} onClick={() => navigate("/pets?tab=clinics")} />
              <ProfileAction icon={BellPlus} title={tr("addReminder")} body={tr("addReminderDesc")} onClick={() => { setShowAddVaccine(true); goTab("vaccinations"); }} />
              <ProfileAction icon={ClipboardList} title={tr("viewHealthRecords")} body={tr("viewHealthRecordsDesc")} onClick={() => goTab("records")} />
              <ProfileAction icon={MessageCircle} title={tr("psOpenAiChat")} body={named("psOpenAiChatDesc")} onClick={() => navigate("/pets?tab=ai")} />
            </div>
          </section>

          <section className={card}>
            <h3 className="flex items-center gap-2.5 text-lg font-semibold text-[#0e3b43] dark:text-accent"><PawPrint className="h-5 w-5 fill-current text-[#1b6f5e] dark:text-primary" />{named("aboutPet")}</h3>
            <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-accent-subtle">{tr("breedLabel")}</dt><dd className="text-accent">{pet.breed || "-"}</dd>
              <dt className="text-accent-subtle">{tr("ageLabel")}</dt><dd className="text-accent">{ageText || "-"}</dd>
              <dt className="text-accent-subtle">{tr("genderLabel")}</dt>
              <dd className="flex items-center gap-1 text-accent">{pet.sex ? (isFemale ? tr("female") : tr("male")) : "-"}{pet.sex ? (isFemale ? <Venus className="h-4 w-4 text-[#e0559a]" /> : <Mars className="h-4 w-4 text-[#2b86b8]" />) : null}</dd>
              <dt className="text-accent-subtle">{tr("weightLabel")}</dt><dd className="text-accent">{pet.weightKg ? `${pet.weightKg} kg` : "-"}</dd>
              <dt className="text-accent-subtle">{tr("spayedNeutered")}</dt><dd className="text-accent">{pet.neutered ? tr("yesWord") : tr("noWord")}</dd>
            </dl>
            <Button variant="secondary" className="mt-4 h-10 w-full rounded-full" onClick={() => navigate(`/pets/create?edit=${pet.id}`)}><Pencil />{tr("psEditDetails")}</Button>
          </section>

          <PetRecommendations petId={pet.id} petName={pet.name} className={card} />

          <section className="rounded-2xl bg-primary/[0.08] p-5">
            <div className="flex items-center gap-2.5">
              <Lightbulb className="h-5 w-5 text-primary" />
              <h3 className="flex-1 text-[16px] font-bold text-[#0e3b43] dark:text-accent">{tr("quickNote")}</h3>
              {!editingNote && (
                <button type="button" onClick={() => { setNoteDraft(petNotes ?? ""); setEditingNote(true); }} aria-label={tr("edit")} className="rounded-full p-2.5 text-accent-subtle transition-colors hover:bg-surface hover:text-primary"><Pencil className="h-4 w-4" /></button>
              )}
            </div>
            {editingNote ? (
              <div className="mt-3 space-y-2">
                <textarea
                  rows={4}
                  maxLength={500}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder={tr("quickNotePlaceholder")}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-accent focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  autoFocus
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-accent-faint tabular-nums">{noteDraft.length}/500</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditingNote(false)} disabled={savingNote}>{tr("cancel")}</Button>
                    <Button size="sm" onClick={() => void saveNote()} disabled={savingNote}>{tr("save")}</Button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-accent-muted">{petNotes || named("noNoteYet")}</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );


  if (embedded) {
    return (
      <div className="w-full space-y-6 animate-in">
        <button type="button" onClick={() => (onBack ? onBack() : navigate("/pets?tab=pets"))} className="-my-2 inline-flex min-h-[40px] items-center gap-1.5 py-2 pr-3 text-sm font-medium text-accent-subtle hover:text-accent">
          <ArrowLeft className="h-4 w-4" />{tr("backToMyPets")}
        </button>
        {content}
      </div>
    );
  }

  return <PageShell title={tr("petProfileTitle")}>{content}</PageShell>;
}

/**
 * Clinic photos: a large cover with up to four more beside it (desktop) or a
 * swipeable row (phone). Clinics without photos get a soft placeholder so the
 * page keeps the same shape, and a skeleton shows while the gallery loads.
 */
type ProfileTab = "overview" | "records" | "vaccinations" | "appointments" | "sharing";

const TILE_TONES = {
  mint: { box: "bg-[#eef8f4] dark:bg-success/10", icon: "bg-[#d5efe4] text-[#17734f] dark:bg-success/20 dark:text-success-fg", value: "text-[#17734f] dark:text-success-fg" },
  amber: { box: "bg-[#fff6e8] dark:bg-warning/10", icon: "bg-[#fde9c8] text-[#c2700c] dark:bg-warning/20 dark:text-warning-fg", value: "text-[#c2700c] dark:text-warning-fg" },
  red: { box: "bg-danger-light", icon: "bg-danger/15 text-danger-fg", value: "text-danger-fg" },
  blue: { box: "bg-[#eef5fc] dark:bg-info/10", icon: "bg-[#d6e8fa] text-[#1d4f7a] dark:bg-info/20 dark:text-info-fg", value: "text-[#1d6fb0] dark:text-info-fg" },
  violet: { box: "bg-[#f3f0ff] dark:bg-primary/10", icon: "bg-[#e1dcfe] text-[#4c3fa8] dark:bg-primary/20 dark:text-primary", value: "text-[#4c3fa8] dark:text-primary" },
} as const;

/** Health status tile (pet profile design): tinted box, round icon, label, value and a small note. */
function StatusTile({ tone, icon: Icon, label, value, note }: { tone: keyof typeof TILE_TONES; icon: LucideIcon; label: string; value: string; note: string }) {
  const look = TILE_TONES[tone];
  return (
    <div className={cn("flex gap-3 rounded-2xl p-4", look.box)}>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", look.icon)}><Icon className="h-5 w-5" strokeWidth={2.2} /></span>
      <div className="min-w-0">
        <p className={cn("text-[13px] font-medium", look.value)}>{label}</p>
        <p className={cn("truncate text-[16px] font-semibold", look.value)}>{value}</p>
        <p className="mt-1.5 text-xs text-accent-subtle">{note}</p>
      </div>
    </div>
  );
}

function ProfileAction({ icon: Icon, title, body, onClick, highlight }: { icon: LucideIcon; title: string; body: string; onClick: () => void; highlight?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-3.5 rounded-xl border p-3 text-left transition-all hover:shadow-sm",
        highlight ? "border-primary/20 bg-primary/[0.08] hover:bg-primary/[0.12]" : "border-border bg-surface hover:border-primary/30",
      )}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[#0e3b43] dark:text-accent">{title}</span>
        <span className="block text-xs text-accent-subtle">{body}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint group-hover:text-primary" />
    </button>
  );
}

function ClinicGallery({ photos, name, onOpen, photosLabel }: { photos: string[] | null; name: string; onOpen: (index: number) => void; photosLabel: string }) {
  if (photos === null) return <div className="aspect-[16/9] max-h-[340px] w-full animate-pulse rounded-2xl bg-surface-tertiary sm:aspect-[21/9]" />;
  // No photos: a short branded strip. A full-width 21:9 placeholder was over
  // 500px of nothing on a laptop.
  if (photos.length === 0) return <div aria-hidden="true" className="h-28 w-full overflow-hidden rounded-2xl sm:h-32"><PlaceCover alt="" /></div>;
  if (photos.length === 1) {
    return (
      <button type="button" onClick={() => onOpen(0)} className="block aspect-[16/9] max-h-[340px] w-full overflow-hidden rounded-2xl sm:aspect-[21/9]" aria-label={name}>
        <PlaceCover src={photos[0]} alt={name} />
      </button>
    );
  }
  const side = photos.slice(1, 5);
  return (
    <div className="relative">
      <div className="hidden h-[300px] gap-2 overflow-hidden rounded-2xl sm:grid sm:grid-cols-4 sm:grid-rows-2">
        <button type="button" onClick={() => onOpen(0)} className="col-span-2 row-span-2 overflow-hidden">
          <img src={photos[0]} alt={name} className="h-full w-full object-cover transition-transform hover:scale-[1.03]" />
        </button>
        {side.map((photo, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onOpen(i + 1)}
            className={cn("overflow-hidden", side.length === 1 ? "col-span-2 row-span-2" : side.length === 2 || (side.length === 3 && i === 0) ? "col-span-2" : "")}
          >
            <img src={photo} alt="" className="h-full w-full object-cover transition-transform hover:scale-[1.03]" />
          </button>
        ))}
      </div>
      <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto sm:hidden">
        {photos.map((photo, i) => (
          <button key={i} type="button" onClick={() => onOpen(i)} className="aspect-[4/3] w-[85%] shrink-0 snap-center overflow-hidden rounded-xl">
            <img src={photo} alt={i === 0 ? name : ""} className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      <span className="pointer-events-none absolute bottom-3 right-3 hidden items-center gap-1 rounded-full bg-slate-900/60 px-2.5 py-1 text-xs font-medium text-white sm:inline-flex">
        <Camera className="h-3.5 w-3.5" />{photos.length} {photosLabel}
      </span>
    </div>
  );
}

type ClinicDetailsPageProps = {
  embedded?: boolean;
  clinicIdOverride?: string;
  onBack?: () => void;
};

export function ClinicDetailsPage({ embedded = false, clinicIdOverride, onBack }: ClinicDetailsPageProps = {}) {
  const { clinicId } = useParams();
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const pets = useFlowPets();
  const clinics = useClinicDirectory();
  const resolvedClinicId = clinicIdOverride ?? clinicId;
  // From the "How was the visit?" notification: ?review=<appointmentId>.
  const [clinicSearch] = useSearchParams();
  const reviewParam = clinicSearch.get("review");
  // The clinic directory loads asynchronously — on the first render it is
  // still empty, so `clinic` can be undefined. Everything below must tolerate
  // that until the guard returns a loading state.
  const clinic = clinics.find((c) => c.id === resolvedClinicId) ?? clinics[0];
  const [selectedSurgeonId, setSelectedSurgeonId] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [selectedPetId, setSelectedPetId] = useState(pets[0]?.id ?? "");
  const [bookingError, setBookingError] = useState("");
  // Booking only happens after the owner confirms in this dialog.
  const [askingToBook, setAskingToBook] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const selectedSurgeon = clinic?.surgeons.find((s) => s.id === selectedSurgeonId) ?? clinic?.surgeons[0];
  const vetPhotos = useVetPhotos(clinic?.surgeons.map((s) => s.userId) ?? []);
  // The directory list carries only a thumbnail; fetch the gallery for this clinic.
  const [photos, setPhotos] = useState<string[] | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  useEffect(() => {
    if (!clinic?.id) return;
    let active = true;
    getClinic(clinic.id)
      .then((full) => { if (active) setPhotos(full.photos ?? []); })
      .catch(() => { if (active) setPhotos([]); });
    return () => { active = false; };
  }, [clinic?.id]);

  // Default the surgeon selection once the clinic resolves (and keep it valid
  // if the resolved clinic changes).
  useEffect(() => {
    if (clinic && !clinic.surgeons.some((s) => s.id === selectedSurgeonId)) {
      setSelectedSurgeonId(clinic.surgeons[0]?.id ?? "");
    }
  }, [clinic, selectedSurgeonId]);

  // Still loading the directory: placeholders, never an "add a pet" screen.
  if (!clinic) {
    return (
      <div className="w-full space-y-4">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }
  // The clinic is always shown; only booking needs a pet (asked for in the booking card).
  const hasPets = pets.length > 0;

  function confirmBooking() {
    if (!selectedSlot || !selectedSurgeon) return;
    setBookingBusy(true);
    const selectedPet = pets.find((p) => p.id === selectedPetId) ?? pets[0];
    const selectedSlotRecord = selectedSurgeon.slotRecords?.find((slot) => slot.label === selectedSlot);
    if (!selectedSlotRecord) return;

    const summary: BookingSummary = {
      petId: selectedPet.id,
      petName: selectedPet.name,
      clinicId: clinic.id,
      clinicName: clinic.name,
      surgeonName: selectedSurgeon.name,
      slot: selectedSlot,
    };

    setBookingError("");
    createAppointment({
      ownerId: getOwnerId(),
      petId: selectedPet.id,
      clinicId: clinic.id,
      surgeonId: selectedSurgeon.id,
      slotId: selectedSlotRecord.id,
      status: "pending",
      notes: "",
    })
      .then(() => {
        localStorage.setItem(LAST_BOOKING_KEY, JSON.stringify(summary));
        setAskingToBook(false);
        navigate("/pets/booking-confirmed");
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Unable to create booking";
        setBookingError(message);
      })
      .finally(() => setBookingBusy(false));
  }

  const directionsUrl =
    clinic.latitude != null && clinic.longitude != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`
      : null;

  const content = (
    <>
      <ClinicGallery
        photos={photos}
        name={clinic.name}
        onOpen={setViewerIndex}
        photosLabel={language === "si" ? "ඡායාරූප" : language === "ta" ? "புகைப்படங்கள்" : "photos"}
      />
      {photos && photos.length > 0 && <PhotoViewer key={viewerIndex ?? -1} photos={photos} index={viewerIndex} onClose={() => setViewerIndex(null)} />}

      <section className={cardClassP4}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-accent">{clinic.name}</h2>
            <ClinicRatingLine avg={clinic.ratingAvg} count={clinic.ratingCount} className="mt-1" />
          </div>
          <Badge variant={clinic.isOpen ? "success" : "outline"}>
            {clinic.isOpen
              ? (language === "si" ? "විවෘතයි" : language === "ta" ? "திறந்துள்ளது" : "Open")
              : (language === "si" ? "වසා ඇත" : language === "ta" ? "மூடப்பட்டுள்ளது" : "Closed")}
          </Badge>
        </div>

        {clinic.specializations.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {clinic.specializations.map((s) => <Badge key={s} variant="info">{s}</Badge>)}
          </div>
        ) : null}

        <div className="mt-3 space-y-2 text-sm">
          <p className="flex items-center gap-2 text-accent-subtle"><MapPin className="h-4 w-4 shrink-0" />{clinic.address}</p>
          <p className="flex items-center gap-2 text-accent"><Phone className="h-4 w-4 shrink-0" /><a href={`tel:${clinic.phone}`} className="hover:underline">{clinic.phone}</a></p>
          {clinic.email ? <p className="flex items-center gap-2 text-accent"><Mail className="h-4 w-4 shrink-0" /><a href={`mailto:${clinic.email}`} className="hover:underline">{clinic.email}</a></p> : null}
        </div>

        <OpeningHoursTable hours={clinic.openingHours} className="mt-5 border-t border-border pt-4" />

        {directionsUrl ? (
          <Button asChild variant="secondary" size="sm" className="mt-3">
            <a href={directionsUrl} target="_blank" rel="noreferrer">
              <MapPin />{language === "si" ? "දිශාවන්" : language === "ta" ? "திசைகள்" : "Directions"}
            </a>
          </Button>
        ) : null}
      </section>

      <section className={cardClassP4}>
        <h3 className="text-[14px] font-semibold text-accent">{language === "si" ? "ලබා ගත හැකි වෛද්‍යවරු" : language === "ta" ? "கிடைக்கும் மருத்துவர்கள்" : "Available vets"}</h3>
        {clinic.surgeons.length === 0 ? (
          <p className="mt-3 text-sm text-accent-subtle">{language === "si" ? "මෙම ක්ලිනිකයට තවම වෛද්‍යවරුන් නොමැත." : language === "ta" ? "இந்த கிளினிக்கில் இன்னும் மருத்துவர்கள் இல்லை." : "No vets listed for this clinic yet."}</p>
        ) : (
          <>
            <div className="mt-3 space-y-2">
              {clinic.surgeons.map((surgeon) => {
                const active = selectedSurgeonId === surgeon.id;
                return (
                  <button key={surgeon.id} onClick={() => { setSelectedSurgeonId(surgeon.id); setSelectedSlot(""); }} className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${active ? "border-primary bg-info-light dark:border-primary dark:bg-primary/20" : "border-border bg-surface dark:border-neutral-700 dark:bg-neutral-950"}`}>
                    <VetAvatar name={surgeon.name} photoUrl={surgeon.userId ? vetPhotos.get(surgeon.userId) || undefined : undefined} className="h-12 w-12" />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-accent">{surgeon.name}</span>
                      <span className="block text-xs text-accent-subtle">{surgeon.specialization}</span>
                      {surgeon.qualifications.length ? <span className="block text-xs text-accent-faint">{surgeon.qualifications.join(", ")}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {!hasPets ? (
              <div className="mt-4 flex flex-col items-start gap-3 rounded-xl border border-info/30 bg-info-light px-4 py-3.5 text-sm text-info-fg sm:flex-row sm:items-center sm:justify-between">
                <span>{language === "si" ? "හමුවීමක් වෙන් කිරීමට පෙර සුරතලෙකු එක් කරන්න." : language === "ta" ? "நியமனம் பதிவு செய்வதற்கு முன் ஒரு செல்லப்பிராணியைச் சேர்க்கவும்." : "Add a pet before booking an appointment."}</span>
                <Button size="sm" onClick={() => navigate("/pets/create")}><Plus />{t(language, "addPet")}</Button>
              </div>
            ) : (
            <div className="mt-4 space-y-2">
              <Label className="text-sm">{language === "si" ? "සුරතලය තෝරන්න" : language === "ta" ? "செல்லப்பிராணியைத் தேர்ந்தெடுக்கவும்" : "Select pet"}</Label>
              <SelectField
                aria-label={language === "si" ? "සුරතලය තෝරන්න" : language === "ta" ? "செல்லப்பிராணியைத் தேர்ந்தெடுக்கவும்" : "Select pet"}
                value={selectedPetId || pets[0]?.id || ""}
                onValueChange={setSelectedPetId}
                options={pets.map((pet) => ({ value: pet.id, label: pet.name, icon: PawPrint }))}
              />
            </div>
            )}

            <div className="mt-4">
              <p className="mb-2 text-base font-semibold text-accent">{language === "si" ? "ලබා ගත හැකි වේලාවන්" : language === "ta" ? "கிடைக்கும் நேர இடங்கள்" : "Available time slots"}</p>
              <SlotPicker
                doctorName={selectedSurgeon?.name}
                slots={(selectedSurgeon?.slotRecords ?? []).map((slot) => ({ key: slot.label, datetime: slot.datetime }))}
                selected={selectedSlot}
                onPick={setSelectedSlot}
                emptyLabel={language === "si" ? "දැනට ලබා ගත හැකි වේලාවන් නොමැත." : language === "ta" ? "தற்போது கிடைக்கும் நேரம் இல்லை." : "No open slots right now."}
              />
            </div>

            <Button size="xl" className="mt-4 w-full" onClick={() => { setBookingError(""); setAskingToBook(true); }} disabled={!selectedSlot || !hasPets}>{language === "si" ? "හමුවීම් වෙන් කරන්න" : language === "ta" ? "நேரம் பதிவு செய்யவும்" : "Book appointment"}</Button>
            {bookingError && !askingToBook ? <p className="mt-2 text-sm text-danger-fg ">{bookingError}</p> : null}
            <BookingConfirmDialog
              open={askingToBook}
              busy={bookingBusy}
              error={bookingError || undefined}
              onCancel={() => setAskingToBook(false)}
              onConfirm={confirmBooking}
              details={selectedSurgeon && selectedSlot ? {
                pet: (pets.find((p) => p.id === selectedPetId) ?? pets[0])?.name ?? "",
                clinic: clinic.name,
                vet: selectedSurgeon.name,
                vetPhoto: selectedSurgeon.userId ? vetPhotos.get(selectedSurgeon.userId) || undefined : undefined,
                when: selectedSlot,
              } : null}
            />
          </>
        )}
      </section>

      <ClinicReviewsSection clinicId={clinic.id} clinicName={clinic.name} openForAppointment={reviewParam} />
    </>
  );

  if (embedded) {
    return (
      <div className="w-full space-y-6 animate-in">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[14px] font-semibold text-accent">{language === "si" ? "ක්ලිනික් විස්තර" : language === "ta" ? "கிளினிக் விவரங்கள்" : "Clinic details"}</h2>
            <p className="mt-0.5 text-sm text-accent-subtle dark:text-accent-faint">{language === "si" ? "හමුවීම් වෙන් කර ක්ලිනික් සේවය රේට් කරන්න" : language === "ta" ? "முன்பதிவுகளை செய்து கிளினிக் சேவையை மதிப்பிடவும்" : "Book appointments and rate clinic service"}</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => (onBack ? onBack() : navigate("/pets"))}>{language === "si" ? "ආපසු" : language === "ta" ? "பின்னால்" : "Back"}</Button>
        </div>
        {content}
      </div>
    );
  }

  return <PageShell title={language === "si" ? "ක්ලිනික් විස්තර" : language === "ta" ? "கிளினிக் விவரங்கள்" : "Clinic details"} rightAction={<Share2 className="h-5 w-5 text-accent" />}>{content}</PageShell>;
}

export function BookingConfirmationPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const booking = safeRead<BookingSummary | null>(LAST_BOOKING_KEY, null);

  return (
    <PageShell title={language === "si" ? "තහවුරු කිරීම" : language === "ta" ? "உறுதிப்படுத்தல்" : "Confirmation"}>
      <section className={`${cardClassP6} text-center`}>
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-info-light">
          <Check className="h-12 w-12 text-primary" />
        </div>
        <h2 className="mt-4 text-2xl font-bold tracking-tight text-accent">{language === "si" ? "බුකින් තහවුරු විය!" : language === "ta" ? "முன்பதிவு உறுதியாகியது!" : "Booking confirmed"}</h2>
        <p className="mt-2 text-base text-accent-subtle">{language === "si" ? "ඔබගේ හමුවීම සාර්ථකව නියම කර ඇත." : language === "ta" ? "உங்கள் சந்திப்பு வெற்றிகரமாக திட்டமிடப்பட்டது." : "Your appointment has been successfully scheduled."}</p>
      </section>

      <section className={cardClassP5}>
        <h3 className="text-sm font-semibold text-accent-subtle">{language === "si" ? "හමුවීමේ සාරාංශය" : language === "ta" ? "நியமன சுருக்கம்" : "Appointment summary"}</h3>
        <div className="mt-3 space-y-2 text-sm text-accent">
          <p><span className="text-accent-subtle">{language === "si" ? "සුරතලා:" : language === "ta" ? "செல்லப்பிராணி:" : "Pet:"}</span> {booking?.petName ?? "-"}</p>
          <p><span className="text-accent-subtle">{language === "si" ? "ක්ලිනික්:" : language === "ta" ? "கிளினிக்:" : "Clinic:"}</span> {booking?.clinicName ?? "-"}</p>
          <p><span className="text-accent-subtle">{language === "si" ? "ශල්‍ය වෛද්‍යවරයා:" : language === "ta" ? "அறுவை மருத்துவர்:" : "Surgeon:"}</span> {booking?.surgeonName ?? "-"}</p>
          <p><span className="text-accent-subtle">{language === "si" ? "වේලාව:" : language === "ta" ? "நேரம்:" : "Time:"}</span> {booking?.slot ?? "-"}</p>
        </div>
      </section>

      <PushPrompt kind="booking" />

      <div className="space-y-3 pb-4">
        <Button size="xl" className="w-full" onClick={() => navigate("/pets")}>{language === "si" ? "මුල් පිටුවට යන්න" : language === "ta" ? "முகப்புக்கு திரும்பவும்" : "Back to home"}</Button>
      </div>
    </PageShell>
  );
}

export function SymptomReportPage({ embedded = false, petIdOverride, onBack }: { embedded?: boolean; petIdOverride?: string; onBack?: () => void } = {}) {
  const { petId: routePetId } = useParams();
  const petId = petIdOverride ?? routePetId;
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const pets = useFlowPets();
  const pet = pets.find((p) => p.id === petId) ?? pets[0];

  const [activityLevel, setActivityLevel] = useState("normal");
  const [appetiteLevel, setAppetiteLevel] = useState("normal");
  const [waterIntake, setWaterIntake] = useState("normal");
  const [urinationLevel, setUrinationLevel] = useState("normal");
  const [diarrheaLevel, setDiarrheaLevel] = useState("none");
  const [vomitingLevel, setVomitingLevel] = useState("none");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  // Symptoms that aren't on the checklist, in the owner's own words (step 2).
  const [otherSymptoms, setOtherSymptoms] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState("");
  const [imageName, setImageName] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [formError, setFormError] = useState("");
  const [durationDays, setDurationDays] = useState(1);
  const [analyzing, setAnalyzing] = useState(false);
  // One step per screen (triage pattern): 1 vitals, 2 symptoms, 3 notes + review.
  const [step, setStep] = useState(1);

  // Every hook must run before this early return: pets load asynchronously, so
  // the first render has no pet and a later one does — returning above the
  // hooks changes the hook count between renders and crashes the page.
  if (!pet) {
    return (
      <EmptyPetState
        title={language === "si" ? "රෝග ලක්ෂණ වාර්තාව" : language === "ta" ? "அறிகுறி அறிக்கை" : "Symptom report"}
        message={language === "si" ? "රෝග ලක්ෂණ වාර්තා කිරීමට පෙර සුරතලෙකු එක් කරන්න." : language === "ta" ? "அறிகுறிகளை அறிக்கையிட முன்னர் ஒரு செல்லப்பிராணியைச் சேர்க்கவும்." : "Add a pet before submitting symptom reports."}
      />
    );
  }

  const symptomOptions: Array<{ id: string; label: string }> = [
    { id: "lethargy", label: language === "si" ? "අලසභාවය" : language === "ta" ? "சோர்வு" : "Lethargy" },
    { id: "coughing", label: language === "si" ? "කැස්ස" : language === "ta" ? "இருமல்" : "Coughing" },
    { id: "fever", label: language === "si" ? "ජ්වරය" : language === "ta" ? "காய்ச்சல்" : "Fever" },
    { id: "reduced-activity", label: language === "si" ? "ක්‍රියාකාරීත්වය අඩුවීම" : language === "ta" ? "செயல்பாடு குறைவு" : "Reduced activity" },
    { id: "stiff-gait", label: language === "si" ? "ඇවිදීමේ අපහසුතාව" : language === "ta" ? "நடையின் தடை" : "Stiff gait" },
    { id: "loss-of-appetite", label: language === "si" ? "ආහාර රුචිය අඩුවීම" : language === "ta" ? "பசியின்மை" : "Loss of appetite" },
    { id: "skin-irritation", label: language === "si" ? "සමේ කැසීම" : language === "ta" ? "தோல் எரிச்சல்" : "Skin irritation" },
    { id: "ear-scratching", label: language === "si" ? "කන් කැසීම" : language === "ta" ? "காது சொறிதல்" : "Ear scratching" },
    { id: "head-shaking", label: language === "si" ? "හිස සෙලවීම" : language === "ta" ? "தலை ஆட்டுதல்" : "Head shaking" },
    { id: "breathing-difficulty", label: language === "si" ? "හුස්ම ගැනීමේ අපහසුතාව" : language === "ta" ? "மூச்சுத்திணறல்" : "Breathing difficulty" },
    { id: "pale-gums", label: language === "si" ? "සුදුමැලි විදුරුමස්" : language === "ta" ? "வெளிறிய ஈறுகள்" : "Pale gums" },
    { id: "weight-loss", label: language === "si" ? "බර අඩුවීම" : language === "ta" ? "எடை இழப்பு" : "Weight loss" },
    { id: "swollen-abdomen", label: language === "si" ? "ඉදිමුණු උදරය" : language === "ta" ? "வீங்கிய வயிறு" : "Swollen abdomen" },
    { id: "lump-swelling", label: language === "si" ? "ගැටිත්තක් / ඉදිමීමක්" : language === "ta" ? "கட்டி / வீக்கம்" : "Lump or swelling" },
    { id: "yellow-gums", label: language === "si" ? "කහ පැහැති විදුරුමස්/ඇස්" : language === "ta" ? "மஞ்சள் ஈறுகள்/கண்கள்" : "Yellow gums or eyes" },
    { id: "fainting", label: language === "si" ? "සිහිසුන් වීම" : language === "ta" ? "மயக்கம்" : "Fainting / collapse" },
  ];

  // Clear, field-specific options (value = the enum the model understands).
  type VitalOption = { v: string; en: string; si: string; ta: string };
  const VITALS: Record<string, VitalOption[]> = {
    activity: [
      { v: "normal", en: "Normal", si: "සාමාන්‍ය", ta: "இயல்பு" },
      { v: "mild", en: "Slightly less active", si: "මඳක් අඩු ක්‍රියාකාරී", ta: "சற்று குறைவான செயல்பாடு" },
      { v: "lethargic", en: "Very low (lethargic)", si: "ඉතා අඩු (අලස)", ta: "மிகக் குறைவு (சோர்வு)" },
    ],
    appetite: [
      { v: "normal", en: "Eating normally", si: "සාමාන්‍යයෙන් අනුභව කරයි", ta: "இயல்பாக சாப்பிடுகிறது" },
      { v: "reduced", en: "Eating less", si: "අඩුවෙන් අනුභව කරයි", ta: "குறைவாக சாப்பிடுகிறது" },
      { v: "none", en: "Not eating", si: "අනුභව නොකරයි", ta: "சாப்பிடவில்லை" },
    ],
    water: [
      { v: "normal", en: "Drinking normally", si: "සාමාන්‍යයෙන් ජලය පානය", ta: "இயல்பாக தண்ணீர் குடிக்கிறது" },
      { v: "increased", en: "Drinking more than usual", si: "සුපුරුදුට වඩා වැඩියෙන්", ta: "வழக்கத்தை விட அதிகம்" },
      { v: "reduced", en: "Drinking less than usual", si: "සුපුරුදුට වඩා අඩුවෙන්", ta: "வழக்கத்தை விட குறைவு" },
    ],
    urine: [
      { v: "normal", en: "Normal", si: "සාමාන්‍ය", ta: "இயல்பு" },
      { v: "increased", en: "Urinating more than usual", si: "සුපුරුදුට වඩා වැඩියෙන් මුත්‍රා", ta: "வழக்கத்தை விட அதிக சிறுநீர்" },
      { v: "reduced", en: "Urinating less / straining", si: "අඩුවෙන් / අපහසුවෙන් මුත්‍රා", ta: "குறைவாக / சிரமத்துடன் சிறுநீர்" },
    ],
    vomiting: [
      { v: "none", en: "No vomiting", si: "වමනය නැත", ta: "வாந்தி இல்லை" },
      { v: "once", en: "Once", si: "වරක්", ta: "ஒருமுறை" },
      { v: "multiple", en: "Several times", si: "කිහිප වතාවක්", ta: "பலமுறை" },
      { v: "persistent", en: "Persistent (can't keep food down)", si: "නිරන්තරයෙන්", ta: "தொடர்ச்சியாக" },
    ],
    diarrhea: [
      { v: "none", en: "None", si: "නැත", ta: "இல்லை" },
      { v: "mild", en: "Mild", si: "සුළු", ta: "இலகு" },
      { v: "moderate", en: "Moderate", si: "මධ්‍යම", ta: "மிதம்" },
      { v: "severe", en: "Severe", si: "දැඩි", ta: "கடுமை" },
    ],
  };
  const optLabel = (o: VitalOption) => (language === "si" ? o.si : language === "ta" ? o.ta : o.en);

  function toggleSymptom(value: string) {
    setSymptoms((prev) => (prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value]));
  }

  function handleImageUpload(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFormError(L("Please choose a photo (JPG, PNG or HEIC).", "කරුණාකර ඡායාරූපයක් තෝරන්න (JPG, PNG හෝ HEIC).", "ஒரு புகைப்படத்தைத் தேர்ந்தெடுக்கவும் (JPG, PNG அல்லது HEIC)."));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setFormError(L("That photo is too large. Please choose one under 20 MB.", "එම ඡායාරූපය විශාල වැඩියි. කරුණාකර 20 MB ට අඩු එකක් තෝරන්න.", "அந்தப் புகைப்படம் மிகப் பெரியது. 20 MB-க்குக் குறைவான ஒன்றைத் தேர்ந்தெடுக்கவும்."));
      return;
    }
    setFormError("");
    setImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      // Downscale for the multimodal AI call (keeps the payload small)
      const img = new Image();
      img.onload = () => {
        const MAX = 800;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) { setImageDataUrl(reader.result as string); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setImageDataUrl(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => setImageDataUrl(reader.result as string);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  async function analyze() {
    if (!symptoms.length && !otherSymptoms.trim()) {
      setFormError(language === "si" ? "විශ්ලේෂණයට පෙර අවම වශයෙන් එක් පොදු රෝග ලක්ෂණයක් තෝරන්න." : language === "ta" ? "பகுப்பாய்வுக்கு முன் குறைந்தது ஒரு பொதுவான அறிகுறியைத் தேர்ந்தெடுக்கவும்." : "Please select at least one common symptom before analyzing.");
      return;
    }

    setFormError("");
    setAnalyzing(true);

    const vitals = { activityLevel, appetiteLevel, waterIntake, urinationLevel, diarrheaLevel, vomitingLevel };
    // Other symptoms and notes go to the model as one piece of text: it reads the
    // owner's words alongside the checklist, so they do shape the match.
    const allNotes = [otherSymptoms.trim(), notes.trim()].filter(Boolean).join(". ");
    const submission = {
      petId: pet.id,
      vitals,
      symptoms,
      notes: allNotes,
      imageDataUrl,
      durationDays,
    };

    const predictionInput = {
      petId: pet.id,
      species: pet.species,
      breed: pet.breed || undefined,
      ageYears: Number.parseFloat(pet.age) || undefined,
      weightKg: Number.parseFloat(pet.weightKg) || undefined,
      vitals,
      symptoms,
      notes: allNotes,
      symptomDurationDays: durationDays,
    };

    // Owner location for the Vet Discovery & Booking Agent.
    //
    // The browser's own `timeout` option only starts counting once permission
    // has been answered — while the prompt is on screen it does nothing. An
    // owner who ignores the prompt, or a browser that refuses geolocation
    // outright on a plain-http address (anything but localhost), left this
    // promise unresolved and the whole page stuck on "analyzing" forever.
    // The hard cap below settles it either way; location is optional here.
    const ownerLocation = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      let settled = false;
      const finish = (value: { lat: number; lng: number } | null) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const giveUp = setTimeout(() => finish(null), 6000);
      navigator.geolocation.getCurrentPosition(
        (pos) => { clearTimeout(giveUp); finish({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
        () => { clearTimeout(giveUp); finish(null); },
        { timeout: 4000, maximumAge: 300000 }
      );
    });

    let result: PredictionResult | null = null;
    let agent: AgentResponse | null = null;
    let offline = false;
    try {
      // Full three-agent pipeline in one call
      agent = await analyzeCase(predictionInput, ownerLocation, imageDataUrl || undefined);
      result = agent.prediction ?? null;
    } catch {
      // Agent pipeline unreachable — fall back to direct ML prediction
      try {
        result = await submitPrediction(predictionInput);
      } catch {
        offline = true;
        toast({
          title: language === "si" ? "AI සේවාව ළඟා විය නොහැක" : language === "ta" ? "AI சேவையை அணுக முடியவில்லை" : "AI service unreachable",
          description: language === "si" ? "දේශීය ඇස්තමේන්තුවක් පෙන්වයි." : language === "ta" ? "உள்ளூர் மதிப்பீடு காட்டப்படுகிறது." : "Showing an offline estimate instead.",
          variant: "error",
        });
      }
    }

    // Storing the case can fail on its own — an attached photo is held as a
    // base64 string and can exceed the localStorage quota. That must not strand
    // the page on "analyzing", so the spinner is cleared in a finally and the
    // result is retried without the image before giving up on it.
    try {
      localStorage.setItem(LAST_SYMPTOM_KEY, JSON.stringify({ ...submission, result, agent, offline }));
    } catch {
      try {
        localStorage.setItem(
          LAST_SYMPTOM_KEY,
          JSON.stringify({ ...submission, imageDataUrl: "", result, agent, offline }),
        );
      } catch {
        // Nothing more to do; the results page falls back to an empty case.
      }
    } finally {
      setAnalyzing(false);
    }
    navigate(`/pets/prediction/${pet.id}`);
  }

  const L = (en: string, si: string, ta: string) => (language === "si" ? si : language === "ta" ? ta : en);
  const vitalFields: Array<{ label: string; options: VitalOption[]; value: string; set: (v: string) => void }> = [
    { label: L("Activity level", "ක්‍රියාකාරී මට්ටම", "செயல்பாட்டு அளவு"), options: VITALS.activity, value: activityLevel, set: setActivityLevel },
    { label: L("Appetite", "ආහාර රුචිය", "பசி"), options: VITALS.appetite, value: appetiteLevel, set: setAppetiteLevel },
    { label: L("Water intake", "ජලය පානය", "தண்ணீர் அருந்துதல்"), options: VITALS.water, value: waterIntake, set: setWaterIntake },
    { label: L("Urination", "මුත්‍රා කිරීම", "சிறுநீர்"), options: VITALS.urine, value: urinationLevel, set: setUrinationLevel },
    { label: L("Vomiting", "වමනය", "வாந்தி"), options: VITALS.vomiting, value: vomitingLevel, set: setVomitingLevel },
    { label: L("Diarrhoea", "පාචනය", "வயிற்றுப்போக்கு"), options: VITALS.diarrhea, value: diarrheaLevel, set: setDiarrheaLevel },
  ];
  const dayLabel = (d: number) => `${d} ${L(d === 1 ? "day" : "days", d === 1 ? "දිනයක්" : "දින", d === 1 ? "நாள்" : "நாட்கள்")}`;
  // ── Health check design: banner, pet card, numbered stepper, icon rows ──
  const rowIcons: Record<string, LucideIcon> = { activity: Footprints, appetite: Soup, water: GlassWater, urine: Droplet, vomiting: Waves, diarrhea: Droplets };
  const vitalRows = [
    { key: "activity", ...vitalFields[0] },
    { key: "appetite", ...vitalFields[1] },
    { key: "water", ...vitalFields[2] },
    { key: "urine", ...vitalFields[3] },
    { key: "vomiting", ...vitalFields[4] },
    { key: "diarrhea", ...vitalFields[5] },
  ];
  const stepNames = [L("Symptoms", "රෝග ලක්ෂණ", "அறிகுறிகள்"), L("Details", "විස්තර", "விவரங்கள்"), L("Review", "සමාලෝචනය", "மதிப்பாய்வு")];
  const goodToKnow = [
    L("These questions help our AI understand what might be going on with your pet. The more details you provide, the more accurate the results will be.",
      "මෙම ප්‍රශ්න ඔබේ සුරතලාට සිදුවිය හැකි දේ තේරුම් ගැනීමට අපගේ AI ට උපකාරී වේ. ඔබ වැඩි විස්තර ලබා දෙන තරමට ප්‍රතිඵල වඩා නිවැරදි වේ.",
      "இந்தக் கேள்விகள் உங்கள் செல்லப்பிராணிக்கு என்ன நடக்கிறது என்பதை எங்கள் AI புரிந்துகொள்ள உதவுகின்றன. அதிக விவரங்கள் தந்தால் முடிவுகள் துல்லியமாக இருக்கும்."),
    L("Tick every sign you have noticed, even small ones. How long it has been going on also changes how urgent it is.",
      "ඔබ දුටු සියලු ලක්ෂණ, කුඩා ඒවා පවා සලකුණු කරන්න. එය කොපමණ කලක සිට පවතීද යන්නද හදිසිතාවය වෙනස් කරයි.",
      "நீங்கள் கவனித்த அனைத்து அறிகுறிகளையும், சிறியவற்றையும் குறிக்கவும். எவ்வளவு காலமாக என்பதும் அவசரத்தை மாற்றுகிறது."),
    L("Check your answers before you send them. This is decision support, not a diagnosis: if you are worried, contact a vet.",
      "යැවීමට පෙර ඔබේ පිළිතුරු පරීක්ෂා කරන්න. මෙය තීරණ සහාය මිස රෝග විනිශ්චයක් නොවේ: ඔබ කනස්සල්ලෙන් නම් පශු වෛද්‍යවරයෙකු අමතන්න.",
      "அனுப்பும் முன் உங்கள் பதில்களைச் சரிபார்க்கவும். இது முடிவு ஆதரவு, நோயறிதல் அல்ல: கவலையாக இருந்தால் கால்நடை மருத்துவரைத் தொடர்பு கொள்ளவும்."),
  ][step - 1];
  const pill = (active: boolean) => cn(
    "rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors",
    active ? "border-[#1b6f5e] bg-[#1b6f5e] text-white shadow-sm dark:border-primary dark:bg-primary" : "border-[#cfe3dc] bg-surface text-[#0e3b43] hover:border-primary/60 dark:border-border dark:text-accent",
  );
  const box = "rounded-[20px] border border-[#e3efea] bg-surface shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border";
  const goBackStep = () => {
    setFormError("");
    if (step === 1) { if (embedded && onBack) onBack(); else navigate(-1); return; }
    setStep((n) => n - 1);
    window.scrollTo({ top: 0 });
  };
  const SexIcon = pet.sex === "female" ? Venus : Mars;

  const body = (
    <div className="space-y-4">
      <FeatureBanner
        icon={HeartPulse}
        onBack={goBackStep}
        backLabel={L("Back", "ආපසු", "பின்")}
        title={L("Health check", "සෞඛ්‍ය පරීක්ෂාව", "ஆரோக்கிய சோதனை")}
        subtitle={L("Answer a few questions about your pet's symptoms. This helps us find the best possible match.", "ඔබේ සුරතලාගේ රෝග ලක්ෂණ ගැන ප්‍රශ්න කිහිපයකට පිළිතුරු දෙන්න. මෙය හොඳම ගැළපීම සොයා ගැනීමට අපට උපකාරී වේ.", "உங்கள் செல்லப்பிராணியின் அறிகுறிகள் பற்றிய சில கேள்விகளுக்குப் பதிலளிக்கவும். இது சிறந்த பொருத்தத்தைக் கண்டறிய உதவும்.")}
      />

      {/* Which pet this check is for */}
      <section className={cn(box, "flex items-center gap-4 p-4")}>
        <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoDataUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{pet.name}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-accent-subtle">
            <span>{pet.breed || pet.species}</span>
            {pet.age ? <><span aria-hidden="true">•</span><span>{pet.age} {L("years", "අවුරුදු", "வயது")}</span></> : null}
            {pet.weightKg ? <><span aria-hidden="true">•</span><span>{pet.weightKg} kg</span></> : null}
            {pet.sex ? <SexIcon className="h-4 w-4" aria-label={pet.sex} /> : null}
          </p>
        </div>
        {pets.length > 1 && (
          <SelectField
            className="w-auto"
            triggerClassName="h-11 rounded-full border-[#cfe3dc] px-4 font-medium"
            aria-label={L("Change pet", "සුරතලා වෙනස් කරන්න", "செல்லப்பிராணியை மாற்று")}
            value={pet.id}
            onValueChange={(id) => { if (id !== pet.id) navigate(`/pets/symptoms/${id}`); }}
            options={pets.map((p) => ({ value: p.id, label: p.id === pet.id ? L("Change pet", "සුරතලා වෙනස් කරන්න", "செல்லப்பிராணியை மாற்று") : p.name, icon: p.id === pet.id ? Pencil : PawPrint }))}
          />
        )}
      </section>

      {/* Stepper */}
      <section className={cn(box, "flex items-center gap-3 px-4 py-3.5 sm:px-6")} aria-label={`${L("Step", "පියවර", "படி")} ${step} / 3`}>
        <ol className="flex min-w-0 flex-1 items-center">
          {stepNames.map((name, i) => {
            const n = i + 1;
            const done = n < step;
            const current = n === step;
            return (
              <li key={name} className="flex min-w-0 flex-1 items-center last:flex-none">
                <span className="flex items-center gap-2.5">
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold", done || current ? "bg-[#1b6f5e] text-white dark:bg-primary" : "bg-surface-tertiary text-accent-subtle")}>
                    {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
                  </span>
                  <span className={cn("hidden text-[14px] sm:inline", current ? "font-semibold text-[#1b6f5e] dark:text-primary" : done ? "text-[#0e3b43] dark:text-accent" : "text-accent-faint")}>{name}</span>
                </span>
                {n < 3 && <span className={cn("mx-3 h-px flex-1", done ? "bg-[#1b6f5e] dark:bg-primary" : "bg-border")} />}
              </li>
            );
          })}
        </ol>
        <span className="shrink-0 text-[13px] text-accent-subtle">{L("Step", "පියවර", "படி")} {step} {L("of", "/", "/")} 3</span>
      </section>

      <section className={cn(box, "p-4 sm:p-5")}>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            {/* Question header */}
            <div className="mb-4 flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary">
                {step === 1 ? <Stethoscope className="h-7 w-7" /> : step === 2 ? <ListChecks className="h-7 w-7" /> : <NotebookPen className="h-7 w-7" />}
              </span>
              <div>
                <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">
                  {step === 1 ? L("1. How is your pet doing?", "1. ඔබේ සුරතලා කෙසේද?", "1. உங்கள் செல்லப்பிராணி எப்படி இருக்கிறது?")
                    : step === 2 ? L("2. What symptoms have you noticed?", "2. ඔබ දුටු රෝග ලක්ෂණ මොනවාද?", "2. நீங்கள் கவனித்த அறிகுறிகள் என்ன?")
                    : L("3. Review and send", "3. සමාලෝචනය කර යවන්න", "3. சரிபார்த்து அனுப்பவும்")}
                </h3>
                <p className="mt-0.5 text-sm text-accent-subtle">
                  {step === 1 ? L("Pick the option that best matches today.", "අදට වඩාත් ගැළපෙන විකල්පය තෝරන්න.", "இன்றைக்கு மிகவும் பொருந்தும் விருப்பத்தைத் தேர்ந்தெடுக்கவும்.")
                    : step === 2 ? L("Select everything that applies, then how long it has been going on.", "අදාළ සියල්ල තෝරා, එය කොපමණ කලක සිටද යන්න තෝරන්න.", "பொருந்தும் அனைத்தையும் தேர்ந்தெடுத்து, எவ்வளவு காலமாக என்பதைத் தேர்ந்தெடுக்கவும்.")
                    : L("Add anything else the vet should know, then check the risk.", "පශු වෛද්‍යවරයා දැනගත යුතු වෙනත් දේ එක් කර අවදානම පරීක්ෂා කරන්න.", "மருத்துவர் அறிய வேண்டிய வேறு எதையும் சேர்த்து, ஆபத்தைச் சோதிக்கவும்.")}
                </p>
              </div>
            </div>

            {step === 1 && (
              <div className="space-y-2">
                {vitalRows.map((field) => {
                  const Icon = rowIcons[field.key];
                  return (
                    <div key={field.key} role="radiogroup" aria-label={field.label} className="flex flex-col gap-3 rounded-2xl bg-[#f5faf8] px-3 py-3 dark:bg-surface-secondary sm:flex-row sm:items-center">
                      <span className="flex items-center gap-3 sm:w-48 sm:shrink-0">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-[#1b6f5e] shadow-xs dark:bg-surface-tertiary dark:text-primary"><Icon className="h-5 w-5" /></span>
                        <span className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{field.label}</span>
                      </span>
                      <span className="flex flex-wrap gap-2">
                        {field.options.map((o) => (
                          <button key={o.v} type="button" role="radio" aria-checked={field.value === o.v} onClick={() => field.set(o.v)} className={pill(field.value === o.v)}>
                            {optLabel(o)}
                          </button>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-2">
                  {symptomOptions.map((option) => {
                    const selected = symptoms.includes(option.id);
                    return (
                      <label
                        key={option.id}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 text-sm transition-colors",
                          selected ? "border-[#1b6f5e] bg-[#e6f4ee] font-medium text-[#0e3b43] dark:border-primary dark:bg-primary/15 dark:text-accent" : "border-[#e3efea] bg-[#f5faf8] text-[#0e3b43] hover:border-primary/40 dark:border-border dark:bg-surface-secondary dark:text-accent-muted",
                        )}
                      >
                        <input type="checkbox" checked={selected} onChange={() => toggleSymptom(option.id)} className="sr-only" />
                        <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border", selected ? "border-[#1b6f5e] bg-[#1b6f5e] text-white dark:border-primary dark:bg-primary" : "border-border-strong bg-surface")}>
                          {selected ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                        </span>
                        <span>{option.label}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="rounded-2xl border border-[#e3efea] p-4 dark:border-border">
                  <label htmlFor="other-symptoms" className="flex items-center gap-2 text-[14px] font-semibold text-[#0e3b43] dark:text-accent">
                    <NotebookPen className="h-4 w-4 text-[#1b6f5e] dark:text-primary" />
                    {L("Other symptoms", "වෙනත් රෝග ලක්ෂණ", "பிற அறிகுறிகள்")}
                    <span className="font-normal text-accent-subtle">{L("(optional)", "(විකල්ප)", "(விருப்பத்தேர்வு)")}</span>
                  </label>
                  <p className="mt-1 text-xs text-accent-subtle">{L("Anything not in the list, in your own words. The AI reads this together with your answers.", "ලැයිස්තුවේ නැති ඕනෑම දෙයක් ඔබේම වචනවලින්. AI මෙය ඔබේ පිළිතුරු සමඟ කියවයි.", "பட்டியலில் இல்லாதவற்றை உங்கள் சொந்த வார்த்தைகளில். AI இதை உங்கள் பதில்களுடன் சேர்த்துப் படிக்கும்.")}</p>
                  <textarea
                    id="other-symptoms"
                    value={otherSymptoms}
                    maxLength={500}
                    rows={3}
                    onChange={(e) => { setOtherSymptoms(e.target.value); if (formError) setFormError(""); }}
                    className={`mt-2 resize-none ${textAreaClass}`}
                    placeholder={L("e.g. sneezing, red eyes, hair loss on the back, limping on the front left leg", "උදා. කිවිසීම, රතු ඇස්, පිටේ ලොම් හැලීම, ඉදිරි වම් කකුලෙන් කොර ගැසීම", "எ.கா. தும்மல், சிவந்த கண்கள், முதுகில் முடி உதிர்தல், முன் இடது காலில் நொண்டுதல்")}
                  />
                  <p className="mt-1 text-right text-xs tabular-nums text-accent-faint">{otherSymptoms.length}/500</p>
                </div>
                <div role="radiogroup" aria-label={L("How long has this been going on?", "මෙය කොපමණ කාලයක් තිස්සේද?", "இது எவ்வளவு காலமாக நடக்கிறது?")} className="flex flex-col gap-3 rounded-2xl bg-[#f5faf8] px-3 py-3 dark:bg-surface-secondary sm:flex-row sm:items-center">
                  <span className="flex items-center gap-3 sm:w-48 sm:shrink-0">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-[#1b6f5e] shadow-xs dark:bg-surface-tertiary dark:text-primary"><CalendarClock className="h-5 w-5" /></span>
                    <span className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{L("How long?", "කොපමණ කලක සිටද?", "எவ்வளவு காலம்?")}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {[1, 2, 3, 5, 7, 14].map((d) => (
                      <button key={d} type="button" role="radio" aria-checked={durationDays === d} onClick={() => setDurationDays(d)} className={pill(durationDays === d)}>{dayLabel(d)}</button>
                    ))}
                    {/* Any other number of days: type it or step it. */}
                    <span className={cn("inline-flex items-center gap-1 rounded-full border bg-surface p-1", [1, 2, 3, 5, 7, 14].includes(durationDays) ? "border-[#cfe3dc] dark:border-border" : "border-[#1b6f5e] ring-1 ring-[#1b6f5e] dark:border-primary dark:ring-primary")}>
                      <button type="button" onClick={() => setDurationDays((d) => Math.max(1, d - 1))} disabled={durationDays <= 1} aria-label={L("One day less", "දිනයක් අඩුවෙන්", "ஒரு நாள் குறைவு")} className="flex h-8 w-8 items-center justify-center rounded-full text-[#0e3b43] transition-colors hover:bg-surface-secondary disabled:opacity-40 dark:text-accent"><Minus className="h-4 w-4" /></button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={365}
                        value={durationDays}
                        onChange={(e) => {
                          const n = Math.round(Number(e.target.value));
                          if (Number.isFinite(n) && n >= 1) setDurationDays(Math.min(365, n));
                        }}
                        aria-label={L("Number of days", "දින ගණන", "நாட்களின் எண்ணிக்கை")}
                        className="w-12 bg-transparent text-center text-[14px] font-semibold tabular-nums text-[#0e3b43] outline-none [appearance:textfield] dark:text-accent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <button type="button" onClick={() => setDurationDays((d) => Math.min(365, d + 1))} disabled={durationDays >= 365} aria-label={L("One day more", "තවත් දිනයක්", "ஒரு நாள் அதிகம்")} className="flex h-8 w-8 items-center justify-center rounded-full text-[#0e3b43] transition-colors hover:bg-surface-secondary disabled:opacity-40 dark:text-accent"><Plus className="h-4 w-4" /></button>
                      <span className="pr-2 text-[13px] text-accent-subtle">{L(durationDays === 1 ? "day" : "days", durationDays === 1 ? "දිනයක්" : "දින", durationDays === 1 ? "நாள்" : "நாட்கள்")}</span>
                    </span>
                  </span>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#e3efea] p-4 dark:border-border">
                  <label htmlFor="extra-notes" className="flex items-center gap-2 text-[14px] font-semibold text-[#0e3b43] dark:text-accent">
                    <NotebookPen className="h-4 w-4 text-[#1b6f5e] dark:text-primary" />
                    {L("Anything else the vet should know?", "පශු වෛද්‍යවරයා දැනගත යුතු වෙනත් දෙයක්?", "கால்நடை மருத்துவர் அறிய வேண்டிய வேறு ஏதேனும்?")}
                    <span className="font-normal text-accent-subtle">{L("(optional)", "(විකල්ප)", "(விருப்பத்தேர்வு)")}</span>
                  </label>
                  <p className="mt-1 text-xs text-accent-subtle">{L("Helpful: when it started, what changed (food, place, other pets), and whether it is getting better or worse.", "ප්‍රයෝජනවත්: එය ආරම්භ වූයේ කවදාද, වෙනස් වූයේ කුමක්ද (ආහාර, ස්ථානය, වෙනත් සතුන්), සහ එය හොඳ වෙමින්ද නරක් වෙමින්ද යන්න.", "உதவியாக இருக்கும்: எப்போது தொடங்கியது, என்ன மாறியது (உணவு, இடம், பிற விலங்குகள்), நிலை மேம்படுகிறதா மோசமாகிறதா.")}</p>
                  <textarea
                    id="extra-notes"
                    value={notes}
                    maxLength={1000}
                    rows={3}
                    onChange={(e) => setNotes(e.target.value)}
                    className={`mt-2 resize-none ${textAreaClass}`}
                    placeholder={L("e.g. started after a change in food, worse in the mornings…", "උදා. ආහාර වෙනස් කිරීමෙන් පසු ආරම්භ විය, උදෑසන වඩාත් නරකයි…", "எ.கா. உணவு மாற்றத்திற்குப் பிறகு தொடங்கியது, காலையில் மோசமாக உள்ளது…")}
                  />
                  <p className="mt-1 text-right text-xs tabular-nums text-accent-faint">{notes.length}/1000</p>
                </div>

                <div className="rounded-2xl border border-[#e3efea] p-4 dark:border-border">
                  <p className="flex items-center gap-2 text-[14px] font-semibold text-[#0e3b43] dark:text-accent">
                    <Camera className="h-4 w-4 text-[#1b6f5e] dark:text-primary" />
                    {L("Photo of the problem", "ගැටලුවේ ඡායාරූපය", "பிரச்சினையின் புகைப்படம்")}
                    <span className="font-normal text-accent-subtle">{L("(optional)", "(විකල්ප)", "(விருப்பத்தேர்வு)")}</span>
                  </p>
                  <p className="mt-1 text-xs text-accent-subtle">{L("A clear, close photo of the affected area (skin, eyes, ears, a wound, stool or vomit) is attached to the report for the vet. The condition match itself comes from your answers and notes, not from the photo.", "බලපෑමට ලක් වූ ප්‍රදේශයේ (සම, ඇස්, කන්, තුවාලයක්, මළපහ හෝ වමනය) පැහැදිලි, සමීප ඡායාරූපයක් පශු වෛද්‍යවරයා සඳහා වාර්තාවට අමුණනු ලැබේ. තත්ත්වයේ ගැළපීම ලැබෙන්නේ ඡායාරූපයෙන් නොව ඔබේ පිළිතුරු සහ සටහන් වලිනි.", "பாதிக்கப்பட்ட பகுதியின் (தோல், கண்கள், காதுகள், காயம், மலம் அல்லது வாந்தி) தெளிவான, அருகிலிருந்து எடுத்த புகைப்படம் கால்நடை மருத்துவருக்காக அறிக்கையுடன் இணைக்கப்படும். நிலைமைப் பொருத்தம் புகைப்படத்திலிருந்து அல்ல, உங்கள் பதில்கள் மற்றும் குறிப்புகளிலிருந்தே வருகிறது.")}</p>
                  {imageDataUrl ? (
                    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                      <img src={imageDataUrl} alt={tr("symptomUploadAlt")} className="h-40 w-full rounded-xl object-cover sm:h-28 sm:w-40" />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm font-medium text-success-fg"><Check className="h-4 w-4" />{L("Photo added", "ඡායාරූපය එක් කළා", "புகைப்படம் சேர்க்கப்பட்டது")}</p>
                        {imageName ? <p className="truncate text-xs text-accent-subtle">{imageName}</p> : null}
                        <div className="mt-2 flex flex-wrap gap-2">
                          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full bg-primary/10 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary/15 focus-within:ring-2 focus-within:ring-primary/30">
                            <Upload className="h-4 w-4" />{L("Change photo", "ඡායාරූපය වෙනස් කරන්න", "புகைப்படத்தை மாற்றவும்")}
                            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { handleImageUpload(e.target.files?.[0] ?? null); e.target.value = ""; }} />
                          </label>
                          <Button variant="dangerOutline" className="rounded-full" onClick={() => { setImageDataUrl(""); setImageName(""); }}><Trash2 />{L("Remove", "ඉවත් කරන්න", "அகற்று")}</Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label
                      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => { e.preventDefault(); setDragOver(false); handleImageUpload(e.dataTransfer.files?.[0] ?? null); }}
                      className={cn(
                        "mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors focus-within:ring-2 focus-within:ring-primary/30",
                        dragOver ? "border-primary bg-primary/[0.06]" : "border-[#cfe3dc] bg-[#f8fcfa] hover:border-primary/60 dark:border-border dark:bg-surface-secondary",
                      )}
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e3f2ec] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><Upload className="h-5 w-5" /></span>
                      <span className="text-sm font-semibold text-[#0e3b43] dark:text-accent">{L("Tap to upload or take a photo", "උඩුගත කිරීමට හෝ ඡායාරූපයක් ගැනීමට තට්ටු කරන්න", "பதிவேற்ற அல்லது புகைப்படம் எடுக்கத் தட்டவும்")}</span>
                      <span className="text-xs text-accent-subtle">{L("or drag a photo here · JPG, PNG or HEIC, up to 20 MB", "නැතහොත් ඡායාරූපයක් මෙතැනට අදින්න · JPG, PNG හෝ HEIC, 20 MB දක්වා", "அல்லது புகைப்படத்தை இங்கே இழுக்கவும் · JPG, PNG அல்லது HEIC, 20 MB வரை")}</span>
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => { handleImageUpload(e.target.files?.[0] ?? null); e.target.value = ""; }} />
                    </label>
                  )}
                </div>

                <div className="rounded-2xl bg-[#f5faf8] p-4 dark:bg-surface-secondary">
                  <p className="text-sm font-semibold text-[#0e3b43] dark:text-accent">{L("You reported", "ඔබ වාර්තා කළේ", "நீங்கள் தெரிவித்தவை")}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {vitalFields.filter((f) => f.value !== f.options[0].v).map((f) => (
                      <Badge key={f.label} variant="warning">{f.label}: {optLabel(f.options.find((o) => o.v === f.value) ?? f.options[0])}</Badge>
                    ))}
                    {symptomOptions.filter((o) => symptoms.includes(o.id)).map((o) => <Badge key={o.id} variant="info">{o.label}</Badge>)}
                    <Badge>{dayLabel(durationDays)}</Badge>
                    {imageDataUrl ? <Badge variant="success"><Camera className="mr-1 h-3.5 w-3.5" />{L("Photo attached", "ඡායාරූපය අමුණා ඇත", "புகைப்படம் இணைக்கப்பட்டது")}</Badge> : null}
                  </div>
                  {otherSymptoms.trim() ? <p className="mt-2 text-sm text-accent-muted"><span className="font-medium text-[#0e3b43] dark:text-accent">{L("Other symptoms", "වෙනත් රෝග ලක්ෂණ", "பிற அறிகுறிகள்")}:</span> {otherSymptoms.trim()}</p> : null}
                  <button type="button" onClick={() => setStep(1)} className="mt-2 inline-flex min-h-[40px] items-center py-2 text-sm font-medium text-[#1b6f5e] hover:underline dark:text-primary">{L("Change answers", "පිළිතුරු වෙනස් කරන්න", "பதில்களை மாற்றவும்")}</button>
                </div>
              </div>
            )}
          </div>

          {/* Good to know */}
          <aside className="h-fit rounded-2xl bg-[#f3f9f7] p-5 dark:bg-surface-secondary">
            <p className="flex items-center gap-3 text-[15px] font-semibold text-[#0e3b43] dark:text-accent">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-[#1b6f5e] dark:bg-surface-tertiary dark:text-primary"><Lightbulb className="h-5 w-5" /></span>
              {L("Good to know", "දැනගත යුතු දේ", "அறிய வேண்டியவை")}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#4b6475] dark:text-accent-muted">{goodToKnow}</p>
            <div aria-hidden="true" className="relative mx-auto mt-6 flex h-28 w-48 items-end justify-center gap-2 text-[#1b6f5e]/70 dark:text-primary/60">
              <Heart className="absolute left-1/2 top-0 h-6 w-6 -translate-x-1/2 fill-current text-[#3aa892]/70" />
              <Dog className="h-20 w-20" strokeWidth={1.1} />
              <Cat className="h-16 w-16" strokeWidth={1.1} />
              <PawPrint className="absolute bottom-1 left-2 h-4 w-4 fill-current opacity-40" />
              <PawPrint className="absolute right-1 top-8 h-3.5 w-3.5 fill-current opacity-40" />
            </div>
          </aside>
        </div>

        {formError ? (
          <div role="alert" className="mt-4 rounded-xl border border-warning/30 bg-warning-light px-3.5 py-2.5 text-sm text-warning-fg">{formError}</div>
        ) : null}

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#e3efea] pt-4 dark:border-border">
          <Button variant="secondary" className="h-11 rounded-full px-6" onClick={goBackStep}><ArrowLeft />{L("Back", "ආපසු", "பின்")}</Button>
          {step < 3 ? (
            <Button
              className="h-11 rounded-full px-8"
              onClick={() => {
                if (step === 2 && symptoms.length === 0 && !otherSymptoms.trim()) {
                  setFormError(L("Please tick at least one symptom, or describe it under Other symptoms.", "කරුණාකර අවම වශයෙන් එක් රෝග ලක්ෂණයක් තෝරන්න, නැතහොත් වෙනත් රෝග ලක්ෂණ යටතේ විස්තර කරන්න.", "குறைந்தது ஒரு அறிகுறியைத் தேர்ந்தெடுக்கவும், அல்லது பிற அறிகுறிகள் பகுதியில் விவரிக்கவும்."));
                  return;
                }
                setFormError("");
                setStep((n) => n + 1);
                window.scrollTo({ top: 0 });
              }}
            >
              {L("Next", "ඊළඟ", "அடுத்து")}{step === 2 && symptoms.length ? ` · ${symptoms.length}` : ""}<ArrowRight />
            </Button>
          ) : (
            <Button className="h-11 rounded-full px-8" onClick={analyze} disabled={analyzing}>
              {analyzing ? <Loader2 className="animate-spin" /> : <ShieldPlus />}
              {analyzing ? L("Analysing…", "විශ්ලේෂණය කරමින්…", "பகுப்பாய்வு செய்கிறது…") : L("Check risk", "අවදානම පරීක්ෂා කරන්න", "ஆபத்தைச் சோதிக்கவும்")}
            </Button>
          )}
        </div>
        <p className="mt-3 text-center text-xs text-accent-faint">{tr("decisionSupportNote")}</p>
      </section>
    </div>
  );

  if (embedded) return <div className="w-full animate-in">{body}</div>;
  return <PageShell title={L("Health check", "සෞඛ්‍ය පරීක්ෂාව", "ஆரோக்கிய சோதனை")}>{body}</PageShell>;
}

type ResultData = {
  petId: string;
  symptoms: string[];
  notes: string;
  imageDataUrl?: string;
  durationDays?: number;
  result?: PredictionResult | null;
  agent?: AgentResponse | null;
  offline?: boolean;
  vitals?: {
    activityLevel: string;
    appetiteLevel: string;
    waterIntake: string;
    urinationLevel: string;
    diarrheaLevel: string;
    vomitingLevel: string;
  };
};

export function PredictionResultPage({ embedded = false, petIdOverride, onBack }: { embedded?: boolean; petIdOverride?: string; onBack?: () => void } = {}) {
  const { petId: routePetId } = useParams();
  const petId = petIdOverride ?? routePetId;
  const [searchParams] = useSearchParams();
  const historyId = searchParams.get("prediction");
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const cached = safeRead<ResultData | null>(LAST_SYMPTOM_KEY, null);
  // The cached case is only the result of the check just submitted, and only
  // for this pet. It used to be shown for any pet and with no result at all,
  // where a local formula then invented "Low risk · 30/100" from nothing.
  const pets = useFlowPets();
  const pet = pets.find((p) => p.id === petId) ?? pets[0];
  const localData = cached && pet && cached.petId === pet.id && (cached.result || cached.offline) ? cached : null;
  // When opened from a saved assessment (?prediction=<id>), load THAT specific
  // prediction — and show nothing else while it loads.
  const [historyData, setHistoryData] = useState<ResultData | null>(null);
  const [lookup, setLookup] = useState<"loading" | "missing" | "done">(historyId || !localData ? "loading" : "done");
  const data = historyId ? historyData : localData;
  const result = data?.result ?? null;

  const [agent, setAgent] = useState<AgentResponse | null>(null);
  const [agentLoading, setAgentLoading] = useState(false);
  const [showAllConditions, setShowAllConditions] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [meaningOpen, setMeaningOpen] = useState(false);
  // The owner's appointments, for the "Next appointment" tile.
  const [appts, setAppts] = useState<Array<Appointment & { datetime?: string | null }> | null>(null);
  const [apptClinics, setApptClinics] = useState<VetClinic[]>([]);
  useEffect(() => {
    let active = true;
    Promise.all([listAppointments(getOwnerId()).catch(() => [] as Appointment[]), listClinics().catch(() => [] as VetClinic[])])
      .then(([rows, clinics]) => { if (active) { setAppts(rows); setApptClinics(clinics); } });
    return () => { active = false; };
  }, []);

  // Owner feedback on the prediction (closes the AI-vs-actual learning loop)
  const [fbRating, setFbRating] = useState<"helpful" | "not_helpful" | null>(null);
  const [fbMatched, setFbMatched] = useState<"yes" | "no" | "unsure">("unsure");
  const [fbComment, setFbComment] = useState("");
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbDone, setFbDone] = useState(false);

  async function handleSubmitFeedback() {
    const predictionId = result?.id;
    if (!predictionId || !fbRating) return;
    setFbSubmitting(true);
    try {
      await submitPredictionFeedback(predictionId, {
        rating: fbRating,
        matchedDiagnosis: fbMatched,
        comment: fbComment.trim(),
      });
      setFbDone(true);
      toast({ title: language === "si" ? "ඔබේ ප්‍රතිපෝෂණයට ස්තූතියි. එය ආකෘතිය වැඩිදියුණු කිරීමට උපකාරී වේ." : language === "ta" ? "உங்கள் கருத்துக்கு நன்றி. இது மாதிரியை மேம்படுத்த உதவுகிறது." : "Thanks for your feedback. It helps improve the model." });
    } catch {
      toast({ title: language === "si" ? "ප්‍රතිපෝෂණය සුරැකිය නොහැක. නැවත උත්සාහ කරන්න." : language === "ta" ? "கருத்தைச் சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்." : "Could not save feedback. Please try again.", variant: "error" });
    } finally {
      setFbSubmitting(false);
    }
  }

  // No saved id and nothing just submitted: open this pet's latest real check,
  // or say there isn't one.
  useEffect(() => {
    const shownId = pet?.id;
    if (historyId || localData || !shownId) return;
    let active = true;
    setLookup("loading");
    getPredictionHistory(shownId, 1)
      .then((items) => {
        if (!active) return;
        if (items[0]?.id) navigate(`/pets/prediction/${shownId}?prediction=${encodeURIComponent(items[0].id)}`, { replace: true });
        else setLookup("missing");
      })
      .catch(() => { if (active) setLookup("missing"); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyId, pet?.id]);

  useEffect(() => {
    if (!historyId) return;
    let active = true;
    setHistoryData(null);
    setLookup("loading");
    getPrediction(historyId)
      .then((doc) => {
        if (!active) return;
        setLookup("done");
        setHistoryData({
          petId: doc.pet_id,
          symptoms: doc.payload?.symptoms ?? [],
          notes: doc.payload?.notes ?? "",
          vitals: {
            activityLevel: doc.payload?.activity_level ?? "normal",
            appetiteLevel: doc.payload?.appetite_level ?? "normal",
            waterIntake: (doc.payload as { water_intake?: string })?.water_intake ?? "normal",
            urinationLevel: doc.payload?.urine_frequency ?? "normal",
            diarrheaLevel: doc.payload?.diarrhea_level ?? "none",
            vomitingLevel: doc.payload?.vomiting_frequency ?? "none",
          },
          result: {
            id: doc.id,
            risk_level: doc.risk_level,
            confidence_score: doc.confidence_score,
            risk_score: doc.risk_score,
            predicted_diseases: doc.predicted_diseases ?? [],
            ontology_links: doc.ontology_links ?? [],
            top_features: doc.top_features ?? [],
            model_version: doc.model_version,
            disclaimer: doc.disclaimer ?? "",
          },
        });
      })
      .catch(() => { if (active) setLookup("missing"); });
    return () => { active = false; };
  }, [historyId]);

  useEffect(() => {
    if (!result) return;
    // /analyze already ran the full three-agent pipeline — use its output
    if (data?.agent) {
      setAgent(data.agent);
      return;
    }
    let active = true;
    setAgentLoading(true);

    const run = (location: { lat: number; lng: number } | null) => {
      getRecommendations({
        petId: data?.petId ?? "",
        riskLevel: result.risk_level,
        confidenceScore: result.confidence_score,
        predictedDiseases: result.predicted_diseases,
        symptoms: data?.symptoms ?? [],
        notes: data?.notes ?? "",
        predictionId: result.id ?? undefined,
        ownerLocation: location,
      })
        .then((response) => { if (active) setAgent(response); })
        .catch(() => undefined)
        .finally(() => { if (active) setAgentLoading(false); });
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => run({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => run(null),
        { timeout: 4000, maximumAge: 300000 }
      );
    } else {
      run(null);
    }

    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.id]);

  if (!pet) {
    return (
      <EmptyPetState
        title={language === "si" ? "පුරෝකථන ප්‍රතිඵලය" : language === "ta" ? "கணிப்பு முடிவு" : "Health check result"}
        message={language === "si" ? "පුරෝකථන වාර්තා බැලීමට පෙර සුරතලෙකු එක් කරන්න." : language === "ta" ? "கணிப்பு அறிக்கைகளைப் பார்க்க முன்னர் ஒரு செல்லப்பிராணியைச் சேர்க்கவும்." : "Add a pet before viewing prediction reports."}
      />
    );
  }
  if (!data) {
    const title = pickText(language, "Health check result", "සෞඛ්‍ය පරීක්ෂා ප්‍රතිඵලය", "சுகாதாரச் சோதனை முடிவு");
    const Wrap = ({ children }: { children: ReactNode }) => (embedded ? <div className="w-full animate-in">{children}</div> : <PageShell title={title}>{children}</PageShell>);
    return (
      <Wrap>
        <section className={`${cardClassP6} text-center`}>
          {lookup === "loading" ? (
            <div className="flex flex-col items-center gap-3 py-6 text-accent-subtle">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-sm">{tr("loadingData")}</p>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-semibold text-accent">
                {historyId
                  ? pickText(language, "This health check couldn't be found", "මෙම සෞඛ්‍ය පරීක්ෂාව සොයාගත නොහැකි විය", "இந்தச் சுகாதாரச் சோதனையைக் கண்டுபிடிக்க முடியவில்லை")
                  : pickText(language, `No health check for ${pet.name} yet`, `${pet.name} සඳහා තවම සෞඛ්‍ය පරීක්ෂාවක් නැත`, `${pet.name}-க்கு இன்னும் சுகாதாரச் சோதனை இல்லை`)}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-accent-subtle">
                {historyId
                  ? pickText(language, "It may have been deleted. You can start a new check at any time.", "එය මකා දමා තිබිය හැක. ඕනෑම වේලාවක නව පරීක්ෂාවක් ආරම්භ කළ හැක.", "அது நீக்கப்பட்டிருக்கலாம். எப்போது வேண்டுமானாலும் புதிய சோதனையைத் தொடங்கலாம்.")
                  : pickText(language, "Describe the symptoms and you'll get an explainable risk assessment.", "රෝග ලක්ෂණ විස්තර කර පැහැදිලි කළ හැකි අවදානම් තක්සේරුවක් ලබා ගන්න.", "அறிகுறிகளை விவரித்து விளக்கக்கூடிய அபாய மதிப்பீட்டைப் பெறுங்கள்.")}
              </p>
              <Button size="xl" className="mt-5" onClick={() => navigate(`/pets/symptoms/${pet.id}`)}>{tr("startHealthCheck")}</Button>
            </>
          )}
        </section>
      </Wrap>
    );
  }

  const symptomCount = data?.symptoms?.length ?? 0;
  const severityScore = {
    none: 0,
    normal: 0,
    mild: 6,
    moderate: 12,
    severe: 18,
  } as const;

  function normalizeSeverity(value?: string): keyof typeof severityScore {
    const normalized = (value ?? "").trim().toLowerCase();
    if (["none", "නැත", "இல்லை"].includes(normalized)) return "none";
    if (["normal", "සාමාන්‍ය", "இயல்பு"].includes(normalized)) return "normal";
    if (["mild", "once", "සුළු", "இலகு"].includes(normalized)) return "mild";
    if (["moderate", "reduced", "increased", "multiple", "lethargic", "මධ්‍යම", "மிதம்"].includes(normalized)) return "moderate";
    if (["severe", "persistent", "දැඩි", "கடுமை"].includes(normalized)) return "severe";
    return "normal";
  }

  const getSymptomLabel = (symptom: string) => symptomLabel(symptom, language);

  function pickLang(en: string, si: string, ta: string) {
    return language === "si" ? si : language === "ta" ? ta : en;
  }

  // The model reasons over a rendered sentence, so its raw terms are n-grams
  // ("less water", "has"). ai-service now tags each one with the form control
  // it came from; turn that back into the wording the owner actually chose.
  const getFactorLabel = (f: { feature: string; field?: string | null; value?: string | null }) => factorLabel(f, language);

  const localizedSymptoms = (data?.symptoms ?? []).map((symptom) => getSymptomLabel(symptom));
  const vitalsScore =
    (data?.vitals ? severityScore[normalizeSeverity(data.vitals.activityLevel)] : 0) +
    (data?.vitals ? severityScore[normalizeSeverity(data.vitals.appetiteLevel)] : 0) +
    (data?.vitals ? severityScore[normalizeSeverity(data.vitals.waterIntake)] : 0) +
    (data?.vitals ? severityScore[normalizeSeverity(data.vitals.urinationLevel)] : 0) +
    (data?.vitals ? severityScore[normalizeSeverity(data.vitals.diarrheaLevel)] : 0) +
    (data?.vitals ? severityScore[normalizeSeverity(data.vitals.vomitingLevel)] : 0);

  // Prefer the real ML prediction; fall back to the legacy local heuristic when offline
  const localRiskScore = Math.min(98, 30 + symptomCount * 9 + vitalsScore);
  const riskScore = result ? Math.round(result.risk_score * 100) : localRiskScore;
  const riskLevel = result
    ? result.risk_level === "high" ? "HIGH RISK" : result.risk_level === "medium" ? "MODERATE RISK" : "LOW RISK"
    : localRiskScore >= 75 ? "HIGH RISK" : localRiskScore >= 50 ? "MODERATE RISK" : "LOW RISK";
  const riskWord = riskLevel === "HIGH RISK"
    ? (language === "si" ? "ඉහළ අවදානම" : language === "ta" ? "அதிக அபாயம்" : "High risk")
    : riskLevel === "MODERATE RISK"
      ? (language === "si" ? "මධ්‍යම අවදානම" : language === "ta" ? "நடுத்தர அபாயம்" : "Moderate risk")
      : (language === "si" ? "අඩු අවදානම" : language === "ta" ? "குறைந்த அபாயம்" : "Low risk");
  // No model result means no confidence. The old 88/74/62 fallback invented a
  // number for the offline heuristic, and it travelled into the shared report
  // text where the on-screen "offline estimate" banner could not follow it.
  const confidence = result ? Math.round(result.confidence_score * 100) : null;
  // Only show factors we can name as a form answer. Anything without `field` is
  // a raw model n-gram from an old stored prediction ("less", "water is") —
  // meaningless to an owner, so drop it rather than render a fragment.
  const topFeatures = (result?.top_features ?? []).filter((f) => Boolean(f.field));
  const maxFeatureWeight = Math.max(...topFeatures.map((f) => Math.abs(f.weight)), 0.0001);
  const topDisease = result?.predicted_diseases?.[0]?.disease_localized || result?.predicted_diseases?.[0]?.disease;
  const finding = topDisease
    ? topDisease
    : riskLevel === "HIGH RISK"
      ? (language === "si" ? "උග්‍ර ජීරණ අවදානම" : language === "ta" ? "தீவிர செரிமான அபாயம்" : "Acute digestive risk")
      : riskLevel === "MODERATE RISK"
        ? (language === "si" ? "ආසාත්මික රෝග ලක්ෂණ රටාව" : language === "ta" ? "அழற்சி அறிகுறி வடிவம்" : "Inflammatory symptom pattern")
        : (language === "si" ? "සුළු හැසිරීම් වෙනස්වීම" : language === "ta" ? "இலகு நடத்தை மாற்றம்" : "Mild behavioural variation");
  const remedies = riskLevel === "HIGH RISK"
    ? (language === "si"
        ? ["කුඩා ප්‍රමාණවලින් නිතර ජලය ලබා දීමට ප්‍රමුඛත්වය දෙන්න.", "වෙට් පරීක්ෂාව තෙක් නව ආහාර හඳුන්වා නොදෙන්න.", "සෑම පැය 4කට වරක් මළ සහ වමන වාර ගණන නිරීක්ෂණය කරන්න."]
        : language === "ta"
          ? ["சிறிய அளவில் அடிக்கடி நீர் வழங்குவதற்கு முன்னுரிமை கொடுங்கள்.", "வெட் பரிசோதனை வரை புதிய உணவை அறிமுகப்படுத்த வேண்டாம்.", "ஒவ்வொரு 4 மணிநேரமும் மலம் மற்றும் வாந்தியை கண்காணிக்கவும்."]
          : ["Prioritize hydration in small frequent amounts.", "Avoid introducing new food until vet review.", "Monitor stool and vomiting frequency every 4 hours."])
    : riskLevel === "MODERATE RISK"
      ? (language === "si"
          ? ["සරල ආහාර කුඩා ප්‍රමාණවලින් ලබා දෙන්න.", "විවේකය පවත්වා ශාරීරික වෙහෙස අඩු කරන්න.", "පැය 24ක් ආහාර රුචිය සහ ක්‍රියාකාරීත්ව වෙනස්කම් නිරීක්ෂණය කරන්න."]
          : language === "ta"
            ? ["எளிய உணவை சிறிய அளவில் வழங்கவும்.", "ஓய்வை பராமரித்து உடல் அழுத்தத்தை குறைக்கவும்.", "24 மணிநேரம் பசி மற்றும் செயல்பாட்டு மாற்றங்களை கண்காணிக்கவும்."]
            : ["Offer bland food in small portions.", "Maintain rest and reduce physical strain.", "Track appetite and activity changes for 24 hours."])
      : language === "si"
        ? ["සාමාන්‍ය ජලය පානය සහ සමබර ආහාර පවත්වන්න.", "පැය 24-48ක් රෝග ලක්ෂණ නිරීක්ෂණය කරන්න.", "සුරතලා අඩු ආතති පරිසරයක තබා හැසිරීම නිරීක්ෂණය කරන්න."]
        : language === "ta"
          ? ["இயல்பான நீர் அருந்துதலும் சமச்சீர் உணவும் பராமரிக்கவும்.", "24-48 மணிநேரம் அறிகுறிகளை கவனிக்கவும்.", "குறைந்த மன அழுத்த சூழலில் வைத்து நடத்தையை கண்காணிக்கவும்."]
          : ["Maintain normal hydration and balanced meals.", "Observe symptoms for 24-48 hours.", "Keep pet in a low-stress environment and monitor behavior."];
  const vetAdvice = riskLevel === "HIGH RISK"
    ? (language === "si" ? "වහාම වෙට් උපදේශනයක් නිර්දේශ කරයි." : language === "ta" ? "உடனடி வெட் ஆலோசனை பரிந்துரைக்கப்படுகிறது." : "Immediate veterinary consultation recommended.")
    : riskLevel === "MODERATE RISK"
      ? (language === "si" ? "රෝග ලක්ෂණ දිගටම පවතින්නේ නම් පැය 24ක් ඇතුළත වෙට් පරීක්ෂාවක් වෙන් කරන්න." : language === "ta" ? "அறிகுறிகள் தொடர்ந்தால் 24 மணிநேரத்திற்குள் வெட் பரிசோதனை செய்யவும்." : "Schedule a veterinary check within 24 hours if symptoms persist.")
      : (language === "si" ? "නිවසේ නිරීක්ෂණය ප්‍රමාණවත්ය. රෝග ලක්ෂණ වැඩි වුවහොත් වෙට්වරයෙකු වෙත යන්න." : language === "ta" ? "வீட்டில் கண்காணிப்பு போதுமானது. அறிகுறிகள் மோசமானால் வெட்டை பார்க்கவும்." : "Home monitoring is acceptable. Visit a vet if symptoms worsen.");

  // Confidence is omitted entirely when there is no model result, and an
  // offline estimate says so in the exported text itself.
  const confidenceLine = confidence === null
    ? ""
    : `${pickLang("Confidence", "විශ්වාසය", "நம்பகத்தன்மை")}: ${confidence}%\n`;
  const offlineLine = data?.offline
    ? `${pickLang("Note: the AI service was unreachable. This is an offline estimate, not a model prediction.", "සටහන: AI සේවාව ළඟා විය නොහැකි විය. මෙය දේශීය ඇස්තමේන්තුවකි, ආකෘති පුරෝකථනයක් නොවේ.", "குறிப்பு: AI சேவையை அணுக முடியவில்லை. இது உள்ளூர் மதிப்பீடு, மாதிரிக் கணிப்பு அல்ல.")}\n`
    : "";
  const symptomsLine = localizedSymptoms.length
    ? localizedSymptoms.join(", ")
    : pickLang("none selected (vital signs only)", "තෝරා නැත (ලක්ෂණ පමණි)", "தேர்ந்தெடுக்கப்படவில்லை (உயிர் அறிகுறிகள் மட்டும்)");
  const reportText = `${language === "si" ? "සුරතලා" : language === "ta" ? "செல்லப்பிராணி" : "Pet"}: ${pet.name}\n${language === "si" ? "රෝග රටාව" : language === "ta" ? "நோய் முறை" : "Disease pattern"}: ${finding}\n${language === "si" ? "අවදානම" : language === "ta" ? "அபாயம்" : "Risk"}: ${riskLevel}\n${language === "si" ? "අවදානම් ලකුණු" : language === "ta" ? "அபாய மதிப்பு" : "Risk score"}: ${riskScore}/100\n${confidenceLine}${offlineLine}${language === "si" ? "රෝග ලක්ෂණ" : language === "ta" ? "அறிகுறிகள்" : "Symptoms"}: ${symptomsLine}\n${language === "si" ? "වෙට් උපදෙස්" : language === "ta" ? "வெட் ஆலோசனை" : "Vet advice"}: ${vetAdvice}\n${language === "si" ? "සටහන්" : language === "ta" ? "குறிப்புகள்" : "Notes"}: ${data?.notes ?? "N/A"}`;

  async function shareReport() {
    if (navigator.share) {
      await navigator.share({ title: `${pet.name} Prediction Report`, text: reportText });
      return;
    }
    await navigator.clipboard.writeText(reportText);
  }

  function saveReport() {
    const blob = new Blob([reportText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${pet.name.toLowerCase()}-prediction-report.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // ── Layout figures (only what the check and the app really know) ──
  const isCat = String(pet.species).toLowerCase() === "cat";
  const SpeciesIcon = isCat ? Cat : Dog;
  const isFemale = pet.sex === "female";
  const ageText = pet.age ? `${pet.age} ${tr("yearsWord")}` : "";
  const riskKey = riskLevel === "HIGH RISK" ? "high" : riskLevel === "MODERATE RISK" ? "moderate" : "low";
  const riskLook = RISK[riskKey];
  const riskTone = riskKey === "high"
    ? { box: "bg-danger-light", ring: "bg-danger/15 text-danger-fg", text: "text-danger-fg", bar: "bg-danger" }
    : riskKey === "moderate"
      ? { box: "bg-[#fff6e8] dark:bg-warning/10", ring: "bg-[#fde9c8] text-[#c2700c] dark:bg-warning/20 dark:text-warning-fg", text: "text-[#c2700c] dark:text-warning-fg", bar: "bg-[#f29a1f] dark:bg-warning" }
      : { box: "bg-[#eef8f4] dark:bg-success/10", ring: "bg-[#d5efe4] text-[#17734f] dark:bg-success/20 dark:text-success-fg", text: "text-[#17734f] dark:text-success-fg", bar: "bg-success" };
  const diseases = result?.predicted_diseases ?? [];
  const top = diseases[0];
  const topInfo = conditionInfo(top?.disease, language);
  const TopIcon = topInfo?.icon ?? Stethoscope;
  const topPct = top ? Math.round(top.probability * 100) : null;
  const others = diseases.slice(1);
  const shownOthers = showAllConditions ? others : others.slice(0, 2);
  // A condition's share of the model's probability, in words. It is a match
  // strength, not a separate risk level, so it never reuses the risk colours.
  const matchWord = (p: number) => (p >= 0.5
    ? pickLang("Strong match", "ප්‍රබල ගැළපීමකි", "வலுவான பொருத்தம்")
    : p >= 0.25
      ? pickLang("Possible", "විය හැක", "சாத்தியம்")
      : pickLang("Less likely", "අඩු ඉඩකඩ", "குறைந்த சாத்தியம்"));
  const OTHER_TONES = ["bg-[#e6f0fb] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg", "bg-[#f1ecff] text-[#6c4fd8] dark:bg-primary/15 dark:text-primary", "bg-[#e9f6f1] text-[#17734f] dark:bg-success/15 dark:text-success-fg"];
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const nextAppt = (appts ?? [])
    .filter((a) => a.petId === pet.id && a.status !== "cancelled" && a.datetime && new Date(a.datetime).getTime() > Date.now())
    .sort((a, b) => (a.datetime ?? "").localeCompare(b.datetime ?? ""))[0];
  const nextApptClinic = nextAppt ? apptClinics.find((c) => c.id === nextAppt.clinicId)?.name : undefined;
  const lowCertainty = (top?.probability ?? 1) < 0.3;
  const meaning = riskKey === "high"
    ? pickLang("The AI found signs that may need prompt attention. Please contact a vet soon and keep a close eye on your pet.", "ඉක්මන් අවධානය අවශ්‍ය විය හැකි ලක්ෂණ AI හඳුනා ගත්තේය. කරුණාකර ඉක්මනින් පශු වෛද්‍යවරයෙකු අමතා ඔබේ සුරතලා හොඳින් නිරීක්ෂණය කරන්න.", "உடனடி கவனம் தேவைப்படக்கூடிய அறிகுறிகளை AI கண்டது. விரைவில் கால்நடை மருத்துவரைத் தொடர்புகொண்டு உங்கள் செல்லப்பிராணியை நன்கு கவனியுங்கள்.")
    : riskKey === "moderate"
      ? pickLang("The AI found some possible conditions with moderate risk level. Please follow the advice below and keep an eye on your pet's symptoms.", "AI මධ්‍යම අවදානම් මට්ටමක ඇති විය හැකි තත්ත්ව කිහිපයක් හඳුනා ගත්තේය. පහත උපදෙස් අනුගමනය කර ඔබේ සුරතලාගේ රෝග ලක්ෂණ නිරීක්ෂණය කරන්න.", "AI நடுத்தர அபாய நிலையில் சில சாத்தியமான நிலைமைகளைக் கண்டது. கீழே உள்ள ஆலோசனையைப் பின்பற்றி உங்கள் செல்லப்பிராணியின் அறிகுறிகளைக் கவனியுங்கள்.")
      : pickLang("The AI found a low risk level. Keep watching your pet at home and check again if anything changes.", "AI අඩු අවදානම් මට්ටමක් හඳුනා ගත්තේය. නිවසේදී ඔබේ සුරතලා නිරීක්ෂණය කර යමක් වෙනස් වුවහොත් නැවත පරීක්ෂා කරන්න.", "AI குறைந்த அபாய நிலையைக் கண்டது. வீட்டில் உங்கள் செல்லப்பிராணியைக் கவனித்து, ஏதேனும் மாறினால் மீண்டும் சோதியுங்கள்.");
  const urgentSigns = [
    pickLang("Repeated vomiting", "නැවත නැවත වමනය", "தொடர்ச்சியான வாந்தி"),
    pickLang("No appetite for 24h+", "පැය 24කට වඩා ආහාර රුචිය නැතිවීම", "24 மணிநேரத்திற்கு மேல் பசியின்மை"),
    pickLang("Lethargy or weakness", "අලසකම හෝ දුර්වලතාව", "சோம்பல் அல்லது பலவீனம்"),
    pickLang("Trouble breathing", "හුස්ම ගැනීමේ අපහසුතාව", "மூச்சு விடுவதில் சிரமம்"),
  ];
  const card = "rounded-[20px] border border-[#e3efea] bg-surface p-5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border";
  const sub = "mt-0.5 text-[13px] text-accent-subtle";
  const profileTabs: Array<{ key: string; icon: LucideIcon; label: string }> = [
    { key: "overview", icon: Home, label: tr("tabOverview") },
    { key: "records", icon: ClipboardList, label: tr("tabHealthRecords") },
    { key: "vaccinations", icon: Syringe, label: tr("vaccinationsTitle") },
    { key: "appointments", icon: Calendar, label: tr("appointments") },
    { key: "sharing", icon: ShieldCheck, label: tr("tabSharing") },
  ];
  const openDetails = () => { setShowDetails(true); window.setTimeout(() => document.getElementById("detailed-report")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };

  const body = (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (onBack ? onBack() : navigate(`/pets/profile/${pet.id}`))} aria-label={tr("back")} className="flex h-10 w-10 items-center justify-center rounded-full text-[#0e3b43] transition-colors hover:bg-surface-secondary dark:text-accent">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-2xl">{pickLang("Health check result", "සෞඛ්‍ය පරීක්ෂා ප්‍රතිඵලය", "சுகாதாரச் சோதனை முடிவு")}</h1>
      </div>

      {data?.offline ? (
        <div className="rounded-xl border border-warning-fg/30 bg-warning-light px-3 py-2 text-sm text-warning-fg">
          {pickLang("AI service was unreachable. This is an offline estimate, not a model prediction.", "AI සේවාව ළඟා විය නොහැකි විය. මෙය දේශීය ඇස්තමේන්තුවකි.", "AI சேவையை அணுக முடியவில்லை. இது உள்ளூர் மதிப்பீடு.")}
        </div>
      ) : null}

      {/* Grid per "Modern Pet Health Dashboard.png": on wide screens three
          columns, with the advice column beside the hero and tabs and the
          care recommendations under the overview tiles and advice. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_400px]">
          {/* Hero */}
          <section className="relative isolate overflow-hidden lg:col-span-2 xl:col-start-1 xl:col-end-3 xl:row-start-1 rounded-[20px] border border-[#e3efea] bg-gradient-to-r from-surface via-surface to-[#e9f6f0] p-4 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border dark:to-surface-secondary sm:p-5">
            <BannerDecor shapesOnly />
            <PawPrint aria-hidden="true" className="absolute right-[24%] top-[45%] -z-10 hidden h-8 w-8 rotate-12 fill-current text-primary/[0.10] md:block" />
            <PawPrint aria-hidden="true" className="absolute bottom-8 right-[6%] -z-10 hidden h-7 w-7 -rotate-12 fill-current text-primary/[0.10] md:block" />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <div className="h-32 w-full shrink-0 overflow-hidden rounded-2xl shadow-sm sm:h-[136px] sm:w-[176px]">
                {pet.photoDataUrl ? (
                  <img src={pet.photoDataUrl} alt={pet.name} className="h-full w-full object-cover" />
                ) : (
                  <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}>
                    <SpeciesIcon className="h-16 w-16" strokeWidth={1.5} />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-[26px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent">
                    <span className="truncate">{pet.name}</span>
                    <button type="button" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} aria-label={tr("editProfile")} className="rounded-full p-2 text-[#0e3b43] transition-colors hover:bg-surface-secondary hover:text-primary dark:text-accent"><Pencil className="h-4 w-4" /></button>
                  </h2>
                  <span className={cn("inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold", riskLook.cls)}><riskLook.icon className="h-[18px] w-[18px]" />{riskWord}</span>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[15px] text-[#0e3b43] dark:text-accent">
                  <span className="inline-flex items-center gap-1.5"><SpeciesIcon className="h-[18px] w-[18px]" strokeWidth={1.7} />{tr(isCat ? "cat" : "dog")}</span>
                  {pet.sex ? <span className="inline-flex items-center gap-1.5">{isFemale ? <Venus className="h-[18px] w-[18px]" strokeWidth={1.7} /> : <Mars className="h-[18px] w-[18px]" strokeWidth={1.7} />}{isFemale ? tr("female") : tr("male")}</span> : null}
                  {ageText ? <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.7} />{ageText}</span> : null}
                  {pet.weightKg ? <span className="inline-flex items-center gap-1.5"><Scale className="h-[18px] w-[18px]" strokeWidth={1.7} />{pet.weightKg} kg</span> : null}
                </p>
                {confidence !== null ? (
                  <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#dff4ec] px-3.5 py-1.5 text-[13px] font-medium text-[#17734f] dark:bg-success/15 dark:text-success-fg">
                    <ShieldCheck className="h-4 w-4" />{pickLang("Confidence", "විශ්වාසය", "நம்பகத்தன்மை")} {confidence}%
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          {/* Tabs: this page is the pet's overview of one check; the others open the pet profile. */}
          <div role="tablist" aria-label={pet.name} className="flex h-fit lg:col-span-2 xl:col-start-1 xl:col-end-3 xl:row-start-2 gap-1 overflow-x-auto rounded-2xl border border-[#e3efea] bg-surface p-1.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border">
            {profileTabs.map((tab) => {
              const active = tab.key === "overview";
              return (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => (active ? undefined : navigate(`/pets/profile/${pet.id}?section=${tab.key}`))}
                  className={cn(
                    "inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] transition-colors sm:px-5",
                    active ? "bg-[#1b6f5e] font-semibold text-white dark:bg-primary" : "text-[#0e3b43] hover:bg-surface-secondary hover:text-primary dark:text-accent-muted",
                  )}
                >
                  <tab.icon className="h-[18px] w-[18px]" />{tab.label}
                </button>
              );
            })}
          </div>

        <aside className="min-w-0 space-y-5 lg:col-span-2 xl:col-span-1 xl:col-start-3 xl:row-start-1 xl:row-end-4">
          <section className={cn("rounded-[20px] border p-5", riskKey === "high" ? "border-danger-fg/20 bg-danger-light" : riskKey === "moderate" ? "border-[#f6dfb5] bg-[#fff7ea] dark:border-warning/20 dark:bg-warning/10" : "border-[#cfeadd] bg-[#eef8f4] dark:border-success/20 dark:bg-success/10")}>
            <button type="button" onClick={() => setMeaningOpen((v) => !v)} aria-expanded={meaningOpen} className="flex w-full items-start gap-3 text-left">
              <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", riskTone.ring)}><AlertTriangle className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[16px] font-semibold", riskTone.text)}>{pickLang("What this means", "මෙහි අර්ථය", "இதன் அர்த்தம்")}</span>
                <span className="mt-1 block text-sm text-accent-muted">{meaning}</span>
              </span>
              <ChevronDown className={cn("mt-1 h-5 w-5 shrink-0 text-accent-subtle transition-transform", meaningOpen && "rotate-180")} />
            </button>
            {meaningOpen ? (
              <div className="mt-3 space-y-2 border-t border-black/5 pt-3 text-sm text-accent-muted dark:border-white/10">
                {confidence !== null ? (
                  <p>{pickLang(`The AI is ${confidence}% confident in this risk level. The higher this number, the more clearly your answers matched a known pattern.`, `AI මෙම අවදානම් මට්ටම ගැන ${confidence}% විශ්වාසයෙන් සිටී. මෙම අගය වැඩි වන තරමට ඔබේ පිළිතුරු දන්නා රටාවකට ගැළපේ.`, `இந்த அபாய நிலையில் AI ${confidence}% நம்பிக்கையுடன் உள்ளது. இந்த எண் அதிகமாக இருக்கும் அளவுக்கு உங்கள் பதில்கள் அறியப்பட்ட முறையுடன் பொருந்துகின்றன.`)}</p>
                ) : null}
                <p>{pickLang("This is decision support, not a diagnosis. Only a vet can examine your pet and confirm what is wrong.", "මෙය තීරණ සහායකි, රෝග විනිශ්චයක් නොවේ. ඔබේ සුරතලා පරීක්ෂා කර ගැටලුව තහවුරු කළ හැක්කේ පශු වෛද්‍යවරයෙකුට පමණි.", "இது முடிவெடுக்க உதவும் ஆதரவே, நோயறிதல் அல்ல. கால்நடை மருத்துவர் மட்டுமே உங்கள் செல்லப்பிராணியைப் பரிசோதித்து உறுதிப்படுத்த முடியும்.")}</p>
              </div>
            ) : null}
          </section>

          <section className={card}>
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f2ec] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><CalendarCheck className="h-5 w-5" /></span>
              <div className="min-w-0">
                <h3 className="text-[16px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Recommended next step", "නිර්දේශිත ඊළඟ පියවර", "பரிந்துரைக்கப்பட்ட அடுத்த படி")}</h3>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-accent-muted"><Calendar className="mt-0.5 h-4 w-4 shrink-0" />{vetAdvice}</p>
                {agent?.urgency_hours != null ? (
                  <p className="mt-1 flex items-start gap-1.5 text-sm text-accent-muted"><Clock className="mt-0.5 h-4 w-4 shrink-0" />{pickLang(`Seek veterinary advice within ${agent.urgency_hours} hours.`, `පැය ${agent.urgency_hours}ක් ඇතුළත පශු වෛද්‍ය උපදෙස් ලබාගන්න.`, `${agent.urgency_hours} மணிநேரத்திற்குள் கால்நடை ஆலோசனை பெறவும்.`)}</p>
                ) : null}
              </div>
            </div>
            <div className="mt-4 space-y-2.5">
              <Button size="lg" className="w-full rounded-xl" onClick={() => navigate("/pets?tab=clinics")}>
                <CalendarDays />{riskKey === "high" ? pickLang("Find a vet now", "දැන්ම පශු වෛද්‍යවරයෙකු සොයන්න", "இப்போதே கால்நடை மருத்துவரைக் கண்டறியவும்") : pickLang("Find a vet", "පශු වෛද්‍යවරයෙකු සොයන්න", "கால்நடை மருத்துவரைக் கண்டறியவும்")}
              </Button>
              <Button size="lg" variant="secondary" className="w-full rounded-xl" onClick={() => void shareReport().catch(() => undefined)}><Share2 />{pickLang("Share report", "වාර්තාව බෙදාගන්න", "அறிக்கையைப் பகிரவும்")}</Button>
            </div>
          </section>

        </aside>

          {/* Closest match. "Closest match", not "most likely": this is decision
              support, and a bold single name overstates what the model knows. */}
          <div className="min-w-0 space-y-5 xl:col-start-1 xl:row-start-3 xl:row-end-5">
            <section className={card}>
              <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Closest match", "ආසන්නතම ගැළපීම", "மிக நெருக்கமான பொருத்தம்")}</h3>
              <p className={sub}>{pickLang("Based on the AI analysis of your pet's symptoms", "ඔබේ සුරතලාගේ රෝග ලක්ෂණවල AI විශ්ලේෂණය මත", "உங்கள் செல்லப்பிராணியின் அறிகுறிகளின் AI பகுப்பாய்வின் அடிப்படையில்")}</p>

              <div className={cn("mt-4 rounded-2xl border border-[#f3e3c6] p-4 dark:border-border", riskTone.box)}>
                <div className="flex items-start gap-3.5">
                  <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", riskTone.ring)}><TopIcon className="h-6 w-6" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[17px] font-semibold text-[#0e3b43] dark:text-accent">{finding}</p>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", riskLook.cls)}>{riskWord}</span>
                    </div>
                    {topInfo ? <p className="mt-1 text-sm text-accent-muted">{topInfo.text}</p> : null}
                    {lowCertainty ? (
                      <p className="mt-1 text-xs text-accent-subtle">{pickLang("Low certainty: several conditions are similarly likely. A vet can tell them apart.", "අඩු නිශ්චිතභාවය: තත්ත්ව කිහිපයක් සමානව ඉඩ ඇත. පශු වෛද්‍යවරයෙකුට ඒවා වෙන්කර හඳුනාගත හැක.", "குறைந்த உறுதித்தன்மை: பல நிலைமைகள் ஒரே அளவு சாத்தியம். கால்நடை மருத்துவர் அவற்றை வேறுபடுத்த முடியும்.")}</p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xl font-bold tabular-nums text-[#0e3b43] dark:text-accent">{riskScore}/100</p>
                    <p className="text-xs text-accent-subtle">{pickLang("Risk score", "අවදානම් ලකුණු", "அபாய மதிப்பு")}</p>
                  </div>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface/80 dark:bg-surface-tertiary">
                  <div className={cn("h-full rounded-full", riskTone.bar)} style={{ width: `${Math.min(100, riskScore)}%` }} />
                </div>
              </div>

              {others.length ? (
                <>
                  <div className="mt-5 flex items-center justify-between">
                    <p className="text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Other possible conditions", "වෙනත් විය හැකි තත්ත්ව", "பிற சாத்தியமான நிலைமைகள்")}</p>
                    {others.length > 2 ? (
                      <Button variant="tertiary" size="sm" className="py-2" onClick={() => setShowAllConditions((v) => !v)}>
                        {showAllConditions ? pickLang("Show less", "අඩුවෙන් පෙන්වන්න", "குறைவாகக் காட்டு") : pickLang("View all", "සියල්ල බලන්න", "அனைத்தையும் பார்")}
                      </Button>
                    ) : null}
                  </div>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {shownOthers.map((item, index) => {
                      const Icon = conditionInfo(item.disease, language)?.icon ?? Stethoscope;
                      const pct = Math.round(item.probability * 100);
                      return (
                        <div key={item.disease} className="rounded-2xl border border-[#e3efea] p-3.5 dark:border-border">
                          <div className="flex items-start gap-3">
                            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", OTHER_TONES[index % OTHER_TONES.length])}><Icon className="h-5 w-5" /></span>
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{item.disease_localized || item.disease}</p>
                              <span className="mt-1 inline-block rounded-full bg-surface-secondary px-2 py-0.5 text-xs text-accent-muted">{matchWord(item.probability)}</span>
                            </div>
                          </div>
                          <p className="mt-2 text-right text-[14px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent">{pct}%</p>
                          <p className="text-right text-xs text-accent-subtle">{pickLang("Likelihood", "ඉඩකඩ", "சாத்தியக்கூறு")}</p>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary">
                            <div className="h-full rounded-full bg-[#1b6f5e] dark:bg-primary" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </section>

            <button type="button" onClick={() => (showDetails ? setShowDetails(false) : openDetails())} aria-expanded={showDetails} className={cn(card, "flex w-full items-center gap-3.5 text-left transition-colors hover:border-primary/40")}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-[#0e3b43] dark:text-accent"><FileText className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Detailed report", "සවිස්තර වාර්තාව", "விரிவான அறிக்கை")}</span>
                <span className="block text-xs text-accent-subtle">{pickLang("View the full AI analysis and how it was reached", "සම්පූර්ණ AI විශ්ලේෂණය සහ එය ලැබුණු ආකාරය බලන්න", "முழு AI பகுப்பாய்வையும் அது எப்படி வந்தது என்பதையும் பார்க்கவும்")}</span>
              </span>
              <ChevronRight className={cn("h-5 w-5 shrink-0 text-accent-subtle transition-transform", showDetails && "rotate-90")} />
            </button>
          </div>

          {/* Health overview tiles */}
          <section className={cn(card, "h-fit min-w-0 xl:col-start-2 xl:row-start-3")}>
            <h3 className="text-[16px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Your pet's health overview", "ඔබේ සුරතලාගේ සෞඛ්‍ය දළ විශ්ලේෂණය", "உங்கள் செல்லப்பிராணியின் சுகாதார மேலோட்டம்")}</h3>
            <p className={sub}>{pickLang("Summary of key results from the health check", "සෞඛ්‍ය පරීක්ෂාවේ ප්‍රධාන ප්‍රතිඵල සාරාංශය", "சுகாதாரச் சோதனையின் முக்கிய முடிவுகளின் சுருக்கம்")}</p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#e3efea] p-3.5 dark:border-border">
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#17734f] dark:text-success-fg"><Heart className="h-4 w-4" />{pickLang("Condition likelihood", "තත්ත්වයේ ඉඩකඩ", "நிலைமையின் சாத்தியக்கூறு")}</p>
                <p className="mt-1.5 truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{topPct !== null ? finding : "—"}</p>
                <p className="text-right text-[14px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent">{topPct !== null ? `${topPct}%` : "—"}</p>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary"><div className={cn("h-full rounded-full", riskTone.bar)} style={{ width: `${topPct ?? 0}%` }} /></div>
              </div>
              <div className={cn("rounded-2xl p-3.5", riskTone.box)}>
                <p className={cn("flex items-center gap-1.5 text-xs font-medium", riskTone.text)}><AlertTriangle className="h-4 w-4" />{tr("riskLevel")}</p>
                <p className={cn("mt-1.5 text-[15px] font-semibold", riskTone.text)}>{tr(`riskWord_${riskKey}`)}</p>
                <p className="mt-1 text-xs text-accent-subtle">{riskScore}/100 · {pickLang("based on AI analysis", "AI විශ්ලේෂණය මත", "AI பகுப்பாய்வின் அடிப்படையில்")}</p>
              </div>
              <div className="rounded-2xl border border-[#e3efea] p-3.5 dark:border-border">
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#17734f] dark:text-success-fg"><Target className="h-4 w-4" />{pickLang("Confidence", "විශ්වාසය", "நம்பகத்தன்மை")}</p>
                <p className="mt-1.5 text-[15px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent">{confidence !== null ? `${confidence}%` : pickLang("Not available", "නොමැත", "கிடைக்கவில்லை")}</p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary"><div className="h-full rounded-full bg-success" style={{ width: `${confidence ?? 0}%` }} /></div>
              </div>
              <div className="rounded-2xl bg-[#f3f0ff] p-3.5 dark:bg-primary/10">
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#4c3fa8] dark:text-primary"><CalendarDays className="h-4 w-4" />{tr("nextAppointment")}</p>
                {appts === null ? (
                  <Skeleton className="mt-2 h-9 rounded-lg" />
                ) : nextAppt?.datetime ? (
                  <>
                    <p className="mt-1.5 text-[15px] font-semibold text-[#4c3fa8] dark:text-primary">{new Date(nextAppt.datetime).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</p>
                    {nextApptClinic ? <p className="mt-0.5 truncate text-xs text-[#4c3fa8]/80 dark:text-primary/80">{nextApptClinic}</p> : null}
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-[15px] font-semibold text-[#4c3fa8] dark:text-primary">{tr("psNoneBooked")}</p>
                    <button type="button" onClick={() => navigate("/pets?tab=clinics")} className="py-1 text-xs font-medium text-[#4c3fa8] underline-offset-2 hover:underline dark:text-primary">{pickLang("Book a visit", "හමුවක් වෙන් කරන්න", "வருகையைப் பதிவுசெய்")}</button>
                  </>
                )}
              </div>
            </div>
          </section>
          {/* Care recommendations */}
          <section className={cn(card, "h-fit min-w-0 lg:col-span-2 xl:col-start-2 xl:col-end-4 xl:row-start-4")}>
            <div className="flex items-start gap-3">
              <Lightbulb className="mt-0.5 h-6 w-6 shrink-0 text-[#0e3b43] dark:text-accent" strokeWidth={1.8} />
              <div>
                <h3 className="text-[16px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Care recommendations", "රැකවරණ නිර්දේශ", "பராமரிப்பு பரிந்துரைகள்")}</h3>
                <p className={sub}>{pickLang("Things you can do while waiting for the vet", "පශු වෛද්‍යවරයා එනතුරු ඔබට කළ හැකි දේ", "கால்நடை மருத்துவருக்காகக் காத்திருக்கும்போது செய்யக்கூடியவை")}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3 sm:divide-x sm:divide-border [&>*]:sm:px-3 [&>*:first-child]:sm:pl-0">
              <div className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f2ec] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary"><Home className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Home care", "නිවසේ රැකවරණය", "வீட்டுப் பராமரிப்பு")}</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-accent-muted">{remedies.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
              </div>
              <div className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-light text-danger-fg"><AlertTriangle className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Watch for urgent signs", "හදිසි ලක්ෂණ ගැන අවධානයෙන් සිටින්න", "அவசர அறிகுறிகளைக் கவனியுங்கள்")}</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-accent-muted">{urgentSigns.map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              </div>
              <div className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6f0fb] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg"><Info className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0e3b43] dark:text-accent">{pickLang("When to go immediately", "වහාම යා යුත්තේ කවදාද", "உடனே எப்போது செல்ல வேண்டும்")}</p>
                  <p className="mt-1 text-xs text-accent-muted">{pickLang("If symptoms get worse, or you see any urgent sign, seek emergency veterinary care right away.", "රෝග ලක්ෂණ උග්‍ර වුවහොත් හෝ හදිසි ලක්ෂණයක් දුටුවහොත් වහාම හදිසි පශු වෛද්‍ය ප්‍රතිකාර ලබා ගන්න.", "அறிகுறிகள் மோசமானால் அல்லது ஏதேனும் அவசர அறிகுறி தென்பட்டால் உடனே அவசர கால்நடை சிகிச்சையை நாடுங்கள்.")}</p>
                </div>
              </div>
            </div>
          </section>
      </div>

      <Disclaimer />

      {showDetails ? (
        <section id="detailed-report" className={cn(card, "scroll-mt-24 space-y-5")}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Detailed report", "සවිස්තර වාර්තාව", "விரிவான அறிக்கை")}</h3>
            {result ? <span className="text-xs text-accent-faint">{result.model_version}</span> : null}
          </div>

          {diseases.length ? (
            <div>
              <h4 className="text-base font-semibold text-accent">{pickLang("Predicted conditions", "පුරෝකථනය කළ තත්ත්ව", "கணிக்கப்பட்ட நிலைமைகள்")}</h4>
              <div className="mt-3 space-y-3">
                {diseases.map((item) => (
                  <div key={item.disease}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-accent">{item.disease_localized || item.disease}</span>
                      <span className="text-accent-subtle">{Math.round(item.probability * 100)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(item.probability * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {result?.ontology_links?.length ? (
            <div className="border-t border-border pt-5">
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-accent">{pickLang("What these symptoms can point to", "මෙම රෝග ලක්ෂණ පෙන්නුම් කළ හැකි දේ", "இந்த அறிகுறிகள் எதைக் குறிக்கலாம்")}</summary>
                <p className="mt-2 text-xs text-accent-faint">{pickLang("General facts from our veterinary reference. They're the same for any pet with these symptoms. This is background reading, not a result for your pet.", "අපගේ පශු වෛද්‍ය යොමුවෙන් සාමාන්‍ය කරුණු. මෙම රෝග ලක්ෂණ ඇති ඕනෑම සතෙකුට එකම වේ. මෙය පසුබිම් තොරතුරු මිස ඔබේ සුරතලාගේ ප්‍රතිඵලයක් නොවේ.", "எமது கால்நடை மருத்துவக் குறிப்பிலிருந்து பொதுவான தகவல்கள். இந்த அறிகுறிகள் உள்ள எந்தச் செல்லப்பிராணிக்கும் ஒரே மாதிரி. இது பின்னணித் தகவலே, உங்கள் செல்லப்பிராணியின் முடிவு அல்ல.")}</p>
                <ul className="mt-3 space-y-2 text-sm text-accent-subtle">
                  {result.ontology_links.slice(0, 5).map((link) => {
                    const symptom = link.symptom_localized || link.symptom;
                    const disease = link.disease_localized || link.disease;
                    const strength = link.weight >= 0.75
                      ? pickLang("Common sign", "සුලභ ලක්ෂණයකි", "பொதுவான அறிகுறி")
                      : link.weight >= 0.55
                        ? pickLang("Sometimes a sign", "සමහර විට ලක්ෂණයකි", "சில வேளை அறிகுறி")
                        : pickLang("Occasionally a sign", "කලාතුරකින් ලක්ෂණයකි", "அரிதாக அறிகுறி");
                    return (
                      <li key={`${link.symptom}-${link.disease}`} className="flex items-center justify-between gap-2">
                        <span>{pickLang(`${symptom} can be a sign of `, `${symptom} යනු `, `${symptom} `)}<span className="font-medium text-accent">{disease}</span>{pickLang("", " හි ලක්ෂණයක් විය හැක", " இன் அறிகுறியாக இருக்கலாம்")}</span>
                        <Badge variant="info">{strength}</Badge>
                      </li>
                    );
                  })}
                </ul>
              </details>
            </div>
          ) : null}
          {topFeatures.length ? (
            <div className="border-t border-border pt-5">
              <h3 className="text-base font-semibold text-accent">{pickLang("What led to this result", "මෙම ප්‍රතිඵලයට හේතු වූ දේ", "இந்த முடிவுக்கு வழிவகுத்தவை")}</h3>
              <p className="mt-1 text-xs text-accent-faint">{pickLang("The answers you gave that mattered most. A longer bar means it mattered more.", "ඔබ දුන් පිළිතුරු අතරින් වඩාත්ම වැදගත් වූ ඒවා. දිගු තීරුවක් යනු එය වඩාත් වැදගත් වූ බවයි.", "நீங்கள் அளித்த பதில்களில் மிக முக்கியமானவை. நீளமான பட்டை என்பது அது அதிகம் பாதித்தது என்பதாகும்.")}</p>
              <div className="mt-3 space-y-3">
                {topFeatures.map((f, index) => {
                  // Bar length carries the magnitude; the raw value is a log-odds
                  // contribution, so printing it invited reading "+0.25" as a
                  // probability. Kept in `title` for the demo / thesis walkthrough.
                  const share = Math.round((Math.abs(f.weight) / maxFeatureWeight) * 100);
                  const tag = index === 0
                    ? pickLang("Biggest reason", "ප්‍රධානතම හේතුව", "முக்கியக் காரணம்")
                    : f.weight >= 0
                      ? pickLang("Also mattered", "මෙයද වැදගත් විය", "இதுவும் முக்கியம்")
                      : pickLang("Points the other way", "විරුද්ධ දෙසට යොමු කරයි", "எதிர்த் திசையில்");
                  return (
                    <div key={`${f.field ?? ""}:${f.value ?? ""}:${f.feature}`} title={`${f.weight >= 0 ? "+" : "−"}${Math.abs(f.weight).toFixed(3)}`}>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-accent">{getFactorLabel(f)}</span>
                        <span className={`shrink-0 text-xs ${f.weight >= 0 ? "text-success-fg" : "text-accent-subtle"}`}>{tag}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary dark:bg-neutral-800">
                        <div
                          className={`h-full rounded-full ${f.weight >= 0 ? "bg-success-fg" : "bg-neutral-400 dark:bg-neutral-500"}`}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          <div className="border-t border-border pt-5">
            <h3 className="text-base font-semibold text-accent">{language === "si" ? "විශ්ලේෂණය කළ රෝග ලක්ෂණ" : language === "ta" ? "பகுப்பாய்வு செய்யப்பட்ட அறிகுறிகள்" : "Symptoms analysed"}</h3>
            {/* Never invent symptoms here. This used to fall back to a fixed
                "Stiff gait / Reduced activity / Climbing difficulty" list, which
                showed clinical input the owner never reported. */}
            <div className="mt-3 flex flex-wrap gap-2">
              {localizedSymptoms.length ? (
                localizedSymptoms.map((symptom) => (
                  <span key={symptom} className="rounded-full border border-border px-3 py-1 text-sm text-accent dark:border-neutral-700 dark:bg-neutral-950">{symptom}</span>
                ))
              ) : (
                <p className="text-sm text-accent-faint">{pickLang("No symptoms were ticked, so this assessment used the vital signs you reported.", "රෝග ලක්ෂණ තෝරා නොමැත. මෙම තක්සේරුව ඔබ වාර්තා කළ ලක්ෂණ භාවිතා කළේය.", "அறிகுறிகள் எதுவும் தேர்ந்தெடுக்கப்படவில்லை. இந்த மதிப்பீடு நீங்கள் தெரிவித்த உயிர் அறிகுறிகளைப் பயன்படுத்தியது.")}</p>
              )}
            </div>
          </div>
          {result ? (
            <div className="border-t border-border pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-accent">{language === "si" ? "AI නියෝජිත මඟපෙන්වීම" : language === "ta" ? "AI முகவர் வழிகாட்டுதல்" : "AI guidance"}</h3>
                {agent?.degraded ? <Badge variant="warning">{language === "si" ? "නීති මාදිලිය" : language === "ta" ? "விதி முறை" : "Rule-based mode"}</Badge> : null}
              </div>

              {agentLoading ? (
                <p className="mt-3 text-sm text-accent-subtle">{language === "si" ? "මඟපෙන්වීම ජනනය කරමින්..." : language === "ta" ? "வழிகாட்டுதல் உருவாக்கப்படுகிறது..." : "Generating personalized guidance..."}</p>
              ) : agent ? (
                <div className="mt-3 space-y-3">
                  {agent.urgency_hours != null ? (
                    <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${agent.urgency_hours <= 24 ? "border-danger-fg/30 bg-danger-light text-danger-fg" : agent.urgency_hours <= 72 ? "border-warning-fg/30 bg-warning-light text-warning-fg" : "border-success-fg/30 bg-success-light text-success-fg"}`}>
                      <AlertTriangle className="mt-0.5 h-4 w-4" />
                      <span>
                        {language === "si" ? `පැය ${agent.urgency_hours}ක් ඇතුළත පශු වෛද්‍ය උපදෙස් ලබාගන්න.` : language === "ta" ? `${agent.urgency_hours} மணிநேரத்திற்குள் கால்நடை ஆலோசனை பெறவும்.` : `Seek veterinary advice within ${agent.urgency_hours} hours.`}
                      </span>
                    </div>
                  ) : null}

                  {agent.image_findings ? (
                    <div className="rounded-xl border border-info/40 bg-info-light px-3 py-2 text-sm text-accent-muted dark:border-info/30 dark:bg-primary/10 dark:text-neutral-200">
                      <span className="font-medium text-accent dark:text-white">{language === "si" ? "ඡායාරූප විශ්ලේෂණය: " : language === "ta" ? "புகைப்பட பகுப்பாய்வு: " : "Photo analysis: "}</span>
                      {agent.image_findings}
                    </div>
                  ) : null}

                  {agent.recommendations.map((rec, index) => (
                    <div key={index} className="rounded-xl border border-border p-3 text-sm dark:border-neutral-700">
                      <div className="flex items-center gap-2">
                        <Badge variant={rec.type === "emergency" ? "danger" : rec.type === "vet_visit" ? "warning" : rec.type === "vaccination" ? "info" : "success"}>
                          {rec.type.replace("_", " ")}
                        </Badge>
                        {rec.title ? <span className="font-medium text-accent">{rec.title}</span> : null}
                      </div>
                      <p className="mt-2 text-accent-subtle">{rec.message}</p>
                    </div>
                  ))}

                  {agent.clinic_suggestions?.length ? (
                    <div>
                      <p className="text-sm font-medium text-accent">{language === "si" ? "යෝජිත ක්ලිනික්" : language === "ta" ? "பரிந்துரைக்கப்பட்ட கிளினிக்குகள்" : "Suggested clinics"}</p>
                      <div className="mt-2 space-y-2">
                        {agent.clinic_suggestions.map((clinic) => (
                          <button key={clinic.id} onClick={() => navigate("/pets?tab=clinics")} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition hover:border-primary ${clinic.recommended ? "border-primary bg-info-light dark:bg-primary/10" : "border-border dark:border-neutral-700"}`}>
                            <span>
                              <span className="flex items-center gap-2 font-medium text-accent">
                                {clinic.name}
                                {clinic.recommended ? <Badge variant="info">{language === "si" ? "නිර්දේශිත" : language === "ta" ? "பரிந்துரைக்கப்பட்டது" : "Recommended"}</Badge> : null}
                                {clinic.external ? <Badge variant="outline">{language === "si" ? "වේදිකාවේ නොමැත" : language === "ta" ? "தளத்தில் இல்லை" : "Not on platform"}</Badge> : null}
                              </span>
                              <span className="block text-xs text-accent-subtle">{clinic.address}{clinic.distance_km != null ? ` · ${clinic.distance_km.toFixed(1)} km` : ""}</span>
                              {clinic.recommended && clinic.match_reason ? <span className="block text-xs font-medium text-primary">{clinic.match_reason}</span> : null}
                              {clinic.surgeon ? <span className="block text-xs text-accent-subtle">{clinic.surgeon}</span> : null}
                            </span>
                            <MapPin className="h-4 w-4 shrink-0 text-primary" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {agent.explanation ? (
                    <details className="rounded-xl border border-border p-3 text-sm dark:border-neutral-700">
                      <summary className="cursor-pointer font-medium text-accent">{language === "si" ? "AI තීරණය කළ ආකාරය" : language === "ta" ? "AI எப்படி முடிவு செய்தது" : "How the AI decided"}</summary>
                      {agent.agents?.length ? (
                        <div className="mt-2 space-y-1.5">
                          {agent.agents.map((step, index) => (
                            <div key={index} className="flex items-start gap-2 rounded-lg bg-surface-secondary px-2.5 py-1.5 dark:bg-neutral-800">
                              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">{index + 1}</span>
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-accent">{step.agent}</span>
                                <span className="block truncate text-xs text-accent-subtle">{step.summary}</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      <p className="mt-2 text-accent-subtle">{agent.explanation}</p>
                      {agent.agent_trace?.length ? (
                        <ul className="mt-2 space-y-1 text-xs text-accent-faint">
                          {agent.agent_trace.map((step, index) => <li key={index}>• {step}</li>)}
                        </ul>
                      ) : null}
                    </details>
                  ) : null}
                </div>
              ) : (
                <p className="mt-3 text-sm text-accent-subtle">{language === "si" ? "නියෝජිත සේවාව නොමැත." : language === "ta" ? "முகவர் சேவை கிடைக்கவில்லை." : "Agent guidance unavailable right now."}</p>
              )}
            </div>
          ) : null}
          {data?.imageDataUrl ? (
            <div className="border-t border-border pt-5">
              <h3 className="text-base font-semibold text-accent">{language === "si" ? "උඩුගත කළ රෝග ලක්ෂණ රූපය" : language === "ta" ? "பதிவேற்றப்பட்ட அறிகுறி படம்" : "Uploaded photo"}</h3>
              <img src={data.imageDataUrl} alt={tr("symptomUploadAlt")} className="mt-3 h-48 w-full rounded-xl object-cover" />
            </div>
          ) : null}
          <div className="grid gap-2 border-t border-border pt-5 sm:grid-cols-2">
            <Button variant="secondary" onClick={saveReport}><Download />{pickLang("Save report", "වාර්තාව සුරකින්න", "அறிக்கையைச் சேமிக்கவும்")}</Button>
            <Button variant="secondary" onClick={() => navigate(`/pets/symptoms/${pet.id}`)}><Activity />{pickLang("Run a new check", "නව පරීක්ෂාවක් කරන්න", "புதிய சோதனை செய்")}</Button>
          </div>
        </section>
      ) : null}

      {result?.id ? (
        <section className={cardClassP5}>
          <h3 className="text-base font-semibold text-accent">{language === "si" ? "මෙම තක්සේරුව උපකාරී වූවාද?" : language === "ta" ? "இந்த மதிப்பீடு உதவியாக இருந்ததா?" : "Was this assessment helpful?"}</h3>
          {fbDone ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-success-fg/30 bg-success-light px-3 py-2 text-sm text-success-fg">
              <Check className="h-4 w-4" />
              <span>{language === "si" ? "ඔබේ ප්‍රතිපෝෂණයට ස්තූතියි. එය ආකෘතිය වැඩිදියුණු කිරීමට උපකාරී වේ." : language === "ta" ? "உங்கள் கருத்துக்கு நன்றி. இது மாதிரியை மேம்படுத்த உதவுகிறது." : "Thanks for your feedback. It helps improve the model."}</span>
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setFbRating("helpful")}
                  className={`flex-1 rounded-xl border px-3 py-2 text-sm font-medium transition ${fbRating === "helpful" ? "border-success-fg bg-success-light text-success-fg" : "border-border text-accent hover:border-primary dark:border-neutral-700"}`}
                >
                  <ThumbsUp className="mr-1.5 inline h-4 w-4" />{language === "si" ? "උපකාරී විය" : language === "ta" ? "உதவியாக இருந்தது" : "Helpful"}
                </button>
                <button
                  type="button"
                  onClick={() => setFbRating("not_helpful")}
                  className={`flex-1 rounded-xl border px-3 py-2 text-sm font-medium transition ${fbRating === "not_helpful" ? "border-danger-fg bg-danger-light text-danger-fg" : "border-border text-accent hover:border-primary dark:border-neutral-700"}`}
                >
                  <ThumbsDown className="mr-1.5 inline h-4 w-4" />{language === "si" ? "උපකාරී නොවීය" : language === "ta" ? "உதவியாக இல்லை" : "Not helpful"}
                </button>
              </div>

              {fbRating ? (
                <>
                  <div>
                    <Label>{language === "si" ? "මෙය ඔබේ පශු වෛද්‍යවරයාගේ රෝග විනිශ්චයට ගැලපුණාද?" : language === "ta" ? "இது உங்கள் கால்நடை மருத்துவரின் நோயறிதலுடன் பொருந்தியதா?" : "Did this match your vet's diagnosis?"}</Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {([
                        ["unsure", language === "si" ? "තවම පශු වෛද්‍යවරයකු බලා නැත" : language === "ta" ? "இன்னும் மருத்துவர் பார்க்கவில்லை" : "Not seen by a vet yet"],
                        ["yes", language === "si" ? "ඔව්" : language === "ta" ? "ஆம்" : "Yes"],
                        ["no", language === "si" ? "නැහැ" : language === "ta" ? "இல்லை" : "No"],
                      ] as const).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setFbMatched(value)}
                          className={`rounded-full border px-3 py-1 text-sm transition ${fbMatched === value ? "border-primary bg-info-light text-primary dark:bg-primary/10" : "border-border text-accent-subtle hover:border-primary dark:border-neutral-700"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="fb-comment">{language === "si" ? "එකතු කිරීමට යමක් තිබේද? (විකල්ප)" : language === "ta" ? "ஏதேனும் சேர்க்க வேண்டுமா? (விருப்பத்தேர்வு)" : "Anything to add? (optional)"}</Label>
                    <textarea
                      id="fb-comment"
                      value={fbComment}
                      onChange={(e) => setFbComment(e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-accent outline-none focus:border-primary dark:border-neutral-700 dark:bg-neutral-950"
                    />
                  </div>

                  <Button className="w-full" disabled={fbSubmitting} onClick={handleSubmitFeedback}>
                    {fbSubmitting ? "…" : language === "si" ? "ප්‍රතිපෝෂණය යවන්න" : language === "ta" ? "கருத்தை சமர்ப்பிக்கவும்" : "Submit feedback"}
                  </Button>
                </>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

    </div>
  );

  if (embedded) return <div className="w-full animate-in">{body}</div>;
  return <PageShell title={pickLang("Health check result", "සෞඛ්‍ය පරීක්ෂා ප්‍රතිඵලය", "சுகாதாரச் சோதனை முடிவு")}>{body}</PageShell>;
}
