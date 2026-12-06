import { useEffect, useMemo, useState } from "react";
import { BreedField } from "../components/owner/BreedField";
import { useUrlState } from "../lib/use-url-state";
import { scrollPageTop } from "../lib/scroll";
import { useLocation, useNavigate } from "react-router-dom";
import { getAccessToken, getProfileNameForRole, logout, saveProfileName } from "../lib/session";
import { t, useLanguageStore } from "../lib/language";
import { toast } from "../lib/use-toast";
import { initialTab, useTabRoute } from "../lib/use-tab-route";
import { ClinicDetailsPage, PetProfilePage, PredictionResultPage, SymptomReportPage } from "./PetOwnerFlowPages";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Cat,
  Check,
  Dog,
  Home,
  Hospital,
  HouseHeart,
  Luggage,
  Mail,
  MapPin,
  MessageCircleMore,
  Navigation,
  PawPrint,
  Send,
  Syringe,
  Trash2,
  User,
  Mars,
  Venus,
} from "lucide-react";
import { CalendarDays, Camera, CircleCheck, Heart, Scale, ShoppingBag, VenusAndMars } from "lucide-react";
import { PhoneArtHero } from "../components/ui/phone-art-hero";
import addPetHeroArt from "../assets/images/addpet-hero-kk.webp";
import messagesHeroArt from "../assets/images/messages-hero-kk.webp";
import { SolidPaw } from "../components/ui/solid-paw";
import type { ReactNode } from "react";
import { useIsPhone } from "../lib/use-phone";
import { ShopSection } from "../components/shop/ShopSection";
import { OwnerAppointments } from "../components/owner/OwnerAppointments";
import { ClinicFinderDesk } from "../components/owner/ClinicFinderDesk";
import { ClinicFinderPhone } from "../components/owner/ClinicFinderPhone";
import { OwnerAccountDesk } from "../components/owner/OwnerAccountDesk";
import { OwnerMessages } from "../components/owner/OwnerMessages";
import { HelpSection } from "../components/owner/HelpSection";
import { ProductPage } from "../components/shop/ProductPage";
import { CheckoutPage } from "../components/shop/CheckoutPage";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Badge } from "../components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Dropzone } from "../components/ui/dropzone";
import { NotificationCenter } from "../components/NotificationCenter";
import { AppShell } from "../components/AppShell";
import { BioField, PROFILE_FIELD, ProfileDetailsCard, ProfileField, ProfileSummaryCard, openProfileEdit } from "../components/profile/ProfileLayout";
import { PhoneField, isValidPhone, normalizePhone } from "../components/ui/phone-field";
import { nameCaseOnInput } from "../lib/name-case";
import { AnnouncementBanners } from "../components/AnnouncementBanners";
import { PetStaysSection } from "../components/boarding/PetStaysSection";
import { OwnerOverview, type OverviewUpcoming } from "../components/owner/OwnerOverview";
import { PetsGrid } from "../components/owner/PetsGrid";
import { LeafBanner, OwnerSidebarCard } from "../components/owner/OwnerDesk";
import { AiChat } from "../components/owner/AiChat";
import { BoardingPlacePage } from "../components/boarding/BoardingPlacePage";
import type { PetOption } from "../components/boarding/StayDialogs";
import { daysUntil, geocodeTown, listMyStays, type PetStay } from "../lib/boarding-api";
import { Panel } from "../components/ui/page";
import { PhonePillTabs } from "../components/ui/role-phone";
import { type MapClinic } from "../components/ClinicMap";
import { cn } from "../lib/utils";
import { getMyProfile, updateMyProfile } from "../lib/auth-api";
import {
  createOwnerPet,
  deleteOwnerPet,
  getOwnerId,
  listOwnerPets,
  updateOwnerPet,
  type BackendPet,
} from "../lib/pet-api";
import { cancelAppointment, removeAppointment, createAppointment, deleteInquiry, listAppointments, listClinics, listNearbyClinics, updateAppointment, listInquiries, createInquiry, sendInquiryMessage, type NearbyClinic } from "../lib/clinic-api";
import { confirmAction } from "../components/ConfirmHost";
import { getPredictionHistory, deletePrediction, type PredictionHistoryItem } from "../lib/prediction-api";
import { listUpcomingVaccinations } from "../lib/vaccination-api";
import { VetAvatar, useVetPhotos } from "../components/VetAvatar";
import { OpeningHoursTable } from "../components/OpeningHours";
import { SelectField } from "../components/ui/select-field";
import { BookingConfirmDialog } from "../components/BookingConfirmDialog";
import { SlotPicker } from "../components/SlotPicker";
import { frequencyLabel, nextDueFromFrequency } from "../lib/vaccine-schedule";
import { FrequencyField } from "../components/owner/FrequencyField";
import { CancelAppointmentDialog } from "../components/CancelAppointmentDialog";
import { DateField } from "../components/ui/date-field";
import type { Appointment as BackendAppointment, VetClinic } from "@companion-ai/shared-types";

// ── Storage keys ──
const CLINIC_DIRECTORY_KEY = "companion_ai_clinic_directory";
const PET_OWNER_PETS_KEY = "companion_ai_pet_owner_pets";
const PET_OWNER_PROFILE_KEY = "companion_ai_pet_owner_profile";
const PET_OWNER_APPOINTMENTS_KEY = "companion_ai_pet_owner_appointments";
const PET_OWNER_SURGEON_INQUIRIES_KEY = "companion_ai_pet_owner_surgeon_inquiries";

/**
 * How close a vaccination has to be before it counts as "due".
 *
 * Mirrors VACCINE_DUE_SOON_DAYS in agent-service monitoring.py — the dashboard
 * must not warn about something the reminder agent is not yet chasing, or the
 * two disagree about what is urgent. Change both together.
 */
const VACCINE_DUE_SOON_DAYS = 14;

// ── Types ──
interface ClinicDirectoryRecord {
  id: string; name: string; address: string; phone: string; specialization: string;
  status: "active" | "inactive"; latitude?: number; longitude?: number; thumbnail?: string;
  openingHours?: VetClinic["openingHours"];
  ratingAvg?: number;
  ratingCount?: number;
  surgeons: Array<{ id: string; userId?: string; name: string; specialization: string; availableSlots: string[]; slotTimes?: Record<string, string> }>;
}
interface PetRecord { id: string; name: string; species: string; breed: string; age: string; dateOfBirth?: string; sex?: string; weightKg: string; emoji: string; photoDataUrl?: string; vaccinationName?: string; vaccinationDate?: string; vaccinationFrequency?: string; nextVaccinationDate?: string; }
interface OwnerProfile { displayName: string; email: string; phone: string; address: string; dateOfBirth: string; bio?: string; photoDataUrl?: string; }
interface AppointmentRecord extends BackendAppointment { slot: string; bookedAt: string; clinicName: string; surgeonName: string; petName: string; ownerName: string; ownerPhone?: string; }
interface InquiryThreadMessageRecord { senderRole: "owner" | "vet"; body: string; createdAt: string; }
interface SurgeonInquiryRecord { id: string; clinicId: string; clinicName: string; surgeonId: string; surgeonName: string; petId: string; petName: string; message: string; messages: InquiryThreadMessageRecord[]; status: "awaiting_vet" | "answered" | "closed"; remainingMessages: number; maxMessages: number; createdAt: string; }
const OWNER_TABS = ["home", "pets", "ai", "clinics", "stays", "shop", "profile", "help"] as const;
type Tab = (typeof OWNER_TABS)[number];
type SlotLookup = Record<string, Record<string, Record<string, string>>>;

const breedsBySpecies: Record<string, string[]> = {
  Dog: [
    "Golden Retriever", "Labrador Retriever", "German Shepherd", "Bulldog", "Poodle",
    "Beagle", "Rottweiler", "Dachshund", "Boxer", "Siberian Husky",
    "Doberman Pinscher", "Shih Tzu", "Pomeranian", "Border Collie", "Great Dane",
    "Cocker Spaniel", "Dalmatian", "Chihuahua", "Maltese", "Yorkshire Terrier",
    "Pug", "Cavalier King Charles Spaniel", "French Bulldog", "Bernese Mountain Dog",
    "Australian Shepherd", "Jack Russell Terrier", "Mixed Breed",
  ],
  Cat: [
    "Siamese", "Persian", "Maine Coon", "Ragdoll", "Bengal",
    "British Shorthair", "Abyssinian", "Scottish Fold", "Sphynx", "Birman",
    "Russian Blue", "Norwegian Forest Cat", "Burmese", "Oriental Shorthair",
    "Devon Rex", "Exotic Shorthair", "Tonkinese", "American Shorthair",
    "Himalayan", "Turkish Angora", "Mixed Breed",
  ],
};

/** Age in years (one decimal) from a YYYY-MM-DD date of birth; the server counts it the same way. */
function ageFromBirth(dateOfBirth: string): number {
  const years = (Date.now() - Date.parse(`${dateOfBirth}T00:00:00Z`)) / (365.25 * 86_400_000);
  return Math.max(0, Math.round(years * 10) / 10);
}

function loadJson<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}

function removeLegacySeedPets(pets: PetRecord[]): PetRecord[] {
  return pets.filter(
    (pet) =>
      !(
        (pet.id === "pet-1" && pet.name === "Buddy") ||
        (pet.id === "pet-2" && pet.name === "Luna")
      )
  );
}

function toPetRecord(pet: BackendPet): PetRecord {
  const speciesLabel = pet.species === "cat" ? "Cat" : "Dog";
  const normalizedId = pet.id || pet._id;

  if (!normalizedId) {
    throw new Error("Pet id is missing from backend response");
  }

  return {
    id: normalizedId,
    name: pet.name,
    species: speciesLabel,
    breed: pet.breed,
    age: String(pet.ageYears),
    dateOfBirth: pet.dateOfBirth,
    sex: pet.sex,
    weightKg: pet.weightKg != null ? String(pet.weightKg) : "",
    emoji: pet.species === "cat" ? "🐈" : "🐕",
    photoDataUrl: pet.photoURL,
    vaccinationName: pet.vaccinationName,
    vaccinationDate: pet.vaccinationDate,
    vaccinationFrequency: pet.vaccinationFrequency,
    nextVaccinationDate: pet.nextVaccinationDate,
  };
}

function formatClinicSlotLabel(slot: VetClinic["surgeons"][number]["availableSlots"][number]): string {
  return new Date(slot.datetime).toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function mapClinicFromBackend(clinic: VetClinic): ClinicDirectoryRecord {
  return {
    id: clinic.id,
    name: clinic.name,
    address: clinic.address,
    phone: clinic.phone,
    specialization: clinic.specializations.join(" • ") || "General Practice",
    status: clinic.isOpen ? "active" : "inactive",
    latitude: clinic.latitude,
    longitude: clinic.longitude,
    thumbnail: clinic.thumbnail,
    openingHours: clinic.openingHours ?? null,
    ratingAvg: clinic.ratingAvg,
    ratingCount: clinic.ratingCount,
    surgeons: clinic.surgeons.map((surgeon) => ({
      id: surgeon.id,
      userId: surgeon.userId,
      name: surgeon.name,
      specialization: surgeon.specialization,
      availableSlots: surgeon.availableSlots.map((slot) => formatClinicSlotLabel(slot)),
      slotTimes: Object.fromEntries(surgeon.availableSlots.map((slot) => [formatClinicSlotLabel(slot), slot.datetime])),
    })),
  };
}

function buildSlotLookup(clinics: VetClinic[]): SlotLookup {
  return clinics.reduce<SlotLookup>((clinicAcc, clinic) => {
    clinicAcc[clinic.id] = clinic.surgeons.reduce<Record<string, Record<string, string>>>((surgeonAcc, surgeon) => {
      surgeonAcc[surgeon.id] = surgeon.availableSlots.reduce<Record<string, string>>((slotAcc, slot) => {
        slotAcc[formatClinicSlotLabel(slot)] = slot.id;
        return slotAcc;
      }, {});
      return surgeonAcc;
    }, {});
    return clinicAcc;
  }, {});
}

function resolveSlotLabelFromLookup(slotLookup: SlotLookup, clinicId: string, surgeonId: string, slotId: string): string {
  const slots = slotLookup[clinicId]?.[surgeonId] ?? {};
  const found = Object.entries(slots).find(([, value]) => value === slotId);
  return found?.[0] || slotId;
}

function resolveSlotIdFromLookup(slotLookup: SlotLookup, clinicId: string, surgeonId: string, slotLabel: string): string | null {
  return slotLookup[clinicId]?.[surgeonId]?.[slotLabel] || null;
}

function mapAppointmentFromBackend(
  appointment: BackendAppointment,
  clinics: ClinicDirectoryRecord[],
  slotLookup: SlotLookup,
  petName: string,
  ownerName: string,
  ownerPhone?: string,
): AppointmentRecord {
  const clinic = clinics.find((item) => item.id === appointment.clinicId);
  const surgeon = clinic?.surgeons.find((item) => item.id === appointment.surgeonId);

  return {
    ...appointment,
    bookedAt: appointment.createdAt,
    slot: (() => {
      const label = resolveSlotLabelFromLookup(slotLookup, appointment.clinicId, appointment.surgeonId, appointment.slotId);
      return label === appointment.slotId && appointment.datetime
        ? new Date(appointment.datetime).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
        : label;
    })(),
    clinicName: clinic?.name || appointment.clinicId,
    surgeonName: surgeon?.name || appointment.surgeonId,
    petName,
    ownerName,
    ownerPhone,
  };
}

const EMPTY_PET_FORM = {
  name: "",
  species: "Dog",
  // Chosen by the owner (required); every pet used to be saved as male.
  sex: "" as "" | "male" | "female",
  breed: "",
  age: "",
  // Phones ask for the date of birth instead of an age (the age is counted from it).
  dateOfBirth: "",
  weightKg: "",
  photoDataUrl: "",
  vaccinationName: "",
  vaccinationDate: "",
  vaccinationFrequency: "Annual",
  nextVaccinationDate: "",
};

// shortKey: the phone tab bar's one-word label (the full Sinhala / Tamil words were cut off at 360px).
const navItems: Array<{ id: Tab; labelKey: string; shortKey?: string; icon: typeof Home }> = [
  { id: "home", labelKey: "navOverview", shortKey: "phNavOverview", icon: Home },
  { id: "pets", labelKey: "navPets", shortKey: "phNavPets", icon: PawPrint },
  { id: "ai", labelKey: "navAiChat", icon: MessageCircleMore },
  { id: "clinics", labelKey: "navClinics", shortKey: "phNavClinics", icon: MapPin },
  { id: "stays", labelKey: "navStays", icon: HouseHeart },
  { id: "shop", labelKey: "navShop", icon: ShoppingBag },
  { id: "profile", labelKey: "navAccount", icon: User },
];

interface PredictionDisplay {
  id: string;
  petId: string;
  createdAt: string;
  title: string;
  pet: string;
  age: string;
  risk: "low" | "moderate" | "high";
  confidence: number;
  riskScore: number;
  recommendation: string;
  variant: "success" | "warning" | "danger";
}

function relativeTime(iso: string): string {
  // Treat a timezone-less timestamp as UTC (server stores UTC); otherwise a
  // UTC+5:30 client misreads it and every fresh record shows "~5h ago".
  const normalized = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const then = new Date(normalized).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function mapHistoryItem(item: PredictionHistoryItem, petName: string, tr: (key: string) => string): PredictionDisplay {
  const risk = item.risk_level === "medium" ? "moderate" : item.risk_level;
  return {
    id: item.id,
    petId: item.pet_id,
    createdAt: item.created_at,
    title: item.predicted_diseases?.[0]?.disease_localized || item.predicted_diseases?.[0]?.disease || tr("healthAssessment"),
    pet: petName,
    age: relativeTime(item.created_at),
    risk,
    confidence: Math.round((item.confidence_score ?? 0) * 100),
    riskScore: Math.round((item.risk_score ?? 0) * 100),
    recommendation: risk === "high" ? tr("recHigh") : risk === "moderate" ? tr("recModerate") : tr("recLow"),
    variant: risk === "high" ? "danger" : risk === "moderate" ? "warning" : "success",
  };
}


export function PetOwnerDashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const fallbackName = getProfileNameForRole("pet-owner", "Pet Owner");
  const ownerId = useMemo(() => getOwnerId(), []);
  const petsStorageKey = `${PET_OWNER_PETS_KEY}_${ownerId}`;
  const profileStorageKey = `${PET_OWNER_PROFILE_KEY}_${ownerId}`;
  const appointmentsStorageKey = `${PET_OWNER_APPOINTMENTS_KEY}_${ownerId}`;
  const inquiriesStorageKey = `${PET_OWNER_SURGEON_INQUIRIES_KEY}_${ownerId}`;

  const [activeTab, setActiveTab] = useState<Tab>(() => initialTab(OWNER_TABS, "home"));
  const [pets, setPets] = useState<PetRecord[]>(() => removeLegacySeedPets(loadJson<PetRecord[]>(petsStorageKey, [])));
  const [predictions, setPredictions] = useState<PredictionDisplay[]>([]);
  const [deletingAssessment, setDeletingAssessment] = useState<PredictionDisplay | null>(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [clinicsView, setClinicsView] = useUrlState<"find" | "appointments" | "messages">("cv", "find", ["find", "appointments", "messages"]);
  const isPhone = useIsPhone();
  // The conversation open under Messages (null = the list of conversations).
  const [openInquiryId, setOpenInquiryId] = useUrlState<string | null>("thread", null);
  const [showAllChecks, setShowAllChecks] = useState(false);
  const [confirmingPetDelete, setConfirmingPetDelete] = useState<PetRecord | null>(null);
  const [clearingInquiry, setClearingInquiry] = useState<SurgeonInquiryRecord | null>(null);
  const [clearingInquiryId, setClearingInquiryId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);

  // Localize backend enum values so nothing renders as raw English in si/ta.

  const [checksLoading, setChecksLoading] = useState(true);
  useEffect(() => {
    let active = true;
    getPredictionHistory(undefined, 20)
      .finally(() => { if (active) setChecksLoading(false); })
      .then((items) => {
        if (!active) return;
        // Checks of a pet that has been removed are never shown (older ones may still be in the history).
        setPredictions(
          items.filter((item) => !item.pet_id || pets.some((p) => p.id === item.pet_id)).map((item) =>
            mapHistoryItem(item, pets.find((p) => p.id === item.pet_id)?.name || "Pet", tr)
          )
        );
      })
      .catch(() => undefined);
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pets.length, language]);
  // Platform announcements are rendered by <AnnouncementBanners /> (shared with the vet dashboard).

  // Soonest upcoming vaccination across the owner's pets, or null when none is
  // due. This banner used to render a hardcoded "due in 3 days" for everyone,
  // including owners with no vaccination records at all.
  //
  // Only shown inside the reminder window. It previously took the soonest
  // record whatever its date, so a booster eleven months out sat on the
  // dashboard permanently and the warning stopped meaning anything. Same
  // 14-day threshold the monitoring agent uses (VACCINE_DUE_SOON_DAYS) and the
  // pet profile's "Due Soon" badge, so all three agree on what "due" means.
  const [dueVaccination, setDueVaccination] = useState<{ petName: string; vaccineName: string; days: number } | null>(null);
  // Boarding stays, for the home screen's "Coming up" (next trip, stays to review).
  const [stays, setStays] = useState<PetStay[]>([]);
  useEffect(() => { listMyStays().then(setStays).catch(() => setStays([])); }, []);
  const petIdKey = useMemo(() => pets.map((pet) => pet.id).join(","), [pets]);

  useEffect(() => {
    if (!pets.length) { setDueVaccination(null); return; }
    let active = true;
    Promise.all(
      pets.map((pet) =>
        listUpcomingVaccinations(pet.id)
          .then((records) => records.map((record) => ({ record, petName: pet.name })))
          .catch(() => [] as { record: { vaccineName: string; nextDueAt: string }; petName: string }[])
      )
    )
      .then((groups) => {
        if (!active) return;
        const now = Date.now();
        const soonest = groups
          .flat()
          .map(({ record, petName }) => ({
            petName,
            vaccineName: record.vaccineName,
            days: Math.ceil((new Date(record.nextDueAt).getTime() - now) / 86_400_000),
          }))
          .filter((item) => Number.isFinite(item.days) && item.days <= VACCINE_DUE_SOON_DAYS)
          .sort((a, b) => a.days - b.days)[0];
        setDueVaccination(soonest ?? null);
      })
      .catch(() => undefined);
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [petIdKey]);

  // Starts true: the first render is before the request resolves, and a false
  // start flashed "No pets yet" at owners who have pets.
  const [petsLoading, setPetsLoading] = useState(true);
  const [savingPet, setSavingPet] = useState(false);
  // Phone Add a pet: 1 Pet Info, 2 Additional Details.
  const [petFormStep, setPetFormStep] = useState(1);
  const [deletingPetId, setDeletingPetId] = useState<string | null>(null);
  const [newPet, setNewPet] = useState(EMPTY_PET_FORM);
  const [profile, setProfile] = useState<OwnerProfile>(() => loadJson(profileStorageKey, { displayName: fallbackName, email: "", phone: "", address: "", dateOfBirth: "" }));
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  // What the server last returned, so Cancel can put the form back.
  const [savedProfile, setSavedProfile] = useState<OwnerProfile | null>(null);
  const [lastLoginAt, setLastLoginAt] = useState<string | undefined>(undefined);
  const [profileErrors, setProfileErrors] = useState<{ name?: string; phone?: string }>({});
  const [storedAppointments, setAppointments] = useState<AppointmentRecord[]>(() => loadJson(appointmentsStorageKey, []));
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  // Appointments can arrive before the pets do, so the pet is named here rather
  // than when they are stored; its id must never show in its place.
  const appointments = useMemo(
    () => storedAppointments.map((a) => ({ ...a, petName: pets.find((pet) => pet.id === a.petId)?.name ?? (a.petName === a.petId ? "" : a.petName) })),
    [storedAppointments, pets],
  );
  const [bookingPetByClinic, setBookingPetByClinic] = useState<Record<string, string>>({});
  const [pendingBooking, setPendingBooking] = useState<{
    clinic: ClinicDirectoryRecord;
    surgeon: ClinicDirectoryRecord["surgeons"][number];
    slot: string;
    slotId: string;
    petId: string;
    petName: string;
  } | null>(null);
  const [rescheduleSlotByAppointment, setRescheduleSlotByAppointment] = useState<Record<string, string>>({});
  const [cancellingOwnAppt, setCancellingOwnAppt] = useState<AppointmentRecord | null>(null);
  // Reschedule: pick a new day and time in a dialog (two weeks of slots is too many for a list).
  const [reschedulingAppt, setReschedulingAppt] = useState<AppointmentRecord | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [inquiryBySurgeon, setInquiryBySurgeon] = useState<Record<string, string>>({});
  const [surgeonInquiries, setSurgeonInquiries] = useState<SurgeonInquiryRecord[]>(() => loadJson(inquiriesStorageKey, []));
  const [followUpByInquiry, setFollowUpByInquiry] = useState<Record<string, string>>({});
  const [sendingFollowUpId, setSendingFollowUpId] = useState<string | null>(null);
  const [accountEditing, setAccountEditing] = useState(false);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number; accuracyKm?: number } | null>(null);
  // Kept for the session so the clinic page can show how far the clinic is from the same place.
  useEffect(() => {
    try { if (userLocation) sessionStorage.setItem("companion_ai_clinic_location", JSON.stringify({ latitude: userLocation.latitude, longitude: userLocation.longitude })); } catch { /* storage blocked */ }
  }, [userLocation]);
  const [externalClinics, setExternalClinics] = useState<NearbyClinic[]>([]);
  // Clinics are created by an administrator, often while an owner already has
  // this page open. The list was loaded once on mount, so a new clinic never
  // reached the directory or the map until a full reload. Bumping this key
  // re-runs the load.
  const [clinicRefreshKey, setClinicRefreshKey] = useState(0);

  // Real-world discovery: OpenStreetMap veterinary POIs near the user (display-only)
  useEffect(() => {
    if (!userLocation) return;
    let active = true;
    listNearbyClinics(userLocation.latitude, userLocation.longitude, 50)
      .then((results) => {
        if (active) setExternalClinics(results.filter((clinic) => clinic.external));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [userLocation]);
  const [locationError, setLocationError] = useState("");
  // Clinics finder: search, filters and the typed-address alternative to GPS.
  const [locating, setLocating] = useState(false);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);
  const [addressQuery] = useState("");
  const [addressError, setAddressError] = useState("");
  const [clinicQuery, setClinicQuery] = useState("");
  const [clinicService, setClinicService] = useState("");
  const [clinicSort, setClinicSort] = useState<"nearest" | "name">("nearest");
  // Phones: "Search distance" in km ("" = any distance); only applies once the location is known.
  const [clinicRadius, setClinicRadius] = useState("");
  const [expandedClinic, setExpandedClinic] = useState<string | null>(null);
  const [clinics, setClinics] = useState<ClinicDirectoryRecord[]>(() => {
    const stored = loadJson<ClinicDirectoryRecord[]>(CLINIC_DIRECTORY_KEY, []);
    return stored.filter((clinic) => clinic.status === "active");
  });
  const [slotLookup, setSlotLookup] = useState<SlotLookup>({});

  useEffect(() => { localStorage.setItem(appointmentsStorageKey, JSON.stringify(appointments)); }, [appointments, appointmentsStorageKey]);
  useEffect(() => { localStorage.setItem(inquiriesStorageKey, JSON.stringify(surgeonInquiries)); }, [surgeonInquiries, inquiriesStorageKey]);
  // Inquiries are now server-backed (a vet on any device can see + reply);
  // localStorage is just a render cache.
  useEffect(() => {
    let active = true;
    listInquiries()
      .then((items) => { if (active) setSurgeonInquiries(items as SurgeonInquiryRecord[]); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);
  useEffect(() => { localStorage.setItem(CLINIC_DIRECTORY_KEY, JSON.stringify(clinics)); }, [clinics]);
  useEffect(() => {
    let active = true;
    setPetsLoading(true);
    listOwnerPets(ownerId)
      .then((items) => {
        if (!active) return;
        persistPets(removeLegacySeedPets(items.map(toPetRecord)));
      })
      .catch((err: Error) => {
        if (!active) return;
        toast({ title: tr("failedLoadPets"), description: err.message, variant: "error" });
      })
      .finally(() => {
        if (!active) return;
        setPetsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [ownerId]);
  useEffect(() => {
    let active = true;

    Promise.allSettled([listClinics(), listAppointments(ownerId)]).then(([clinicResult, appointmentResult]) => {
      if (!active) return;

      let nextClinics = clinics;
      let nextSlotLookup = slotLookup;

      if (clinicResult.status === "fulfilled") {
        const mappedClinics = clinicResult.value.map(mapClinicFromBackend).filter((clinic) => clinic.status === "active");
        nextClinics = mappedClinics;
        nextSlotLookup = buildSlotLookup(clinicResult.value.length > 0 ? clinicResult.value : []);
        setClinics(mappedClinics);
        setSlotLookup(nextSlotLookup);
        localStorage.setItem(CLINIC_DIRECTORY_KEY, JSON.stringify(mappedClinics));
      }

      if (appointmentResult.status === "fulfilled") {
        const mappedAppointments = appointmentResult.value.map((appointment) => mapAppointmentFromBackend(
          appointment,
          nextClinics,
          nextSlotLookup,
          pets.find((pet) => pet.id === appointment.petId)?.name || "",
          profile.displayName.trim() || fallbackName,
          profile.phone.trim() || undefined,
        ));
        setAppointments(mappedAppointments);
        localStorage.setItem(appointmentsStorageKey, JSON.stringify(mappedAppointments));
      }
    }).catch((error: unknown) => {
      if (!active) return;
      toast({ title: tr("failedLoadClinics"), description: error instanceof Error ? error.message : "Unable to load clinic data", variant: "error" });
    }).finally(() => { if (active) setAppointmentsLoading(false); });

    return () => {
      active = false;
    };
  }, [ownerId, appointmentsStorageKey, clinicRefreshKey]);

  // Refresh when the owner opens the clinics tab, and when the window regains
  // focus — that second one covers the common case of an administrator adding
  // a clinic in another tab or window while this page sits open.
  useEffect(() => {
    if (activeTab !== "clinics") return;
    setClinicRefreshKey((key) => key + 1);
  }, [activeTab]);

  useEffect(() => {
    const refresh = () => setClinicRefreshKey((key) => key + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  // While the owner is actually looking at the clinics tab, keep it current
  // without waiting for them to click away and back. Scoped to that one tab so
  // the rest of the app is not polling for something it never shows, and
  // stopped when the page is hidden so a backgrounded tab costs nothing.
  useEffect(() => {
    if (activeTab !== "clinics") return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") setClinicRefreshKey((key) => key + 1);
    }, 15000);
    return () => window.clearInterval(id);
  }, [activeTab]);

  useEffect(() => {
    let active = true;
    const token = getAccessToken();
    if (!token) return;

    setProfileLoading(true);
    getMyProfile(token)
      .then((remoteProfile) => {
        if (!active) return;
        const normalized: OwnerProfile = {
          displayName: remoteProfile.displayName || fallbackName,
          email: remoteProfile.email || "",
          phone: remoteProfile.phoneNumber || "",
          address: remoteProfile.address || "",
          dateOfBirth: remoteProfile.dateOfBirth || "",
          bio: remoteProfile.bio || "",
          photoDataUrl: remoteProfile.photoURL,
        };
        setProfile(normalized);
        setSavedProfile(normalized);
        setLastLoginAt(remoteProfile.lastLoginAt);
        localStorage.setItem(profileStorageKey, JSON.stringify(normalized));
        saveProfileName(normalized.displayName, "pet-owner");
      })
      .catch((err: Error) => {
        if (!active) return;
        toast({ title: tr("failedLoadProfile"), description: err.message, variant: "error" });
      })
      .finally(() => {
        if (!active) return;
        setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fallbackName, profileStorageKey]);
  // Ask the browser for the owner's position; used on load and by "Near me" /
  // "Use my current location".
  function locateMe() {
    if (!navigator.geolocation) { setLocationError(tr("locNotSupported")); return; }
    // Browsers only allow geolocation on a secure origin (https or localhost).
    // Accessing via a LAN IP over http silently blocks it — report that clearly.
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setLocationError(tr("locInsecure"));
      return;
    }
    setLocating(true);
    setAddressError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setLocationLabel(null);
        setUserLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyKm: pos.coords.accuracy ? Math.round(pos.coords.accuracy / 100) / 10 : undefined,
        });
        setLocationError("");
      },
      (err) => {
        setLocating(false);
        // Report the ACTUAL failure instead of always saying "denied".
        if (err.code === err.PERMISSION_DENIED) setLocationError(tr("locDenied"));
        else if (err.code === err.POSITION_UNAVAILABLE) setLocationError(tr("locUnavailable"));
        else setLocationError(tr("locTimeout"));
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  }

  // Typed address or area instead of the device position.
  async function findAddress(text?: string) {
    const q = (text ?? addressQuery).trim();
    if (q.length < 2) return;
    setLocating(true);
    setAddressError("");
    try {
      const matches = await geocodeTown(q);
      const best = matches[0];
      if (!best) { setAddressError(tr("addressNotFound")); return; }
      setUserLocation({ latitude: best.latitude, longitude: best.longitude });
      setLocationLabel(best.label);
      setLocationError("");
      setClinicSort("nearest");
    } catch {
      setAddressError(tr("addressNotFound"));
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    locateMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
    const R = 6371, toRad = (v: number) => (v * Math.PI) / 180;
    const dLat = toRad(bLat - aLat), dLon = toRad(bLon - aLon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  const nearbyClinics = useMemo(() => {
    if (!userLocation) return clinics;
    return [...clinics].sort((a, b) => {
      const dA = typeof a.latitude === "number" && typeof a.longitude === "number" ? distanceKm(userLocation.latitude, userLocation.longitude, a.latitude, a.longitude) : Infinity;
      const dB = typeof b.latitude === "number" && typeof b.longitude === "number" ? distanceKm(userLocation.latitude, userLocation.longitude, b.latitude, b.longitude) : Infinity;
      return dA - dB;
    });
  }, [clinics, userLocation]);
  const vetPhotos = useVetPhotos(clinics.flatMap((clinic) => clinic.surgeons.map((surgeon) => surgeon.userId)));
  // Photo of the vet behind an appointment or message, via the clinic's surgeon listing.
  function vetPhotoFor(clinicId: string, surgeonId: string): string | undefined {
    const userId = clinics.find((c) => c.id === clinicId)?.surgeons.find((s) => s.id === surgeonId)?.userId;
    return userId ? vetPhotos.get(userId) || undefined : undefined;
  }

  // Next vaccination date from the last date and the chosen frequency; it
  // follows those until the owner picks their own date ("Custom" never fills).
  type PetVaccineFields = { vaccinationDate?: string; vaccinationFrequency?: string; nextVaccinationDate?: string };
  function petSuggestedDue(p: PetVaccineFields): string {
    return nextDueFromFrequency(p.vaccinationDate ?? "", p.vaccinationFrequency ?? "");
  }
  function withPetAutoDue<T extends PetVaccineFields>(prev: T, patch: Partial<T>): T {
    const next = { ...prev, ...patch };
    const auto = !prev.nextVaccinationDate || prev.nextVaccinationDate === petSuggestedDue(prev);
    return auto ? { ...next, nextVaccinationDate: petSuggestedDue(next) } : next;
  }

  function persistPets(next: PetRecord[]) { setPets(next); localStorage.setItem(petsStorageKey, JSON.stringify(next)); }
  async function handleAddPet(): Promise<boolean> {
    if (!newPet.name.trim() || !newPet.sex || !newPet.breed.trim() || (!newPet.age.trim() && !newPet.dateOfBirth) || !newPet.weightKg.trim()) {
      toast({ title: tr("missingFields"), description: tr("fillPetInfoCreate"), variant: "error" });
      return false;
    }

    const ageYears = newPet.dateOfBirth ? ageFromBirth(newPet.dateOfBirth) : Number(newPet.age);
    const weightKg = Number(newPet.weightKg);
    if (Number.isNaN(ageYears) || Number.isNaN(weightKg)) {
      toast({ title: tr("invalidValues"), description: tr("ageWeightNumbers"), variant: "error" });
      return false;
    }

    try {
      setSavingPet(true);
      const created = await createOwnerPet({
        ownerId,
        name: newPet.name.trim(),
        species: newPet.species === "Cat" ? "cat" : "dog",
        breed: newPet.breed.trim(),
        ageYears,
        dateOfBirth: newPet.dateOfBirth || undefined,
        weightKg,
        sex: newPet.sex || "male",
        neutered: false,
        photoURL: newPet.photoDataUrl || undefined,
          vaccinationName: newPet.vaccinationName.trim() || undefined,
          vaccinationDate: newPet.vaccinationDate || undefined,
          vaccinationFrequency: newPet.vaccinationFrequency || undefined,
          nextVaccinationDate: newPet.nextVaccinationDate || undefined,
      });
      persistPets([toPetRecord(created), ...pets]);
      setNewPet(EMPTY_PET_FORM);
      toast({ title: tr("petAdded"), variant: "success" });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create pet";
      toast({ title: tr("failedCreatePet"), description: message, variant: "error" });
      return false;
    } finally {
      setSavingPet(false);
    }
  }

  async function handleUpdatePet(id: string): Promise<boolean> {
    if (!newPet.name.trim() || !newPet.sex || !newPet.breed.trim() || (!newPet.age.trim() && !newPet.dateOfBirth) || !newPet.weightKg.trim()) {
      toast({ title: tr("missingFields"), description: tr("fillPetInfoUpdate"), variant: "error" });
      return false;
    }

    const ageYears = newPet.dateOfBirth ? ageFromBirth(newPet.dateOfBirth) : Number(newPet.age);
    const weightKg = Number(newPet.weightKg);
    if (Number.isNaN(ageYears) || Number.isNaN(weightKg)) {
      toast({ title: tr("invalidValues"), description: tr("ageWeightNumbers"), variant: "error" });
      return false;
    }

    try {
      setSavingPet(true);
      const updated = await updateOwnerPet(id, {
        name: newPet.name.trim(),
        species: newPet.species === "Cat" ? "cat" : "dog",
        ...(newPet.sex ? { sex: newPet.sex } : {}),
        breed: newPet.breed.trim(),
        ageYears,
        dateOfBirth: newPet.dateOfBirth || undefined,
        weightKg,
        photoURL: newPet.photoDataUrl || undefined,
          vaccinationName: newPet.vaccinationName.trim() || undefined,
          vaccinationDate: newPet.vaccinationDate || undefined,
          vaccinationFrequency: newPet.vaccinationFrequency || undefined,
          nextVaccinationDate: newPet.nextVaccinationDate || undefined,
      });
      persistPets(pets.map((pet) => (pet.id === id ? toPetRecord(updated) : pet)));
      toast({ title: tr("petUpdated"), variant: "success" });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to update pet";
      toast({ title: tr("failedUpdatePet"), description: message, variant: "error" });
      return false;
    } finally {
      setSavingPet(false);
    }
  }

  async function handleDeletePet(id: string): Promise<boolean> {
    try {
      setDeletingPetId(id);
      await deleteOwnerPet(id);
      persistPets(pets.filter((p) => p.id !== id));
      // Its health checks go with it (the server removes them from the history too).
      setPredictions((prev) => prev.filter((p) => p.petId !== id));
      toast({ title: tr("petRemoved") });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete pet";
      toast({ title: tr("failedDeletePet"), description: message, variant: "error" });
      return false;
    } finally {
      setDeletingPetId(null);
    }
  }
  async function handleSaveProfile(): Promise<boolean> {
    const errors = {
      name: profile.displayName.trim() ? undefined : tr("pfErrName"),
      phone: !profile.phone.trim() ? tr("pfErrPhone") : isValidPhone(normalizePhone(profile.phone)) ? undefined : tr("errPhoneInvalid"),
    };
    setProfileErrors(errors);
    if (errors.name || errors.phone) return false;

    const normalizedLocal: OwnerProfile = {
      ...profile,
      displayName: profile.displayName.trim(),
      email: profile.email.trim(),
      phone: normalizePhone(profile.phone),
      address: profile.address.trim(),
      dateOfBirth: profile.dateOfBirth,
      bio: (profile.bio ?? "").trim(),
      photoDataUrl: profile.photoDataUrl,
    };

    const token = getAccessToken();
    if (!token) {
      setProfile(normalizedLocal);
      saveProfileName(normalizedLocal.displayName, "pet-owner");
      localStorage.setItem(profileStorageKey, JSON.stringify(normalizedLocal));
      toast({ title: tr("profileSaved"), variant: "success" });
      return true;
    }

    try {
      setProfileSaving(true);
      const updated = await updateMyProfile(token, {
        displayName: normalizedLocal.displayName,
        // Empty strings, not undefined, so clearing a field clears it on the server.
        phoneNumber: normalizedLocal.phone,
        address: normalizedLocal.address,
        dateOfBirth: normalizedLocal.dateOfBirth || "",
        bio: normalizedLocal.bio ?? "",
        photoURL: normalizedLocal.photoDataUrl || "",
      });

      const normalizedRemote: OwnerProfile = {
        displayName: updated.displayName || normalizedLocal.displayName,
        email: updated.email || normalizedLocal.email,
        phone: updated.phoneNumber || "",
        address: updated.address || "",
        dateOfBirth: updated.dateOfBirth || "",
        bio: updated.bio || "",
        photoDataUrl: updated.photoURL,
      };

      setProfile(normalizedRemote);
      setSavedProfile(normalizedRemote);
      saveProfileName(normalizedRemote.displayName, "pet-owner");
      localStorage.setItem(profileStorageKey, JSON.stringify(normalizedRemote));
      toast({ title: tr("pfSaved"), variant: "success" });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save profile";
      toast({ title: tr("failedSaveProfile"), description: message, variant: "error" });
      return false;
    } finally {
      setProfileSaving(false);
    }
  }
  // Signing out is one tap away in the sidebar, so it asks first rather than
  // dropping the owner on the login screen mid-task. performLogout is the
  // unconditional path, kept for callers that have already confirmed.
  function performLogout() { logout(); navigate("/auth/login", { replace: true }); }
  function handleLogout() { setConfirmingSignOut(true); }
  function isSlotBooked(clinicId: string, surgeonId: string, slot: string) { return appointments.some((a) => a.status !== "cancelled" && a.clinicId === clinicId && a.surgeonId === surgeonId && a.slot === slot); }
  /**
   * Tapping a slot used to create the appointment immediately - no review, no
   * confirmation. With more than one pet it silently booked whichever happened
   * to be first in the list, so an owner could commit the wrong animal to a
   * real appointment with a single accidental tap. This now opens a
   * confirmation showing exactly what is about to be booked.
   */
  function requestBooking(clinic: ClinicDirectoryRecord, surgeon: ClinicDirectoryRecord["surgeons"][number], slot: string) {
    const petId = bookingPetByClinic[clinic.id] || pets[0]?.id;
    const pet = pets.find((p) => p.id === petId);
    if (!pet) { toast({ title: tr("addPetFirst"), variant: "error" }); return; }
    if (isSlotBooked(clinic.id, surgeon.id, slot)) { toast({ title: tr("slotTaken"), variant: "error" }); return; }
    const slotId = resolveSlotIdFromLookup(slotLookup, clinic.id, surgeon.id, slot);
    if (!slotId) { toast({ title: tr("slotUnavailable"), description: tr("reloadClinicsRetry"), variant: "error" }); return; }
    setPendingBooking({ clinic, surgeon, slot, slotId, petId: pet.id, petName: pet.name });
  }

  function confirmPendingBooking() {
    if (!pendingBooking) return;
    const { clinic, surgeon, slot, slotId, petId, petName } = pendingBooking;
    setPendingBooking(null);
    handleBookAppointment(clinic, surgeon, slot, slotId, petId, petName);
  }

  function handleBookAppointment(
    clinic: ClinicDirectoryRecord,
    surgeon: ClinicDirectoryRecord["surgeons"][number],
    slot: string,
    slotId: string,
    petId: string,
    petName: string,
  ) {
    const pet = { id: petId, name: petName };

    createAppointment({
      ownerId,
      petId: pet.id,
      clinicId: clinic.id,
      surgeonId: surgeon.id,
      slotId,
      status: "pending",
      notes: "",
    })
      .then((created) => {
        const mapped = mapAppointmentFromBackend(created, clinics, slotLookup, pet.name, profile.displayName.trim() || fallbackName, profile.phone.trim() || undefined);
        setAppointments((prev) => [mapped, ...prev]);
        localStorage.setItem("companion_ai_last_booking", JSON.stringify({ petId: pet.id, petName: pet.name, clinicId: clinic.id, clinicName: clinic.name, surgeonName: surgeon.name, slot }));
        toast({ title: tr("appointmentBooked"), description: `${surgeon.name} at ${slot}`, variant: "success" });
        navigate("/pets/booking-confirmed");
      })
      .catch((error: unknown) => {
        toast({ title: tr("failedBookAppointment"), description: error instanceof Error ? error.message : "Unable to create booking", variant: "error" });
      });
  }
  // Cancelling removes the booking rather than leaving a cancelled row in the
  // list. The slot is released and the appointment-based access grant revoked
  // server-side when no other live appointment links this pet to that vet.
  // Asked first (cancellingOwnAppt dialog): cancelling frees the slot for others.
  function handleCancelAppointment(id: string) {
    setCancelBusy(true);
    cancelAppointment(id)
      .then(() => {
        setAppointments((prev) => prev.filter((a) => a.id !== id));
        toast({ title: tr("appointmentCancelled") });
      })
      .catch((error: unknown) => {
        toast({ title: tr("failedCancelAppointment"), description: error instanceof Error ? error.message : "Unable to cancel appointment", variant: "error" });
      })
      .finally(() => { setCancelBusy(false); setCancellingOwnAppt(null); });
  }
  function handleRescheduleAppointment(appt: AppointmentRecord) {
    const slot = rescheduleSlotByAppointment[appt.id]; if (!slot) return;
    if (appointments.some((a) => a.id !== appt.id && a.status !== "cancelled" && a.clinicId === appt.clinicId && a.surgeonId === appt.surgeonId && a.slot === slot)) { toast({ title: tr("slotTaken"), variant: "error" }); return; }
    const nextSlotId = resolveSlotIdFromLookup(slotLookup, appt.clinicId, appt.surgeonId, slot);
    if (!nextSlotId) { toast({ title: tr("slotUnavailable"), description: tr("reloadClinicsRetry"), variant: "error" }); return; }

    updateAppointment(appt.id, { slotId: nextSlotId, status: "pending" })
      .then((updated) => {
        const mapped = mapAppointmentFromBackend(updated, clinics, slotLookup, appt.petName, appt.ownerName, appt.ownerPhone);
        setAppointments((prev) => prev.map((a) => (a.id === appt.id ? mapped : a)));
        toast({ title: tr("rescheduled"), variant: "success" });
      })
      .catch((error: unknown) => {
        toast({ title: tr("failedReschedule"), description: error instanceof Error ? error.message : "Unable to update appointment", variant: "error" });
      });
  }
  async function handleSendInquiry(clinic: ClinicDirectoryRecord, surgeon: ClinicDirectoryRecord["surgeons"][number]) {
    const key = `${clinic.id}_${surgeon.id}`, msg = inquiryBySurgeon[key]?.trim(); if (!msg) return;
    const pet = pets.find((p) => p.id === (bookingPetByClinic[clinic.id] || pets[0]?.id));
    if (!pet) { toast({ title: tr("addPetFirst"), variant: "error" }); return; }
    try {
      const created = await createInquiry({
        clinicId: clinic.id, clinicName: clinic.name,
        surgeonId: surgeon.id, surgeonName: surgeon.name,
        petId: pet.id, petName: pet.name, message: msg,
      });
      setSurgeonInquiries((prev) => [created as SurgeonInquiryRecord, ...prev]);
      setInquiryBySurgeon((prev) => ({ ...prev, [key]: "" }));
      toast({ title: tr("inquirySent"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message, variant: "error" });
    }
  }
  /**
   * Owner adds a turn to an existing thread — usually answering the clarifying
   * question a vet's reply ends with. Rejected once the thread hits its cap.
   */
  async function handleDeleteAssessment() {
    const target = deletingAssessment;
    if (!target) return;
    setDeletingId(target.id);
    try {
      await deletePrediction(target.id);
      setPredictions((prev) => prev.filter((p) => p.id !== target.id));
      setDeletingAssessment(null);
      toast({ title: tr("assessmentRemoved"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setDeletingId(null);
    }
  }

  /** Clear a thread the owner started. The service checks it is theirs. */
  async function clearInquiryThread(inq: SurgeonInquiryRecord) {
    setClearingInquiryId(inq.id);
    try {
      await deleteInquiry(inq.id);
      setSurgeonInquiries((prev) => prev.filter((row) => row.id !== inq.id));
      setClearingInquiry(null);
      toast({ title: tr("inquiryCleared"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setClearingInquiryId(null);
    }
  }

  async function handleSendFollowUp(inquiryId: string) {
    const body = (followUpByInquiry[inquiryId] || "").trim();
    if (!body) return;
    setSendingFollowUpId(inquiryId);
    try {
      const updated = await sendInquiryMessage(inquiryId, body);
      setSurgeonInquiries((prev) => prev.map((inq) => (inq.id === inquiryId ? (updated as SurgeonInquiryRecord) : inq)));
      setFollowUpByInquiry((prev) => ({ ...prev, [inquiryId]: "" }));
      toast({ title: tr("messageSent"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    } finally {
      setSendingFollowUpId(null);
    }
  }
  // Alert only on each pet's *latest* check. Taking any high result from the
  // history kept warning about a pet after a newer check had come back low.
  // History arrives newest-first, so a pet's first entry is its latest.
  const latestPerPet = predictions.filter(
    (p, index) => predictions.findIndex((q) => q.pet.toLowerCase() === p.pet.toLowerCase()) === index,
  );
  const highRisk = latestPerPet.find((p) => p.risk === "high");
  // The red "Attention required" card: a high-risk pet first, else a moderate one (as in the Overview design).
  const attnCheck = highRisk ?? latestPerPet.find((p) => p.risk === "moderate");
  const editingPetId = new URLSearchParams(location.search).get("edit");
  const petProfileRoutePetId = location.pathname.match(/^\/pets\/profile\/([^/]+)$/)?.[1];
  const symptomsRoutePetId = location.pathname.match(/^\/pets\/symptoms\/([^/]+)$/)?.[1];
  const predictionRoutePetId = location.pathname.match(/^\/pets\/prediction\/([^/]+)$/)?.[1];
  const clinicRouteClinicId = location.pathname.match(/^\/pets\/clinic\/([^/]+)$/)?.[1];
  const stayPlaceRouteId = location.pathname.match(/^\/pets\/stays\/place\/([^/]+)$/)?.[1];
  const shopProductRouteId = location.pathname.match(/^\/pets\/shop\/product\/([^/]+)$/)?.[1];
  const isCheckoutRoute = location.pathname === "/pets/shop/checkout";
  const isCreatePetRoute = location.pathname === "/pets/create";
  const isFlowRoute = Boolean(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || clinicRouteClinicId || stayPlaceRouteId || shopProductRouteId || isCheckoutRoute || isCreatePetRoute);
  const headerTitle = petProfileRoutePetId
    ? tr("petDetailsTitle")
    : symptomsRoutePetId
      ? tr("psHealthCheck")
    : predictionRoutePetId
      ? tr("psHealthCheckResult")
    : clinicRouteClinicId
      ? tr("clinicDetailsTitle")
    : stayPlaceRouteId
      ? tr("bdPlaceTitle")
    : shopProductRouteId
      ? tr("shProductTitle")
    : isCheckoutRoute
      ? tr("shCheckout")
      : isCreatePetRoute
        ? tr(editingPetId ? "editPetTitle" : "createPetTitle")
        : activeTab === "help" ? tr("k2HelpTitle") : tr(navItems.find((n) => n.id === activeTab)?.labelKey ?? "navOverview");

  useEffect(() => {
    if (!isCreatePetRoute) return;
    setPetFormStep(1);
    if (!editingPetId) {
      setNewPet(EMPTY_PET_FORM);
      return;
    }

    const editTarget = pets.find((pet) => pet.id === editingPetId);
    if (!editTarget) return;

    setNewPet((prev) => ({
      ...prev,
      name: editTarget.name,
      species: editTarget.species,
      sex: editTarget.sex === "female" ? "female" : editTarget.sex === "male" ? "male" : "",
      breed: editTarget.breed,
      age: editTarget.age,
      dateOfBirth: editTarget.dateOfBirth || "",
      weightKg: editTarget.weightKg,
      photoDataUrl: editTarget.photoDataUrl || "",
      vaccinationName: editTarget.vaccinationName || "",
      vaccinationDate: editTarget.vaccinationDate || "",
      vaccinationFrequency: editTarget.vaccinationFrequency || "Annual",
      nextVaccinationDate: editTarget.nextVaccinationDate || "",
    }));
  }, [isCreatePetRoute, editingPetId, pets]);

  // The section now lives in the URL, so the PWA's back gesture walks sections
  // instead of dropping the user out of the dashboard.
  const { selectTab, goBack } = useTabRoute<Tab>({
    basePath: "/pets",
    tabs: OWNER_TABS,
    defaultTab: "home",
    activeTab,
    setActiveTab,
  });

  function handleSelectTab(tab: Tab) {
    selectTab(tab);
  }

  const resolvedDisplayName = profile.displayName.trim() || fallbackName;
  const firstName = resolvedDisplayName.trim().split(/\s+/)[0] || "Pet Owner";
  const petOptions: PetOption[] = pets.map((pet) => ({
    id: pet.id,
    name: pet.name,
    species: pet.species.toLowerCase() === "cat" ? "cat" : "dog",
    photoUrl: pet.photoDataUrl,
    vaccinationName: pet.vaccinationName,
    vaccinationDate: pet.vaccinationDate,
    nextVaccinationDate: pet.nextVaccinationDate,
  }));

  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";

  // Phones: an open vet conversation floats the header over its own mint page (Mint Green Pet Health Chat i.png),
  // and the header's back arrow returns to the conversation list.
  const phoneThread = isPhone && activeTab === "clinics" && clinicsView === "messages" && !!openInquiryId && !isFlowRoute;
  // Phones: My Appointments draws its own hero under the floating header; its back arrow returns to the finder.
  const phoneAppts = isPhone && activeTab === "clinics" && clinicsView === "appointments" && !isFlowRoute;

  // ── RENDER ──
  return (
    <>
      <AppShell
        navItems={navItems.map((item) => ({ id: item.id, label: tr(item.labelKey), shortLabel: item.shortKey && language !== "en" ? tr(item.shortKey) : undefined, icon: item.icon }))}
        featuredId="ai"
        // Sub-pages (pet profile, add/edit pet, clinic details) belong to a
        // section even though they are not tabs; highlight that section.
        tintHeader={isPhone && !(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute || clinicRouteClinicId || stayPlaceRouteId || shopProductRouteId || isCheckoutRoute || isFlowRoute) && (activeTab === "ai" || activeTab === "shop" || activeTab === "profile" || activeTab === "help" || activeTab === "home" || activeTab === "pets" || activeTab === "stays" || (activeTab === "clinics" && clinicsView === "find") || (activeTab === "clinics" && clinicsView === "messages" && !openInquiryId) || phoneThread || phoneAppts) || (isPhone && !!(clinicRouteClinicId || stayPlaceRouteId || shopProductRouteId || isCheckoutRoute || petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute))}
        roundBack={isPhone && (!!stayPlaceRouteId || phoneThread || (activeTab === "pets" && !isFlowRoute && !(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute)) || !!shopProductRouteId || !!clinicRouteClinicId || !!predictionRoutePetId || (activeTab === "clinics" && clinicsView === "find" && !isFlowRoute) || isCheckoutRoute || !!symptomsRoutePetId || isCreatePetRoute || (activeTab === "shop" && !isFlowRoute && !(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute || clinicRouteClinicId || stayPlaceRouteId)) || (activeTab === "stays" && !isFlowRoute && !(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute || clinicRouteClinicId || shopProductRouteId || isCheckoutRoute)))}
        activeId={petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute ? "pets" : clinicRouteClinicId ? "clinics" : stayPlaceRouteId ? "stays" : shopProductRouteId || isCheckoutRoute ? "shop" : activeTab === "help" ? "profile" : activeTab}
        // Desktop My Appointments has no tabs: Clinics in the sidebar leads back to the finder.
        onNavigate={(tab) => { if (!isPhone && tab === "clinics") { setOpenInquiryId(null); setClinicsView("find"); } handleSelectTab(tab); }}
        title={headerTitle}
        user={{ name: resolvedDisplayName, roleLabel: tr("petOwner"), photoUrl: profile.photoDataUrl || undefined }}
        onOpenProfile={() => handleSelectTab("profile")}
        onSignOut={handleLogout}
        headerActions={<NotificationCenter />}
        sidebarExtra={<OwnerSidebarCard text={tr("dkSideCard")} />}
        deskTheme
        // Phones: the designs put a back arrow in the header. Pages with their own
        // back button (pet profile, result, clinic, stay, shop) don't get a second one.
        onBack={
          // Phones: the clinic and product pages use the header's back arrow (their phone designs have no back row).
          isPhone && shopProductRouteId ? () => navigate("/pets?tab=shop")
          : phoneThread ? () => setOpenInquiryId(null)
          : phoneAppts ? () => { setClinicsView("find"); scrollPageTop(); }
          : symptomsRoutePetId || (isPhone && (clinicRouteClinicId || stayPlaceRouteId || petProfileRoutePetId || predictionRoutePetId || isCheckoutRoute || isCreatePetRoute)) || (!isFlowRoute && activeTab !== "home") ? goBack : undefined
        }
      >
            {petProfileRoutePetId && (
              <PetProfilePage embedded petIdOverride={petProfileRoutePetId} onBack={goBack} />
            )}

            {symptomsRoutePetId && (
              <SymptomReportPage key={symptomsRoutePetId} embedded petIdOverride={symptomsRoutePetId} onBack={goBack} />
            )}

            {predictionRoutePetId && (
              <PredictionResultPage key={location.search} embedded petIdOverride={predictionRoutePetId} onBack={goBack} />
            )}

            {clinicRouteClinicId && (
              <ClinicDetailsPage embedded clinicIdOverride={clinicRouteClinicId} onBack={isPhone ? goBack : () => { setClinicsView("find"); navigate("/pets?tab=clinics"); }} />
            )}

            {stayPlaceRouteId && (
              <BoardingPlacePage placeId={stayPlaceRouteId} pets={petOptions} ownerName={resolvedDisplayName} onBack={goBack} />
            )}

            {shopProductRouteId && (
              <ProductPage productId={shopProductRouteId} onBack={() => navigate("/pets?tab=shop")} />
            )}

            {isCheckoutRoute && (
              <CheckoutPage ownerName={resolvedDisplayName} ownerPhone={profile.phone || undefined} ownerAddress={profile.address || undefined} />
            )}

            {/* Phones ("SathSuwā Add a Pet Screen MUI2.png"): hero under the floating header, two steps —
                Pet Info (photo, name, species, sex, breed) and Additional Details (age and weight, which the
                health check needs, then the optional vaccination) — each field beside a mint icon disc. */}
            {isCreatePetRoute && isPhone && (() => {
              const disc = "mt-0.5 flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary";
              const lbl = "flex items-center gap-2.5 text-[min(3.9vw,16px)]/[1.3] font-semibold text-[#13304a] dark:text-accent";
              const req = <span aria-hidden="true" className="ml-1 text-[#13304a] dark:text-accent">*</span>;
              const inputCls = "h-12 rounded-full !border-[#d9e6e1] bg-white px-5 text-[15px] shadow-none dark:!border-border dark:bg-surface";
              const choice = (on: boolean) => cn(
                "relative flex h-12 min-w-0 items-center justify-center gap-2.5 rounded-full border text-[15px] transition-colors active:scale-[0.98]",
                on ? "border-[1.5px] border-[#156b55] bg-[#e5f5ec] font-semibold text-[#13304a] dark:border-primary dark:bg-primary/15 dark:text-accent" : "border-[#d9e6e1] bg-white text-[#13304a] dark:border-border dark:bg-surface dark:text-accent-muted",
              );
              const row = (_icon: ReactNode, body: ReactNode) => <div className="min-w-0 space-y-2">{body}</div>;
              const li = "h-[22px] w-[22px] shrink-0 text-[#156b55] dark:text-primary";
              const step = petFormStep;
              const stepTitles = [tr("apStepInfo"), tr("apStepMore")];
              const goStep2 = () => {
                if (!newPet.name.trim() || !newPet.sex || !newPet.breed.trim()) {
                  toast({ title: tr("missingFields"), description: tr("apFillInfo"), variant: "error" });
                  return;
                }
                setPetFormStep(2);
                scrollPageTop();
              };
              return (
                <div className="animate-in space-y-3 pb-1">
                  <div className="relative isolate -mx-4 -mt-20 px-4 pb-2 pt-[calc(21vw)]" style={{ minHeight: "41.9vw" }}>
                    <img src={addPetHeroArt} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover object-[100%_100%] dark:opacity-60" />
                    <div className="pr-[46%]">
                      <h1 className={cn("flex items-center gap-2.5 font-extrabold tracking-[-0.01em] text-[#13304a] [overflow-wrap:anywhere] dark:text-accent", language === "en" ? "text-[min(5.8vw,24px)]/[1.12]" : "text-[clamp(16px,4.6vw,22px)]/[1.25]")}>
                        {language === "en" ? <SolidPaw aria-hidden="true" className="h-[1.15em] w-[1.15em] shrink-0 text-[#156b55] dark:text-primary" /> : null}{editingPetId ? tr("apEditTitle") : tr("apTitle")}
                      </h1>
                      <p className={cn("mt-2 font-medium text-[#3a5468] dark:text-accent-muted", language === "en" ? "text-[max(12px,min(3.4vw,15px))]/[1.3]" : "text-[12px]/[1.4]")}>{tr("kkAddPetSub")}</p>
                    </div>
                  </div>

                  <ol aria-label={`${step} / 2`} className="mx-auto flex w-fit max-w-full items-center gap-2.5">
                    {stepTitles.map((name, i) => {
                      const n = i + 1;
                      const on = n === step;
                      const done = n < step;
                      return (
                        <li key={name} aria-current={on ? "step" : undefined} className="flex min-w-0 items-center gap-2">
                          <span className={cn("flex h-[25px] w-[25px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold", on || done ? "bg-[#156b55] text-white dark:bg-primary" : "bg-[#e7eceb] text-[#13304a] dark:bg-surface-tertiary dark:text-accent-muted")}>
                            {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : n}
                          </span>
                          <span className={cn("min-w-0 text-[13.5px]", on ? "font-semibold text-[#156b55] dark:text-primary" : "text-[#3a5468] dark:text-accent-subtle")}>{name}</span>
                          {n < 2 && <span aria-hidden="true" className={cn("ml-1 h-px w-8 shrink-0", done ? "bg-[#156b55]" : "bg-[#cfd8d4] dark:bg-border")} />}
                        </li>
                      );
                    })}
                  </ol>

                  <section className="space-y-5 rounded-[26px] bg-white px-4 py-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:border dark:border-border dark:bg-surface">
                    {step === 1 ? (
                      <>
                        {row(<span aria-hidden="true" className={disc}><SolidPaw className="h-6 w-6" /></span>, <>
                          <label htmlFor="pet-name" className={lbl}><SolidPaw className={li} />{tr("apName")}{req}</label>
                          <div className="relative">
                            <Input id="pet-name" className={cn(inputCls, "pr-12")} value={newPet.name} onInput={nameCaseOnInput} onChange={(e) => setNewPet((p) => ({ ...p, name: e.target.value }))} placeholder={tr("apNamePh")} />
                            <SolidPaw aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#9fd3bd] dark:text-primary/40" />
                          </div>
                        </>)}
                        {row(<span aria-hidden="true" className={disc}><PawPrint className="h-6 w-6 fill-current" /></span>, <>
                          <p className={lbl}><SolidPaw className={li} />{tr("species")}{req}</p>
                          {/* Values stay the canonical "Dog"/"Cat": the save code and the breed list key on them. */}
                          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={tr("species")}>
                            {(["Dog", "Cat"] as const).map((species) => (
                              <button key={species} type="button" role="radio" aria-checked={newPet.species === species} onClick={() => setNewPet((p) => ({ ...p, species, breed: p.species === species ? p.breed : "" }))} className={choice(newPet.species === species)}>
                                {species === "Dog" ? <Dog className="h-5 w-5 shrink-0" /> : <Cat className="h-5 w-5 shrink-0" />}
                                <span className="truncate">{tr(species === "Dog" ? "dog" : "cat")}</span>
                                {newPet.species === species && <CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0 fill-[#156b55] text-white dark:fill-primary" />}
                              </button>
                            ))}
                          </div>
                        </>)}
                        {row(<span aria-hidden="true" className={disc}><VenusAndMars className="h-6 w-6" /></span>, <>
                          <p className={lbl}><Mars className={li} strokeWidth={2.4} />{tr("petSex")}{req}</p>
                          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={tr("petSex")}>
                            {(["male", "female"] as const).map((sex) => (
                              <button key={sex} type="button" role="radio" aria-checked={newPet.sex === sex} onClick={() => setNewPet((p) => ({ ...p, sex }))} className={choice(newPet.sex === sex)}>
                                {sex === "male" ? <Mars className="h-5 w-5 shrink-0" /> : <Venus className="h-5 w-5 shrink-0" />}
                                <span className="truncate">{tr(sex)}</span>
                                {newPet.sex === sex && <CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0 fill-[#156b55] text-white dark:fill-primary" />}
                              </button>
                            ))}
                          </div>
                        </>)}
                        {row(<span aria-hidden="true" className={disc}>{newPet.species === "Cat" ? <Cat className="h-6 w-6" /> : <Dog className="h-6 w-6" />}</span>, <>
                          <p className={lbl}><SolidPaw className={li} />{tr("breed")}{req}</p>
                          <BreedField
                            ariaLabel={tr("breed")}
                            value={newPet.breed}
                            onChange={(v) => setNewPet((p) => ({ ...p, breed: v }))}
                            placeholder={tr("breedTypeOrPick")}
                            options={breedsBySpecies[newPet.species] ?? []}
                            className="h-12 rounded-full !border-[#d9e6e1] bg-white px-5 text-[15px] dark:!border-border dark:bg-surface"
                          />
                        </>)}
                        {/* Upload Pet Photo — a tinted row with the photo on its right, as drawn */}
                        <div className="flex items-center gap-3.5 rounded-[20px] bg-[#eef8f3] py-3 pl-4 pr-3 dark:bg-surface-secondary">
                          <Camera aria-hidden="true" className="h-9 w-9 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[min(3.8vw,16px)] font-semibold text-[#13304a] dark:text-accent">{tr("kkUploadPhoto")}</p>
                            <p className="mt-0.5 text-[12.5px]/[1.35] text-[#3a5468] dark:text-accent-subtle">{tr("kkUploadPhotoSub")}</p>
                            {newPet.photoDataUrl ? <button type="button" onClick={() => setNewPet((p) => ({ ...p, photoDataUrl: "" }))} className="-my-1 py-1 text-[12.5px] font-semibold text-danger">{tr("removeImage")}</button> : null}
                          </div>
                          <Dropzone
                            circle
                            className="h-[76px] w-[76px] shrink-0"
                            value={newPet.photoDataUrl || undefined}
                            cropShape="round"
                            onChange={(url) => setNewPet((p) => ({ ...p, photoDataUrl: url }))}
                            label={tr("apPhoto")}
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Age is required (owners of rescued pets often don't know the birthday); a date of birth is optional
                            and, when picked, fills the age and keeps it counting up. Typing an age clears the date. */}
                        <div className="grid gap-4">
                          <div className="min-w-0 space-y-1.5">
                            <label htmlFor="pet-age" className={cn(lbl, "flex items-center gap-1.5")}><span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><CalendarDays className="h-[15px] w-[15px]" /></span>{tr("ageYearsLabel")}{req}</label>
                            <Input id="pet-age" className={inputCls} inputMode="decimal" value={newPet.age} onChange={(e) => setNewPet((p) => ({ ...p, age: e.target.value, dateOfBirth: "" }))} placeholder={tr("dkEg3")} />
                          </div>
                          <div className="min-w-0 space-y-1.5">
                            <p id="pet-dob-label" className={cn(lbl, "flex items-center gap-1.5")}><span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><CalendarDays className="h-[15px] w-[15px]" /></span>{tr("pfDob")} <span className="font-normal text-[#3a5468] dark:text-accent-subtle">{tr("apOptional")}</span></p>
                            <DateField triggerClassName="h-12 rounded-full !border-[#d9e6e1] bg-white px-5 text-[15px] shadow-none dark:!border-border dark:bg-surface" aria-label={tr("pfDob")} value={newPet.dateOfBirth} max={new Date().toISOString().slice(0, 10)} onChange={(v) => setNewPet((p) => ({ ...p, dateOfBirth: v, age: v ? String(ageFromBirth(v)) : p.age }))} />
                          </div>
                          <div className="min-w-0 space-y-1.5">
                            <label htmlFor="pet-weight" className={cn(lbl, "flex items-center gap-1.5 whitespace-nowrap")}><span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Scale className="h-[15px] w-[15px]" /></span>{tr("weightKgLabel")}{req}</label>
                            <Input id="pet-weight" className={inputCls} inputMode="decimal" value={newPet.weightKg} onChange={(e) => setNewPet((p) => ({ ...p, weightKg: e.target.value }))} placeholder="12" />
                          </div>
                        </div>
                        <div className="border-t border-[#e3e9ec] pt-4 dark:border-border">
                          <p className="flex items-center gap-2.5 text-[15.5px] font-bold text-[#13304a] dark:text-accent"><span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Syringe className="h-4 w-4" /></span>{tr("vaccinationDetails")} <span className="text-[13px] font-normal text-[#3a5468] dark:text-accent-subtle">{tr("apOptional")}</span></p>
                          <div className="mt-3 grid gap-3 [&_button[aria-haspopup]]:rounded-full [&_button[role=combobox]]:rounded-full [&_input]:rounded-full">
                            <div className="space-y-1.5"><Label>{tr("vaccineName")}</Label><Input value={newPet.vaccinationName} onChange={(e) => setNewPet((p) => ({ ...p, vaccinationName: e.target.value }))} placeholder={tr("egRabies")} /></div>
                            <div className="grid gap-3">
                              <div className="min-w-0 space-y-1.5"><Label>{tr("lastVaccinationDate")}</Label><DateField aria-label={tr("lastVaccinationDate")} value={newPet.vaccinationDate} max={new Date().toISOString().slice(0, 10)} onChange={(v) => setNewPet((p) => withPetAutoDue(p, { vaccinationDate: v }))} /></div>
                              <div className="min-w-0 space-y-1.5">
                                <Label>{tr("frequency")}</Label>
                                <FrequencyField tr={tr} value={newPet.vaccinationFrequency} onChange={(v) => setNewPet((p) => withPetAutoDue(p, { vaccinationFrequency: v }))} />
                              </div>
                            </div>
                            <div className="space-y-1.5"><Label>{tr("nextDueDateOptional")}</Label><DateField aria-label={tr("nextDueDateOptional")} value={newPet.nextVaccinationDate} min={newPet.vaccinationDate || undefined} onChange={(v) => setNewPet((p) => ({ ...p, nextVaccinationDate: v }))} />
                              {newPet.nextVaccinationDate && newPet.nextVaccinationDate === petSuggestedDue(newPet) && (
                                <p className="text-xs text-accent-subtle">{tr("autoDueHintF").replace("{f}", frequencyLabel(newPet.vaccinationFrequency, tr))}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </section>

                  <div className="flex items-center gap-2.5">
                    {step === 2 && (
                      <button type="button" onClick={() => { setPetFormStep(1); scrollPageTop(); }} aria-label={tr("back")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#cfe3dc] bg-white text-[#156b55] active:scale-[0.97] dark:border-border dark:bg-surface dark:text-primary">
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingPet}
                      onClick={async () => {
                        if (step === 1) { goStep2(); return; }
                        const success = editingPetId ? await handleUpdatePet(editingPetId) : await handleAddPet();
                        if (success) navigate("/pets?tab=pets");
                      }}
                      className="flex h-[52px] min-w-0 flex-1 items-center justify-center gap-3 rounded-full bg-[#156b55] px-4 text-[17px] font-semibold text-white shadow-[0_8px_18px_rgba(15,107,80,0.25)] transition-transform active:scale-[0.98] disabled:opacity-70 dark:bg-primary"
                    >
                      {step === 1 ? tr("apContinue") : savingPet ? tr("savingEllipsis") : editingPetId ? tr("saveChanges") : tr("apAddPet")}
                      {!savingPet && <ArrowRight className="h-5 w-5" />}
                    </button>
                  </div>
                  {editingPetId && step === 2 ? (
                    <Button
                      variant="dangerGhost"
                      className="mx-auto flex"
                      disabled={deletingPetId === editingPetId}
                      onClick={() => { const pet = pets.find((p) => p.id === editingPetId); if (pet) setConfirmingPetDelete(pet); }}
                    >
                      <Trash2 />{tr("delete")}
                    </Button>
                  ) : null}
                </div>
              );
            })()}

            {isCreatePetRoute && !isPhone && (() => {
              // "Pastel Pet Health Dashboard.png" form, without the design's pet list beside it (owner: My Pets already has it).
              const latestRisk = new Map<string, PredictionDisplay["risk"]>();
              predictions.forEach((p) => { if (!latestRisk.has(p.petId)) latestRisk.set(p.petId, p.risk); });
              const NAVY = "text-[#13304a] dark:text-accent";
              const SUBT = "text-[#3a5468] dark:text-accent-muted";
              const req = <span aria-hidden="true" className="text-danger-fg"> *</span>;
              const field = "h-12 rounded-full border-[#dfe9e5] bg-surface px-5 text-[15px] dark:border-border";
              const choice = (on: boolean) => cn("flex h-12 items-center justify-center gap-2 rounded-full border text-[15px] font-medium transition-colors", on ? "border-[#156b55] bg-[#e3f5ec] text-[#156b55] dark:border-primary dark:bg-primary/15 dark:text-primary" : "border-[#dfe9e5] bg-surface text-[#13304a] hover:bg-[#f3faf7] dark:border-border dark:text-accent-muted dark:hover:bg-surface-secondary");
              const save = async () => {
                const success = editingPetId ? await handleUpdatePet(editingPetId) : await handleAddPet();
                if (success) navigate("/pets?tab=pets");
              };
              return (
                <div className="animate-in">
                  {/* Header: back, title and the design's dog and cat on the right */}
                  <button type="button" onClick={() => navigate("/pets?tab=pets")} className={cn("inline-flex min-h-10 items-center gap-2 py-2 pr-3 text-[15px] font-medium hover:text-[#156b55] lg:-mt-[58px]", NAVY)}><ArrowLeft className="h-4 w-4" />{tr("back")}</button>
                  <LeafBanner as="h1" icon={<SolidPaw className="h-9 w-9" />} title={tr("navPets")} subtitle={tr("dkPetsSub")} />

                  <div className="mx-auto mt-5 max-w-[1040px]">
                    {/* Add / edit form */}
                    <section className="rounded-[24px] bg-surface p-6 shadow-[0_6px_22px_rgba(14,59,67,0.06)] 2xl:p-7">
                      <div className="flex items-center gap-4 border-b border-[#e8efec] pb-5 dark:border-border">
                        <span aria-hidden="true" className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] dark:bg-primary/15 dark:text-primary"><PawPrint className="h-7 w-7 fill-current" /></span>
                        <div className="min-w-0">
                          <h2 className={cn("text-[22px] font-bold", NAVY)}>{editingPetId ? tr("editPetTitle") : tr("dkAddAPet")}</h2>
                          <p className={cn("mt-0.5 text-[14.5px]", SUBT)}>{tr("petFormSubtitle")}</p>
                        </div>
                      </div>

                      <div className="mt-5 flex gap-7 max-2xl:flex-col">
                        <div className="flex shrink-0 flex-col items-center gap-2 2xl:pt-3">
                          <Dropzone circle className="h-[150px] w-[150px]" value={newPet.photoDataUrl || undefined} cropShape="round" onChange={(url) => setNewPet((p) => ({ ...p, photoDataUrl: url }))} label={tr("dkUploadPhoto")} />
                          <p className={cn("text-center text-[14px] font-semibold", NAVY)}>{tr("dkUploadPhoto")}<span className="block text-[13px] font-normal text-accent-subtle">{tr("dkPhotoTypes")}</span></p>
                          {newPet.photoDataUrl ? <button type="button" onClick={() => setNewPet((p) => ({ ...p, photoDataUrl: "" }))} className="text-[13px] font-medium text-danger-fg hover:underline">{tr("removePhoto")}</button> : null}
                        </div>
                        <div className="grid min-w-0 flex-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                          <div className="space-y-1.5 sm:col-span-2"><Label className={cn("text-[15px]", NAVY)}>{tr("dkPetName")}{req}</Label><Input className={field} value={newPet.name} onInput={nameCaseOnInput} onChange={(e) => setNewPet((p) => ({ ...p, name: e.target.value }))} placeholder={tr("dkEgBuddy")} /></div>
                          <div className="space-y-1.5">
                            <Label className={cn("text-[15px]", NAVY)}>{tr("species")}{req}</Label>
                            {/* Values stay the canonical "Dog"/"Cat": the save code and the breed list key on them. */}
                            <div className="grid grid-cols-2 gap-2.5">
                              {(["Dog", "Cat"] as const).map((species) => (
                                <button key={species} type="button" aria-pressed={newPet.species === species} onClick={() => setNewPet((p) => ({ ...p, species, breed: p.species === species ? p.breed : "" }))} className={choice(newPet.species === species)}>
                                  {species === "Dog" ? <PawPrint className="h-[18px] w-[18px] fill-current" /> : <Cat className="h-[18px] w-[18px]" />}{tr(species === "Dog" ? "dog" : "cat")}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <Label className={cn("text-[15px]", NAVY)}>{tr("petSex")}{req}</Label>
                            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={tr("petSex")}>
                              {(["male", "female"] as const).map((sex) => (
                                <button key={sex} type="button" role="radio" aria-checked={newPet.sex === sex} onClick={() => setNewPet((p) => ({ ...p, sex }))} className={choice(newPet.sex === sex)}>
                                  {sex === "male" ? <Mars className="h-[18px] w-[18px]" /> : <Venus className="h-[18px] w-[18px]" />}{tr(sex)}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <Label className={cn("text-[15px]", NAVY)}>{tr("breed")}{req}</Label>
                            <BreedField ariaLabel={tr("breed")} value={newPet.breed} onChange={(v) => setNewPet((p) => ({ ...p, breed: v }))} placeholder={tr("breedTypeOrPick")} options={breedsBySpecies[newPet.species] ?? []} className="h-12 rounded-full px-5 text-[15px]" />
                          </div>
                          <div className="space-y-1.5"><Label className={cn("text-[15px]", NAVY)}>{tr("dkAgeYears")}{req}</Label><Input className={field} inputMode="decimal" value={newPet.age} onChange={(e) => setNewPet((p) => ({ ...p, age: e.target.value, dateOfBirth: "" }))} placeholder={tr("dkEg3")} /></div>
                          <div className="space-y-1.5"><Label className={cn("text-[15px]", NAVY)}>{tr("weightKgLabel")}{req}</Label><Input className={field} inputMode="decimal" value={newPet.weightKg} onChange={(e) => setNewPet((p) => ({ ...p, weightKg: e.target.value }))} placeholder={tr("dkEg12")} /></div>
                        </div>
                      </div>

                      <div className="mt-6 border-t border-[#e8efec] pt-5 dark:border-border">
                        <h3 className={cn("flex items-center gap-2.5 text-[17px] font-bold", NAVY)}><Heart className="h-5 w-5 fill-[#156b55] text-[#156b55] dark:fill-primary dark:text-primary" />{tr("dkVaxDetails")} <span className="font-normal text-accent-subtle">{tr("dkOptional")}</span></h3>
                        <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 [&_button[aria-haspopup]]:!h-12 [&_button[aria-haspopup]]:!rounded-full [&_input]:!h-12 [&_input]:!rounded-full">
                          <div className="space-y-1.5"><Label className={cn("text-[14.5px]", NAVY)}>{tr("dkVaxName")}</Label><Input className={field} value={newPet.vaccinationName} onChange={(e) => setNewPet((p) => ({ ...p, vaccinationName: e.target.value }))} placeholder={tr("egRabies")} /></div>
                          <div className="space-y-1.5"><Label className={cn("text-[14.5px]", NAVY)}>{tr("dkLastVaxDate")}</Label><DateField aria-label={tr("lastVaccinationDate")} value={newPet.vaccinationDate} max={new Date().toISOString().slice(0, 10)} onChange={(v) => setNewPet((p) => withPetAutoDue(p, { vaccinationDate: v }))} /></div>
                          {/* How often and when it's next due (filled in from the vaccine schedule) — always shown */}
                          <div className="space-y-1.5">
                            <Label className={cn("text-[14.5px]", NAVY)}>{tr("frequency")}</Label>
                            <FrequencyField tr={tr} value={newPet.vaccinationFrequency} onChange={(v) => setNewPet((p) => withPetAutoDue(p, { vaccinationFrequency: v }))} />
                          </div>
                          <div className="space-y-1.5"><Label className={cn("text-[14.5px]", NAVY)}>{tr("dkNextVaxDate")}</Label><DateField aria-label={tr("dkNextVaxDate")} value={newPet.nextVaccinationDate} min={newPet.vaccinationDate || undefined} onChange={(v) => setNewPet((p) => ({ ...p, nextVaccinationDate: v }))} />
                            {newPet.nextVaccinationDate && newPet.nextVaccinationDate === petSuggestedDue(newPet) && (
                              <p className="text-xs text-accent-subtle">{tr("autoDueHintF").replace("{f}", frequencyLabel(newPet.vaccinationFrequency, tr))}</p>
                            )}</div>
                        </div>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                        {editingPetId ? (
                          <Button variant="dangerGhost" disabled={deletingPetId === editingPetId} onClick={() => { const pet = pets.find((p) => p.id === editingPetId); if (pet) setConfirmingPetDelete(pet); }}><Trash2 />{tr("delete")}</Button>
                        ) : <span />}
                        <div className="flex gap-2.5">
                          <button type="button" onClick={() => navigate("/pets?tab=pets")} className="inline-flex h-12 items-center rounded-full bg-[#eef6f3] px-6 text-[15px] font-semibold text-[#13304a] hover:bg-[#e3f0eb] dark:bg-surface-secondary dark:text-accent">{tr("cancel")}</button>
                          <button type="button" disabled={savingPet} onClick={() => void save()} className="inline-flex h-12 items-center gap-2 rounded-full bg-[#156b55] px-7 text-[16px] font-semibold text-white shadow-[0_6px_16px_rgba(17,96,74,0.22)] hover:bg-[#0f5545] disabled:opacity-60 dark:bg-primary dark:text-[#04211c]">
                            {savingPet ? tr("savingEllipsis") : editingPetId ? tr("saveChanges") : tr("dkSavePet")}<ArrowRight className="h-[18px] w-[18px]" />
                          </button>
                        </div>
                      </div>
                    </section>
                  </div>
                </div>
              );
            })()}

            {/* ═══ HOME ═══
                Kept to what an owner needs at a glance: an urgent result if any,
                the health check, their pets, the latest check and what's coming
                up. Stat tiles and a month calendar repeated those and are gone. */}
            {activeTab === "home" && !isFlowRoute && (() => {
              // What's next, soonest first: appointments, a due vaccine, boarding.
              // Only visits still ahead (an hour's grace while one is on), soonest
              // first. Old bookings that were never completed used to show here.
              const visitAt = (a: AppointmentRecord) => (a.datetime ? new Date(a.datetime).getTime() : NaN);
              const activeAppts = appointments
                .filter((a) => (a.status === "pending" || a.status === "confirmed") && visitAt(a) >= Date.now() - 3_600_000)
                .sort((a, b) => visitAt(a) - visitAt(b));
              const nextStay = stays.filter((st) => st.phase === "current" || (st.phase !== "completed" && daysUntil(st.checkIn) >= 0)).sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];
              const stayDays = nextStay ? daysUntil(nextStay.checkIn) : 0;
              const openAppointments = () => { setClinicsView("appointments"); handleSelectTab("clinics"); };
              const upcoming: OverviewUpcoming[] = [
                ...activeAppts.map((a) => ({
                  key: `appt-${a.id}`, icon: PawPrint, title: isPhone ? tr("kkVetAppt") : a.clinicName,
                  subtitle: [a.petName, a.surgeonName].filter(Boolean).join(" · "),
                  avatar: <VetAvatar name={a.surgeonName} photoUrl={vetPhotoFor(a.clinicId, a.surgeonId)} />,
                  when: a.slot, actionLabel: tr("viewAppointment"), onAction: openAppointments,
                  // Phone row ("SathSuwā Pet Health Dashboard.png"): Vet Appointment · time · pet | clinic | status
                  date: a.datetime || undefined,
                  time: [a.datetime ? new Date(a.datetime).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : a.slot, a.petName].filter(Boolean).join(" · "),
                  place: a.clinicName, status: a.status === "confirmed" ? "confirmed" as const : "pending" as const,
                })),
                // Coming up = only what is still ahead: an overdue vaccine or a stay waiting for a review is not.
                ...(dueVaccination && dueVaccination.days >= 0 ? [{
                  key: "vacc", icon: Syringe, title: dueVaccination.vaccineName, subtitle: dueVaccination.petName,
                  when: dueVaccination.days === 0 ? tr("today") : `${tr("statNextVaccine")} · ${dueVaccination.days}d`,
                  actionLabel: tr("viewPet"), onAction: () => handleSelectTab("pets"),
                  date: new Date(Date.now() + dueVaccination.days * 86_400_000).toISOString(), time: dueVaccination.petName,
                }] : []),
                ...(nextStay ? [{
                  key: "stay", icon: Luggage, title: nextStay.placeName, subtitle: nextStay.petName,
                  when: nextStay.phase === "current" ? tr("bdStayingNow") : stayDays <= 0 ? tr("today") : stayDays === 1 ? tr("bdTomorrow") : tr("bdInDays").replace("{n}", String(stayDays)),
                  actionLabel: tr("bdTripChecklist"), onAction: () => navigate("/pets?tab=stays&view=mine"),
                  // Row: place name, then "5 Dec – 8 Dec · pet" by the clock and the place's address by the pin
                  // (both lines used to show the pet's name).
                  date: nextStay.checkIn,
                  time: [`${new Date(nextStay.checkIn).toLocaleDateString(locale, { day: "numeric", month: "short" })} – ${new Date(nextStay.checkOut).toLocaleDateString(locale, { day: "numeric", month: "short" })}`, nextStay.petName].join(" · "),
                  place: nextStay.place?.address || undefined,
                }] : []),
              ];
              return (
                <OwnerOverview
                  tr={tr}
                  onAddPet={() => navigate("/pets/create")}
                  locale={locale}
                  firstName={firstName}
                  pets={pets.map((pet) => ({ id: pet.id, name: pet.name, species: pet.species, breed: pet.breed, age: pet.age, photoUrl: pet.photoDataUrl }))}
                  petsLoading={petsLoading}
                  checks={predictions.map((p) => ({ id: p.id, petId: p.petId, pet: p.pet, title: p.title, risk: p.risk, createdAt: p.createdAt }))}
                  checksLoading={checksLoading}
                  upcoming={upcoming}
                  upcomingLoading={appointmentsLoading}
                  upcomingAppointments={activeAppts.length}
                  showAllChecks={showAllChecks}
                  onToggleAllChecks={() => setShowAllChecks((v) => !v)}
                  onCheckPet={(petId) => navigate(`/pets/symptoms/${petId}`)}
                  onOpenPet={(petId) => navigate(`/pets/profile/${petId}`)}
                  onOpenAiChat={() => handleSelectTab("ai")}
                  onManagePets={() => handleSelectTab("pets")}
                  onOpenReport={(check) => navigate(`/pets/prediction/${check.petId || pets[0]?.id}?prediction=${encodeURIComponent(check.id)}`)}
                  onDeleteCheck={(check) => { const full = predictions.find((p) => p.id === check.id); if (full) setDeletingAssessment(full); }}
                  deletingId={deletingId}
                  onViewAllUpcoming={openAppointments}
                  onAddAppointment={() => { setClinicsView("find"); handleSelectTab("clinics"); }}
                  notices={
                    <>
                      {/* Notices from the clinic/platform: news, not an upcoming event. */}
                      <AnnouncementBanners />
                      {attnCheck ? (
                        <div className={cn("flex items-center gap-3 rounded-2xl border border-danger/25 bg-danger-light p-4 max-sm:gap-[14px] max-sm:rounded-[18px] max-sm:border-[#f6c9c9] max-sm:bg-[#fdeeee] max-sm:py-3 max-sm:pl-[15px] max-sm:pr-[9px] sm:p-5 max-[359px]:flex-wrap", language !== "en" && "max-sm:flex-wrap")}>
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger/15 text-danger-fg max-sm:h-9 max-sm:w-9 max-sm:bg-transparent max-sm:text-[#e02424] max-[359px]:!h-8 max-[359px]:!w-8 lg:h-14 lg:w-14 lg:rounded-2xl lg:bg-white/70 lg:text-[#e03131] lg:dark:bg-danger/15"><AlertTriangle className="h-5 w-5 max-sm:h-9 max-sm:w-9 max-[359px]:!h-8 max-[359px]:!w-8 max-sm:fill-[#e02424] max-sm:text-white lg:h-9 lg:w-9 lg:fill-[#e03131] lg:text-white" strokeWidth={2.2} /></span>
                          <div className={cn("min-w-0 flex-1", language !== "en" ? "max-sm:basis-[calc(100%-4.5rem)]" : "max-[359px]:basis-[calc(100%-3.25rem)]")}>
                            <p className="font-semibold text-danger-fg lg:text-[16px] lg:font-bold max-sm:text-[13.5px]/[1.25] max-sm:font-bold max-sm:text-[#c81e1e] max-sm:dark:text-danger-fg">{tr("attentionRequired")}</p>
                            <p className="mt-0.5 text-sm text-danger-fg/90 max-sm:hidden">
                              {tr(attnCheck.risk === "high" ? "highRiskAlert" : "moderateRiskAlert").replace("{pet}", attnCheck.pet).replace("{condition}", attnCheck.title).replace("{n}", String(attnCheck.confidence))}
                            </p>
                            {/* Phones: the design's short line (the full sentence with the confidence is on the report) */}
                            <p className="mt-0.5 line-clamp-3 text-[11px]/[1.33] font-medium text-[#13304a] dark:text-danger-fg/90 sm:hidden">
                              {tr("phAttnBody").replace("{pet}", attnCheck.pet).replace("{condition}", attnCheck.title)}
                            </p>
                          </div>
                          <Button className="shrink-0 max-sm:hidden lg:h-12 lg:rounded-full lg:bg-[#156b55] lg:px-6 lg:text-[15px] lg:shadow-[0_6px_16px_rgba(20,97,79,0.25)] lg:hover:bg-[#0f5545] lg:dark:bg-primary" onClick={() => { setClinicsView("find"); handleSelectTab("clinics"); }}>
                            <CalendarDays className="max-lg:hidden" />{tr("bookAppointment")}<ArrowRight />
                          </Button>
                          {/* Phones: a red "Book now" pill, as in the design */}
                          <button type="button" onClick={() => { setClinicsView("find"); handleSelectTab("clinics"); }} className={cn("inline-flex min-h-[37px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#d71f2b] px-[13px] py-1.5 text-[11.5px] font-semibold leading-tight text-white shadow-[0_4px_10px_rgba(215,31,43,0.3)] active:scale-[0.98] sm:hidden", language === "en" ? "whitespace-nowrap max-[359px]:ml-auto" : "ml-auto")}>
                            <span className="min-w-0">{tr("phBookNow")}</span><ArrowRight className={cn("h-3.5 w-3.5 shrink-0", language === "en" && "max-[359px]:hidden")} />
                          </button>
                        </div>
                      ) : null}
                    </>
                  }
                />
              );
            })()}

            {/* ═══ PETS ═══ */}
            {activeTab === "pets" && !isFlowRoute && (
              <div className="animate-in">
                <PetsGrid
                  tr={tr}
                  locale={locale}
                  pets={pets.map((pet) => ({ id: pet.id, name: pet.name, species: pet.species, breed: pet.breed, age: pet.age, sex: pet.sex, weightKg: pet.weightKg, photoUrl: pet.photoDataUrl, nextVaccinationDate: pet.nextVaccinationDate }))}
                  loading={petsLoading}
                  checksLoading={checksLoading}
                  checks={predictions.map((pr) => ({ id: pr.id, petId: pr.petId, pet: pr.pet, title: pr.title, risk: pr.risk, createdAt: pr.createdAt }))}
                  deletingPetId={deletingPetId}
                  onAdd={() => navigate("/pets/create")}
                  onEdit={(id) => navigate(`/pets/create?edit=${id}`)}
                  onDelete={(id) => { const target = pets.find((pt) => pt.id === id); if (target) setConfirmingPetDelete(target); }}
                  onOpen={(id) => navigate(`/pets/profile/${id}`)}
                  onCheck={(id) => navigate(`/pets/symptoms/${id}`)}
                  onOpenReport={(check) => navigate(`/pets/prediction/${check.petId}?prediction=${encodeURIComponent(check.id)}`)}
                  onOpenAiChat={() => handleSelectTab("ai")}
                  onBook={() => { setClinicsView("find"); handleSelectTab("clinics"); }}
                />
              </div>
            )}

            {/* ═══ AI CHAT ═══ */}
            {activeTab === "ai" && !isFlowRoute && (
              <div className="animate-in">
                <AiChat
                  tr={tr}
                  locale={locale}
                  ownerId={ownerId}
                  firstName={firstName}
                  onFindClinic={() => { setClinicsView("find"); handleSelectTab("clinics"); }}
                  // One pet: straight to its vaccinations; several: the Pets list to pick one.
                  onOpenVaccinations={pets.length === 1 ? () => navigate(`/pets/profile/${pets[0].id}?section=vaccinations`) : () => handleSelectTab("pets")}
                />
              </div>
            )}

            {/* ═══ CLINICS ═══ */}
            {activeTab === "clinics" && !isFlowRoute && (
              <div className="animate-in">
                {/* Phones: the Messages banner above the tabs (My Appointments draws its own hero). */}
                {isPhone && clinicsView === "messages" && !openInquiryId && (
                  // "SathSuwā Pet Health Messages.png": the design's dog and cat with the speech bubble, words set live.
                  <PhoneArtHero
                    art={messagesHeroArt}
                    icon={null}
                    height={47.54}
                    clear={50}
                    stroke={false}
                    title={tr("phMsgTitle")}
                    subtitle={tr("kkMsgSub")}
                    titleClass="text-[min(6vw,24px)]/[1.12]"
                  />
                )}
                {/* Desktop: the finder and My Appointments have their own banners. */}
                {isPhone && clinicsView === "messages" && !openInquiryId && (
                  <div className="mb-3">
                    <PhonePillTabs
                    solid
                      label={tr("navClinics")}
                      value={clinicsView}
                      onChange={setClinicsView}
                      tabs={[
                        { key: "find", label: tr("pdFindVet"), icon: Hospital },
                        { key: "appointments", label: tr("pdAppointments"), icon: CalendarDays },
                        { key: "messages", label: tr("pdMessages"), icon: MessageCircleMore },
                      ]}
                    />
                  </div>
                )}

                {clinicsView === "find" && (() => {
                  const distOf = (c: ClinicDirectoryRecord) =>
                    userLocation && typeof c.latitude === "number" && typeof c.longitude === "number"
                      ? distanceKm(userLocation.latitude, userLocation.longitude, c.latitude, c.longitude)
                      : null;
                  const servicesOf = (c: ClinicDirectoryRecord) => c.specialization.split(" • ").map((s) => s.trim()).filter(Boolean);
                  const allServices = Array.from(new Set(clinics.flatMap(servicesOf))).sort();
                  const q = clinicQuery.trim().toLowerCase();
                  const shown = nearbyClinics
                    .filter((c) => !q || `${c.name} ${c.address} ${c.specialization}`.toLowerCase().includes(q))
                    .filter((c) => !clinicService || servicesOf(c).includes(clinicService))
                    .filter((c) => !clinicRadius || !userLocation || (distOf(c) ?? Infinity) <= Number(clinicRadius))
                    .sort((a, b) => (clinicSort === "name" || !userLocation ? a.name.localeCompare(b.name) : (distOf(a) ?? Infinity) - (distOf(b) ?? Infinity)));
                  const mapClinics: MapClinic[] = [
                    ...shown
                      .filter((c) => typeof c.latitude === "number" && typeof c.longitude === "number")
                      .map((c) => ({ id: c.id, name: c.name, latitude: c.latitude as number, longitude: c.longitude as number, external: false })),
                    ...externalClinics.map((c) => ({ id: `ext-${c.id}`, name: c.name, latitude: c.latitude, longitude: c.longitude, distanceKm: c.distanceKm, external: true })),
                  ];
                  const bookingPanel = (clinic: ClinicDirectoryRecord) => (
                    <div className="grid gap-4 border-t border-border bg-surface-secondary/40 p-4 max-sm:hidden lg:grid-cols-[minmax(0,1fr)_280px]">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Label className="text-sm">{tr("bookFor")}</Label>
                          <SelectField
                            size="sm"
                            className="min-w-[170px]"
                            triggerClassName="rounded-full"
                            aria-label={tr("bookFor")}
                            value={bookingPetByClinic[clinic.id] || pets[0]?.id || ""}
                            onValueChange={(v) => setBookingPetByClinic((p) => ({ ...p, [clinic.id]: v }))}
                            disabled={!pets.length}
                            placeholder={tr("addPetFirst")}
                            options={pets.map((p) => ({ value: p.id, label: p.name, icon: PawPrint }))}
                          />
                        </div>
                        {clinic.surgeons.length === 0 ? (
                          <p className="rounded-xl bg-surface px-4 py-3 text-sm text-accent-subtle">{tr("noSlots")}</p>
                        ) : clinic.surgeons.map((surgeon) => (
                          <div key={surgeon.id} className="rounded-xl border border-border bg-surface p-4">
                            <div className="flex items-center gap-3">
                              <VetAvatar name={surgeon.name} photoUrl={surgeon.userId ? vetPhotos.get(surgeon.userId) || undefined : undefined} className="h-12 w-12" />
                              <div>
                                <p className="font-bold text-accent">{surgeon.name}</p>
                                <p className="text-sm text-accent-subtle">{surgeon.specialization}</p>
                              </div>
                            </div>
                            <p className="mb-2 mt-3 text-xs font-medium text-accent-faint">{tr("availableTimes")}</p>
                            <div className="flex flex-wrap gap-2">
                              <SlotPicker
                                className="w-full"
                                doctorName={surgeon.name}
                                slots={surgeon.availableSlots.map((slot) => ({ key: slot, datetime: surgeon.slotTimes?.[slot] ?? "", disabled: isSlotBooked(clinic.id, surgeon.id, slot) }))}
                                onPick={(slot) => requestBooking(clinic, surgeon, slot)}
                              />
                            </div>
                            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void handleSendInquiry(clinic, surgeon); }}>
                              <Input value={inquiryBySurgeon[`${clinic.id}_${surgeon.id}`] || ""} onChange={(e) => setInquiryBySurgeon((p) => ({ ...p, [`${clinic.id}_${surgeon.id}`]: e.target.value }))} placeholder={tr("sendInquiryPlaceholder")} className="h-10 flex-1 rounded-full" aria-label={tr("askQuestion")} />
                              <Button type="submit" variant="secondary" className="h-9 w-9 rounded-full p-0" aria-label={tr("send")}><Send /></Button>
                            </form>
                          </div>
                        ))}
                      </div>
                      <div className="rounded-xl border border-border bg-surface p-4">
                        <OpeningHoursTable hours={clinic.openingHours} />
                      </div>
                    </div>
                  );
                  const externalPanel = externalClinics.length > 0 && (
                    <Panel className="max-sm:order-7" title={tr("alsoNearby")} description={tr("alsoNearbyHint")} bodyClassName="p-0">
                      <ul className="divide-y divide-border">
                        {externalClinics.slice(0, 10).map((clinic) => (
                          <li key={clinic.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="truncate font-medium text-accent">{clinic.name}</p>
                                <Badge variant="outline">{tr("notOnPlatform")}</Badge>
                              </div>
                              <p className="truncate text-sm text-accent-subtle">{clinic.address || "-"}{clinic.distanceKm != null ? ` · ${clinic.distanceKm.toFixed(1)} km` : ""}</p>
                            </div>
                            <Button asChild size="sm" variant="secondary">
                              <a href={`https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`} target="_blank" rel="noreferrer">
                                <Navigation />{tr("directions")}
                              </a>
                            </Button>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  );
                  if (isPhone) {
                    return (
                      <ClinicFinderPhone
                        tr={tr}
                        tabs={
                          <PhonePillTabs
                    solid
                            label={tr("navClinics")}
                            value={clinicsView}
                            onChange={setClinicsView}
                            tabs={[
                              { key: "find", label: tr("pdFindVet"), icon: Hospital },
                              { key: "appointments", label: tr("pdAppointments"), icon: CalendarDays },
                              { key: "messages", label: tr("pdMessages"), icon: MessageCircleMore },
                            ]}
                          />
                        }
                        query={clinicQuery}
                        onQuery={setClinicQuery}
                        onSearchArea={(text) => {
                          if (text.length < 2 || clinics.some((c) => `${c.name} ${c.address} ${c.specialization}`.toLowerCase().includes(text.toLowerCase()))) return false;
                          setClinicQuery("");
                          void findAddress(text);
                          return true;
                        }}
                        service={clinicService}
                        onService={setClinicService}
                        services={allServices}
                        onLocate={locateMe}
                        locating={locating}
                        userLocation={userLocation}
                        notice={addressError || locationError}
                        radius={clinicRadius}
                        onRadius={setClinicRadius}
                        sort={clinicSort}
                        onSort={setClinicSort}
                        mapClinics={mapClinics}
                        clinics={shown.map((c) => ({ ...c, services: servicesOf(c), distanceKm: distOf(c), vets: c.surgeons.length, openTimes: c.surgeons.reduce((n, sg) => n + sg.availableSlots.length, 0) }))}
                        emptyText={clinics.length === 0 ? tr("noClinicsYet") : shown.length ? null : clinicRadius && userLocation ? tr("noClinicsInRange").replace("{km}", clinicRadius) : tr("noClinicsMatch")}
                        farNote={userLocation && shown.length > 0 && Math.min(...shown.map((c) => distOf(c) ?? Infinity)) > 25 ? tr("noNearbyRegistered").replace("{km}", "25") : null}
                        onOpenClinic={(id) => navigate(`/pets/clinic/${id}`)}
                        extra={externalPanel}
                      />
                    );
                  }
                  // Several pets: the Pets page to pick one.
                  const petSection = (section: string) => (pets.length === 1 ? navigate(`/pets/profile/${pets[0].id}?section=${section}`) : handleSelectTab("pets"));
                  return (
                    <ClinicFinderDesk
                      tr={tr}
                      locale={locale}
                      query={clinicQuery}
                      onQuery={setClinicQuery}
                      onSearchArea={(text) => {
                        if (text.length < 2 || clinics.some((c) => `${c.name} ${c.address} ${c.specialization}`.toLowerCase().includes(text.toLowerCase()))) return false;
                        setClinicQuery("");
                        void findAddress(text);
                        return true;
                      }}
                      service={clinicService}
                      onService={setClinicService}
                      services={allServices}
                      onLocate={locateMe}
                      locating={locating}
                      userLocation={userLocation}
                      locationLabel={locationLabel}
                      notice={addressError || locationError}
                      radius={clinicRadius}
                      onRadius={setClinicRadius}
                      sort={clinicSort}
                      onSort={setClinicSort}
                      mapClinics={mapClinics}
                      clinics={shown.map((c) => ({ ...c, services: servicesOf(c), distanceKm: distOf(c), vets: c.surgeons.length, openTimes: c.surgeons.reduce((n, sg) => n + sg.availableSlots.length, 0) }))}
                      emptyText={clinics.length === 0 ? tr("noClinicsYet") : shown.length ? null : clinicRadius && userLocation ? tr("noClinicsInRange").replace("{km}", clinicRadius) : tr("noClinicsMatch")}
                      farNote={userLocation && shown.length > 0 && Math.min(...shown.map((c) => distOf(c) ?? Infinity)) > 25 ? tr("noNearbyRegistered").replace("{km}", "25") : null}
                      expandedId={expandedClinic}
                      onExpand={setExpandedClinic}
                      renderBooking={(id) => { const c = clinics.find((x) => x.id === id); return c ? bookingPanel(c) : null; }}
                      vetAvatars={(id) => clinics.find((x) => x.id === id)?.surgeons.slice(0, 3).map((sg) => (
                        <VetAvatar key={sg.id} name={sg.name} photoUrl={sg.userId ? vetPhotos.get(sg.userId) || undefined : undefined} className="h-7 w-7 text-xs ring-2 ring-surface" />
                      ))}
                      onOpenClinic={(id) => navigate(`/pets/clinic/${id}`)}
                      extra={externalPanel}
                      appointmentCount={appointments.filter((a) => a.status !== "cancelled").length}
                      messageCount={surgeonInquiries.length}
                      onAppointments={() => setClinicsView("appointments")}
                      onMessages={() => setClinicsView("messages")}
                      onReminder={() => petSection("vaccinations")}
                      onRecords={() => petSection("records")}
                      onChat={() => handleSelectTab("ai")}
                    />
                  );
                })()}

                {clinicsView === "appointments" && (
                  <OwnerAppointments
                    appointments={appointments}
                    pets={pets}
                    clinics={clinics}
                    vetPhotoFor={vetPhotoFor}
                    canReschedule={(a) => (clinics.find((c) => c.id === a.clinicId)?.surgeons.find((sg) => sg.id === a.surgeonId)?.availableSlots.length ?? 0) > 0}
                    threadFor={(a) => surgeonInquiries.find((inq) => inq.petId === a.petId && inq.surgeonId === a.surgeonId)?.id ?? null}
                    onReschedule={(a) => {
                      const appt = appointments.find((x) => x.id === a.id);
                      if (!appt) return;
                      setRescheduleSlotByAppointment((p) => ({ ...p, [appt.id]: "" }));
                      setReschedulingAppt(appt);
                    }}
                    onCancel={(a) => { const appt = appointments.find((x) => x.id === a.id); if (appt) setCancellingOwnAppt(appt); }}
                    onRemove={async (a) => {
                      if (!(await confirmAction({ title: tr("h1DelVisitTitle"), description: tr("h1DelVisitDesc"), confirmLabel: tr("delete"), tone: "danger" }))) return;
                      try {
                        await removeAppointment(a.id);
                        setAppointments((prev) => prev.filter((x) => x.id !== a.id));
                        toast({ title: tr("h1VisitDeleted"), variant: "success" });
                      } catch (error) {
                        toast({ title: tr("actionFailed"), description: error instanceof Error ? error.message : undefined, variant: "error" });
                      }
                    }}
                    onOpenThread={(id) => { setOpenInquiryId(id); setClinicsView("messages"); scrollPageTop(); }}
                    onFindVet={() => setClinicsView("find")}
                    onReviewed={(id) => setAppointments((prev) => prev.map((x) => (x.id === id ? { ...x, canReview: false, reviewId: "posted" } : x)))}
                  />
                )}

                {clinicsView === "messages" && (
                  <OwnerMessages
                    threads={surgeonInquiries}
                    openId={openInquiryId}
                    onOpen={(id) => { setOpenInquiryId(id); scrollPageTop(); }}
                    onBack={() => setOpenInquiryId(null)}
                    onBackToClinics={() => { setOpenInquiryId(null); setClinicsView("find"); }}
                    pets={pets}
                    clinics={clinics}
                    vetPhotoFor={vetPhotoFor}
                    ownerName={resolvedDisplayName}
                    ownerPhoto={profile.photoDataUrl || undefined}
                    draft={(id) => followUpByInquiry[id] || ""}
                    onDraft={(id, v) => setFollowUpByInquiry((p) => ({ ...p, [id]: v }))}
                    onSend={(id) => void handleSendFollowUp(id)}
                    sending={sendingFollowUpId}
                    onDelete={(th) => { const inq = surgeonInquiries.find((x) => x.id === th.id); if (inq) setClearingInquiry(inq); }}
                    deletingId={clearingInquiryId}
                  />
                )}
              </div>
            )}

            {/* ═══ ACCOUNT ═══ */}
            {activeTab === "stays" && !isFlowRoute && (
              <PetStaysSection
                pets={petOptions}
                ownerName={resolvedDisplayName}
                onOpenPlace={(placeId) => navigate(`/pets/stays/place/${placeId}`)}
                onAddPet={() => navigate("/pets/create")}
                onHome={() => handleSelectTab("home")}
              />
            )}

            {activeTab === "shop" && !isFlowRoute && (
              <ShopSection />
            )}

            {activeTab === "help" && !isFlowRoute && <HelpSection />}

            {activeTab === "profile" && !isFlowRoute && (() => {
              const detailsCard = (
                  <ProfileDetailsCard
                    loading={profileLoading}
                    saving={profileSaving}
                    onSave={() => void handleSaveProfile().then((ok) => { if (ok) setAccountEditing(false); })}
                    onCancel={() => { if (savedProfile) setProfile(savedProfile); setProfileErrors({}); setAccountEditing(false); }}
                    photo={{
                      name: resolvedDisplayName,
                      value: profile.photoDataUrl,
                      onChange: (url) => setProfile((p) => ({ ...p, photoDataUrl: url })),
                      onClear: () => setProfile((p) => ({ ...p, photoDataUrl: undefined })),
                    }}
                  >
                    <ProfileField id="pf-name" label={tr("pfFullName")} required error={profileErrors.name}>
                      <input id="pf-name" className={PROFILE_FIELD} onInput={nameCaseOnInput} value={profile.displayName} aria-invalid={profileErrors.name ? true : undefined} onChange={(e) => setProfile((p) => ({ ...p, displayName: e.target.value }))} />
                    </ProfileField>
                    <div className="space-y-1.5">
                      <Label htmlFor="pf-dob" className="text-[14px] font-medium text-[#13304a] dark:text-accent">{tr("pfDob")}</Label>
                      <DateField id="pf-dob" aria-label={tr("pfDob")} value={profile.dateOfBirth} max={new Date().toISOString().slice(0, 10)} onChange={(v) => setProfile((p) => ({ ...p, dateOfBirth: v }))} />
                    </div>
                    <ProfileField id="pf-email" label={tr("pfEmail")} required icon={Mail}>
                      <input id="pf-email" className={PROFILE_FIELD} value={profile.email} disabled readOnly />
                    </ProfileField>
                    <ProfileField id="pf-phone" label={tr("pfPhone")} required error={profileErrors.phone}>
                      <PhoneField id="pf-phone" value={profile.phone} aria-invalid={profileErrors.phone ? true : undefined} onChange={(v) => setProfile((p) => ({ ...p, phone: v }))} />
                    </ProfileField>
                    <ProfileField id="pf-address" label={tr("pfAddress")} icon={MapPin} className="sm:col-span-2">
                      <input id="pf-address" className={PROFILE_FIELD} value={profile.address} onChange={(e) => setProfile((p) => ({ ...p, address: e.target.value }))} />
                    </ProfileField>
                    <BioField value={profile.bio ?? ""} onChange={(v) => setProfile((p) => ({ ...p, bio: v }))} />
                  </ProfileDetailsCard>
              );
              if (!isPhone) {
                // "SathSuwā Pet Care Account Dashboard.png" (desktop): banner, profile card with a section menu, sections.
                const latestRisk = new Map<string, PredictionDisplay["risk"]>();
                predictions.forEach((p) => { if (!latestRisk.has(p.petId)) latestRisk.set(p.petId, p.risk); });
                const shown = savedProfile ?? profile;
                return (
                  <OwnerAccountDesk
                    tr={tr}
                    locale={locale}
                    name={resolvedDisplayName}
                    photoUrl={profile.photoDataUrl}
                    roleLabel={tr("dacPetOwner")}
                    email={shown.email}
                    phone={shown.phone}
                    dateOfBirth={shown.dateOfBirth}
                    address={shown.address}
                    lastLoginAt={lastLoginAt}
                    stats={[
                      [pets.length, tr("navPets"), () => handleSelectTab("pets")],
                      [appointments.filter((ap) => ap.status !== "cancelled").length, tr("dacBookings"), () => { setClinicsView("appointments"); handleSelectTab("clinics"); }],
                      [surgeonInquiries.length, tr("navMessages"), () => { setClinicsView("messages"); handleSelectTab("clinics"); }],
                    ]}
                    editing={accountEditing}
                    editForm={detailsCard}
                    onEdit={() => setAccountEditing(true)}
                    onCloseEdit={() => { if (savedProfile) setProfile(savedProfile); setProfileErrors({}); setAccountEditing(false); }}
                    onEditPhoto={() => { setAccountEditing(true); window.setTimeout(() => openProfileEdit(true), 60); }}
                    onLogout={handleLogout}
                    onOpenHelp={() => handleSelectTab("help")}
                  />
                );
              }
              return (
              <div className="animate-in space-y-5">
                <div className="grid gap-5">
                  <ProfileSummaryCard
                    underHeader
                    onSignOut={() => setConfirmingSignOut(true)}
                    onHelp={() => handleSelectTab("help")}
                    name={resolvedDisplayName}
                    photoUrl={profile.photoDataUrl}
                    roleLabel={tr("petOwner")}
                    roleIcon={PawPrint}
                    stats={[[pets.length, tr("navPets")], [predictions.length, tr("checksShort")], [appointments.filter((ap) => ap.status !== "cancelled").length, tr("appointments")]]}
                    statActions={[() => handleSelectTab("pets"), () => handleSelectTab("pets"), () => { setClinicsView("appointments"); handleSelectTab("clinics"); }]}
                    tagline={tr("phPfTaglineOwner")}
                    footer={{ title: tr("phPfFootOwnerT"), text: tr("phPfFootOwnerS") }}
                    email={profile.email}
                    phone={(savedProfile ?? profile).phone}
                    lastLoginAt={lastLoginAt}
                  />
                  {detailsCard}
                </div>
              </div>
              );
            })()}
      </AppShell>

      {/* Deleting a pet can't be undone, so it always asks first — the card
          used to delete on a single click, and the form used window.confirm. */}
      <Dialog open={Boolean(confirmingPetDelete)} onOpenChange={(open) => { if (!open) setConfirmingPetDelete(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("deletePetTitle").replace("{name}", confirmingPetDelete?.name ?? "")}</DialogTitle>
            <DialogDescription>{tr("deletePetBody")}</DialogDescription>
          </DialogHeader>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmingPetDelete(null)}>{tr("cancel")}</Button>
            <Button
              variant="danger"
              disabled={!confirmingPetDelete || deletingPetId === confirmingPetDelete.id}
              onClick={async () => {
                if (!confirmingPetDelete) return;
                const success = await handleDeletePet(confirmingPetDelete.id);
                setConfirmingPetDelete(null);
                if (success && isCreatePetRoute) navigate("/pets?tab=pets");
              }}
            >
              <Trash2 />{tr("delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reschedulingAppt)} onOpenChange={(o) => { if (!o) setReschedulingAppt(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{tr("rescheduleTitle")}</DialogTitle>
            <DialogDescription>{reschedulingAppt ? tr("rescheduleDesc").replace("{clinic}", reschedulingAppt.clinicName).replace("{when}", reschedulingAppt.slot) : ""}</DialogDescription>
          </DialogHeader>
          {reschedulingAppt && (() => {
            const surgeon = clinics.find((c) => c.id === reschedulingAppt.clinicId)?.surgeons.find((sg) => sg.id === reschedulingAppt.surgeonId);
            const picked = rescheduleSlotByAppointment[reschedulingAppt.id] || "";
            return (
              <>
                <SlotPicker
                  className="mt-4"
                  doctorName={surgeon?.name}
                  slots={(surgeon?.availableSlots ?? []).filter((sl) => sl !== reschedulingAppt.slot).map((sl) => ({ key: sl, datetime: surgeon?.slotTimes?.[sl] ?? "", disabled: isSlotBooked(reschedulingAppt.clinicId, reschedulingAppt.surgeonId, sl) }))}
                  selected={picked}
                  onPick={(sl) => setRescheduleSlotByAppointment((p) => ({ ...p, [reschedulingAppt.id]: sl }))}
                />
                <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
                  <Button variant="outline" className="h-11 flex-1 rounded-full border-border-strong" onClick={() => setReschedulingAppt(null)}>{tr("cancel")}</Button>
                  <Button className="h-11 flex-1 rounded-full" disabled={!picked} onClick={() => { handleRescheduleAppointment(reschedulingAppt); setReschedulingAppt(null); }}><Check />{tr("moveToThisTime")}</Button>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <CancelAppointmentDialog
        open={Boolean(cancellingOwnAppt)}
        busy={cancelBusy}
        title={tr("ownerCancelTitle").replace("{pet}", (cancellingOwnAppt && pets.find((pt) => pt.id === cancellingOwnAppt.petId)?.name) || cancellingOwnAppt?.petName || "")}
        description={tr("ownerCancelDesc").replace("{clinic}", cancellingOwnAppt?.clinicName ?? "").replace("{when}", cancellingOwnAppt?.slot ?? "")}
        confirmLabel={tr("cancel")}
        onConfirm={() => cancellingOwnAppt && handleCancelAppointment(cancellingOwnAppt.id)}
        onClose={() => setCancellingOwnAppt(null)}
      />

      {/* Booking confirmation: nothing is booked until the owner confirms. */}
      <BookingConfirmDialog
        open={Boolean(pendingBooking)}
        onCancel={() => setPendingBooking(null)}
        onConfirm={confirmPendingBooking}
        details={pendingBooking ? { pet: pendingBooking.petName, clinic: pendingBooking.clinic.name, vet: pendingBooking.surgeon.name, vetPhoto: pendingBooking.surgeon.userId ? vetPhotos.get(pendingBooking.surgeon.userId) || undefined : undefined, when: pendingBooking.slot } : null}
      />

      {/* Deleting is the owner's call, but it should never happen on a stray
          tap - and the copy says plainly what it does and does not affect. */}
      <Dialog open={Boolean(deletingAssessment)} onOpenChange={(open) => { if (!open) setDeletingAssessment(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("deleteAssessment")}</DialogTitle>
            <DialogDescription>{tr("deleteAssessmentBody")}</DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeletingAssessment(null)}>{tr("cancel")}</Button>
            <Button
              variant="danger"
              onClick={handleDeleteAssessment}
              disabled={deletingId === deletingAssessment?.id}
            >
              {tr("delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Clearing a thread removes it for the vet too, so it asks first. */}
      <Dialog open={Boolean(clearingInquiry)} onOpenChange={(open) => { if (!open) setClearingInquiry(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("clearInquiryTitle")}</DialogTitle>
            <DialogDescription>{tr("clearInquiryBody")}</DialogDescription>
          </DialogHeader>
          {clearingInquiry ? (
            <p className="mt-2 text-[13px] text-accent-subtle">
              {clearingInquiry.surgeonName}{clearingInquiry.petName ? ` · ${clearingInquiry.petName}` : ""}
            </p>
          ) : null}
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setClearingInquiry(null)}>{tr("cancel")}</Button>
            <Button
              variant="danger"
              onClick={() => { if (clearingInquiry) void clearInquiryThread(clearingInquiry); }}
              disabled={clearingInquiryId === clearingInquiry?.id}
            >
              {tr("clearAction")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sign out is a single tap in the sidebar and on mobile, so confirm
          before dropping the owner back on the login screen. */}
      <Dialog open={confirmingSignOut} onOpenChange={setConfirmingSignOut}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("signOutConfirmTitle")}</DialogTitle>
            <DialogDescription>{tr("signOutConfirmBody")}</DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmingSignOut(false)}>{tr("cancel")}</Button>
            <Button onClick={performLogout}>{tr("signOut")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
