import { useCallback, useEffect, useState, type ReactNode } from "react";
import { scrollPageTop } from "../lib/scroll";
import { OfflineBanner, useDocumentTitle } from "../components/AppStatus";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ClinicRatingLine, ClinicReviewsSection } from "../components/ClinicReviews";
import { AlertTriangle, ArrowLeft, ArrowRight, Plus, ThumbsDown, ThumbsUp, Calendar, Camera, Check, Loader2, Mail, MapPin, Pencil, Phone, Repeat, Share2, Stethoscope, Trash2, Upload } from "lucide-react";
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
import { BannerDecor, Skeleton } from "../components/ui/page";
import petsCutoutArt from "../assets/images/pets-cutout.png";
import profileHeaderArt from "../assets/images/profile-header-art.webp";
import profileHeaderArtPlain from "../assets/images/profile-header-art-plain.webp";
import { SolidPaw } from "../components/ui/solid-paw";
import { PushPrompt } from "../components/PushControls";
import { conditionInfo, soonerIf } from "../lib/condition-info";
import { HealthTrend } from "../components/owner/HealthTrend";
import { CalendarCheck, ChartColumn, ChevronDown, Download, FileText, Info, Minus, Target } from "lucide-react";
import resultHeroArt from "../assets/images/result-card-kk.webp";
import { Droplet, Droplets, Footprints, GlassWater, Soup, Waves } from "lucide-react";
import { Frown, Meh } from "lucide-react";
import { AudioLines, BatteryLow, Bone, ChevronUp, CircleCheck, CircleDashed, CircleDot, Ear, Ellipsis, Eye, RotateCcw, Scan, Smile, SquarePlus, Thermometer, Toilet, TriangleAlert, Utensils, UtensilsCrossed, Wind } from "lucide-react";
import hcHeroArt from "../assets/images/hc-hero-kk.webp";
import { frequencyLabel } from "../lib/vaccine-schedule";
import hcDeskArt from "../assets/images/hc-desk-art.webp";
import hcGoodArt from "../assets/images/hc-good-art.webp";
import { Activity, BellPlus, CalendarDays, CalendarPlus, Cat, ChevronRight, ClipboardList, Clock, Dog, FolderOpen, Heart, Home, Lightbulb, Mars, PawPrint, Scale, ShieldCheck, ShieldPlus, Syringe, Venus, Zap, type LucideIcon } from "lucide-react";
import { NeedHelpCard } from "../components/owner/OwnerDesk";
import type { OpeningHours } from "../lib/opening-hours";
import { useIsPhone } from "../lib/use-phone";
import { ClinicDetailsDesk } from "../components/clinic/ClinicDetailsDesk";
import { PhoneClinicDetails } from "../components/clinic/PhoneClinicDetails";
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
    weightKg: pet.weightKg != null ? String(pet.weightKg) : "",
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
  const isPhone = useIsPhone();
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
      ? [{ id: LEGACY_VACCINE_ID, name: pet.vaccinationName, date: pet.vaccinationDate || "Not provided", freq: frequencyLabel(pet.vaccinationFrequency || "Annual", tr), status: pet.nextVaccinationDate ? "due" as const : "active" as const }]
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
  const fmtShort = (iso: string) => { const d = new Date(asUtc(iso)); return d.toLocaleDateString(locale, d.getFullYear() === new Date().getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" }); };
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

  const card = "rounded-[22px] border border-[#e3efea] bg-surface p-5 shadow-[0_2px_12px_rgba(14,59,67,0.05)] dark:border-border max-sm:rounded-2xl max-sm:p-3.5 lg:border-transparent lg:shadow-[0_6px_22px_rgba(14,59,67,0.07)] lg:dark:border-border";
  const heading = "flex items-center gap-2.5 text-lg font-bold text-[#0e3b43] dark:text-accent max-sm:gap-2 max-sm:text-[15px]";
  const sub = "mt-0.5 text-[13px] text-accent-subtle max-sm:text-xs lg:mt-1 lg:text-[15px] lg:text-[#3a5468] lg:dark:text-accent-subtle";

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
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", v.status === "active" ? "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg" : "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg")}>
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

  const editPet = () => navigate(`/pets/create?edit=${pet.id}`);
  const content = (
    <div className="space-y-5 max-sm:space-y-3">
      {/* Phones ("SathSuwā Pet Health Dashboard M.png"): the owner greeting over the design's art, then the pet as one card */}
      {isPhone ? (
        <>
          {/* "SathSuwā Pet Health Dashboard kk.png": the pet's photo fills the left of a mint panel that runs up behind the
              floating header; on the right the name + pencil, the facts in a white box and the risk pill. */}
          <section className="relative isolate -mx-4 -mt-20 overflow-hidden bg-gradient-to-b from-[#f4fbf7] via-[#e9f7ef] to-[#dcf1e5] pt-[68px] dark:from-surface dark:via-surface dark:to-surface-secondary">
            <Heart aria-hidden="true" className="absolute left-[5%] top-[70px] -z-10 h-6 w-6 text-[#2f9a76]/70" />
            <Heart aria-hidden="true" className="absolute left-[44%] top-[74px] -z-10 h-5 w-5 text-[#2f9a76]/60" />
            <SolidPaw className="absolute right-[3%] top-[76px] -z-10 h-9 w-9 rotate-12 text-[#bfe6cf] dark:text-primary/20" />
            <Heart aria-hidden="true" className="absolute bottom-3 right-[5%] -z-10 h-6 w-6 text-[#2f9a76]/60" />
            <div aria-hidden="true" className="absolute -bottom-6 left-[38%] -z-10 h-24 w-24 rounded-full bg-[#bfe6cf]/60 blur-2xl" />
            {/* One white card: the photo as a rounded square (camera to change it) | name + pencil, facts, risk */}
            <div className="mx-4 mb-4 flex items-center gap-3.5 rounded-[24px] bg-surface/95 p-3 shadow-[0_6px_20px_rgba(14,59,67,0.08)] dark:bg-surface">
              <div className="relative h-[min(26vw,104px)] w-[min(26vw,104px)] shrink-0">
                <div className="h-full w-full overflow-hidden rounded-[22px] ring-[3px] ring-[#e3f4ec] dark:ring-border">
                  {pet.photoDataUrl ? <img src={pet.photoDataUrl} alt={pet.name} className="h-full w-full object-cover" /> : (
                    <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}><SpeciesIcon className="h-12 w-12" strokeWidth={1.4} /></span>
                  )}
                </div>
                <button type="button" onClick={editPet} aria-label={tr("editProfile")} className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#156b55] text-white ring-2 ring-white dark:bg-primary dark:text-[#04211c] dark:ring-surface"><Camera className="h-4 w-4" /></button>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <h2 className="flex min-w-0 items-center gap-1">
                  <span className={cn("min-w-0 font-extrabold leading-tight text-[#123a48] [overflow-wrap:anywhere] dark:text-accent", pet.name.length > 10 ? "text-[min(4.4vw,18px)]" : "text-[min(5.2vw,21px)]")}>{pet.name}</span>
                  <button type="button" onClick={editPet} aria-label={tr("editProfile")} className="-my-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#156b55] dark:text-primary"><Pencil className="h-4 w-4" /></button>
                </h2>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-medium text-[#3a5468] dark:text-accent-muted [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:text-[#156b55] dark:[&_svg]:text-primary">
                  <span className="inline-flex items-center gap-1"><SpeciesIcon strokeWidth={2} />{tr(isCat ? "cat" : "dog")}</span>
                  {pet.sex ? <span className="inline-flex items-center gap-1">{isFemale ? <Venus strokeWidth={2} /> : <Mars strokeWidth={2} />}{isFemale ? tr("female") : tr("male")}</span> : null}
                  {ageText ? <span className="inline-flex items-center gap-1"><CalendarDays strokeWidth={2} />{ageText}</span> : null}
                  {pet.weightKg ? <span className="inline-flex items-center gap-1"><Scale strokeWidth={2} />{pet.weightKg} kg</span> : null}
                </p>
                <div>
                  {history === null ? <Skeleton className="h-7 w-28 rounded-full" /> : latestRisk ? (
                    <span className={cn("inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", latest?.risk === "high" ? "bg-[#fcdcdc] text-[#c42b2b] dark:bg-danger-light dark:text-danger-fg" : latest?.risk === "moderate" ? "bg-[#fde2b6] text-[#b4530a] dark:bg-warning-light dark:text-warning-fg" : "bg-[#d6f1e3] text-[#156b55] dark:bg-success-light dark:text-success-fg")}><latestRisk.icon className="h-4 w-4 shrink-0" strokeWidth={2.2} /><span className="min-w-0">{language === "en" ? tr(latestRisk.key) : tr(`riskWord_${latest!.risk}`)}</span></span>
                  ) : (
                    <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#e8eef5] px-2.5 py-1 text-[12px] font-medium text-[#3d5470] dark:bg-surface-secondary dark:text-accent-muted"><Clock className="h-3.5 w-3.5" />{tr("phNotChecked")}</span>
                  )}
                </div>
              </div>
            </div>
          </section>
        </>
      ) : null}
      {/* ═══ Hero (full width) ═══ */}
      <section className={cn(isPhone && "hidden", "relative isolate overflow-hidden rounded-[20px] border border-[#e3efea] bg-gradient-to-r max-sm:from-surface max-sm:via-surface max-sm:to-[#e9f6f0] p-4 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border dark:to-surface-secondary max-sm:rounded-[22px] max-sm:p-2.5 sm:rounded-[24px] sm:border-[#d3eee1] sm:from-[#f7fdfa] sm:via-[#e9f8f1] sm:to-[#d2efe1] sm:p-5 sm:shadow-[0_6px_24px_rgba(14,59,67,0.07)] sm:dark:border-border sm:dark:from-surface sm:dark:via-surface sm:dark:to-surface-secondary lg:!p-0 lg:!pt-6 lg:pr-6 lg:border-[#cfe9df] lg:from-[#eef9f6] lg:via-[#e2f5ee] lg:to-[#e3f6f0] lg:shadow-[0_6px_22px_rgba(14,59,67,0.06)] lg:dark:border-border")}>
        {/* Desktop, light (PNG): the design's own background to the right of the photo — white name panel, mint waves,
            paw and, in English from 1400px, the hand-written line with its heart. Anchored right, so narrower screens
            crop the plain white left part. The two inner paws are drawn separately and only where they can't meet text. */}
        <img src={language === "en" ? profileHeaderArt : profileHeaderArtPlain} alt="" aria-hidden="true" className={cn("pointer-events-none absolute inset-y-0 left-[272px] right-0 -z-10 hidden h-full w-[calc(100%-272px)] select-none object-cover object-right lg:block lg:dark:hidden", language === "en" && "max-[1399px]:hidden")} />
        {language === "en" ? <img src={profileHeaderArtPlain} alt="" aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[272px] right-0 -z-10 hidden h-full w-[calc(100%-272px)] select-none object-cover object-right lg:block lg:dark:hidden min-[1400px]:hidden" /> : null}
        <span aria-hidden="true" className="absolute right-[536px] top-[18px] -z-10 hidden h-[58px] w-[58px] rotate-[18deg] text-[#b3e2d5] min-[1600px]:block dark:!hidden"><SolidPaw className="h-full w-full" /></span>
        <span aria-hidden="true" className="absolute right-[462px] top-[150px] -z-10 hidden h-[50px] w-[50px] -rotate-[14deg] text-[#b3e2d5] min-[1600px]:block dark:!hidden"><SolidPaw className="h-full w-full" /></span>
        <div aria-hidden="true" className="absolute bottom-0 left-0 top-6 -z-10 hidden w-[54%] rounded-tr-[40px] bg-gradient-to-r dark:from-surface/60 dark:via-surface/40 dark:to-transparent lg:dark:block" />
        <PawPrint aria-hidden="true" className="absolute left-[46%] top-5 -z-10 hidden h-14 w-14 rotate-12 fill-current dark:text-primary/20 lg:dark:block" />
        <PawPrint aria-hidden="true" className="absolute right-6 top-4 -z-10 hidden h-11 w-11 rotate-12 fill-current dark:text-primary/20 lg:dark:block" />
        {/* Desktop: the design's hand-written "Healthy Pets, Happy Lives" (Caveat has no Sinhala / Tamil letters, so English only) */}
        {language === "en" ? (
          <p aria-hidden="true" className="pointer-events-none absolute right-[5%] top-1/2 hidden -translate-y-1/2 -rotate-6 select-none font-hand text-[34px]/[1.05] font-semibold text-[#156b55] dark:text-primary xl:dark:block">
            Healthy Pets,<br /><span className="pl-6">Happy Lives</span>
            <svg viewBox="0 0 160 14" className="ml-4 mt-0.5 block h-3 w-40 text-[#156b55] dark:text-primary"><path d="M2 11 C 50 3, 110 2, 158 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            <svg viewBox="0 0 40 36" className="absolute -right-11 -top-1 h-9 w-10 text-[#1b8f6c] dark:text-primary"><path d="M20 33C8 24 2 17 4 10c2-6 9-8 13-3l3 4 3-4c4-5 11-3 13 3 2 7-4 14-16 23" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </p>
        ) : null}
        <PawPrint aria-hidden="true" className="absolute right-3 top-3 -z-10 h-6 w-6 rotate-12 fill-current text-primary/[0.12] sm:hidden" />
        <PawPrint aria-hidden="true" className="absolute bottom-3 right-4 -z-10 h-5 w-5 -rotate-12 fill-current text-primary/[0.12] sm:hidden" />
        <div className="contents lg:hidden lg:dark:contents"><BannerDecor shapesOnly /></div>
        <PawPrint aria-hidden="true" className="absolute right-[30%] top-8 -z-10 hidden h-8 w-8 rotate-12 fill-current text-primary/[0.10] md:block lg:hidden" />
        <PawPrint aria-hidden="true" className="absolute bottom-10 right-[22%] -z-10 hidden h-7 w-7 -rotate-12 fill-current text-primary/[0.10] md:block lg:hidden" />
        <Heart aria-hidden="true" className="absolute right-[10%] top-[45%] -z-10 hidden h-7 w-7 text-primary/[0.14] md:block xl:hidden" />
        <div className="flex flex-row items-center gap-3 sm:gap-6 lg:gap-9">
          <div className="relative isolate h-[76px] w-[76px] shrink-0 self-start overflow-hidden rounded-2xl shadow-sm max-sm:h-[96px] max-sm:w-[112px] max-sm:self-center sm:h-[150px] sm:w-[200px] sm:self-auto sm:rounded-[20px] 2xl:h-[190px] 2xl:w-[256px] lg:!h-[204px] lg:!w-[272px] lg:!rounded-[24px] lg:shadow-none">
            {pet.photoDataUrl ? (
              <>
                                <img src={pet.photoDataUrl} alt={pet.name} className="h-full w-full object-cover" />
              </>
            ) : (
              <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}>
                <SpeciesIcon className="h-9 w-9 sm:h-16 sm:w-16" strokeWidth={1.5} />
              </span>
            )}
            <button type="button" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} aria-label={tr("editProfile")} className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#0e3b43]/75 text-white transition-colors hover:bg-[#0e3b43] sm:bottom-3 sm:right-3 sm:h-10 sm:w-10 lg:h-11 lg:w-11 lg:bg-[#156b55] lg:shadow-[0_4px_12px_rgba(14,59,67,0.3)] lg:ring-2 lg:ring-white/70 lg:hover:bg-[#0f5545]"><Camera className="h-4 w-4 sm:h-5 sm:w-5" /></button>
          </div>
          <div className="flex min-w-0 flex-1 gap-3">
                    <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h2 className="flex min-w-0 items-center gap-1 text-[17px]/[1.2] font-bold tracking-tight max-sm:text-[21px]/[1.2] text-[#0e3b43] dark:text-accent sm:gap-3 sm:text-[32px]/[1.2] 2xl:text-[38px]/[1.15] lg:!text-[40px]/[1.15] lg:font-black lg:tracking-[-0.01em] lg:text-[#102c44] lg:dark:text-accent 2xl:!text-[44px]/[1.15]">
                <span aria-hidden="true" className={cn("mr-1 hidden h-10 w-10 shrink-0 items-center justify-center rounded-full", isCat ? "bg-[#f1edff] text-[#6c5ce7]" : "bg-[#e3f2ec] text-primary")}><SpeciesIcon className="h-5 w-5" strokeWidth={1.8} /></span>
                <span className="truncate">{pet.name}</span>
                <button type="button" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} aria-label={tr("editProfile")} title={tr("editProfile")} className="-my-1 rounded-full p-2 text-[#0e3b43] transition-colors hover:bg-surface-secondary hover:text-primary dark:text-accent sm:flex sm:h-10 sm:w-10 sm:items-center sm:justify-center sm:bg-[#eef6f3] sm:p-0 lg:ml-1 lg:h-11 lg:w-11 lg:bg-[#e9f5f1] lg:text-[#156b55] sm:hover:bg-[#dff3ea] sm:dark:bg-surface-tertiary lg:dark:text-primary"><Pencil className="h-4 w-4 sm:h-[18px] sm:w-[18px] lg:h-5 lg:w-5" /></button>
              </h2>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#0e3b43] dark:text-accent sm:mt-2 sm:text-[13px] max-sm:[&_svg]:h-3.5 max-sm:[&_svg]:w-3.5 sm:gap-x-6 sm:gap-y-1.5 sm:text-[16px] sm:[&_svg]:text-[#156b55] sm:dark:[&_svg]:text-primary lg:mt-3 lg:gap-x-6 lg:text-[16px] lg:font-medium lg:text-[#13304a] lg:dark:text-accent lg:[&>span]:gap-2.5 lg:[&_svg]:!box-content lg:[&_svg]:!h-[22px] lg:[&_svg]:!w-[22px] lg:[&_svg]:rounded-full lg:[&_svg]:bg-[#e6f2ef] lg:[&_svg]:p-[7px] lg:[&_svg]:[stroke-width:2] lg:[&_svg]:!text-[#13304a] lg:dark:[&_svg]:bg-surface-tertiary lg:dark:[&_svg]:!text-primary">
              <span className="inline-flex items-center gap-1.5"><SpeciesIcon className="h-[18px] w-[18px]" strokeWidth={1.7} />{tr(isCat ? "cat" : "dog")}</span>
              {pet.sex ? <span className="inline-flex items-center gap-1.5">{isFemale ? <Venus className="h-[18px] w-[18px]" strokeWidth={1.7} /> : <Mars className="h-[18px] w-[18px]" strokeWidth={1.7} />}{isFemale ? tr("female") : tr("male")}</span> : null}
              {ageText ? <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.7} />{ageText}</span> : null}
              {pet.weightKg ? <span className="inline-flex items-center gap-1.5"><Scale className="h-[18px] w-[18px]" strokeWidth={1.7} />{pet.weightKg} kg</span> : null}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 max-sm:[&>span]:px-2.5 max-sm:[&>span]:py-0.5 max-sm:[&>span]:text-xs max-sm:[&_svg]:h-3.5 max-sm:[&_svg]:w-3.5 sm:mt-4 sm:gap-2.5 sm:[&>span]:px-4 sm:[&>span]:py-2 sm:[&>span]:text-[14px] sm:[&>span]:font-semibold sm:[&_svg]:h-[18px] sm:[&_svg]:w-[18px] lg:mt-5 lg:gap-3 lg:[&>span]:px-5 lg:[&>span]:py-2.5 lg:[&>span]:text-[16px] lg:[&_svg]:h-5 lg:[&_svg]:w-5">
              {history === null ? <Skeleton className="h-8 w-32 rounded-full" /> : latestRisk ? (
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium lg:gap-2 lg:!font-bold lg:shadow-[0_3px_10px_rgba(14,59,67,0.08)]", latestRisk.cls, latest?.risk === "moderate" ? "lg:bg-[#fee4b2] lg:text-[#b14f0a] lg:dark:bg-warning/15 lg:dark:text-warning-fg" : latest?.risk === "low" ? "lg:bg-[#cff3e3] lg:text-[#156b55] lg:dark:bg-success/15 lg:dark:text-success-fg" : "")}><latestRisk.icon className="h-4 w-4" strokeWidth={2.4} />{tr(latestRisk.key)}</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-tertiary px-3.5 py-1.5 text-[13px] font-medium text-accent-muted"><Clock className="h-4 w-4" />{tr("notCheckedYet")}</span>
              )}
              {pet.breed ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4f1] px-3.5 py-1.5 text-[13px] font-medium text-[#0e3b43] dark:bg-surface-secondary dark:text-accent-muted sm:bg-[#dff3ea] sm:text-[#156b55] sm:dark:bg-surface-secondary sm:dark:text-accent-muted lg:gap-2 lg:bg-[#cff3e3] lg:!font-semibold lg:text-[#163c3c] lg:shadow-[0_3px_10px_rgba(27,111,94,0.08)] lg:dark:bg-surface-secondary lg:dark:text-accent-muted"><PawPrint className="h-4 w-4 lg:hidden" /><SolidPaw className="hidden text-[#1b8f6c] dark:text-primary lg:block" />{pet.breed}</span> : null}
              {pet.neutered ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4f1] px-3.5 py-1.5 text-[13px] font-medium text-[#0e3b43] dark:bg-surface-secondary dark:text-accent-muted"><ShieldCheck className="h-4 w-4" />{isFemale ? tr("spayed") : tr("neuteredLabel")}</span> : null}
            </div>
          </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 max-sm:gap-3 xl:grid-cols-[minmax(0,1fr)_350px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* ═══ Main column ═══ */}
        <div className="min-w-0 space-y-5 max-sm:space-y-[10px]">
          {/* Tabs (phones: thin underline tabs, no box) */}
          <div id="pet-profile-tabs" className="scroll-mt-20">
          <div role="tablist" aria-label={pet.name} className={cn("-mx-0.5 flex gap-1 overflow-x-auto rounded-[24px] bg-surface p-1.5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] [scrollbar-width:none] sm:hidden", language !== "en" && "snap-x")}>
            {tabs.map((tab) => {
              const active = profileTab === tab.key;
              return (
                <button key={tab.key} type="button" role="tab" aria-selected={active} onClick={() => setProfileTab(tab.key)}
                  className={cn("relative flex min-h-[56px] flex-col items-center justify-center gap-[5px] rounded-[16px] pb-[7px] pt-[7px] text-[11.5px]/[1.3] transition-colors", language === "en" ? "min-w-0 flex-auto px-1" : "shrink-0 snap-start px-3", active ? "bg-[#156b55] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.28)] dark:bg-primary dark:text-[#04211c]" : "font-medium text-[#24324a] dark:text-accent-muted")}>
                  {(() => { const TabIcon = tab.key === "sharing" ? Share2 : tab.icon; return <TabIcon className="h-[19px] w-[19px]" strokeWidth={active ? 2 : 1.8} />; })()}
                  <span className={cn("max-w-full whitespace-nowrap", language === "en" && "truncate")}>{tr(`phPTab_${tab.key}`)}</span>
                </button>
              );
            })}
          </div>
          <div role="tablist" aria-label={pet.name} className={cn("flex gap-1 overflow-x-auto border border-[#e3efea] bg-surface p-1.5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] lg:border-transparent [scrollbar-width:none] dark:border-border max-sm:hidden [&::-webkit-scrollbar]:hidden", language === "en" ? "rounded-full" : "flex-wrap rounded-[24px] [&_svg]:hidden")}>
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
                    "inline-flex h-11 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[14px] font-medium transition-colors min-[1400px]:h-12 min-[1400px]:text-[16px] 2xl:px-5 [&>svg]:max-[1399px]:hidden",
                    active ? "bg-[#156b55] font-semibold text-white shadow-[0_6px_14px_rgba(19,112,93,0.3)] dark:from-primary dark:to-primary" : "text-[#0e3b43] hover:bg-[#f0f8f4] hover:text-[#156b55] dark:text-accent-muted dark:hover:bg-surface-tertiary lg:text-[#13304a] lg:dark:text-accent-muted",
                  )}
                >
                  <tab.icon className="h-[18px] w-[18px] min-[1400px]:h-[22px] min-[1400px]:w-[22px]" />{tab.label}
                </button>
              );
            })}
          </div>
          </div>

          {/* ── Overview ── */}
          {profileTab === "overview" && (
            <div className="space-y-5 max-sm:space-y-[9px]">
              <section className={cn(card, "max-sm:-mx-0.5 max-sm:rounded-[20px] max-sm:px-[13px] max-sm:pb-0 max-sm:pt-[10px]")}>
                <div className="flex items-start gap-3 max-sm:flex-wrap max-sm:items-center max-sm:gap-x-[11px] max-sm:gap-y-2 max-sm:pl-2">
                  <Heart className="mt-0.5 h-6 w-6 text-[#156b55] dark:text-primary max-sm:mt-0 max-sm:h-6 max-sm:w-6 max-sm:text-[#0f5545] lg:h-7 lg:w-7 lg:fill-[#c9eedc] lg:text-[#1b8f6c] lg:dark:fill-transparent" strokeWidth={1.8} />
                  <div className={cn("min-w-0 flex-1", language !== "en" && "max-sm:min-w-[55%]")}>
                    <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent max-sm:text-[16.5px] max-sm:font-bold sm:text-[20px] sm:font-bold lg:text-[21px] lg:font-extrabold lg:text-[#13304a] lg:dark:text-accent"><span className="sm:hidden">{tr("psHealthStatus")}</span><span className="max-sm:hidden">{tr("dkHealthStatus")}</span></h3>
                    <p className={cn(sub, "max-sm:hidden")}>{tr("psAtGlance")}</p>
                  </div>
                  <button type="button" onClick={() => goTab("records")} className="inline-flex h-[30px] shrink-0 items-center gap-2 rounded-full bg-[#e3f4ec] px-4 text-[13px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary sm:hidden">{tr("viewDetails")}<ArrowRight className="h-4 w-4" /></button>
                </div>
                {history === null ? (
                  <div className="mt-4 grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-2xl sm:h-32" />)}</div>
                ) : (
                <>
                <ul className="mt-3 space-y-2.5 pb-3 sm:hidden">
                  <KkStatusRow
                    tone="mint"
                    icon={latest ? Check : Clock}
                    label={tr("psHealthCheck")}
                    note={latest ? tr("psLastCheck").replace("{date}", fmtShort(latest.createdAt)) : tr("psNoCheckYetNote")}
                    pill={latest ? tr("nCompleted").replace("{n}", String(checks.length)) : tr("startHealthCheck")}
                    onClick={latest ? () => goTab("records") : startCheck}
                  />
                  <KkStatusRow
                    tone={latest?.risk === "high" ? "red" : latest?.risk === "low" ? "mint" : "amber"}
                    icon={latest?.risk === "low" ? Check : AlertTriangle}
                    label={tr("riskLevel")}
                    note={latest ? tr("psBasedOnAi") : tr("notCheckedYet")}
                    pill={latestRisk ? tr(`riskWord_${latest!.risk}`) : tr("psNone")}
                    onClick={latest ? () => openReport(latest.id) : startCheck}
                  />
                  <KkStatusRow
                    tone={vaccineState === "overdue" ? "red" : "blue"}
                    icon={Syringe}
                    label={tr("vaccinationsTitle")}
                    note={nextVaccine ? tr("psNextDue").replace("{date}", fmtShort(nextVaccine.due)) : overdueVaccines[0] ? overdueVaccines[0].name : tr("psAddFirstVaccine")}
                    pill={tr("kkUpdate")}
                    outline
                    onClick={() => goTab("vaccinations")}
                  />
                  <KkStatusRow
                    tone="violet"
                    icon={CalendarDays}
                    label={tr("dkNextAppt")}
                    note={nextAppointment?.at ? new Date(asUtc(nextAppointment.at)).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : tr("psNoneBooked")}
                    note2={nextAppointment?.at ? nextAppointment.clinicName : undefined}
                    pill={nextAppointment?.at ? tr("kkView") : tr("kkBook")}
                    outline
                    onClick={nextAppointment?.at ? () => goTab("appointments") : () => navigate("/pets?tab=clinics")}
                  />
                </ul>
                <div className={cn("mt-4 grid grid-cols-2 gap-3 max-sm:hidden", language === "en" && "min-[1400px]:grid-cols-4")}>
                  <StatusTile
                    tone="mint"
                    icon={latest ? Check : Clock}
                    label={tr("psHealthCheck")}
                    value={latest ? tr("nCompleted").replace("{n}", String(checks.length)) : tr("notCheckedYet")}
                    note={latest ? tr("psLastCheck").replace("{date}", fmtDate(latest.createdAt)) : tr("psNoCheckYetNote")}
                    onClick={latest ? () => goTab("records") : startCheck}
                  />
                  <StatusTile
                    tone={latest?.risk === "high" ? "red" : "amber"}
                    icon={AlertTriangle}
                    label={tr("dkRiskLevel")}
                    value={latestRisk ? tr(`riskWord_${latest!.risk}`) : tr("notCheckedYet")}
                    note={tr("psBasedOnAi")}
                    onClick={latest ? () => openReport(latest.id) : startCheck}
                  />
                  <StatusTile
                    tone="blue"
                    icon={Syringe}
                    label={tr("vaccinationsTitle")}
                    value={tr(vaccineState === "overdue" ? "psVaccOverdue" : vaccineState === "ok" ? "psVaccUpToDate" : "psVaccNone")}
                    note={nextVaccine ? tr("psNextDue").replace("{date}", fmtDate(nextVaccine.due)) : overdueVaccines[0] ? overdueVaccines[0].name : tr("psAddFirstVaccine")}
                    onClick={() => goTab("vaccinations")}
                  />
                  <StatusTile
                    tone="violet"
                    icon={CalendarDays}
                    label={tr("dkNextAppt")}
                    value={nextAppointment?.at ? fmtDate(nextAppointment.at) : tr("psNoneBooked")}
                    note={nextAppointment?.clinicName ?? tr("phFindClinic")}
                    noteArrow={!nextAppointment?.at}
                    onClick={nextAppointment?.at ? () => goTab("appointments") : () => navigate("/pets?tab=clinics")}
                  />
                </div>
                </>
                )}
              </section>

              {/* Phones: the next appointment as its own card (design) */}
              <button type="button" onClick={nextAppointment?.at ? () => goTab("appointments") : () => navigate("/pets?tab=clinics")} className="hidden">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#dff3e9] text-[#156b55] dark:bg-primary/15 dark:text-primary"><CalendarDays className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px]/[1.25] font-bold text-[#0f3d30] dark:text-accent">{tr("nextAppointment")}</span>
                  {history === null && !nextAppointment ? <Skeleton className="mt-1 h-4 w-40" /> : nextAppointment?.at ? (
                    <>
                      {nextAppointment.clinicName ? <span className="mt-[2px] block truncate text-[11px]/[1.3] font-medium text-[#24324a] dark:text-accent-muted">{nextAppointment.clinicName}</span> : null}
                      <span className="mt-[1px] flex items-center gap-1.5 truncate text-[11px]/[1.3] font-medium text-[#24324a] dark:text-accent-muted"><Calendar className="h-3 w-3 shrink-0" />{new Date(asUtc(nextAppointment.at)).toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                    </>
                  ) : (
                    <span className="mt-0.5 block text-[13px] text-accent-subtle">{tr("psNoneBooked")} · <span className="font-semibold text-[#156b55] dark:text-primary">{tr("phFindClinic")}</span></span>
                  )}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#2b3445] dark:text-accent-subtle" />
              </button>

              <div className={cn("grid grid-cols-1 gap-5 max-sm:gap-3", language === "en" && "min-[1400px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]")}>
                {/* Latest health check (phones: not repeated while there is none — Health status already says so) */}
                <section className={cn(card, "max-sm:hidden")}>
                  <div className="flex items-start gap-3 max-sm:flex-wrap max-sm:items-center max-sm:gap-2">
                    <Stethoscope className="mt-0.5 h-6 w-6 text-[#156b55] dark:text-primary max-sm:mt-0 max-sm:h-[22px] max-sm:w-[22px] lg:hidden" strokeWidth={1.8} />
                    <Activity aria-hidden="true" className="mt-0.5 hidden h-7 w-7 text-[#1b8f6c] dark:text-primary lg:block" strokeWidth={2} />
                    <div className={cn("min-w-0 flex-1", language !== "en" && "max-sm:min-w-[55%]")}>
                      <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent max-sm:text-[17px] max-sm:font-bold sm:text-[19px] sm:font-bold sm:text-[#156b55] sm:dark:text-primary lg:text-[21px] lg:font-extrabold lg:text-[#13304a] lg:dark:text-accent"><span className="sm:hidden">{tr("latestHealthCheck")}</span><span className="max-sm:hidden">{language === "en" ? <><span className="text-[#156b55] dark:text-primary">Recent</span> Health Check</> : tr("dkRecentCheck")}</span></h3>
                      <p className={cn(sub, "max-sm:hidden")}>{latest ? `${tr("psLastCheck").replace("{date}", fmtDate(latest.createdAt))} • ${relativeDay(latest.createdAt, locale)}` : named("noChecksForPet")}</p>
                    </div>
                    <button type="button" onClick={() => goTab("records")} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#e6f4ee] px-3 text-[13px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary sm:hidden">{tr("viewAll")}<ArrowRight className="h-3.5 w-3.5" /></button>
                  </div>
                  {history === null ? (
                    <Skeleton className="mt-4 h-40 rounded-xl" />
                  ) : !latest ? (
                    <Button className="mt-4 rounded-full" onClick={startCheck}><Activity />{tr("startHealthCheck")}</Button>
                  ) : (
                    <>
                      {/* Phones: condition | date, in one tinted box (design) */}
                      <button type="button" onClick={() => openReport(latest.id)} className="mt-2.5 flex w-full items-center gap-3 rounded-2xl bg-[#f1f8f5] p-3 text-left dark:bg-surface-secondary sm:hidden">
                        {latestRisk ? <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", latestRisk.cls)}><latestRisk.icon className="h-[22px] w-[22px]" /></span> : null}
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] text-[#4b6475] dark:text-accent-muted">{tr("possibleCondition")}</span>
                          <span className="block truncate text-[16px] font-bold text-[#0e3b43] dark:text-accent">{latest.title}</span>
                          <span className={cn("block text-[13px] font-medium", latest.risk === "high" ? "text-danger-fg" : latest.risk === "moderate" ? "text-[#e0661b] dark:text-warning-fg" : "text-[#156b55] dark:text-success-fg")}>{latestRisk ? tr(latestRisk.key) : ""}</span>
                        </span>
                        <span aria-hidden="true" className="h-12 w-px shrink-0 bg-[#d5e3de] dark:bg-border" />
                        <span className="flex shrink-0 items-start gap-1.5 text-[13px] text-[#0e3b43] dark:text-accent">
                          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />
                          <span>{fmtDate(latest.createdAt)}<span className="block text-[#4b6475] dark:text-accent-muted">{relativeDay(latest.createdAt, locale)}</span></span>
                        </span>
                      </button>
                      <div className="mt-4 space-y-3 max-sm:hidden">
                        <div className={cn("flex items-center gap-3 rounded-2xl p-3.5 lg:gap-4 lg:p-4 lg:dark:bg-none", latest.risk === "high" ? "bg-danger-light" : latest.risk === "moderate" ? "bg-[#fff6e8] dark:bg-warning/10 lg:bg-gradient-to-r lg:from-[#fff3e2] lg:to-[#fff9f1]" : "bg-[#eef8f4] dark:bg-success/10 lg:bg-gradient-to-r lg:from-[#e2f5ec] lg:to-[#f1faf6]")}>
                          {latestRisk ? <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full lg:shadow-[0_3px_10px_rgba(14,59,67,0.08)] 2xl:h-14 2xl:w-14", latestRisk.cls)}><latestRisk.icon className="h-6 w-6 lg:h-7 lg:w-7" strokeWidth={2.2} /></span> : null}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-accent-subtle lg:text-[13px] lg:text-[#3a5468]">{tr("possibleCondition")}</p>
                            <p className="truncate text-[15px] font-bold text-[#0e3b43] dark:text-accent lg:text-[17px] lg:text-[#13304a] lg:dark:text-accent">{latest.title}</p>
                            <p className={cn("text-xs font-medium text-accent-subtle lg:text-[14px] lg:font-semibold", latest.risk === "high" ? "lg:text-[#c42b2b]" : latest.risk === "moderate" ? "lg:text-[#b4530a]" : "lg:text-[#156b55]")}>{latestRisk ? tr(latestRisk.key) : ""}</p>
                          </div>
                          <button type="button" onClick={() => openReport(latest.id)} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-[#cfe0da] bg-white px-3.5 text-[13px] font-semibold text-[#0e3b43] lg:border-[1.5px] lg:border-[#a9dcc8] 2xl:h-10 2xl:px-4 2xl:text-[14px] lg:text-[#13304a] lg:shadow-[0_2px_8px_rgba(14,59,67,0.06)] transition-colors hover:border-[#0f5545] hover:text-[#156b55] dark:border-border dark:bg-surface dark:text-accent">{tr("dkViewDetails")}<ArrowRight className="h-3.5 w-3.5" /></button>
                        </div>
                        <div className="rounded-2xl border border-[#e3efea] p-3.5 dark:border-border lg:hidden">
                          <p className="text-[13px] font-semibold text-[#0e3b43] dark:text-accent">{tr("top3Conditions")}</p>
                          <ul className="mt-2 space-y-1.5">
                            {latest.diseases.map((d) => (
                              <li key={d.name} className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-2 text-[13px]">
                                <span className="truncate text-accent">{d.name}</span>
                                <span className="text-right font-semibold tabular-nums text-[#156b55] dark:text-primary">{Math.round(d.p * 100)}%</span>
                              </li>
                            ))}
                          </ul>
                          <p className="mt-2 text-xs text-accent-subtle">{tr("confidenceScore")}: <span className="font-semibold text-accent">{Math.round(latest.confidence * 100)}%</span></p>
                        </div>
                      </div>
                    </>
                  )}
                </section>

                {/* Phones: the design's closing strip — thanks, never a health claim */}
                <section className="relative isolate flex items-center gap-3 overflow-hidden rounded-[20px] bg-gradient-to-r from-[#e3f5ec] to-[#d2efdf] px-4 py-3 sm:hidden dark:from-surface-tertiary dark:to-surface-tertiary">
                  <SolidPaw aria-hidden="true" className="absolute right-4 top-2 -z-10 h-8 w-8 rotate-12 text-[#bfe6cf] dark:text-primary/15" />
                  <span aria-hidden="true" className="relative flex h-11 w-11 shrink-0 items-center justify-center text-[#156b55] dark:text-primary"><Heart className="h-11 w-11" strokeWidth={1.8} /><PawPrint className="absolute h-4 w-4 fill-current" /></span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold text-[#156b55] dark:text-primary">{tr("kkThanksTitle")}</span>
                    <span className="block text-[12px]/[1.35] text-[#2b3d4f] dark:text-accent-muted">{tr("kkThanksBody").replace("{pet}", pet.name)}</span>
                  </span>
                </section>

                {/* Recent health records (desktop; phones reach them through View all) */}
                <section className={cn(card, "max-sm:hidden")}>
                  <div className="flex items-start gap-3">
                    <ClipboardList className="mt-0.5 h-6 w-6 text-[#156b55] dark:text-primary max-sm:h-5 max-sm:w-5 lg:hidden" strokeWidth={1.8} />
                    <FileText aria-hidden="true" className="mt-0.5 hidden h-7 w-7 text-[#1b8f6c] dark:text-primary lg:block" strokeWidth={1.9} />
                    <div>
                      <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent max-sm:text-[15px] sm:text-[19px] sm:font-bold lg:text-[21px] lg:font-extrabold lg:text-[#13304a] lg:dark:text-accent">{tr("dkHealthRecords")}</h3>
                      <p className={cn(sub, "max-sm:hidden")}>{tr("psLatestUpdates")}</p>
                    </div>
                  </div>
                  {history === null ? (
                    <div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
                  ) : recentRecords.length === 0 ? (
                    <p className="mt-4 rounded-xl bg-surface-secondary px-4 py-3 text-sm text-accent-subtle">{tr("psNoRecordsYet")}</p>
                  ) : (
                    <ul className="mt-4 space-y-2 max-sm:mt-2.5 max-sm:space-y-1.5">
                      {recentRecords.map((r) => {
                        const look = r.risk ? RISK[r.risk] : null;
                        return (
                          <li key={r.id}>
                            <button type="button" onClick={r.open} className={cn("flex w-full items-center gap-3 rounded-xl border border-[#e3efea] px-3 py-2.5 text-left transition-colors hover:border-primary/40 dark:border-border max-sm:gap-2.5 max-sm:py-2 lg:gap-4 lg:rounded-2xl lg:border-transparent lg:py-3 lg:shadow-[0_3px_12px_rgba(14,59,67,0.06)] lg:dark:border-border", r.risk === "high" ? "lg:bg-gradient-to-r lg:from-white lg:to-[#fff1f1]" : r.risk === "moderate" ? "lg:bg-gradient-to-r lg:from-white lg:to-[#fff5e8]" : "lg:bg-gradient-to-r lg:from-white lg:to-[#eef8f4]", "lg:dark:bg-none")}>
                              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full lg:h-11 lg:w-11 lg:[&>svg]:h-6 lg:[&>svg]:w-6 2xl:h-14 2xl:w-14 2xl:[&>svg]:h-7 2xl:[&>svg]:w-7", r.kind === "vaccine" ? "bg-[#e3eefc] text-[#2f62b8] dark:bg-info/15 dark:text-info-fg" : "bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary")}>
                                {r.kind === "vaccine" ? <Syringe className="h-4 w-4" /> : <><Stethoscope className="h-4 w-4 lg:hidden" /><FileText className="hidden h-4 w-4 lg:block" strokeWidth={1.9} /></>}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[14px] font-medium text-[#0e3b43] dark:text-accent max-sm:text-[13px] lg:line-clamp-2 lg:whitespace-normal lg:text-[16px] lg:font-semibold lg:leading-tight lg:text-[#13304a] lg:dark:text-accent">{r.kind === "vaccine" ? `${tr("psVaccination")} (${r.title})` : r.title}</span>
                                <span className="block text-xs text-accent-subtle lg:mt-0.5 lg:text-[14px] lg:text-[#3a5468] lg:dark:text-accent-subtle">{fmtDate(r.at)}</span>
                              </span>
                              {look ? (
                                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium lg:font-bold 2xl:px-4 2xl:py-2 2xl:text-[14px]", look.cls)}>{tr(look.key)}</span>
                              ) : (
                                <span className="shrink-0 rounded-full bg-[#e3eefc] px-2.5 py-1 text-xs font-medium text-[#2f62b8] dark:bg-info/15 dark:text-info-fg">{tr("psGiven")}</span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <button type="button" onClick={() => goTab("records")} className="mx-auto mt-3 flex min-h-[40px] items-center gap-1.5 py-2 text-[14px] font-semibold text-[#156b55] hover:underline dark:text-primary lg:text-[16px] lg:font-bold">{tr("psViewAllRecords")}<ArrowRight className="h-4 w-4 lg:h-5 lg:w-5" /></button>
                </section>
              </div>

              {history === null ? (
                <Skeleton className="h-64 rounded-[20px]" />
              ) : (
                <div className="max-sm:hidden">
                  <HealthTrend history={history} language={language} locale={locale} petName={pet.name} onOpen={openReport} onCheck={startCheck} cardClass={card} />
                </div>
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
        <aside className="space-y-5 max-sm:space-y-3 xl:relative xl:z-10 xl:-mt-7">
          <section className={card}>
            <h3 className="flex items-center gap-2.5 text-lg font-semibold text-[#0e3b43] dark:text-accent max-sm:gap-2 max-sm:text-[15px] sm:text-[20px] sm:font-bold lg:text-[21px] lg:font-extrabold lg:text-[#13304a] lg:dark:text-accent"><Zap className="h-5 w-5 text-[#156b55] dark:text-primary sm:h-6 sm:w-6 sm:text-[#1b8f6c] lg:h-7 lg:w-7 lg:fill-[#1b8f6c] lg:dark:fill-primary" /><span className="sm:hidden">{tr("quickActions")}</span><span className="max-sm:hidden">{tr("dkQuickActions")}</span></h3>
            <div className="mt-3 space-y-2.5 max-sm:mt-2.5 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:space-y-0 max-sm:[&>button:first-child]:col-span-2">
              <ProfileAction highlight icon={Stethoscope} title={tr(isPhone ? "runAiCheck" : "dkRunAiCheck")} body={named("runAiCheckDesc")} onClick={startCheck} />
              <ProfileAction icon={CalendarPlus} title={tr("bookVetAppointment")} body={tr("bookVetDesc")} onClick={() => navigate("/pets?tab=clinics")} />
              <ProfileAction icon={BellPlus} title={tr("addReminder")} body={tr("addReminderDesc")} onClick={() => { setShowAddVaccine(true); goTab("vaccinations"); }} />
              {/* desktop: the tabs already open the records (design keeps four actions) */}
              {isPhone ? <ProfileAction icon={ClipboardList} title={tr("viewHealthRecords")} body={tr("viewHealthRecordsDesc")} onClick={() => goTab("records")} /> : null}
              <ProfileAction icon={FolderOpen} title={tr(isPhone ? "psOpenAiChat" : "dkOpenAiChat")} body={named("psOpenAiChatDesc")} onClick={() => navigate("/pets?tab=ai")} />
            </div>
          </section>

          {isPhone ? null : <NeedHelpCard title={tr("dkNeedHelp")} body={tr("dkNeedHelpBody")} action={tr("dkStartChat")} onAction={() => navigate("/pets?tab=ai")} />}

          <section className={card}>
            <h3 className="flex items-center gap-2.5 text-lg font-semibold text-[#0e3b43] dark:text-accent max-sm:gap-2 max-sm:text-[15px]"><PawPrint className="h-5 w-5 fill-current text-[#156b55] dark:text-primary" />{named("aboutPet")}</h3>
            <dl className="mt-3 max-sm:mt-2 max-sm:gap-y-1.5 max-sm:text-[13px] grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-accent-subtle">{tr("breedLabel")}</dt><dd className="text-accent">{pet.breed || "-"}</dd>
              <dt className="text-accent-subtle">{tr("ageLabel")}</dt><dd className="text-accent">{ageText || "-"}</dd>
              <dt className="text-accent-subtle">{tr("genderLabel")}</dt>
              <dd className="flex items-center gap-1 text-accent">{pet.sex ? (isFemale ? tr("female") : tr("male")) : "-"}{pet.sex ? (isFemale ? <Venus className="h-4 w-4 text-[#e0559a]" /> : <Mars className="h-4 w-4 text-[#2b86b8]" />) : null}</dd>
              <dt className="text-accent-subtle">{tr("weightLabel")}</dt><dd className="text-accent">{pet.weightKg ? `${pet.weightKg} kg` : "-"}</dd>
              <dt className="text-accent-subtle">{tr("spayedNeutered")}</dt><dd className="text-accent">{pet.neutered ? tr("yesWord") : tr("noWord")}</dd>
            </dl>
            <Button variant="secondary" className="mt-4 h-10 w-full rounded-full max-sm:mt-3 max-sm:h-9" onClick={() => navigate(`/pets/create?edit=${pet.id}`)}><Pencil />{tr("psEditDetails")}</Button>
          </section>

          <PetRecommendations petId={pet.id} petName={pet.name} className={card} />

          <section className="rounded-2xl bg-primary/[0.08] p-5 max-sm:p-3.5">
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
      <div className="w-full space-y-5 animate-in max-sm:space-y-2">
        <button type="button" onClick={() => (onBack ? onBack() : navigate("/pets?tab=pets"))} className="-my-2 inline-flex min-h-[40px] items-center gap-2 py-2 pr-3 text-[15px] font-medium lg:text-[17px] lg:text-[#13304a] lg:dark:text-accent text-[#0e3b43] hover:text-[#156b55] dark:text-accent max-sm:hidden lg:-mt-[58px] lg:flex lg:w-fit">
          <ArrowLeft className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("backToMyPets")}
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
  mint: { box: "border-transparent bg-gradient-to-b from-[#ecf9f2] to-[#dcf3e8] dark:from-success/10 dark:to-success/10", icon: "bg-white/70 text-[#156b55] dark:bg-success/20 dark:text-success-fg", disc: "bg-[#cdeedd] text-[#156b55] dark:bg-success/20 dark:text-success-fg", value: "text-[#156b55] dark:text-success-fg" },
  amber: { box: "border-transparent bg-gradient-to-b from-[#fff5e8] to-[#ffecd4] dark:from-warning/10 dark:to-warning/10", icon: "bg-white/70 text-[#d26a07] dark:bg-warning/20 dark:text-warning-fg", disc: "bg-[#ffe1bc] text-[#d9620b] dark:bg-warning/20 dark:text-warning-fg", value: "text-[#b4530a] dark:text-warning-fg" },
  red: { box: "border-transparent bg-gradient-to-b from-[#fff2f2] to-[#fde2e2] dark:from-danger/10 dark:to-danger/10", icon: "bg-white/70 text-[#c42b2b] dark:bg-danger/15 dark:text-danger-fg", disc: "bg-[#fbd0d0] text-[#c42b2b] dark:bg-danger/15 dark:text-danger-fg", value: "text-[#c42b2b] dark:text-danger-fg" },
  blue: { box: "border-transparent bg-gradient-to-b from-[#eef6fe] to-[#dfeefd] dark:from-info/10 dark:to-info/10", icon: "bg-white/70 text-[#1d6fb0] dark:bg-info/20 dark:text-info-fg", disc: "bg-[#cfe4fa] text-[#1d6fb0] dark:bg-info/20 dark:text-info-fg", value: "text-[#1a5d99] dark:text-info-fg" },
  violet: { box: "border-transparent bg-gradient-to-b from-[#f6f2ff] to-[#ebe4fd] dark:from-primary/10 dark:to-primary/10", icon: "bg-white/70 text-[#5b3fc4] dark:bg-primary/20 dark:text-primary", disc: "bg-[#ddd3fb] text-[#5b3fc4] dark:bg-primary/20 dark:text-primary", value: "text-[#4c34b0] dark:text-primary" },
} as const;

/** Health status tile (pet profile design): tinted box, round icon, label, value and a small note. */
function StatusTile({ tone, icon: Icon, label, value, note, noteArrow, onClick }: { tone: keyof typeof TILE_TONES; icon: LucideIcon; label: string; value: string; note: string; noteArrow?: boolean; onClick: () => void }) {
  const look = TILE_TONES[tone];
  return (
    <button type="button" onClick={onClick} className={cn("flex min-w-0 flex-col items-center rounded-[20px] border px-3 py-5 text-center lg:py-4 shadow-[0_3px_12px_rgba(14,59,67,0.05)] transition-all hover:-translate-y-px hover:shadow-[0_8px_18px_rgba(14,59,67,0.09)]", look.box)}>
      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", look.disc)}><Icon className="h-6 w-6" strokeWidth={2.2} /></span>
      <span className={cn("mt-2.5 block max-w-full text-[15px] font-medium leading-tight [overflow-wrap:anywhere]", look.value)}>{label}</span>
      <span className={cn("mt-1 block max-w-full text-[21px] font-extrabold leading-tight tracking-tight [overflow-wrap:break-word]", look.value)}>{value}</span>
      <span className="mt-1.5 flex max-w-full items-center gap-1 text-[14px] leading-snug text-[#2c4256] dark:text-accent-subtle"><span className="line-clamp-2">{note}</span>{noteArrow ? <ArrowRight className="h-3.5 w-3.5 shrink-0" /> : null}</span>
    </button>
  );
}

const KK_TONES = {
  mint: { row: "bg-[#eaf6ef] dark:bg-success/10", icon: "", pill: "bg-[#d3efdf] text-[#156b55] dark:bg-success/20 dark:text-success-fg", out: "" },
  amber: { row: "bg-[#fdf1e1] dark:bg-warning/10", icon: "text-[#f0961c]", pill: "bg-[#fbd99c] text-[#a8540a] dark:bg-warning/20 dark:text-warning-fg", out: "" },
  red: { row: "bg-[#fdeaea] dark:bg-danger/10", icon: "text-[#e03131]", pill: "bg-[#fbd0d0] text-[#c42b2b] dark:bg-danger/20 dark:text-danger-fg", out: "border-[#e03131] text-[#c42b2b]" },
  blue: { row: "bg-[#eaf1fd] dark:bg-info/10", icon: "text-[#1d5fd1] dark:text-info-fg", pill: "", out: "border-[#1d5fd1] text-[#1d5fd1] dark:border-info-fg dark:text-info-fg" },
  violet: { row: "bg-[#f3eefd] dark:bg-primary/10", icon: "text-[#6d4fd6] dark:text-accent", pill: "", out: "border-[#6d4fd6] text-[#6d4fd6] dark:border-accent dark:text-accent" },
} as const;

/** Phone Health status row ("SathSuwā Pet Health Dashboard kk.png"): a tinted row — icon, title, note, a pill or an outlined button. */
function KkStatusRow({ tone, icon: Icon, label, note, note2, pill, outline, onClick }: { tone: keyof typeof KK_TONES; icon: LucideIcon; label: string; note: string; note2?: string; pill: string; outline?: boolean; onClick: () => void }) {
  const t = KK_TONES[tone];
  return (
    <li>
      <button type="button" onClick={onClick} className={cn("flex min-h-[64px] w-full items-center gap-3 rounded-[18px] px-3 py-2.5 text-left active:scale-[0.99]", t.row)}>
        {tone === "mint"
          ? <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#2bb27a] to-[#17885a] text-white dark:bg-success dark:text-surface"><Icon className="h-5 w-5" strokeWidth={3} /></span>
          : <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center", t.icon)}><Icon className={cn("h-8 w-8", tone === "amber" && "fill-[#f6a12a] text-white", tone === "red" && "fill-[#e5484d] text-white")} strokeWidth={tone === "amber" || tone === "red" ? 2.2 : 1.9} /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-[min(3.7vw,15.5px)]/[1.25] font-bold text-[#142f4d] dark:text-accent">{label}</span>
          <span className="mt-0.5 block text-[12.5px]/[1.3] text-[#2b3d4f] [overflow-wrap:anywhere] dark:text-accent-muted">{note}</span>
          {note2 ? <span className="block truncate text-[12px]/[1.3] text-[#4b6475] dark:text-accent-subtle">{note2}</span> : null}
        </span>
        <span className={cn("inline-flex min-h-[32px] max-w-[40%] shrink-0 items-center justify-center rounded-full px-3 py-1 text-center text-[12.5px] font-semibold leading-tight", outline ? cn("border-[1.5px] bg-white/70 dark:bg-transparent", t.out) : t.pill)}>
          <span className="min-w-0 [overflow-wrap:anywhere]">{pill}</span>
        </span>
      </button>
    </li>
  );
}

function ProfileAction({ icon: Icon, title, body, onClick, highlight }: { icon: LucideIcon; title: string; body: string; onClick: () => void; highlight?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-3.5 rounded-xl border p-3 text-left transition-all hover:shadow-sm max-sm:gap-2 max-sm:p-2.5 sm:rounded-2xl sm:p-3.5 lg:p-3 lg:!border-transparent lg:!bg-[#f6fbf9] lg:shadow-[0_4px_14px_rgba(14,59,67,0.07)] lg:dark:!bg-surface lg:hover:shadow-[0_8px_20px_rgba(14,59,67,0.1)] lg:dark:!border-border",
        highlight ? "border-primary/20 bg-primary/[0.08] hover:bg-primary/[0.12] sm:border-[#cfe8dd] sm:bg-[#f1faf6] sm:dark:border-primary/30 sm:dark:bg-primary/[0.08]" : "border-border bg-surface hover:border-primary/30 sm:bg-[#fbfdfc] sm:dark:bg-surface",
      )}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary max-sm:h-8 max-sm:w-8 sm:h-12 sm:w-12 sm:bg-[#dff3ea] sm:text-[#156b55] sm:dark:bg-primary/15 sm:dark:text-primary lg:h-[58px] lg:w-[58px] lg:bg-[#d9f1e5] lg:text-[#156b55]"><Icon className="h-5 w-5 max-sm:h-4 max-sm:w-4 sm:h-[22px] sm:w-[22px] lg:h-7 lg:w-7" strokeWidth={1.9} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-tight text-[#0e3b43] [overflow-wrap:anywhere] dark:text-accent max-sm:text-[12.5px] sm:text-[15px] sm:font-bold lg:text-[16px] lg:text-[#13304a] lg:dark:text-accent">{title}</span>
        <span className="block text-xs text-accent-subtle max-sm:hidden sm:mt-0.5 sm:text-[13px] lg:text-[13.5px] lg:text-[#3a5468] lg:dark:text-accent-subtle">{body}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint group-hover:text-primary max-sm:hidden lg:h-5 lg:w-5 lg:text-[#0e3b43] lg:dark:text-accent-subtle" />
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
  const isPhone = useIsPhone();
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

  const bookingSection = (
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
                    <button key={surgeon.id} onClick={() => { setSelectedSurgeonId(surgeon.id); setSelectedSlot(""); }} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition max-sm:rounded-full max-sm:p-1.5 max-sm:pr-4 ${active ? "border-primary bg-info-light dark:border-primary dark:bg-primary/20" : "border-border bg-surface dark:border-neutral-700 dark:bg-neutral-950"}`}>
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
  );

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

      {bookingSection}

      <ClinicReviewsSection clinicId={clinic.id} clinicName={clinic.name} clinicAddress={clinic.address} clinicPhoto={photos?.[0]} openForAppointment={reviewParam} />
    </>
  );

  if (embedded && !isPhone) {
    return (
      <div className="w-full animate-in">
        <ClinicDetailsDesk
          key={clinic.id}
          clinic={clinic}
          photos={photos}
          onOpenPhoto={setViewerIndex}
          vetPhoto={(userId) => (userId ? vetPhotos.get(userId) || undefined : undefined)}
          booking={bookingSection}
          initialTab={reviewParam ? "reviews" : "overview"}
          reviews={<ClinicReviewsSection clinicId={clinic.id} clinicName={clinic.name} clinicAddress={clinic.address} clinicPhoto={photos?.[0]} openForAppointment={reviewParam} />}
          onBack={() => (onBack ? onBack() : navigate("/pets?tab=clinics"))}
        />
        {photos && photos.length > 0 && <PhotoViewer key={viewerIndex ?? -1} photos={photos} index={viewerIndex} onClose={() => setViewerIndex(null)} />}
      </div>
    );
  }

  if (embedded) {
    return (
      <div className="w-full animate-in">
        <PhoneClinicDetails
          clinic={clinic}
          photos={photos}
          onOpenPhoto={setViewerIndex}
          vetPhoto={(userId) => (userId ? vetPhotos.get(userId) || undefined : undefined)}
          booking={bookingSection}
          initialTab={reviewParam ? "reviews" : "overview"}
          reviews={<ClinicReviewsSection clinicId={clinic.id} clinicName={clinic.name} clinicAddress={clinic.address} clinicPhoto={photos?.[0]} openForAppointment={reviewParam} />}
        />
        {photos && photos.length > 0 && <PhotoViewer key={viewerIndex ?? -1} photos={photos} index={viewerIndex} onClose={() => setViewerIndex(null)} />}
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
  const isPhone = useIsPhone();
  // Desktop step 1: which vital tile is open; phones: the full symptom list behind "More".
  const [activeVital, setActiveVital] = useState(0);
  const [showAllSymptoms, setShowAllSymptoms] = useState(false);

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
  // `s`: short label [en, si, ta] for the equal-width answer buttons on phones.
  type VitalOption = { v: string; en: string; si: string; ta: string; s?: [string, string, string] };
  const VITALS: Record<string, VitalOption[]> = {
    activity: [
      { v: "normal", en: "Normal", si: "සාමාන්‍ය", ta: "இயல்பு" },
      { v: "mild", en: "Slightly less active", si: "මඳක් අඩු ක්‍රියාකාරී", ta: "சற்று குறைவான செயல்பாடு", s: ["Less active", "අඩුවෙන්", "குறைவு"] },
      { v: "lethargic", en: "Very low (lethargic)", si: "ඉතා අඩු (අලස)", ta: "மிகக் குறைவு (சோர்வு)", s: ["Very low", "ඉතා අඩු", "மிகக் குறைவு"] },
    ],
    appetite: [
      { v: "normal", en: "Eating normally", si: "සාමාන්‍යයෙන් අනුභව කරයි", ta: "இயல்பாக சாப்பிடுகிறது", s: ["Normal", "සාමාන්‍ය", "இயல்பு"] },
      { v: "reduced", en: "Eating less", si: "අඩුවෙන් අනුභව කරයි", ta: "குறைவாக சாப்பிடுகிறது", s: ["Eating less", "අඩුවෙන්", "குறைவு"] },
      { v: "none", en: "Not eating", si: "අනුභව නොකරයි", ta: "சாப்பிடவில்லை", s: ["Not eating", "කන්නේ නැත", "இல்லை"] },
    ],
    water: [
      { v: "normal", en: "Drinking normally", si: "සාමාන්‍යයෙන් ජලය පානය", ta: "இயல்பாக தண்ணீர் குடிக்கிறது", s: ["Normal", "සාමාන්‍ය", "இயல்பு"] },
      { v: "increased", en: "Drinking more than usual", si: "සුපුරුදුට වඩා වැඩියෙන්", ta: "வழக்கத்தை விட அதிகம்", s: ["More", "වැඩියෙන්", "அதிகம்"] },
      { v: "reduced", en: "Drinking less than usual", si: "සුපුරුදුට වඩා අඩුවෙන්", ta: "வழக்கத்தை விட குறைவு", s: ["Less", "අඩුවෙන්", "குறைவு"] },
    ],
    urine: [
      { v: "normal", en: "Normal", si: "සාමාන්‍ය", ta: "இயல்பு" },
      { v: "increased", en: "Urinating more than usual", si: "සුපුරුදුට වඩා වැඩියෙන් මුත්‍රා", ta: "வழக்கத்தை விட அதிக சிறுநீர்", s: ["More", "වැඩියෙන්", "அதிகம்"] },
      { v: "reduced", en: "Urinating less / straining", si: "අඩුවෙන් / අපහසුවෙන් මුත්‍රා", ta: "குறைவாக / சிரமத்துடன் சிறுநீர்", s: ["Straining", "අපහසුයි", "சிரமம்"] },
    ],
    vomiting: [
      { v: "none", en: "No vomiting", si: "වමනය නැත", ta: "வாந்தி இல்லை", s: ["None", "නැත", "இல்லை"] },
      { v: "once", en: "Once", si: "වරක්", ta: "ஒருமுறை" },
      { v: "multiple", en: "Several times", si: "කිහිප වතාවක්", ta: "பலமுறை", s: ["Several", "කිහිපවරක්", "பலமுறை"] },
      { v: "persistent", en: "Persistent (can't keep food down)", si: "නිරන්තරයෙන්", ta: "தொடர்ச்சியாக", s: ["Persistent", "නිරන්තර", "தொடர்ச்சி"] },
    ],
    diarrhea: [
      { v: "none", en: "None", si: "නැත", ta: "இல்லை" },
      { v: "mild", en: "Mild", si: "සුළු", ta: "இலகு" },
      { v: "moderate", en: "Moderate", si: "මධ්‍යම", ta: "மிதம்" },
      { v: "severe", en: "Severe", si: "දැඩි", ta: "கடுமை" },
    ],
  };
  const optLabel = (o: VitalOption) => (language === "si" ? o.si : language === "ta" ? o.ta : o.en);
  const optShort = (o: VitalOption) => (o.s ? o.s[language === "si" ? 1 : language === "ta" ? 2 : 0] : optLabel(o));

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
  const phoneHints: Record<string, string> = {
    activity: L("How active is your pet?", "ඔබේ සුරතලා කෙතරම් ක්‍රියාශීලීද?", "எவ்வளவு சுறுசுறுப்பாக உள்ளது?"),
    appetite: L("Is your pet eating well?", "ඔබේ සුරතලා හොඳින් කනවාද?", "நன்றாகச் சாப்பிடுகிறதா?"),
    water: L("How much water do they drink?", "කොපමණ ජලය බොනවාද?", "எவ்வளவு தண்ணீர் குடிக்கிறது?"),
    urine: L("How often do they pee?", "කොපමණ වාරයක් මුත්‍රා කරනවාද?", "எவ்வளவு அடிக்கடி சிறுநீர் கழிக்கிறது?"),
    vomiting: L("Have they vomited?", "වමනය කළාද?", "வாந்தி எடுத்ததா?"),
    diarrhea: L("Any loose stools?", "ලිහිල් මළපහ තිබේද?", "தளர்வான மலம் உள்ளதா?"),
  };
  const vitalRows = [
    { key: "activity", ...vitalFields[0] },
    { key: "appetite", ...vitalFields[1] },
    { key: "water", ...vitalFields[2] },
    { key: "urine", ...vitalFields[3] },
    { key: "vomiting", ...vitalFields[4] },
    { key: "diarrhea", ...vitalFields[5] },
  ];
  const stepNames = [L("Symptoms", "රෝග ලක්ෂණ", "அறிகுறிகள்"), L("Details", "විස්තර", "விவரங்கள்"), L("Results", "ප්‍රතිඵල", "முடிவுகள்")];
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
  const goBackStep = () => {
    setFormError("");
    if (step === 1) { if (embedded && onBack) onBack(); else navigate(-1); return; }
    setStep((n) => n - 1);
    scrollPageTop();
  };
  const SexIcon = pet.sex === "female" ? Venus : Mars;
  const changePetSelect = (className: string) => (
    <SelectField
      className={cn("w-auto shrink-0", className)}
      triggerClassName="h-11 rounded-full border-[#cfe3dc] px-4 font-medium max-sm:h-8 max-sm:gap-1 max-sm:px-2.5 max-sm:text-xs"
      aria-label={L("Change pet", "සුරතලා වෙනස් කරන්න", "செல்லப்பிராணியை மாற்று")}
      value={pet.id}
      onValueChange={(id) => { if (id !== pet.id) navigate(`/pets/symptoms/${id}`); }}
      options={pets.map((p) => ({ value: p.id, label: p.id === pet.id ? L("Change pet", "සුරතලා වෙනස් කරන්න", "செல்லப்பிராணியை மாற்று") : p.name, icon: p.id === pet.id ? Pencil : PawPrint }))}
    />
  );

  // ── Nov 25 designs: "SathSuwā Pet Health Check MUI3.png" (phones) and "Mint Pet Health Check Dashboard DUI.png" ──
  // Phones ask the vitals and the symptom checklist on step 1, then other symptoms, duration, notes and the
  // photo on step 2, and the summary on step 3. The desktop keeps vitals / symptoms / notes as its three steps.
  // The questions and answers are the model's own (VITALS, symptomOptions); only their look follows the designs.
  const optIcons: Record<string, LucideIcon[]> = {
    activity: [Smile, TriangleAlert, BatteryLow],
    appetite: [Utensils, Soup, UtensilsCrossed],
    water: [GlassWater, Droplets, Droplet],
    urine: [Smile, Toilet, TriangleAlert],
    vomiting: [Smile, CircleDot, Waves, TriangleAlert],
    diarrhea: [Smile, Droplet, Droplets, TriangleAlert],
  };
  const symptomIcons: Record<string, LucideIcon> = {
    lethargy: BatteryLow, coughing: AudioLines, fever: Thermometer, "reduced-activity": Footprints, "stiff-gait": Bone,
    "loss-of-appetite": UtensilsCrossed, "skin-irritation": Scan, "ear-scratching": Ear, "head-shaking": RotateCcw,
    "breathing-difficulty": Wind, "pale-gums": CircleDashed, "weight-loss": Scale, "swollen-abdomen": CircleDot,
    "lump-swelling": Target, "yellow-gums": Eye, fainting: TriangleAlert,
  };
  // The most common signs first; "More" opens the rest (anything ticked stays in view).
  const COMMON_SYMPTOMS = ["fever", "loss-of-appetite", "coughing", "lethargy", "skin-irritation"];
  const orderedSymptoms = [...symptomOptions].sort((a, b) => {
    const ia = COMMON_SYMPTOMS.indexOf(a.id), ib = COMMON_SYMPTOMS.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const shownSymptoms = showAllSymptoms ? orderedSymptoms : orderedSymptoms.filter((o) => COMMON_SYMPTOMS.includes(o.id) || symptoms.includes(o.id));

  const choice = (on: boolean) => cn(
    "relative flex items-center justify-center gap-1.5 rounded-full border text-center transition-colors active:scale-[0.98]",
    on
      ? "border-[1.5px] border-[#156b55] bg-[#e5f5ec] font-semibold text-[#13304a] dark:border-primary dark:bg-primary/15 dark:text-accent"
      : "border-[#d6dde3] bg-white text-[#2b3445] hover:border-[#156b55]/50 dark:border-border dark:bg-surface dark:text-accent-muted",
  );
  const tick = (
    <span aria-hidden="true" className="absolute -right-1 -top-1.5 flex h-[19px] w-[19px] items-center justify-center rounded-full bg-[#156b55] text-white ring-2 ring-white dark:bg-primary dark:ring-surface lg:h-6 lg:w-6">
      <Check className="h-3 w-3 lg:h-3.5 lg:w-3.5" strokeWidth={3.2} />
    </span>
  );
  const qHead = (n: number | null, title: string, hint?: ReactNode, htmlFor?: string) => (
    <div className="flex items-start gap-2.5 lg:gap-3">
      {n != null && <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-[12px] font-bold text-white dark:bg-primary lg:h-7 lg:w-7 lg:text-[14px]">{n}</span>}
      <div className="min-w-0">
        {htmlFor
          ? <label htmlFor={htmlFor} className="block text-[13.5px]/[1.25] font-bold text-[#13304a] dark:text-accent lg:text-[17px]">{title}</label>
          : <h3 className="text-[13.5px]/[1.25] font-bold text-[#13304a] dark:text-accent lg:text-[17px]">{title}</h3>}
        {hint ? <p className="mt-0.5 text-[11.5px]/[1.35] text-[#5b6878] dark:text-accent-subtle lg:text-[14px]">{hint}</p> : null}
      </div>
    </div>
  );
  const optional = <span className="font-normal text-[#5b6878] dark:text-accent-subtle">{L("(optional)", "(විකල්ප)", "(விருப்பத்தேர்வு)")}</span>;

  // One vital as answer cards (the first question, as drawn) or as icon pills.
  const vitalAnswers = (field: (typeof vitalRows)[number], cards: boolean) => {
    const icons = cards && field.key === "activity" ? [Smile, Meh, Frown] : optIcons[field.key] ?? [];
    const four = field.options.length === 4;
    return (
      <div role="radiogroup" aria-label={field.label} className={cn("mt-3 grid gap-2", four ? "grid-cols-2" : "grid-cols-3")}>
        {field.options.map((o, i) => {
          const on = field.value === o.v;
          const Icon = icons[i] ?? Check;
          return (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={optLabel(o)}
              title={optLabel(o)}
              onClick={() => field.set(o.v)}
              className={cn(
                "relative flex min-w-0 items-center justify-center border text-center transition-colors active:scale-[0.98]",
                on ? "border-transparent bg-gradient-to-b from-[#1f8a6a] to-[#156b55] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.28)] dark:from-primary dark:to-primary dark:text-[#04211c]" : "border-[#dbe7e2] bg-white text-[#2b3445] dark:border-border dark:bg-surface dark:text-accent-muted",
                cards ? "min-h-[74px] flex-col gap-1.5 rounded-[18px] px-1 py-2 text-[min(3.4vw,14px)]/[1.2]" : "min-h-[42px] gap-1.5 rounded-full px-2 py-1.5 text-[min(3.3vw,13.5px)]/[1.2]",
              )}
            >
              {cards ? <Icon aria-hidden="true" className={cn("h-8 w-8 shrink-0", on ? "text-white dark:text-[#04211c]" : "text-[#1d8a60] dark:text-primary")} strokeWidth={1.8} /> : null}
              <span className="min-w-0 [overflow-wrap:anywhere]">{optShort(o)}</span>
              {on ? (cards
                ? <CircleCheck aria-hidden="true" className="absolute right-2 top-2 h-5 w-5 text-white dark:text-[#04211c]" strokeWidth={2} />
                : <CircleCheck aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-white dark:text-[#04211c]" strokeWidth={2} />) : null}
            </button>
          );
        })}
      </div>
    );
  };

  const symptomChips = (grid: boolean) => (
    <div className={cn(grid ? "grid grid-cols-2 gap-2.5 xl:grid-cols-3" : "flex flex-wrap gap-2 [&>*]:flex-auto")}>
      {(grid ? orderedSymptoms : shownSymptoms).map((option) => {
        const on = symptoms.includes(option.id);
        const Icon = symptomIcons[option.id] ?? PawPrint;
        return (
          <label key={option.id} className={cn(choice(on), "cursor-pointer focus-within:ring-2 focus-within:ring-primary/30", grid ? "min-h-[52px] justify-start gap-3 rounded-[14px] px-4 text-[14.5px]" : "min-h-[32px] whitespace-nowrap px-3 py-1 text-[11.5px]/[1.2]")}>
            <input type="checkbox" checked={on} onChange={() => toggleSymptom(option.id)} className="sr-only" />
            <Icon aria-hidden="true" className={cn("shrink-0", grid ? "h-5 w-5" : "h-4 w-4", on ? "text-[#156b55] dark:text-primary" : "text-[#2b3445] dark:text-accent-muted")} />
            <span className="min-w-0 [overflow-wrap:break-word]">{option.label}</span>
            {on && tick}
          </label>
        );
      })}
      {!grid && (
        <button type="button" onClick={() => setShowAllSymptoms((v) => !v)} aria-expanded={showAllSymptoms} className={cn(choice(false), "min-h-[32px] px-3 py-1 text-[11.5px]")}>
          {showAllSymptoms ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <Ellipsis className="h-4 w-4" aria-hidden="true" />}
          {showAllSymptoms ? L("Less", "අඩුවෙන්", "குறைவு") : L("More", "තවත්", "மேலும்")}
        </button>
      )}
    </div>
  );

  const otherSymptomsBlock = (
    <div>
      <textarea
        id="other-symptoms"
        value={otherSymptoms}
        maxLength={500}
        rows={isPhone ? 2 : 3}
        onChange={(e) => { setOtherSymptoms(e.target.value); if (formError) setFormError(""); }}
        className={cn("mt-2.5 resize-none", textAreaClass, "max-lg:rounded-2xl max-lg:text-[13.5px]")}
        placeholder={L("e.g. sneezing, red eyes, hair loss on the back, limping on the front left leg", "උදා. කිවිසීම, රතු ඇස්, පිටේ ලොම් හැලීම, ඉදිරි වම් කකුලෙන් කොර ගැසීම", "எ.கா. தும்மல், சிவந்த கண்கள், முதுகில் முடி உதிர்தல், முன் இடது காலில் நொண்டுதல்")}
      />
      <p className="mt-1 text-right text-xs tabular-nums text-accent-faint">{otherSymptoms.length}/500</p>
    </div>
  );
  const durationBlock = (
    <div role="radiogroup" aria-label={L("How long has this been going on?", "මෙය කොපමණ කාලයක් තිස්සේද?", "இது எவ்வளவு காலமாக நடக்கிறது?")} className="mt-2.5 grid grid-cols-3 gap-2 lg:flex lg:flex-wrap lg:items-center">
      {[1, 2, 3, 5, 7, 14].map((d) => (
        <button key={d} type="button" role="radio" aria-checked={durationDays === d} onClick={() => setDurationDays(d)} className={cn(choice(durationDays === d), "min-h-[36px] px-3.5 text-[13px] lg:min-h-10 lg:text-[14px]")}>
          {dayLabel(d)}{durationDays === d && tick}
        </button>
      ))}
      {/* Any other number of days: type it or step it. */}
      <span className={cn("inline-flex items-center gap-1 rounded-full border bg-surface p-1 max-lg:col-span-3 max-lg:justify-between", [1, 2, 3, 5, 7, 14].includes(durationDays) ? "border-[#d6dde3] dark:border-border" : "border-[#156b55] ring-1 ring-[#156b55] dark:border-primary dark:ring-primary")}>
        <button type="button" onClick={() => setDurationDays((d) => Math.max(1, d - 1))} disabled={durationDays <= 1} aria-label={L("One day less", "දිනයක් අඩුවෙන්", "ஒரு நாள் குறைவு")} className="flex h-8 w-8 items-center justify-center rounded-full text-[#13304a] transition-colors hover:bg-surface-secondary disabled:opacity-40 dark:text-accent"><Minus className="h-4 w-4" /></button>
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
          className="w-12 bg-transparent text-center text-[14px] font-semibold tabular-nums text-[#13304a] outline-none [appearance:textfield] dark:text-accent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button type="button" onClick={() => setDurationDays((d) => Math.min(365, d + 1))} disabled={durationDays >= 365} aria-label={L("One day more", "තවත් දිනයක්", "ஒரு நாள் அதிகம்")} className="flex h-8 w-8 items-center justify-center rounded-full text-[#13304a] transition-colors hover:bg-surface-secondary disabled:opacity-40 dark:text-accent"><Plus className="h-4 w-4" /></button>
        <span className="pr-2 text-[13px] text-accent-subtle">{L(durationDays === 1 ? "day" : "days", durationDays === 1 ? "දිනයක්" : "දින", durationDays === 1 ? "நாள்" : "நாட்கள்")}</span>
      </span>
    </div>
  );
  const notesBlock = (
    <div>
      <textarea
        id="extra-notes"
        value={notes}
        maxLength={1000}
        rows={isPhone ? 2 : 3}
        onChange={(e) => setNotes(e.target.value)}
        className={cn("mt-2.5 resize-none", textAreaClass, "max-lg:rounded-2xl max-lg:text-[13.5px]")}
        placeholder={L("e.g. started after a change in food, worse in the mornings…", "උදා. ආහාර වෙනස් කිරීමෙන් පසු ආරම්භ විය, උදෑසන වඩාත් නරකයි…", "எ.கா. உணவு மாற்றத்திற்குப் பிறகு தொடங்கியது, காலையில் மோசமாக உள்ளது…")}
      />
      <p className="mt-1 text-right text-xs tabular-nums text-accent-faint">{notes.length}/1000</p>
    </div>
  );
  const photoBlock = imageDataUrl ? (
    <div className="mt-2.5 flex flex-col gap-3 sm:flex-row sm:items-center">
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
        "mt-2.5 flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed px-3 py-2.5 text-left transition-colors focus-within:ring-2 focus-within:ring-primary/30 lg:flex-col lg:justify-center lg:gap-2 lg:border-2 lg:px-4 lg:py-7 lg:text-center",
        dragOver ? "border-primary bg-primary/[0.06]" : "border-[#c7ddd4] bg-[#f8fcfa] hover:border-primary/60 dark:border-border dark:bg-surface-secondary",
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e3f2ec] text-[#156b55] dark:bg-primary/15 dark:text-primary lg:h-12 lg:w-12"><Camera className="h-4 w-4 lg:h-5 lg:w-5" /></span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-[#13304a] dark:text-accent lg:text-sm">{L("Tap to upload or take a photo", "උඩුගත කිරීමට හෝ ඡායාරූපයක් ගැනීමට තට්ටු කරන්න", "பதிவேற்ற அல்லது புகைப்படம் எடுக்கத் தட்டவும்")}</span>
        <span className="block text-xs text-accent-subtle max-lg:hidden">{L("or drag a photo here · JPG, PNG or HEIC, up to 20 MB", "නැතහොත් ඡායාරූපයක් මෙතැනට අදින්න · JPG, PNG හෝ HEIC, 20 MB දක්වා", "அல்லது புகைப்படத்தை இங்கே இழுக்கவும் · JPG, PNG அல்லது HEIC, 20 MB வரை")}</span>
      </span>
      <input type="file" accept="image/*" className="sr-only" onChange={(e) => { handleImageUpload(e.target.files?.[0] ?? null); e.target.value = ""; }} />
    </label>
  );
  const photoHint = isPhone
    ? L("For the vet only. It doesn't change the match.", "පශු වෛද්‍යවරයාට පමණි. එය ගැළපීම වෙනස් නොකරයි.", "கால்நடை மருத்துவருக்கு மட்டும். இது பொருத்தத்தை மாற்றாது.")
    : L("A clear, close photo of the affected area (skin, eyes, ears, a wound, stool or vomit) is attached to the report for the vet. The condition match itself comes from your answers and notes, not from the photo.", "බලපෑමට ලක් වූ ප්‍රදේශයේ (සම, ඇස්, කන්, තුවාලයක්, මළපහ හෝ වමනය) පැහැදිලි, සමීප ඡායාරූපයක් පශු වෛද්‍යවරයා සඳහා වාර්තාවට අමුණනු ලැබේ. තත්ත්වයේ ගැළපීම ලැබෙන්නේ ඡායාරූපයෙන් නොව ඔබේ පිළිතුරු සහ සටහන් වලිනි.", "பாதிக்கப்பட்ட பகுதியின் (தோல், கண்கள், காதுகள், காயம், மலம் அல்லது வாந்தி) தெளிவான, அருகிலிருந்து எடுத்த புகைப்படம் கால்நடை மருத்துவருக்காக அறிக்கையுடன் இணைக்கப்படும். நிலைமைப் பொருத்தம் புகைப்படத்திலிருந்து அல்ல, உங்கள் பதில்கள் மற்றும் குறிப்புகளிலிருந்தே வருகிறது.");
  const reviewBlock = (
    <div className="rounded-2xl bg-[#f3f9f6] p-3.5 dark:bg-surface-secondary lg:p-4">
      <p className="text-sm font-semibold text-[#13304a] dark:text-accent">{L("You reported", "ඔබ වාර්තා කළේ", "நீங்கள் தெரிவித்தவை")}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {vitalFields.filter((f) => f.value !== f.options[0].v).map((f) => (
          <Badge key={f.label} variant="warning">{f.label}: {optLabel(f.options.find((o) => o.v === f.value) ?? f.options[0])}</Badge>
        ))}
        {symptomOptions.filter((o) => symptoms.includes(o.id)).map((o) => <Badge key={o.id} variant="info">{o.label}</Badge>)}
        <Badge>{dayLabel(durationDays)}</Badge>
        {imageDataUrl ? <Badge variant="success"><Camera className="mr-1 h-3.5 w-3.5" />{L("Photo attached", "ඡායාරූපය අමුණා ඇත", "புகைப்படம் இணைக்கப்பட்டது")}</Badge> : null}
      </div>
      {otherSymptoms.trim() ? <p className="mt-2 text-sm text-accent-muted"><span className="font-medium text-[#13304a] dark:text-accent">{L("Other symptoms", "වෙනත් රෝග ලක්ෂණ", "பிற அறிகுறிகள்")}:</span> {otherSymptoms.trim()}</p> : null}
      {notes.trim() ? <p className="mt-1 text-sm text-accent-muted"><span className="font-medium text-[#13304a] dark:text-accent">{L("Notes", "සටහන්", "குறிப்புகள்")}:</span> {notes.trim()}</p> : null}
      <button type="button" onClick={() => { setStep(1); scrollPageTop(); }} className="mt-2 inline-flex min-h-[40px] items-center py-2 text-sm font-medium text-[#156b55] hover:underline dark:text-primary">{L("Change answers", "පිළිතුරු වෙනස් කරන්න", "பதில்களை மாற்றவும்")}</button>
    </div>
  );
  const errorBlock = formError ? (
    <div role="alert" className="rounded-xl border border-warning/30 bg-warning-light px-3.5 py-2.5 text-sm text-warning-fg">{formError}</div>
  ) : null;
  const goNext = () => {
    if (step === 2 && symptoms.length === 0 && !otherSymptoms.trim()) {
      setFormError(L("Please tick at least one symptom, or describe it under Other symptoms.", "කරුණාකර අවම වශයෙන් එක් රෝග ලක්ෂණයක් තෝරන්න, නැතහොත් වෙනත් රෝග ලක්ෂණ යටතේ විස්තර කරන්න.", "குறைந்தது ஒரு அறிகுறியைத் தேர்ந்தெடுக்கவும், அல்லது பிற அறிகுறிகள் பகுதியில் விவரிக்கவும்."));
      return;
    }
    setFormError("");
    setStep((n) => n + 1);
    scrollPageTop();
  };
  const otherTitle = L("Other symptoms", "වෙනත් රෝග ලක්ෂණ", "பிற அறிகுறிகள்");
  const otherHint = L("Anything not in the list, in your own words.", "ලැයිස්තුවේ නැති ඕනෑම දෙයක් ඔබේම වචනවලින්.", "பட்டியலில் இல்லாதவற்றை உங்கள் சொந்த வார்த்தைகளில்.");
  const howLongTitle = L("How long has this been going on?", "මෙය කොපමණ කාලයක් තිස්සේද?", "இது எவ்வளவு காலமாக நடக்கிறது?");
  const howLongHint = L("Pick the closest, or set the number of days.", "ආසන්නම එක තෝරන්න, නැතහොත් දින ගණන සකසන්න.", "அருகிலுள்ளதைத் தேர்ந்தெடுக்கவும், அல்லது நாட்களின் எண்ணிக்கையை அமைக்கவும்.");
  const notesTitle = L("Anything else the vet should know?", "පශු වෛද්‍යවරයා දැනගත යුතු වෙනත් දෙයක්?", "கால்நடை மருத்துவர் அறிய வேண்டிய வேறு ஏதேனும்?");
  const notesHint = L("When it started, what changed, and whether it is getting better or worse.", "එය ආරම්භ වූයේ කවදාද, වෙනස් වූයේ කුමක්ද, සහ එය හොඳ වෙමින්ද නරක් වෙමින්ද යන්න.", "எப்போது தொடங்கியது, என்ன மாறியது, நிலை மேம்படுகிறதா மோசமாகிறதா.");
  const photoTitle = L("Photo of the problem", "ගැටලුවේ ඡායාරූපය", "பிரச்சினையின் புகைப்படம்");
  const checkLabel = analyzing ? L("Analysing…", "විශ්ලේෂණය කරමින්…", "பகுப்பாய்வு செய்கிறது…") : L("Check risk", "අවදානම පරීක්ෂා කරන්න", "ஆபத்தைச் சோதிக்கவும்");
  const petFacts = [pet.breed || pet.species, pet.age ? `${pet.age} ${L("years", "අවුරුදු", "வயது")}` : ""].filter(Boolean);
  const sexWord = pet.sex ? tr(pet.sex === "female" ? "female" : "male") : "";
  const sexColour = pet.sex === "female" ? "text-[#d6457a]" : "text-[#1d6fb0]";

  // Phones: Change pet stays (owner's request; the design has none).
  const changePetPill = (className: string) => (
    <SelectField
      className={className}
      triggerClassName="h-7 gap-1 rounded-full border-[#cfe8de] bg-[#eef8f4] px-2.5 text-[12px] font-semibold text-[#156b55] dark:border-border dark:bg-primary/10 dark:text-primary"
      aria-label={L("Change pet", "සුරතලා වෙනස් කරන්න", "செல்லப்பிராணியை மாற்று")}
      value={pet.id}
      onValueChange={(id) => { if (id !== pet.id) navigate(`/pets/symptoms/${id}`); }}
      options={pets.map((p) => ({ value: p.id, label: p.id === pet.id ? L("Change pet", "සුරතලා වෙනස් කරන්න", "செல்லப்பிராணியை மாற்று") : p.name, icon: p.id === pet.id ? Repeat : PawPrint }))}
    />
  );

  // ── Phone layout (MUI3) ──
  // Phones ("SathSuwā Pet Health Check.png"): the design's art under the floating header, a white stepper card,
  // the pet (with Change pet, kept at the owner's request), then each question as its own white card.
  const fieldIcon: Record<string, LucideIcon> = { activity: Footprints, appetite: Soup, water: GlassWater, urine: Toilet, vomiting: Waves, diarrhea: Droplets };
  const qCard = "rounded-[24px] bg-white p-4 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:border dark:border-border dark:bg-surface";
  const qTitle = "text-[min(4.1vw,17px)]/[1.25] font-bold text-[#123a48] dark:text-accent";
  const qHint = "mt-0.5 text-[min(3.3vw,13.5px)]/[1.35] text-[#3d5668] dark:text-accent-subtle";
  const phoneBody = (
    <div className="space-y-3.5 pb-1">
      <div className="relative isolate -mx-4 -mt-20 px-4 pb-2 pt-[calc(21vw)]" style={{ minHeight: "44.37vw" }}>
        <img src={hcHeroArt} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover object-[100%_100%] dark:hidden" />
        <img src={petsCutoutArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-2 -z-10 hidden w-[42%] max-w-[200px] select-none dark:block" />
        <div className={language === "en" ? "pr-[44%]" : "pr-[38%]"}>
          <div className="flex items-center gap-[2.5vw]">
            <span aria-hidden="true" className="relative flex h-[min(12vw,52px)] w-[min(12vw,52px)] shrink-0 items-center justify-center">
              <Heart className="h-full w-full fill-[#1d8a60] text-[#1d8a60] dark:fill-primary dark:text-primary" strokeWidth={1.5} />
              <PawPrint className="absolute h-[42%] w-[42%] -translate-y-[6%] fill-white text-white dark:fill-[#04211c] dark:text-[#04211c]" />
            </span>
            <h1 className={cn("min-w-0 font-extrabold tracking-[-0.01em] text-[#123a48] [overflow-wrap:anywhere] dark:text-accent", language === "en" ? "whitespace-nowrap text-[min(5.6vw,23px)]/[1.12]" : "text-[min(4.2vw,19px)]/[1.25]")}>{L("Health Check", "සෞඛ්‍ය පරීක්ෂාව", "ஆரோக்கிய சோதனை")}</h1>
          </div>
          <p className={cn("mt-2 font-medium text-[#3d4b5c] dark:text-accent-muted", language === "en" ? "text-[max(12px,min(3.4vw,15px))]/[1.3]" : "line-clamp-3 text-[11.5px]/[1.4]")}>{L("Quick check. Better care.", "ඉක්මන් පරීක්ෂාවක්. වඩා හොඳ සත්කාරයක්.", "விரைவான சோதனை. சிறந்த பராமரிப்பு.")}</p>
        </div>
      </div>

      {/* Stepper card: numbered circles joined by lines, the name under each */}
      <ol aria-label={`${L("Step", "පියවර", "படி")} ${step} / 3`} className="relative z-[1] flex items-start rounded-[24px] bg-white px-4 pb-3 pt-3.5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:border dark:border-border dark:bg-surface">
        {stepNames.map((name, i) => {
          const n = i + 1;
          const done = n < step;
          const current = n === step;
          return (
            <li key={name} aria-current={current ? "step" : undefined} className="relative flex min-w-0 flex-1 flex-col items-center">
              {n < 3 && <span aria-hidden="true" className={cn("absolute left-[calc(50%+22px)] right-[calc(-50%+22px)] top-[17px] h-[2px] rounded-full", done ? "bg-[#1d8a60] dark:bg-primary" : "bg-[#d5e6df] dark:bg-border")} />}
              <span className={cn("relative flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[15px] font-bold", done || current ? "bg-gradient-to-b from-[#2bb27a] to-[#17885a] text-white dark:from-primary dark:to-primary dark:text-[#04211c]" : "bg-[#eaf5f0] text-[#156b55] ring-1 ring-[#cfe6dc] dark:bg-surface-tertiary dark:text-accent-muted dark:ring-border")}>
                {done ? <Check className="h-4 w-4" strokeWidth={3.2} /> : n}
              </span>
              <span className={cn("mt-1.5 max-w-full text-center text-[min(3.3vw,13.5px)]/[1.2]", current ? "font-semibold text-[#123a48] dark:text-accent" : "text-[#4b5563] dark:text-accent-subtle")}>{name}</span>
            </li>
          );
        })}
      </ol>

      {/* The pet, with Change pet kept (the owner asked for it; the design has none). */}
      <section className={cn(qCard, "py-3")}>
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoDataUrl} size="lg" className="h-[54px] w-[54px] rounded-full ring-2 ring-[#cdebdc] ring-offset-2 ring-offset-white dark:ring-primary/30 dark:ring-offset-surface" />
            <button type="button" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} aria-label={tr("editPetTitle")} className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#156b55] text-white dark:border-surface dark:bg-primary">
              <Pencil className="h-3 w-3" />
            </button>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px]/[1.2] font-bold text-[#13304a] dark:text-accent">{pet.name}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px]/[1.35] text-[#3a4a5c] dark:text-accent-muted">
              {petFacts.map((f, i) => <span key={i} className="inline-flex items-center gap-1.5">{i > 0 && <span aria-hidden="true">•</span>}{f}</span>)}
              {pet.sex ? <span className="inline-flex items-center gap-1"><span aria-hidden="true">•</span>{sexWord}<SexIcon aria-hidden="true" className={cn("h-4 w-4", sexColour)} /></span> : null}
            </p>
            {pets.length > 1 && language === "en" && changePetPill("mt-1.5 w-fit max-w-full")}
          </div>
        </div>
        {pets.length > 1 && language !== "en" && changePetPill("mt-2 w-full [&_button]:w-full")}
      </section>

      {step === 1 && (
        <>
          {vitalRows.map((field, i) => {
            const FieldIcon = fieldIcon[field.key] ?? PawPrint;
            return (
              <section key={field.key} className={cn(qCard, i > 0 && i % 2 === 1 && "bg-gradient-to-br from-white to-[#eef8f3] dark:from-surface dark:to-surface")}>
                <div className="flex items-center gap-3">
                  {i === 0
                    ? <span aria-hidden="true" className="flex h-[min(12vw,50px)] w-[min(12vw,50px)] shrink-0 items-center justify-center rounded-full bg-[#156b55] text-[min(5vw,21px)] font-bold text-white dark:bg-primary dark:text-[#04211c]">1</span>
                    : <span aria-hidden="true" className="flex h-[min(12vw,50px)] w-[min(12vw,50px)] shrink-0 items-center justify-center rounded-[16px] bg-[#e8f5ee] text-[#1d8a60] dark:bg-primary/15 dark:text-primary"><FieldIcon className="h-[55%] w-[55%]" strokeWidth={1.9} /></span>}
                  <div className="min-w-0">
                    <h3 className={qTitle}>{i === 0 ? L("How is your pet doing?", "ඔබේ සුරතලා කෙසේද?", "உங்கள் செல்லப்பிராணி எப்படி இருக்கிறது?") : field.label}</h3>
                    <p className={qHint}>{i === 0 ? L("Pick the option that best matches today.", "අදට වඩාත් ගැළපෙන විකල්පය තෝරන්න.", "இன்றைக்கு மிகவும் பொருந்தும் விருப்பத்தைத் தேர்ந்தெடுக்கவும்.") : phoneHints[field.key]}</p>
                  </div>
                </div>
                {vitalAnswers(field, i === 0)}
              </section>
            );
          })}
          <section className={qCard}>
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-[min(12vw,50px)] w-[min(12vw,50px)] shrink-0 items-center justify-center rounded-[16px] bg-[#e8f5ee] text-[#1d8a60] dark:bg-primary/15 dark:text-primary"><Stethoscope className="h-[55%] w-[55%]" strokeWidth={1.9} /></span>
              <div className="min-w-0">
                <h3 className={qTitle}>{L("Any symptoms?", "රෝග ලක්ෂණ තිබේද?", "ஏதேனும் அறிகுறிகள்?")}</h3>
                <p className={qHint}>{L("Select any symptoms you notice.", "ඔබ දකින ඕනෑම රෝග ලක්ෂණයක් තෝරන්න.", "நீங்கள் கவனிக்கும் அறிகுறிகளைத் தேர்ந்தெடுக்கவும்.")}</p>
              </div>
            </div>
            <div className="mt-3">{symptomChips(false)}</div>
          </section>
        </>
      )}
      {step === 2 && (
        <section className={cn(qCard, "space-y-4")}>
          <div>{qHead(1, otherTitle, <>{otherHint} {optional}</>, "other-symptoms")}{otherSymptomsBlock}</div>
          <div>{qHead(2, howLongTitle, howLongHint)}{durationBlock}</div>
          <div>{qHead(3, notesTitle, <>{notesHint} {optional}</>, "extra-notes")}{notesBlock}</div>
          <div>{qHead(4, photoTitle, <>{photoHint} {optional}</>)}{photoBlock}</div>
        </section>
      )}
      {step === 3 && (
        <section className={cn(qCard, "space-y-3")}>
          {qHead(null, L("Review and send", "සමාලෝචනය කර යවන්න", "சரிபார்த்து அனுப்பவும்"), L("Check your answers, then check the risk.", "ඔබේ පිළිතුරු පරීක්ෂා කර අවදානම පරීක්ෂා කරන්න.", "உங்கள் பதில்களைச் சரிபார்த்து, ஆபத்தைச் சோதிக்கவும்."))}
          {reviewBlock}
        </section>
      )}

      {errorBlock}
      <div className="flex items-center gap-2.5 px-3">
        {step > 1 && (
          <button type="button" onClick={goBackStep} aria-label={L("Back", "ආපසු", "பின்")} className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border border-[#cfe3dc] bg-white text-[#156b55] active:scale-[0.97] dark:border-border dark:bg-surface dark:text-primary">
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          onClick={step < 3 ? goNext : analyze}
          disabled={analyzing}
          className="flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-4 py-2 text-center text-[min(4vw,16.5px)] font-semibold leading-tight text-white shadow-[0_8px_18px_rgba(15,107,80,0.25)] transition-transform active:scale-[0.98] disabled:opacity-70 dark:bg-primary"
        >
          {step < 3 ? <><Stethoscope className="h-5 w-5 shrink-0" />{step === 1 ? L("Continue to details", "විස්තර වෙත යන්න", "விவரங்களுக்குத் தொடரவும்") : L("Continue to review", "සමාලෝචනයට යන්න", "சரிபார்ப்புக்குத் தொடரவும்")}<ArrowRight className="h-5 w-5 shrink-0" /></> : <>{analyzing ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldPlus className="h-5 w-5" />}{checkLabel}</>}
        </button>
      </div>
      <p className="text-center text-xs text-accent-faint">{tr("decisionSupportNote")}</p>
    </div>
  );

  // ── Desktop layout (DUI) ──
  const deskArt = "pointer-events-none absolute bottom-0 right-0 h-[146%] w-auto max-w-[62%] select-none object-contain object-right-bottom";
  const deskTile = (field: (typeof vitalRows)[number], i: number) => {
    const Icon = rowIcons[field.key];
    const on = activeVital === i;
    const changed = field.value !== field.options[0].v;
    return (
      <button
        key={field.key}
        type="button"
        aria-expanded={on}
        aria-controls="vital-answers"
        onClick={() => setActiveVital(i)}
        className={cn(
          "relative flex min-h-[88px] items-center gap-4 rounded-[16px] border bg-white px-5 py-4 text-left transition-colors dark:bg-surface",
          on ? "border-[1.5px] border-[#156b55] bg-[#f3fbf7] dark:border-primary dark:bg-primary/10" : "border-[#e1e8e5] hover:border-[#156b55]/50 dark:border-border",
        )}
      >
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#eaf6f0] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-6 w-6" /></span>
        <span className="min-w-0">
          <span className="block text-[15px] font-medium text-[#13304a] dark:text-accent">{field.label}</span>
          <span className={cn("mt-1 block text-[14.5px]", changed ? "font-semibold text-warning-fg" : "text-[#3a5468] dark:text-accent-muted")}>{optLabel(field.options.find((o) => o.v === field.value) ?? field.options[0])}</span>
        </span>
        {on && <span aria-hidden="true" className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-[#156b55] text-white dark:bg-primary"><Check className="h-3.5 w-3.5" strokeWidth={3.2} /></span>}
      </button>
    );
  };
  const activeField = vitalRows[activeVital] ?? vitalRows[0];
  const deskTitle = step === 1 ? L("1. How is your pet doing?", "1. ඔබේ සුරතලා කෙසේද?", "1. உங்கள் செல்லப்பிராணி எப்படி இருக்கிறது?")
    : step === 2 ? L("2. What symptoms have you noticed?", "2. ඔබ දුටු රෝග ලක්ෂණ මොනවාද?", "2. நீங்கள் கவனித்த அறிகுறிகள் என்ன?")
    : L("3. Anything else, then check", "3. වෙනත් දෑ, ඉන්පසු පරීක්ෂා කරන්න", "3. வேறு ஏதேனும், பின்னர் சோதிக்கவும்");
  const deskSub = step === 1 ? L("Select the option that best describes your pet's condition.", "ඔබේ සුරතලාගේ තත්ත්වය වඩාත් හොඳින් විස්තර කරන විකල්පය තෝරන්න.", "உங்கள் செல்லப்பிராணியின் நிலையை சிறப்பாக விவரிக்கும் விருப்பத்தைத் தேர்ந்தெடுக்கவும்.")
    : step === 2 ? L("Select everything that applies, then how long it has been going on.", "අදාළ සියල්ල තෝරා, එය කොපමණ කලක සිටද යන්න තෝරන්න.", "பொருந்தும் அனைத்தையும் தேர்ந்தெடுத்து, எவ்வளவு காலமாக என்பதைத் தேர்ந்தெடுக்கவும்.")
    : L("Add anything else the vet should know, then check the risk.", "පශු වෛද්‍යවරයා දැනගත යුතු වෙනත් දේ එක් කර අවදානම පරීක්ෂා කරන්න.", "மருத்துவர் அறிய வேண்டிய வேறு எதையும் சேர்த்து, ஆபத்தைச் சோதிக்கவும்.");
  const deskBody = (
    <div className="space-y-5">
      <button type="button" onClick={() => navigate("/pets?tab=pets")} className="flex w-fit min-h-[40px] items-center gap-2 py-2 pr-3 text-[15px] font-medium text-[#156b55] hover:underline dark:text-primary lg:-mt-[58px]">
        <ArrowLeft className="h-4 w-4" />{L("Back to Pets", "සුරතලුන් වෙත ආපසු", "செல்லப்பிராணிகளுக்குத் திரும்பு")}
      </button>
      <section className="relative isolate">
        <div className="desk-banner-bg relative isolate min-h-[156px] overflow-hidden rounded-[22px] bg-gradient-to-r from-[#e8f6ef] via-[#e6f5ee] to-[#dcf1e6] shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:from-surface dark:via-surface dark:to-surface-secondary">
          <img src={hcDeskArt} alt="" aria-hidden="true" className={cn(deskArt, "-z-10 dark:opacity-60")} />
          <div className="relative flex min-h-[156px] max-w-[60%] items-center gap-6 py-5 pl-7 pr-4">
            <span aria-hidden="true" className="flex h-[100px] w-[100px] shrink-0 items-center justify-center rounded-full bg-[#d8efe3] text-[#156b55] dark:bg-primary/15 dark:text-primary"><PawPrint className="h-12 w-12" strokeWidth={2} /></span>
            <div className="min-w-0">
              <h1 className="text-[clamp(26px,2.1vw,34px)]/[1.15] font-bold tracking-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{L("Health Check", "සෞඛ්‍ය පරීක්ෂාව", "ஆரோக்கிய சோதனை")}</h1>
              <p className="mt-2 max-w-[400px] text-[15px]/[1.55] text-[#3a5468] dark:text-accent-muted">{L("Answer a few questions about your pet's symptoms. Get personalized insights and care recommendations.", "ඔබේ සුරතලාගේ රෝග ලක්ෂණ ගැන ප්‍රශ්න කිහිපයකට පිළිතුරු දෙන්න. ඔබේ සුරතලාට ගැළපෙන අවබෝධයක් සහ රැකවරණ උපදෙස් ලබා ගන්න.", "உங்கள் செல்லப்பிராணியின் அறிகுறிகள் பற்றிய சில கேள்விகளுக்குப் பதிலளிக்கவும். தனிப்பட்ட நுண்ணறிவுகளையும் பராமரிப்புப் பரிந்துரைகளையும் பெறுங்கள்.")}</p>
            </div>
          </div>
        </div>
        <img src={hcDeskArt} alt="" aria-hidden="true" className={cn(deskArt, "[mask-image:linear-gradient(to_bottom,#000_31.9%,transparent_32.1%)] dark:opacity-60")} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {/* Which pet this check is for */}
          <section className="flex items-center gap-5 rounded-[20px] bg-white p-4 shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:bg-surface">
            <PetAvatar name={pet.name} species={pet.species} photoUrl={pet.photoDataUrl} size="lg" className="h-[76px] w-[84px] rounded-[16px]" />
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 items-center gap-2 text-[22px] font-bold text-[#13304a] dark:text-accent"><span className="truncate">{pet.name}</span>{pet.sex ? <SexIcon aria-label={sexWord} className={cn("h-5 w-5 shrink-0", sexColour)} /> : null}</p>
              <p className="mt-1 text-[15px] text-[#3a5468] dark:text-accent-muted">{[...petFacts, pet.weightKg ? `${pet.weightKg} kg` : ""].filter(Boolean).join("  •  ")}</p>
            </div>
            {pets.length > 1 && changePetSelect("")}
          </section>

          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:bg-surface">
            <ol aria-label={`${L("Step", "පියවර", "படி")} ${step} / 3`} className="flex items-center border-b border-[#e7eeeb] px-8 py-4 dark:border-border">
              {stepNames.map((name, i) => {
                const n = i + 1;
                const done = n < step;
                const current = n === step;
                return (
                  <li key={name} aria-current={current ? "step" : undefined} className={cn("flex min-w-0 items-center gap-3", n < 3 && "flex-1")}>
                    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold", done || current ? "bg-[#156b55] text-white dark:bg-primary" : "bg-[#eef3f1] text-[#3a5468] dark:bg-surface-tertiary dark:text-accent-muted")}>
                      {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
                    </span>
                    <span className={cn("truncate text-[16px]", current ? "font-semibold text-[#156b55] dark:text-primary" : "text-[#3a5468] dark:text-accent-subtle")}>{name}</span>
                    {n < 3 ? <span aria-hidden="true" className={cn("mx-4 h-px min-w-4 flex-1", done ? "bg-[#156b55] dark:bg-primary" : "bg-[#d9e2de] dark:bg-border")} /> : <ArrowRight aria-hidden="true" className="ml-4 h-4 w-4 shrink-0 text-[#b9c8c2] dark:text-accent-faint" />}
                  </li>
                );
              })}
            </ol>

            <div className="px-8 py-6">
              <h2 className="text-[22px] font-bold text-[#13304a] dark:text-accent">{deskTitle}</h2>
              <p className="mt-1 text-[15px] text-[#3a5468] dark:text-accent-muted">{deskSub}</p>

              {step === 1 && (
                <>
                  <div className="mt-5 grid grid-cols-2 gap-3 2xl:grid-cols-3">{vitalRows.map(deskTile)}</div>
                  <div id="vital-answers" className="mt-4 flex flex-wrap items-center gap-3 rounded-[16px] bg-[#f3f9f6] px-5 py-4 dark:bg-surface-secondary">
                    <span className="mr-1 text-[15px] font-semibold text-[#13304a] dark:text-accent">{activeField.label}</span>
                    <span role="radiogroup" aria-label={activeField.label} className="flex flex-wrap gap-2.5">
                      {activeField.options.map((o, i) => {
                        const on = activeField.value === o.v;
                        const Icon = optIcons[activeField.key]?.[i] ?? Check;
                        return (
                          <button
                            key={o.v}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => { activeField.set(o.v); if (activeVital < vitalRows.length - 1) setActiveVital(activeVital + 1); }}
                            className={cn(choice(on), "min-h-10 px-4 text-[14px]")}
                          >
                            <Icon aria-hidden="true" className={cn("h-4 w-4", on ? "text-[#156b55] dark:text-primary" : "text-[#3a5468] dark:text-accent-muted")} />{optLabel(o)}{on && tick}
                          </button>
                        );
                      })}
                    </span>
                  </div>
                </>
              )}
              {step === 2 && (
                <div className="mt-5 space-y-6">
                  {symptomChips(true)}
                  <div>{qHead(null, otherTitle, <>{otherHint} {optional}</>, "other-symptoms")}{otherSymptomsBlock}</div>
                  <div>{qHead(null, howLongTitle, howLongHint)}{durationBlock}</div>
                </div>
              )}
              {step === 3 && (
                <div className="mt-5 space-y-6">
                  <div>{qHead(null, notesTitle, <>{notesHint} {optional}</>, "extra-notes")}{notesBlock}</div>
                  <div>{qHead(null, photoTitle, <>{photoHint} {optional}</>)}{photoBlock}</div>
                  {reviewBlock}
                </div>
              )}
              {errorBlock ? <div className="mt-4">{errorBlock}</div> : null}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#e7eeeb] px-8 py-5 dark:border-border">
              <button type="button" onClick={step === 1 ? () => navigate("/pets?tab=pets") : goBackStep} className="inline-flex h-12 min-w-[140px] items-center justify-center gap-2 rounded-full border border-[#cdd8d4] bg-white px-7 text-[15px] font-medium text-[#13304a] transition-colors hover:bg-[#f3f9f6] dark:border-border dark:bg-surface dark:text-accent">
                {step === 1 ? L("Cancel", "අවලංගු කරන්න", "ரத்து செய்") : <><ArrowLeft className="h-4 w-4" />{L("Back", "ආපසු", "பின்")}</>}
              </button>
              <button
                type="button"
                onClick={step < 3 ? goNext : analyze}
                disabled={analyzing}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#156b55] px-8 text-[15px] font-semibold text-white shadow-[0_8px_18px_rgba(15,107,80,0.22)] transition-colors hover:bg-[#0c5c45] disabled:opacity-70 dark:bg-primary"
              >
                {step < 3 ? <>{L("Next step", "ඊළඟ පියවර", "அடுத்த படி")}{step === 2 && symptoms.length ? ` · ${symptoms.length}` : ""}<ArrowRight className="h-4 w-4" /></> : <>{analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldPlus className="h-4 w-4" />}{checkLabel}</>}
              </button>
            </div>
          </section>
          <p className="text-center text-xs text-accent-faint">{tr("decisionSupportNote")}</p>
        </div>

        <aside className="space-y-4">
          <section className="overflow-hidden rounded-[20px] bg-gradient-to-b from-[#f2faf6] to-[#e8f6ee] shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:from-surface dark:to-surface-secondary">
            <div className="px-6 pt-6">
              <p className="flex items-center gap-3 text-[18px] font-bold text-[#13304a] dark:text-accent"><Lightbulb className="h-6 w-6 text-[#156b55] dark:text-primary" />{L("Good to know", "දැනගත යුතු දේ", "அறிய வேண்டியவை")}</p>
              <p className="mt-3 text-[14px]/[1.6] text-[#3a5468] dark:text-accent-muted">{goodToKnow}</p>
            </div>
            <img src={hcGoodArt} alt="" aria-hidden="true" className="mt-3 block w-full select-none dark:opacity-60" />
          </section>
          <section className="rounded-[20px] bg-white p-6 shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:bg-surface">
            <p className="flex items-center gap-3 text-[18px] font-bold text-[#13304a] dark:text-accent"><Phone className="h-5 w-5 text-[#156b55] dark:text-primary" />{L("Need urgent help?", "හදිසි උදව් අවශ්‍යද?", "அவசர உதவி தேவையா?")}</p>
            <p className="mt-3 text-[14px]/[1.6] text-[#3a5468] dark:text-accent-muted">{L("If your pet is in immediate danger or showing severe symptoms, contact a veterinary clinic right away.", "ඔබේ සුරතලා වහාම අනතුරේ නම් හෝ දැඩි රෝග ලක්ෂණ පෙන්වයි නම්, වහාම පශු වෛද්‍ය සායනයක් අමතන්න.", "உங்கள் செல்லப்பிராணி உடனடி ஆபத்தில் இருந்தால் அல்லது கடுமையான அறிகுறிகளைக் காட்டினால், உடனே கால்நடை மருத்துவமனையைத் தொடர்பு கொள்ளவும்.")}</p>
            <button type="button" onClick={() => navigate("/pets?tab=clinics")} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#156b55] bg-white px-4 text-[15px] font-semibold text-[#156b55] transition-colors hover:bg-[#f0faf5] dark:border-primary dark:bg-surface dark:text-primary">
              <SquarePlus className="h-5 w-5 fill-[#1d8a60] text-white dark:fill-primary dark:text-surface" />{L("Find a nearby clinic", "ළඟම සායනයක් සොයන්න", "அருகிலுள்ள மருத்துவமனையைக் கண்டறியவும்")}<ArrowRight className="h-4 w-4" />
            </button>
          </section>
        </aside>
      </div>
    </div>
  );

  const body = isPhone ? phoneBody : deskBody;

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
  const isPhone = useIsPhone();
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
            red_flags: (doc as { red_flags?: string[] }).red_flags ?? [],
            triage: (doc as { triage?: "red_flag" | "routine" | null }).triage ?? null,
            differential_close: Boolean((doc as { differential_close?: boolean }).differential_close),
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
        redFlags: result.red_flags,
        triage: result.triage,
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
          ? ["සරල ආහාර කුඩා ප්‍රමාණවලින් ලබා දෙන්න.", "විවේකය පවත්වා ශාරීරික වෙහෙස අඩු කරන්න.", "ආහාර රුචිය සහ ක්‍රියාකාරීත්ව වෙනස්කම් නිරීක්ෂණය කරන්න."]
          : language === "ta"
            ? ["எளிய உணவை சிறிய அளவில் வழங்கவும்.", "ஓய்வை பராமரித்து உடல் அழுத்தத்தை குறைக்கவும்.", "பசி மற்றும் செயல்பாட்டு மாற்றங்களை கண்காணிக்கவும்."]
            : ["Offer bland food in small portions.", "Maintain rest and reduce physical strain.", "Track appetite and activity changes."])
      : language === "si"
        ? ["සාමාන්‍ය ජලය පානය සහ සමබර ආහාර පවත්වන්න.", "රෝග ලක්ෂණ නිරීක්ෂණය කර වෙනස්කම් සටහන් කරන්න.", "සුරතලා අඩු ආතති පරිසරයක තබා හැසිරීම නිරීක්ෂණය කරන්න."]
        : language === "ta"
          ? ["இயல்பான நீர் அருந்துதலும் சமச்சீர் உணவும் பராமரிக்கவும்.", "அறிகுறிகளைக் கவனித்து மாற்றங்களைக் குறித்துக்கொள்ளுங்கள்.", "குறைந்த மன அழுத்த சூழலில் வைத்து நடத்தையை கண்காணிக்கவும்."]
          : ["Maintain normal hydration and balanced meals.", "Watch the symptoms and note any change.", "Keep pet in a low-stress environment and monitor behavior."];
  // The agent's time is the only one on the page; more than three days reads better in days.
  const urgencyHours = agent?.urgency_hours ?? null;
  const urgencyDays = urgencyHours !== null && urgencyHours > 72 ? Math.round(urgencyHours / 24) : null;
  const urgencyText = urgencyHours === null
    ? null
    : urgencyDays
      ? pickLang(`Seek veterinary advice within ${urgencyDays} days.`, `දින ${urgencyDays}ක් ඇතුළත පශු වෛද්‍ය උපදෙස් ලබාගන්න.`, `${urgencyDays} நாட்களுக்குள் கால்நடை ஆலோசனை பெறவும்.`)
      : pickLang(`Seek veterinary advice within ${urgencyHours} hours.`, `පැය ${urgencyHours}ක් ඇතුළත පශු වෛද්‍ය උපදෙස් ලබාගන්න.`, `${urgencyHours} மணிநேரத்திற்குள் கால்நடை ஆலோசனை பெறவும்.`);
  const vetAdvice = (result?.red_flags?.length ?? 0) > 0
    ? pickLang("Warning signs reported: contact a vet today. Don't wait to see if it settles.", "අනතුරු ඇඟවීමේ ලක්ෂණ වාර්තා විය: අදම පශු වෛද්‍යවරයෙකු අමතන්න. සමනය වේදැයි බලා නොසිටින්න.", "எச்சரிக்கை அறிகுறிகள் தெரிவிக்கப்பட்டன: இன்றே கால்நடை மருத்துவரைத் தொடர்பு கொள்ளுங்கள். சரியாகுமா என்று காத்திருக்க வேண்டாம்.")
    : result?.triage === "routine"
      ? pickLang("Usually not urgent. Book a routine vet visit within the next few days, and go sooner if it gets worse.", "සාමාන්‍යයෙන් හදිසි නොවේ. ඉදිරි දින කිහිපය තුළ සාමාන්‍ය පශු වෛද්‍ය පරීක්ෂාවක් වෙන් කරන්න; උග්‍ර වුවහොත් ඉක්මනින් යන්න.", "பொதுவாக அவசரமில்லை. அடுத்த சில நாட்களில் வழக்கமான கால்நடை வருகையைப் பதிவு செய்யுங்கள்; மோசமானால் விரைவில் செல்லுங்கள்.")
    : riskLevel === "HIGH RISK"
    ? (language === "si" ? "වහාම වෙට් උපදේශනයක් නිර්දේශ කරයි." : language === "ta" ? "உடனடி வெட் ஆலோசனை பரிந்துரைக்கப்படுகிறது." : "Immediate veterinary consultation recommended.")
    : urgencyText
      ? urgencyText
    : agentLoading
      ? tr("loadingData")
    : riskLevel === "MODERATE RISK"
      ? pickLang("Book a vet check soon, and go sooner if it gets worse.", "ඉක්මනින් පශු වෛද්‍ය පරීක්ෂාවක් වෙන් කරන්න; උග්‍ර වුවහොත් වඩාත් ඉක්මනින් යන්න.", "விரைவில் கால்நடை பரிசோதனையைப் பதிவு செய்யுங்கள்; மோசமானால் இன்னும் விரைவில் செல்லுங்கள்.")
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
      : { box: "bg-[#eef8f4] dark:bg-success/10", ring: "bg-[#d5efe4] text-[#156b55] dark:bg-success/20 dark:text-success-fg", text: "text-[#156b55] dark:text-success-fg", bar: "bg-success" };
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
  const OTHER_TONES = ["bg-[#e6f0fb] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg", "bg-[#f1ecff] text-[#6c4fd8] dark:bg-primary/15 dark:text-primary", "bg-[#e9f6f1] text-[#156b55] dark:bg-success/15 dark:text-success-fg"];
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const nextAppt = (appts ?? [])
    .filter((a) => a.petId === pet.id && a.status !== "cancelled" && a.datetime && new Date(a.datetime).getTime() > Date.now())
    .sort((a, b) => (a.datetime ?? "").localeCompare(b.datetime ?? ""))[0];
  const nextApptClinic = nextAppt ? apptClinics.find((c) => c.id === nextAppt.clinicId)?.name : undefined;
  const lowCertainty = (top?.probability ?? 1) < 0.3 || Boolean(result?.differential_close);
  const redFlags = result?.red_flags ?? [];
  const FLAG_LABELS: Record<string, [string, string, string]> = {
    jaundice: ["Yellow gums or eyes", "කහ පැහැති විදුරුමස් හෝ ඇස්", "மஞ்சள் ஈறுகள் அல்லது கண்கள்"],
    pale_gums: ["Pale gums", "සුදුමැලි විදුරුමස්", "வெளிறிய ஈறுகள்"],
    breathing: ["Fast or difficult breathing", "වේගවත් හෝ අපහසු හුස්ම", "வேகமான அல்லது சிரமமான சுவாசம்"],
    collapse: ["Fainting or collapse", "සිහිසුන් වීම හෝ ඇද වැටීම", "மயக்கம் அல்லது சரிவு"],
    swollen_abdomen: ["Swollen belly", "ඉදිමුණු උදරය", "வீங்கிய வயிறு"],
    persistent_vomiting: ["Persistent vomiting", "අඛණ්ඩ වමනය", "தொடர்ச்சியான வாந்தி"],
    not_eating_lethargic: ["Not eating and very weak", "කෑම නොකන අතර ඉතා දුර්වලයි", "சாப்பிடாமல் மிகவும் பலவீனம்"],
    severe_diarrhoea: ["Severe diarrhoea", "දැඩි පාචනය", "கடுமையான வயிற்றுப்போக்கு"],
    abdominal_pain: ["Belly pain", "උදර වේදනාව", "வயிற்று வலி"],
    cannot_keep_water: ["Can't keep water down", "ජලය රඳවා ගත නොහැක", "நீரை வைத்திருக்க முடியவில்லை"],
    blood: ["Blood in vomit or stool", "වමනයේ හෝ මළයේ රුධිරය", "வாந்தி அல்லது மலத்தில் இரத்தம்"],
    black_stool: ["Black or tarry stool", "කළු හෝ තාර වැනි මළපහ", "கருப்பு அல்லது தார் போன்ற மலம்"],
  };
  const flagLabels = redFlags.filter((f) => FLAG_LABELS[f]).map((f) => pickLang(...FLAG_LABELS[f]));
  const meaning = riskKey === "high"
    ? pickLang("The AI found signs that may need prompt attention. Please contact a vet soon and keep a close eye on your pet.", "ඉක්මන් අවධානය අවශ්‍ය විය හැකි ලක්ෂණ AI හඳුනා ගත්තේය. කරුණාකර ඉක්මනින් පශු වෛද්‍යවරයෙකු අමතා ඔබේ සුරතලා හොඳින් නිරීක්ෂණය කරන්න.", "உடனடி கவனம் தேவைப்படக்கூடிய அறிகுறிகளை AI கண்டது. விரைவில் கால்நடை மருத்துவரைத் தொடர்புகொண்டு உங்கள் செல்லப்பிராணியை நன்கு கவனியுங்கள்.")
    : riskKey === "moderate"
      ? pickLang("The AI found some possible conditions with moderate risk level. Please follow the advice below and keep an eye on your pet's symptoms.", "AI මධ්‍යම අවදානම් මට්ටමක ඇති විය හැකි තත්ත්ව කිහිපයක් හඳුනා ගත්තේය. පහත උපදෙස් අනුගමනය කර ඔබේ සුරතලාගේ රෝග ලක්ෂණ නිරීක්ෂණය කරන්න.", "AI நடுத்தர அபாய நிலையில் சில சாத்தியமான நிலைமைகளைக் கண்டது. கீழே உள்ள ஆலோசனையைப் பின்பற்றி உங்கள் செல்லப்பிராணியின் அறிகுறிகளைக் கவனியுங்கள்.")
      : pickLang("The AI found a low risk level. Please follow the advice below and check again if anything changes.", "AI අඩු අවදානම් මට්ටමක් හඳුනා ගත්තේය. පහත උපදෙස් අනුගමනය කර යමක් වෙනස් වුවහොත් නැවත පරීක්ෂා කරන්න.", "AI குறைந்த அபாய நிலையைக் கண்டது. கீழே உள்ள ஆலோசனையைப் பின்பற்றி, ஏதேனும் மாறினால் மீண்டும் சோதியுங்கள்.");
  const conditionSigns = soonerIf(top?.disease, language);
  const urgentSigns = conditionSigns.length ? conditionSigns : [
    pickLang("Repeated vomiting", "නැවත නැවත වමනය", "தொடர்ச்சியான வாந்தி"),
    pickLang("No appetite for 24h+", "පැය 24කට වඩා ආහාර රුචිය නැතිවීම", "24 மணிநேரத்திற்கு மேல் பசியின்மை"),
    pickLang("Lethargy or weakness", "අලසකම හෝ දුර්වලතාව", "சோம்பல் அல்லது பலவீனம்"),
    pickLang("Trouble breathing", "හුස්ම ගැනීමේ අපහසුතාව", "மூச்சு விடுவதில் சிரமம்"),
  ];
  const card = "rounded-[20px] border border-[#e3efea] bg-surface p-5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border max-sm:rounded-2xl max-sm:p-3.5";
  const sub = "mt-0.5 text-[13px] text-accent-subtle max-sm:text-xs";
  const profileTabs: Array<{ key: string; icon: LucideIcon; label: string }> = [
    { key: "overview", icon: Home, label: tr("tabOverview") },
    { key: "records", icon: ClipboardList, label: tr("tabHealthRecords") },
    { key: "vaccinations", icon: Syringe, label: tr("vaccinationsTitle") },
    { key: "appointments", icon: Calendar, label: tr("appointments") },
    { key: "sharing", icon: ShieldCheck, label: tr("tabSharing") },
  ];
  const openDetails = () => { setShowDetails(true); window.setTimeout(() => document.getElementById("detailed-report")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };

  // ── Phones: one calm column (owner asked for less text and tidier cards) ──
  const phCard = "rounded-2xl border border-[#e3efea] bg-surface p-3.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border";
  const careGroups: Array<{ icon: LucideIcon; tone: string; title: string; items: string[] }> = [
    { icon: Home, tone: "bg-[#e3f2ec] text-[#156b55] dark:bg-primary/15 dark:text-primary", title: pickLang("Home care", "නිවසේ රැකවරණය", "வீட்டுப் பராமரிப்பு"), items: remedies },
    { icon: AlertTriangle, tone: "bg-danger-light text-danger-fg", title: pickLang("Go sooner if you see", "මේවා දුටුවහොත් ඉක්මනින් යන්න", "இவற்றைக் கண்டால் விரைவில் செல்லுங்கள்"), items: urgentSigns },
  ];
  const phoneResult = (
    <div className="space-y-3.5">
      {/* "SathSuwā Pet Health Check Results.png": the design's hero card (dog and cat on the right), the words set live */}
      <section className="relative isolate -mt-1 overflow-hidden rounded-[26px] bg-[#f1f9f5] shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:bg-surface-tertiary">
        <img src={resultHeroArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-auto w-full select-none dark:hidden" />
        <div className="absolute inset-0 -z-20 hidden bg-surface-tertiary dark:block" />
        <div className={cn("flex min-h-[calc((100vw-32px)*0.2934)] flex-col justify-center py-3 pl-4", language === "en" ? "pr-[47%]" : "pr-[46%]")}>
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="flex h-[min(10vw,42px)] w-[min(10vw,42px)] shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]"><Check className="h-[58%] w-[58%]" strokeWidth={3} /></span>
            <h1 className={cn("min-w-0 font-extrabold text-[#123a48] dark:text-accent", language === "en" ? "text-[min(4.9vw,21px)]/[1.15]" : "text-[min(3.8vw,16px)]/[1.3]")}>{pickLang("Health Check Result", "සෞඛ්‍ය පරීක්ෂා ප්‍රතිඵලය", "சுகாதாரச் சோதனை முடிவு")}</h1>
          </div>
          <p className={cn("mt-1.5 font-medium text-[#3d4b5c] dark:text-accent-muted", language === "en" ? "text-[max(12px,min(3.2vw,14px))]/[1.3]" : "line-clamp-3 text-[11.5px]/[1.4]")}>{pickLang("Here's how your pet is doing today.", "අද ඔබේ සුරතලා සිටින ආකාරය මෙන්න.", "இன்று உங்கள் செல்லப்பிராணி எப்படி இருக்கிறது என்பது இதோ.")}</p>
        </div>
      </section>

      {/* Pet: photo, name + pencil, facts, the risk pill; then Risk Score / Confidence / Symptoms tiles */}
      <section className="rounded-[26px] bg-surface p-3.5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:border dark:border-border">
        <div className="flex items-center gap-3.5">
          <button type="button" onClick={() => navigate(`/pets/profile/${pet.id}`)} aria-label={pet.name} className="block h-[min(17vw,72px)] w-[min(19vw,80px)] shrink-0 overflow-hidden rounded-[16px]">
            {pet.photoDataUrl ? <img src={pet.photoDataUrl} alt="" className="h-full w-full object-cover" /> : (
              <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}><SpeciesIcon className="h-8 w-8" strokeWidth={1.5} /></span>
            )}
          </button>
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-1.5 text-[min(4.6vw,19px)] font-bold leading-tight text-[#123a48] dark:text-accent">
              <span className="truncate">{pet.name}</span>
              <button type="button" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} aria-label={tr("editProfile")} className="-my-2 flex h-8 w-8 shrink-0 items-center justify-center text-[#156b55] dark:text-primary"><Pencil className="h-4 w-4" /></button>
            </p>
            <p className="mt-1 line-clamp-2 text-[min(3.4vw,14px)] text-[#3a5468] dark:text-accent-muted">{[tr(isCat ? "cat" : "dog"), pet.sex ? (isFemale ? tr("female") : tr("male")) : "", ageText].filter(Boolean).join(" • ")}</p>
          </div>
          <span className={cn("flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1.5 text-[min(3.3vw,13.5px)] font-semibold leading-tight", { high: "bg-[#fcdcdc] text-[#c42b2b] dark:bg-danger-light dark:text-danger-fg", moderate: "bg-[#fde2b6] text-[#b4530a] dark:bg-warning-light dark:text-warning-fg", low: "bg-[#d6f1e3] text-[#156b55] dark:bg-success-light dark:text-success-fg" }[riskKey], language === "en" ? "max-w-[38%]" : "max-w-[40%]")}>
            <riskLook.icon className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{language === "en" ? riskWord : tr(`riskWord_${riskKey}`)}</span>
          </span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setMeaningOpen((v) => !v)} aria-expanded={meaningOpen} className="flex min-w-0 flex-col items-center gap-1 rounded-[18px] bg-[#f1f8f5] px-1.5 py-2.5 text-center dark:bg-surface-secondary">
            <span className="flex items-center gap-1 text-[min(3.1vw,13px)] leading-tight text-[#2b3d4f] dark:text-accent-muted"><ShieldCheck className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} />{pickLang("Risk Score", "අවදානම් ලකුණු", "அபாய மதிப்பு")}</span>
            <span className="text-[min(4.6vw,19px)] font-bold tabular-nums leading-tight text-[#123a48] dark:text-accent"><span className={cn(riskKey === "high" ? "text-[#c42b2b]" : riskKey === "moderate" ? "text-[#d9730d]" : "text-[#156b55]", "dark:text-accent")}>{riskScore}</span> / 100</span>
            <span aria-hidden="true" className="h-1.5 w-[80%] overflow-hidden rounded-full bg-[#dfe7e4] dark:bg-surface-tertiary"><span className={cn("block h-full rounded-full", { high: "bg-[#e5484d]", moderate: "bg-[#f5951f]", low: "bg-[#1d9a63]" }[riskKey])} style={{ width: `${Math.max(4, Math.min(100, riskScore))}%` }} /></span>
          </button>
          <div className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] bg-[#f1f8f5] px-1.5 py-2.5 text-center dark:bg-surface-secondary">
            <span className="flex items-center gap-1 text-[min(3.1vw,13px)] leading-tight text-[#2b3d4f] [overflow-wrap:anywhere] dark:text-accent-muted"><Heart className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} />{pickLang("Confidence", "විශ්වාසය", "நம்பகத்தன்மை")}</span>
            <span className="text-[min(5vw,21px)] font-bold tabular-nums text-[#156b55] dark:text-primary">{confidence !== null ? `${confidence}%` : "—"}</span>
          </div>
          <div className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] bg-[#f1f8f5] px-1.5 py-2.5 text-center dark:bg-surface-secondary">
            <span className="flex items-center gap-1 text-[min(3.1vw,13px)] leading-tight text-[#2b3d4f] [overflow-wrap:anywhere] dark:text-accent-muted"><Stethoscope className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.9} />{pickLang("Symptoms", "රෝග ලක්ෂණ", "அறிகுறிகள்")}</span>
            <span className="text-[min(5vw,21px)] font-bold tabular-nums text-[#123a48] dark:text-accent">{localizedSymptoms.length}</span>
          </div>
        </div>
        {meaningOpen ? (
          <div className="mt-3 space-y-1.5 rounded-2xl bg-[#f4faf8] p-3 text-[13px] leading-snug text-accent-muted dark:bg-surface-secondary">
            <p>{pickLang("The risk score (0–100) is the overall assessment of this check; the confidence is how sure the model is about its closest match.", "අවදානම් ලකුණු (0–100) මෙම පරීක්ෂාවේ සමස්ත තක්සේරුවයි; විශ්වාසය යනු ආසන්නතම ගැළපීම ගැන ආකෘතියේ නිශ්චිතභාවයයි.", "அபாய மதிப்பு (0–100) இந்தச் சோதனையின் ஒட்டுமொத்த மதிப்பீடு; நம்பகத்தன்மை என்பது மிக நெருக்கமான பொருத்தம் குறித்த மாதிரியின் உறுதி.")}</p>
            <p>{pickLang("This is decision support, not a diagnosis. Only a vet can examine your pet and confirm what is wrong.", "මෙය තීරණ සහායකි, රෝග විනිශ්චයක් නොවේ. ඔබේ සුරතලා පරීක්ෂා කර ගැටලුව තහවුරු කළ හැක්කේ පශු වෛද්‍යවරයෙකුට පමණි.", "இது முடிவெடுக்க உதவும் ஆதரவே, நோயறிதல் அல்ல. கால்நடை மருத்துவர் மட்டுமே உங்கள் செல்லப்பிராணியைப் பரிசோதித்து உறுதிப்படுத்த முடியும்.")}</p>
          </div>
        ) : null}
      </section>

      {/* Overview · Health Records · Vaccinations · Appointments · Sharing — pills that scroll sideways, as drawn */}
      <div role="tablist" aria-label={pet.name} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {([["overview", Activity, tr("tabOverview")], ["records", FileText, tr("tabHealthRecords")], ["vaccinations", Syringe, tr("vaccinationsTitle")], ["appointments", CalendarDays, tr("appointments")], ["sharing", Share2, tr("tabSharing")]] as const).map(([k, Icon, label]) => {
          const on = k === "overview";
          return (
            <button key={k} type="button" role="tab" aria-selected={on} onClick={() => { if (!on) navigate(`/pets/profile/${pet.id}?section=${k}`); }}
              className={cn("inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[min(3.4vw,14px)] font-semibold", on ? "bg-[#156b55] text-white shadow-[0_6px_14px_rgba(21,107,85,0.25)] dark:bg-primary dark:text-[#04211c]" : "bg-surface text-[#123a48] shadow-[0_2px_10px_rgba(14,59,67,0.07)] dark:text-accent")}>
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={on ? 2.4 : 1.8} />{label}
            </button>
          );
        })}
      </div>

      {flagLabels.length > 0 && (
        <section role="alert" className="rounded-2xl border border-danger/40 bg-danger-light p-3.5">
          <p className="flex items-center gap-2 text-[15px] font-bold text-danger-fg"><AlertTriangle className="h-5 w-5 shrink-0" />{pickLang("Contact a vet today", "අදම පශු වෛද්‍යවරයෙකු අමතන්න", "இன்றே கால்நடை மருத்துவரைத் தொடர்பு கொள்ளுங்கள்")}</p>
          <p className="mt-1 text-[13px] text-danger-fg">{flagLabels.join(" · ")}</p>
          <Button className="mt-2.5 h-auto min-h-10 w-full whitespace-normal rounded-full bg-danger py-2 text-[13.5px] leading-snug text-white hover:bg-danger-fg" onClick={() => navigate("/pets?tab=clinics")}><MapPin />{pickLang("Find a vet now", "දැන්ම පශු වෛද්‍යවරයෙකු සොයන්න", "இப்போதே கால்நடை மருத்துவரைக் கண்டறியவும்")}</Button>
        </section>
      )}

      {/* Closest Match: the condition, its likelihood, a bar, what it generally is, and "What this means" folded */}
      {diseases.length ? (
        <section className="rounded-[26px] border border-[#e6efec] bg-surface p-4 shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border-border">
          <h3 className="flex items-center gap-2.5 text-[min(4.1vw,17px)] font-bold text-[#123a48] dark:text-accent"><Target className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={2} />{pickLang("Closest Match", "ආසන්නතම ගැළපීම", "மிக நெருக்கமான பொருத்தம்")}</h3>
          <div className="mt-2.5 flex items-start justify-between gap-3">
            <p className="min-w-0 text-[min(4.6vw,19px)]/[1.2] font-bold text-[#123a48] [overflow-wrap:anywhere] dark:text-accent">{finding}</p>
            {topPct !== null ? <span title={pickLang("Likelihood", "ඉඩකඩ", "சாத்தியக்கூறு")} className={cn("shrink-0 rounded-full px-3.5 py-1 text-[min(4.4vw,18px)] font-bold tabular-nums", { high: "bg-[#fcdcdc] text-[#c42b2b] dark:bg-danger-light dark:text-danger-fg", moderate: "bg-[#fde2b6] text-[#b4530a] dark:bg-warning-light dark:text-warning-fg", low: "bg-[#d6f1e3] text-[#156b55] dark:bg-success-light dark:text-success-fg" }[riskKey])}>{topPct}%</span> : null}
          </div>
          {topPct !== null ? <div aria-hidden="true" className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#e7ecea] dark:bg-surface-tertiary"><div className={cn("h-full rounded-full", { high: "bg-[#e5484d]", moderate: "bg-[#f5951f]", low: "bg-[#1d9a63]" }[riskKey])} style={{ width: `${topPct}%` }} /></div> : null}
          {topInfo ? <p className="mt-2.5 text-[min(3.4vw,14px)]/[1.45] text-[#2b3d4f] dark:text-accent-muted">{topInfo.text}</p> : null}
          <details className="group mt-3 rounded-[18px] bg-[#eef8f3] dark:bg-surface-secondary">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-3.5 [&::-webkit-details-marker]:hidden">
              <Lightbulb className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
              <span className="flex-1 text-[min(3.6vw,15px)] font-semibold text-[#156b55] dark:text-primary">{pickLang("What this means", "මෙහි අර්ථය", "இதன் பொருள்")}</span>
              <ChevronDown className="h-5 w-5 shrink-0 text-[#156b55] transition-transform group-open:rotate-180 dark:text-primary" />
            </summary>
            <div className="space-y-2 px-3.5 pb-3.5 text-[13px]/[1.5] text-[#24394d] dark:text-accent-muted">
              <p>{meaning}</p>
              {lowCertainty ? <p className="text-[12px] text-accent-subtle">{pickLang("Low certainty: several conditions are similarly likely. A vet can tell them apart.", "අඩු නිශ්චිතභාවය: තත්ත්ව කිහිපයක් සමානව ඉඩ ඇත. පශු වෛද්‍යවරයෙකුට ඒවා වෙන්කර හඳුනාගත හැක.", "குறைந்த உறுதித்தன்மை: பல நிலைமைகள் ஒரே அளவு சாத்தியம். கால்நடை மருத்துவர் அவற்றை வேறுபடுத்த முடியும்.")}</p> : null}
              {shownOthers.length ? (
                <div>
                  <p className="text-[12px] font-semibold text-[#123a48] dark:text-accent">{pickLang("Other possibilities", "වෙනත් හැකියාවන්", "பிற சாத்தியங்கள்")}</p>
                  <ul className="mt-1 divide-y divide-[#dcebe4] dark:divide-border">
                    {shownOthers.map((item) => {
                      const pct = Math.round(item.probability * 100);
                      return (
                        <li key={item.disease} className="flex items-center justify-between gap-2 py-1.5 text-[12.5px]">
                          <span className="min-w-0 truncate font-medium text-[#0e3b43] dark:text-accent">{item.disease_localized || item.disease}</span>
                          <span className="shrink-0 font-semibold tabular-nums text-accent-muted">{pct}%</span>
                        </li>
                      );
                    })}
                  </ul>
                  {others.length > 2 ? <button type="button" onClick={() => setShowAllConditions((v) => !v)} className="py-1.5 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">{showAllConditions ? pickLang("Show less", "අඩුවෙන් පෙන්වන්න", "குறைவாகக் காட்டு") : pickLang("View all", "සියල්ල බලන්න", "அனைத்தையும் பார்")}</button> : null}
                </div>
              ) : null}
            </div>
          </details>
        </section>
      ) : null}

      {/* Recommended Next Step: the agent's own advice and one button (leaves and paws drawn behind, as in the design) */}
      <section className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-br from-[#eef9f3] to-[#dcf2e5] p-4 shadow-[0_6px_22px_rgba(14,59,67,0.05)] dark:from-surface-tertiary dark:to-surface-tertiary">
        <SolidPaw aria-hidden="true" className="absolute right-4 top-3 -z-10 h-9 w-9 rotate-12 text-[#bfe6cf] dark:text-primary/15" />
        <SolidPaw aria-hidden="true" className="absolute bottom-3 right-10 -z-10 h-7 w-7 -rotate-12 text-[#bfe6cf] dark:text-primary/15" />
        <div className="flex items-start gap-3 pr-8">
          <ChartColumn className="mt-0.5 h-7 w-7 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
          <div className="min-w-0">
            <h3 className="text-[min(4vw,16.5px)] font-bold text-[#156b55] dark:text-primary">{pickLang("Recommended Next Step", "නිර්දේශිත ඊළඟ පියවර", "பரிந்துரைக்கப்பட்ட அடுத்த படி")}</h3>
            <p className="mt-1 text-[min(3.3vw,13.5px)]/[1.45] text-[#24394d] dark:text-accent-muted">{vetAdvice}</p>
            {agent?.urgency_hours != null ? (
              <span className={cn("mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold", riskLook.cls)}><Clock className="h-3 w-3" />{urgencyDays ? pickLang(`Within ${urgencyDays} days`, `දින ${urgencyDays}ක් තුළ`, `${urgencyDays} நாட்களில்`) : pickLang(`Within ${agent.urgency_hours} h`, `පැය ${agent.urgency_hours}ක් තුළ`, `${agent.urgency_hours} மணிக்குள்`)}</span>
            ) : null}
          </div>
        </div>
        <button type="button" onClick={() => navigate("/pets?tab=clinics")} className="mx-auto mt-3.5 flex min-h-[48px] w-[82%] items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-4 py-2 text-center text-[min(4vw,16.5px)] font-semibold leading-tight text-white shadow-[0_8px_18px_rgba(21,107,85,0.28)] active:scale-[0.98] max-[379px]:w-full dark:bg-primary dark:text-[#04211c]">
          <CalendarDays className="h-5 w-5 shrink-0" />{riskKey === "high" ? pickLang("Find a vet now", "දැන්ම පශු වෛද්‍යවරයෙකු සොයන්න", "இப்போதே கால்நடை மருத்துவரைக் கண்டறியவும்") : pickLang("Find a Vet", "පශු වෛද්‍යවරයෙකු සොයන්න", "கால்நடை மருத்துவரைக் கண்டறியவும்")}
        </button>
        <button type="button" onClick={() => void shareReport().catch(() => undefined)} className="mx-auto mt-1.5 flex min-h-10 items-center gap-1.5 px-3 text-[13px] font-semibold text-[#156b55] dark:text-primary">
          <Share2 className="h-4 w-4" />{pickLang("Share report", "වාර්තාව බෙදාගන්න", "அறிக்கையைப் பகிரவும்")}
        </button>
      </section>

      <Disclaimer className="!rounded-full !border-0 !bg-[#eaf6f1] !px-3.5 !py-2 !text-[11.5px] dark:!bg-surface-secondary" />

      {/* Care: folded so the page stays short */}
      <section className={cn(phCard, "py-1")}>
        {careGroups.map((g) => (
          <details key={g.title} className="group border-b border-[#eef3f1] last:border-0 dark:border-border">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", g.tone)}><g.icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-[#0e3b43] dark:text-accent">{g.title}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-accent-subtle transition-transform group-open:rotate-180" />
            </summary>
            <ul className="mb-3 ml-[42px] list-disc space-y-1 pl-4 text-[13px] leading-snug text-accent-muted">{g.items.map((x) => <li key={x}>{x}</li>)}</ul>
          </details>
        ))}
      </section>

      <button type="button" onClick={() => (showDetails ? setShowDetails(false) : openDetails())} aria-expanded={showDetails} className={cn(phCard, "flex w-full items-center gap-2.5 py-3 text-left")}>
        <FileText className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />
        <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Detailed report", "සවිස්තර වාර්තාව", "விரிவான அறிக்கை")}</span>
        <ChevronRight className={cn("h-4 w-4 shrink-0 text-accent-subtle transition-transform", showDetails && "rotate-90")} />
      </button>
    </div>
  );


  const body = (
    <div className="space-y-5 max-sm:space-y-3">
      {/* Desktop: the health check's own banner (hc-desk-art, the dog's head over the card edge), titled for the result */}
      {!isPhone && (
        <>
          <button type="button" onClick={() => (onBack ? onBack() : navigate(`/pets/profile/${pet.id}`))} className="flex w-fit min-h-[40px] items-center gap-2 py-2 pr-3 text-[15px] font-medium text-[#156b55] hover:underline dark:text-primary lg:-mt-[58px]">
            <ArrowLeft className="h-4 w-4" />{pickLang("Back", "ආපසු", "பின்")}
          </button>
          <section className="relative isolate">
            <div className="desk-banner-bg relative isolate min-h-[140px] overflow-hidden rounded-[22px] bg-gradient-to-r from-[#e8f6ef] via-[#e6f5ee] to-[#dcf1e6] shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:from-surface dark:via-surface dark:to-surface-secondary">
              <img src={hcDeskArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-[146%] w-auto max-w-[62%] select-none object-contain object-right-bottom dark:opacity-60" />
              <div className="relative flex min-h-[140px] max-w-[60%] items-center gap-5 py-5 pl-7 pr-4">
                <span aria-hidden="true" className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-full bg-[#d8efe3] text-[#156b55] dark:bg-primary/15 dark:text-primary"><CircleCheck className="h-11 w-11" strokeWidth={2} /></span>
                <div className="min-w-0">
                  <h1 className="text-[clamp(24px,1.9vw,32px)]/[1.15] font-bold tracking-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{pickLang("Health Check Result", "සෞඛ්‍ය පරීක්ෂා ප්‍රතිඵලය", "சுகாதாரச் சோதனை முடிவு")}</h1>
                  <p className="mt-2 max-w-[420px] text-[15px]/[1.55] text-[#3a5468] dark:text-accent-muted">{pickLang("Here's the result of your pet's health check.", "ඔබේ සුරතලාගේ සෞඛ්‍ය පරීක්ෂාවේ ප්‍රතිඵලය මෙන්න.", "உங்கள் செல்லப்பிராணியின் சுகாதாரச் சோதனை முடிவு இதோ.")}</p>
                </div>
              </div>
            </div>
            <img src={hcDeskArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 h-[146%] w-auto max-w-[62%] select-none object-contain object-right-bottom [mask-image:linear-gradient(to_bottom,#000_31.9%,transparent_32.1%)] dark:opacity-60" />
          </section>
        </>
      )}

      {data?.offline ? (
        <div className="rounded-xl border border-warning-fg/30 bg-warning-light px-3 py-2 text-sm text-warning-fg">
          {pickLang("AI service was unreachable. This is an offline estimate, not a model prediction.", "AI සේවාව ළඟා විය නොහැකි විය. මෙය දේශීය ඇස්තමේන්තුවකි.", "AI சேவையை அணுக முடியவில்லை. இது உள்ளூர் மதிப்பீடு.")}
        </div>
      ) : null}

      {isPhone ? phoneResult : (
      /* Grid per "Modern Pet Health Dashboard.png": on wide screens three
          columns, with the advice column beside the hero and tabs and the
          care recommendations under the overview tiles and advice. */
      <div className="grid grid-cols-1 gap-5 max-sm:gap-3 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_400px]">
          {/* Hero */}
          <section className="relative isolate overflow-hidden lg:col-span-2 xl:col-start-1 xl:col-end-3 xl:row-start-1 rounded-[20px] border border-[#e3efea] bg-gradient-to-r from-surface via-surface to-[#e9f6f0] p-4 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border dark:to-surface-secondary max-sm:rounded-2xl max-sm:p-3 sm:p-5">
            <BannerDecor shapesOnly />
            <PawPrint aria-hidden="true" className="absolute right-[24%] top-[45%] -z-10 hidden h-8 w-8 rotate-12 fill-current text-primary/[0.10] md:block" />
            <PawPrint aria-hidden="true" className="absolute bottom-8 right-[6%] -z-10 hidden h-7 w-7 -rotate-12 fill-current text-primary/[0.10] md:block" />
            <div className="flex flex-row items-center gap-3 sm:gap-6">
              <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl shadow-sm sm:h-[136px] sm:w-[176px] sm:rounded-2xl">
                {pet.photoDataUrl ? (
                  <img src={pet.photoDataUrl} alt={pet.name} className="h-full w-full object-cover" />
                ) : (
                  <span className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br", isCat ? "from-[#f1edff] to-[#e3dcfd] text-[#6c5ce7]" : "from-[#e9f6f1] to-[#d5ede4] text-primary")}>
                    <SpeciesIcon className="h-9 w-9 sm:h-16 sm:w-16" strokeWidth={1.5} />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-3 max-sm:gap-x-2 max-sm:gap-y-1">
                  <h2 className="flex min-w-0 items-center gap-2 text-[26px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent max-sm:gap-0.5 max-sm:text-[18px]/[1.25]">
                    <span className="truncate">{pet.name}</span>
                    <button type="button" onClick={() => navigate(`/pets/create?edit=${pet.id}`)} aria-label={tr("editProfile")} className="shrink-0 rounded-full p-2 text-[#0e3b43] transition-colors hover:bg-surface-secondary hover:text-primary dark:text-accent"><Pencil className="h-4 w-4" /></button>
                  </h2>
                  <span className={cn("inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold max-sm:gap-1 max-sm:px-2.5 max-sm:py-1 max-sm:text-xs", riskLook.cls)}><riskLook.icon className="h-[18px] w-[18px] max-sm:h-3.5 max-sm:w-3.5" />{riskWord}</span>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[15px] text-[#0e3b43] dark:text-accent max-sm:mt-1 max-sm:gap-x-3 max-sm:gap-y-0.5 max-sm:text-[12.5px] [&_svg]:max-sm:h-3.5 [&_svg]:max-sm:w-3.5">
                  <span className="inline-flex items-center gap-1.5"><SpeciesIcon className="h-[18px] w-[18px]" strokeWidth={1.7} />{tr(isCat ? "cat" : "dog")}</span>
                  {pet.sex ? <span className="inline-flex items-center gap-1.5">{isFemale ? <Venus className="h-[18px] w-[18px]" strokeWidth={1.7} /> : <Mars className="h-[18px] w-[18px]" strokeWidth={1.7} />}{isFemale ? tr("female") : tr("male")}</span> : null}
                  {ageText ? <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.7} />{ageText}</span> : null}
                  {pet.weightKg ? <span className="inline-flex items-center gap-1.5"><Scale className="h-[18px] w-[18px]" strokeWidth={1.7} />{pet.weightKg} kg</span> : null}
                </p>
                {confidence !== null ? (
                  <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#dff4ec] px-3.5 py-1.5 text-[13px] font-medium text-[#156b55] max-sm:mt-1.5 max-sm:px-2.5 max-sm:py-0.5 max-sm:text-xs dark:bg-success/15 dark:text-success-fg">
                    <ShieldCheck className="h-4 w-4" />{pickLang("Confidence", "විශ්වාසය", "நம்பகத்தன்மை")} {confidence}%
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          {/* Tabs: this page is the pet's overview of one check; the others open the pet profile.
              Phones scroll the row; the fade on the right shows there is more. */}
          <div role="tablist" aria-label={pet.name} className="flex h-fit lg:col-span-2 xl:col-start-1 xl:col-end-3 xl:row-start-2 gap-1 overflow-x-auto rounded-2xl border border-[#e3efea] bg-surface p-1.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] [scrollbar-width:none] dark:border-border max-sm:rounded-full max-sm:pr-8 max-sm:[mask-image:linear-gradient(to_right,#000_82%,transparent)] [&::-webkit-scrollbar]:hidden">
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
                    "inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] transition-colors max-sm:min-h-[40px] max-sm:gap-1.5 max-sm:rounded-full max-sm:px-3.5 max-sm:text-[13px] sm:px-5",
                    active ? "bg-[#156b55] font-semibold text-white dark:bg-primary" : "text-[#0e3b43] hover:bg-surface-secondary hover:text-primary dark:text-accent-muted",
                  )}
                >
                  <tab.icon className="h-[18px] w-[18px] max-sm:h-4 max-sm:w-4" />{tab.label}
                </button>
              );
            })}
          </div>

        <aside className="min-w-0 space-y-5 max-sm:space-y-3 lg:col-span-2 xl:col-span-1 xl:col-start-3 xl:row-start-1 xl:row-end-4">
          {flagLabels.length > 0 && (
            <section role="alert" className="rounded-[20px] border-2 border-danger bg-danger-light p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-danger text-white"><AlertTriangle className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="text-[16px] font-bold text-danger-fg">{pickLang("Contact a vet today", "අදම පශු වෛද්‍යවරයෙකු අමතන්න", "இன்றே கால்நடை மருத்துவரைத் தொடர்பு கொள்ளுங்கள்")}</p>
                  <p className="mt-1 text-sm text-danger-fg/90">{pickLang("You reported signs that can mean an emergency:", "ඔබ හදිසි තත්ත්වයක් අදහස් විය හැකි ලක්ෂණ වාර්තා කළා:", "அவசர நிலையைக் குறிக்கக்கூடிய அறிகுறிகளை நீங்கள் தெரிவித்தீர்கள்:")}</p>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm font-medium text-danger-fg">{flagLabels.map((f) => <li key={f}>{f}</li>)}</ul>
                  <Button className="mt-3 h-10 w-full rounded-xl bg-danger text-white hover:bg-danger-fg max-sm:h-auto max-sm:min-h-10 max-sm:whitespace-normal max-sm:py-2 max-sm:text-center max-sm:leading-snug" onClick={() => navigate("/pets?tab=clinics")}><MapPin />{pickLang("Find a vet now", "දැන්ම පශු වෛද්‍යවරයෙකු සොයන්න", "இப்போதே கால்நடை மருத்துவரைக் கண்டறியவும்")}</Button>
                </div>
              </div>
            </section>
          )}
          <section className={cn("rounded-[20px] border p-5 max-sm:rounded-2xl max-sm:p-3.5", riskKey === "high" ? "border-danger-fg/20 bg-danger-light" : riskKey === "moderate" ? "border-[#f6dfb5] bg-[#fff7ea] dark:border-warning/20 dark:bg-warning/10" : "border-[#cfeadd] bg-[#eef8f4] dark:border-success/20 dark:bg-success/10")}>
            <button type="button" onClick={() => setMeaningOpen((v) => !v)} aria-expanded={meaningOpen} className="flex w-full items-start gap-3 text-left">
              <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full max-sm:h-10 max-sm:w-10", riskTone.ring)}><AlertTriangle className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[16px] font-semibold max-sm:text-[15px]", riskTone.text)}>{pickLang("What this means", "මෙහි අර්ථය", "இதன் அர்த்தம்")}</span>
                <span className="mt-1 block text-sm text-accent-muted max-sm:mt-0.5 max-sm:text-[13px] max-sm:leading-snug">{meaning}</span>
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
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3f2ec] text-[#156b55] dark:bg-primary/15 dark:text-primary max-sm:h-10 max-sm:w-10"><CalendarCheck className="h-5 w-5" /></span>
              <div className="min-w-0">
                <h3 className="text-[16px] font-semibold max-sm:text-[15px] text-[#0e3b43] dark:text-accent">{pickLang("Recommended next step", "නිර්දේශිත ඊළඟ පියවර", "பரிந்துரைக்கப்பட்ட அடுத்த படி")}</h3>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-accent-muted max-sm:mt-0.5 max-sm:text-[13px] max-sm:leading-snug"><Calendar className="mt-0.5 h-4 w-4 shrink-0" />{vetAdvice}</p>
                {urgencyText && urgencyText !== vetAdvice ? (
                  <p className="mt-1 flex items-start gap-1.5 text-sm text-accent-muted"><Clock className="mt-0.5 h-4 w-4 shrink-0" />{urgencyText}</p>
                ) : null}
              </div>
            </div>
            <div className="mt-4 space-y-2.5 max-sm:mt-3 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:space-y-0">
              <Button size="lg" className="w-full rounded-xl max-sm:h-auto max-sm:min-h-11 max-sm:rounded-full max-sm:px-3 max-sm:text-[13.5px] max-sm:whitespace-normal max-sm:py-2 max-sm:text-center max-sm:leading-snug" onClick={() => navigate("/pets?tab=clinics")}>
                <CalendarDays />{riskKey === "high" ? pickLang("Find a vet now", "දැන්ම පශු වෛද්‍යවරයෙකු සොයන්න", "இப்போதே கால்நடை மருத்துவரைக் கண்டறியவும்") : pickLang("Find a vet", "පශු වෛද්‍යවරයෙකු සොයන්න", "கால்நடை மருத்துவரைக் கண்டறியவும்")}
              </Button>
              <Button size="lg" variant="secondary" className="w-full rounded-xl max-sm:h-auto max-sm:min-h-11 max-sm:rounded-full max-sm:px-3 max-sm:text-[13.5px] max-sm:whitespace-normal max-sm:py-2 max-sm:text-center max-sm:leading-snug" onClick={() => void shareReport().catch(() => undefined)}><Share2 />{pickLang("Share report", "වාර්තාව බෙදාගන්න", "அறிக்கையைப் பகிரவும்")}</Button>
            </div>
          </section>

        </aside>

          {/* Closest match. "Closest match", not "most likely": this is decision
              support, and a bold single name overstates what the model knows. */}
          <div className="min-w-0 space-y-5 max-sm:space-y-3 xl:col-start-1 xl:row-start-3 xl:row-end-5">
            <section className={card}>
              <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent max-sm:text-base">{pickLang("Closest match", "ආසන්නතම ගැළපීම", "மிக நெருக்கமான பொருத்தம்")}</h3>
              <p className={sub}>{pickLang("Based on the AI analysis of your pet's symptoms", "ඔබේ සුරතලාගේ රෝග ලක්ෂණවල AI විශ්ලේෂණය මත", "உங்கள் செல்லப்பிராணியின் அறிகுறிகளின் AI பகுப்பாய்வின் அடிப்படையில்")}</p>

              <div className={cn("mt-4 rounded-2xl border border-[#f3e3c6] p-4 dark:border-border max-sm:mt-3 max-sm:p-3", riskTone.box)}>
                <div className="flex items-start gap-3.5 max-sm:gap-2.5">
                  <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full max-sm:h-10 max-sm:w-10", riskTone.ring)}><TopIcon className="h-6 w-6 max-sm:h-5 max-sm:w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 max-sm:gap-1.5">
                      <p className="text-[17px] font-semibold text-[#0e3b43] dark:text-accent max-sm:text-[15px] max-sm:leading-snug">{finding}</p>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", riskLook.cls)}>{riskWord}</span>
                    </div>
                    {topInfo ? <p className="mt-1 text-sm text-accent-muted max-sm:hidden">{topInfo.text}</p> : null}
                    {lowCertainty ? (
                      <p className="mt-1 text-xs text-accent-subtle max-sm:hidden">{pickLang("Low certainty: several conditions are similarly likely. A vet can tell them apart.", "අඩු නිශ්චිතභාවය: තත්ත්ව කිහිපයක් සමානව ඉඩ ඇත. පශු වෛද්‍යවරයෙකුට ඒවා වෙන්කර හඳුනාගත හැක.", "குறைந்த உறுதித்தன்மை: பல நிலைமைகள் ஒரே அளவு சாத்தியம். கால்நடை மருத்துவர் அவற்றை வேறுபடுத்த முடியும்.")}</p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xl font-bold tabular-nums text-[#0e3b43] dark:text-accent max-sm:text-[17px]">{riskScore}/100</p>
                    <p className="text-xs text-accent-subtle">{pickLang("Risk score", "අවදානම් ලකුණු", "அபாய மதிப்பு")}</p>
                  </div>
                </div>
                {topInfo ? <p className="mt-2 text-[13px] leading-snug text-accent-muted sm:hidden">{topInfo.text}</p> : null}
                {lowCertainty ? (
                  <p className="mt-1 text-xs text-accent-subtle sm:hidden">{pickLang("Low certainty: several conditions are similarly likely. A vet can tell them apart.", "අඩු නිශ්චිතභාවය: තත්ත්ව කිහිපයක් සමානව ඉඩ ඇත. පශු වෛද්‍යවරයෙකුට ඒවා වෙන්කර හඳුනාගත හැක.", "குறைந்த உறுதித்தன்மை: பல நிலைமைகள் ஒரே அளவு சாத்தியம். கால்நடை மருத்துவர் அவற்றை வேறுபடுத்த முடியும்.")}</p>
                ) : null}
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface/80 dark:bg-surface-tertiary max-sm:mt-2">
                  <div className={cn("h-full rounded-full", riskTone.bar)} style={{ width: `${Math.min(100, riskScore)}%` }} />
                </div>
              </div>

              {others.length ? (
                <>
                  <div className="mt-5 flex items-center justify-between max-sm:mt-3">
                    <p className="text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Other possible conditions", "වෙනත් විය හැකි තත්ත්ව", "பிற சாத்தியமான நிலைமைகள்")}</p>
                    {others.length > 2 ? (
                      <Button variant="tertiary" size="sm" className="py-2" onClick={() => setShowAllConditions((v) => !v)}>
                        {showAllConditions ? pickLang("Show less", "අඩුවෙන් පෙන්වන්න", "குறைவாகக் காட்டு") : pickLang("View all", "සියල්ල බලන්න", "அனைத்தையும் பார்")}
                      </Button>
                    ) : null}
                  </div>
                  <div className="mt-2 grid gap-3 max-sm:mt-1 max-sm:gap-0 max-sm:divide-y max-sm:divide-[#e3efea] max-sm:dark:divide-border sm:grid-cols-2">
                    {shownOthers.map((item, index) => {
                      const Icon = conditionInfo(item.disease, language)?.icon ?? Stethoscope;
                      const pct = Math.round(item.probability * 100);
                      return (
                        <div key={item.disease} className="rounded-2xl border border-[#e3efea] p-3.5 dark:border-border max-sm:rounded-none max-sm:border-0 max-sm:px-0 max-sm:py-2.5">
                          <div className="flex items-start gap-3 max-sm:items-center max-sm:gap-2.5">
                            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full max-sm:h-9 max-sm:w-9", OTHER_TONES[index % OTHER_TONES.length])}><Icon className="h-5 w-5 max-sm:h-4 max-sm:w-4" /></span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{item.disease_localized || item.disease}</p>
                              <span className="mt-1 inline-block rounded-full bg-surface-secondary px-2 py-0.5 text-xs text-accent-muted max-sm:mt-0.5">{matchWord(item.probability)}</span>
                            </div>
                            <div className="shrink-0 text-right sm:hidden">
                              <p className="text-[14px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent">{pct}%</p>
                              <p className="text-xs text-accent-subtle">{pickLang("Likelihood", "ඉඩකඩ", "சாத்தியக்கூறு")}</p>
                            </div>
                          </div>
                          <p className="mt-2 text-right text-[14px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent max-sm:hidden">{pct}%</p>
                          <p className="text-right text-xs text-accent-subtle max-sm:hidden">{pickLang("Likelihood", "ඉඩකඩ", "சாத்தியக்கூறு")}</p>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary max-sm:mt-2">
                            <div className="h-full rounded-full bg-[#156b55] dark:bg-primary" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </section>

            <button type="button" onClick={() => (showDetails ? setShowDetails(false) : openDetails())} aria-expanded={showDetails} className={cn(card, "flex w-full items-center gap-3.5 text-left transition-colors hover:border-primary/40")}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-[#0e3b43] dark:text-accent max-sm:h-10 max-sm:w-10"><FileText className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{pickLang("Detailed report", "සවිස්තර වාර්තාව", "விரிவான அறிக்கை")}</span>
                <span className="block text-xs text-accent-subtle">{pickLang("View the full AI analysis and how it was reached", "සම්පූර්ණ AI විශ්ලේෂණය සහ එය ලැබුණු ආකාරය බලන්න", "முழு AI பகுப்பாய்வையும் அது எப்படி வந்தது என்பதையும் பார்க்கவும்")}</span>
              </span>
              <ChevronRight className={cn("h-5 w-5 shrink-0 text-accent-subtle transition-transform", showDetails && "rotate-90")} />
            </button>
          </div>

          {/* Health overview tiles */}
          <section className={cn(card, "h-fit min-w-0 max-sm:hidden xl:col-start-2 xl:row-start-3")}>
            <h3 className="text-[16px] font-semibold text-[#0e3b43] dark:text-accent max-sm:text-[15px]">{pickLang("Your pet's health overview", "ඔබේ සුරතලාගේ සෞඛ්‍ය දළ විශ්ලේෂණය", "உங்கள் செல்லப்பிராணியின் சுகாதார மேலோட்டம்")}</h3>
            <p className={sub}>{pickLang("Summary of key results from the health check", "සෞඛ්‍ය පරීක්ෂාවේ ප්‍රධාන ප්‍රතිඵල සාරාංශය", "சுகாதாரச் சோதனையின் முக்கிய முடிவுகளின் சுருக்கம்")}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 max-sm:mt-2 max-sm:gap-2 [&>div]:max-sm:rounded-xl [&>div]:max-sm:p-3 [&>div>p:first-child]:items-start [&>div>p:first-child]:[overflow-wrap:anywhere] [&>div>p:first-child_svg]:shrink-0">
              <div className="rounded-2xl border border-[#e3efea] p-3.5 dark:border-border">
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#156b55] dark:text-success-fg"><Heart className="h-4 w-4" />{pickLang("Condition likelihood", "තත්ත්වයේ ඉඩකඩ", "நிலைமையின் சாத்தியக்கூறு")}</p>
                <p className="mt-1.5 truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{topPct !== null ? finding : "—"}</p>
                <p className="text-right text-[14px] font-semibold tabular-nums text-[#0e3b43] dark:text-accent">{topPct !== null ? `${topPct}%` : "—"}</p>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary"><div className={cn("h-full rounded-full", riskTone.bar)} style={{ width: `${topPct ?? 0}%` }} /></div>
              </div>
              <div className={cn("rounded-2xl p-3.5", riskTone.box)}>
                <p className={cn("flex items-center gap-1.5 text-xs font-medium", riskTone.text)}><AlertTriangle className="h-4 w-4" />{tr("riskLevel")}</p>
                <p className={cn("mt-1.5 text-[15px] font-semibold [overflow-wrap:break-word] max-sm:text-[14px]", riskTone.text)}>{tr(`riskWord_${riskKey}`)}</p>
                <p className="mt-1 text-xs text-accent-subtle">{riskScore}/100 · {pickLang("based on AI analysis", "AI විශ්ලේෂණය මත", "AI பகுப்பாய்வின் அடிப்படையில்")}</p>
              </div>
              <div className="rounded-2xl border border-[#e3efea] p-3.5 dark:border-border">
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#156b55] dark:text-success-fg"><Target className="h-4 w-4" />{pickLang("Confidence", "විශ්වාසය", "நம்பகத்தன்மை")}</p>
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
                    <p className="mt-1.5 text-[15px] font-semibold leading-snug text-[#4c3fa8] [overflow-wrap:break-word] dark:text-primary max-sm:text-[14px]">{tr("psNoneBooked")}</p>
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
                <h3 className="text-[16px] font-semibold text-[#0e3b43] dark:text-accent max-sm:text-[15px]">{pickLang("Care recommendations", "රැකවරණ නිර්දේශ", "பராமரிப்பு பரிந்துரைகள்")}</h3>
                <p className={sub}>{pickLang("Things you can do while waiting for the vet", "පශු වෛද්‍යවරයා එනතුරු ඔබට කළ හැකි දේ", "கால்நடை மருத்துவருக்காகக் காத்திருக்கும்போது செய்யக்கூடியவை")}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 max-sm:mt-3 max-sm:gap-3 sm:grid-cols-3 sm:divide-x sm:divide-border [&>*]:sm:px-3 [&>*:first-child]:sm:pl-0">
              <div className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f2ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Home className="h-5 w-5" /></span>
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
      )}

      {/* Phones show it inside the result, under the summary (as in the design). */}
      {!isPhone && <Disclaimer />}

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
                        {urgencyText}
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
                  className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-center text-sm font-medium leading-tight transition max-sm:text-[13px] ${fbRating === "helpful" ? "border-success-fg bg-success-light text-success-fg" : "border-border text-accent hover:border-primary dark:border-neutral-700"}`}
                >
                  <ThumbsUp className="h-4 w-4 shrink-0" />{language === "si" ? "උපකාරී විය" : language === "ta" ? "உதவியாக இருந்தது" : "Helpful"}
                </button>
                <button
                  type="button"
                  onClick={() => setFbRating("not_helpful")}
                  className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-center text-sm font-medium leading-tight transition max-sm:text-[13px] ${fbRating === "not_helpful" ? "border-danger-fg bg-danger-light text-danger-fg" : "border-border text-accent hover:border-primary dark:border-neutral-700"}`}
                >
                  <ThumbsDown className="h-4 w-4 shrink-0" />{language === "si" ? "උපකාරී නොවීය" : language === "ta" ? "உதவியாக இல்லை" : "Not helpful"}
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

