import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getAccessToken, getProfileNameForRole, logout, saveProfileName } from "../lib/session";
import { t, useLanguageStore } from "../lib/language";
import { toast } from "../lib/use-toast";
import { useTabRoute } from "../lib/use-tab-route";
import { ClinicDetailsPage, PetProfilePage, PredictionResultPage, SymptomReportPage } from "./PetOwnerFlowPages";
import {
  AlertTriangle,
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Cat,
  Check,
  ChevronDown,
  Clock,
  Dog,
  Heart,
  Home,
  Hospital,
  HouseHeart,
  Info,
  LocateFixed,
  Luggage,
  Mail,
  MapPin,
  MapPinned,
  MessageCircleMore,
  Navigation,
  PawPrint,
  Phone,
  PhoneCall,
  Plus,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Syringe,
  Trash2,
  User,
  Mars,
  Venus,
} from "lucide-react";
import { CalendarDays, ChevronRight, CircleCheck, Scale, SlidersHorizontal, Star, UserRound, ShoppingBag } from "lucide-react";
import { useIsPhone } from "../lib/use-phone";
import petsCutoutImg from "../assets/images/pets-cutout.png";
import { ShopSection } from "../components/shop/ShopSection";
import { OwnerAppointments } from "../components/owner/OwnerAppointments";
import { ClinicRatingLine } from "../components/ClinicReviews";
import { ClinicFinderDesk } from "../components/owner/ClinicFinderDesk";
import { OwnerMessages } from "../components/owner/OwnerMessages";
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
import { BioField, PROFILE_FIELD, ProfileDetailsCard, ProfileField, ProfileSummaryCard } from "../components/profile/ProfileLayout";
import { PhoneField, isValidPhone, normalizePhone } from "../components/ui/phone-field";
import { nameCaseOnInput } from "../lib/name-case";
import { AnnouncementBanners } from "../components/AnnouncementBanners";
import { PetStaysSection } from "../components/boarding/PetStaysSection";
import { PlaceCover } from "../components/boarding/BoardingUI";
import { OwnerOverview, type OverviewUpcoming } from "../components/owner/OwnerOverview";
import { PetsGrid } from "../components/owner/PetsGrid";
import { OwnerSidebarCard } from "../components/owner/OwnerDesk";
import { AiChat } from "../components/owner/AiChat";
import { BrandMark } from "../components/AppShell";
import { BoardingPlacePage } from "../components/boarding/BoardingPlacePage";
import type { PetOption } from "../components/boarding/StayDialogs";
import { daysUntil, geocodeTown, listMyStays, type PetStay } from "../lib/boarding-api";
import { EmptyState, FeatureBanner, Panel, PhoneHero, SectionHeader, SegmentedTabs } from "../components/ui/page";
import { PhonePillTabs } from "../components/ui/role-phone";
import { Alert } from "../components/ui/alert";
import { ClinicMap, type MapClinic } from "../components/ClinicMap";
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
import { cancelAppointment, createAppointment, deleteInquiry, listAppointments, listClinics, listNearbyClinics, updateAppointment, listInquiries, createInquiry, sendInquiryMessage, type NearbyClinic } from "../lib/clinic-api";
import { getPredictionHistory, deletePrediction, type PredictionHistoryItem } from "../lib/prediction-api";
import { listUpcomingVaccinations } from "../lib/vaccination-api";
import { VetAvatar, useVetPhotos } from "../components/VetAvatar";
import { OpeningHoursTable } from "../components/OpeningHours";
import { SelectField } from "../components/ui/select-field";
import { BookingConfirmDialog } from "../components/BookingConfirmDialog";
import { SlotPicker } from "../components/SlotPicker";
import { addMonths, monthsForFrequency } from "../lib/vaccine-schedule";
import { CancelAppointmentDialog } from "../components/CancelAppointmentDialog";
import { DateField } from "../components/ui/date-field";
import { formatTime, openStatus, todayHours } from "../lib/opening-hours";
import { SortMenu } from "../components/ui/sort-menu";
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
interface PetRecord { id: string; name: string; species: string; breed: string; age: string; sex?: string; weightKg: string; emoji: string; photoDataUrl?: string; vaccinationName?: string; vaccinationDate?: string; vaccinationFrequency?: string; nextVaccinationDate?: string; }
interface OwnerProfile { displayName: string; email: string; phone: string; address: string; dateOfBirth: string; bio?: string; photoDataUrl?: string; }
interface AppointmentRecord extends BackendAppointment { slot: string; bookedAt: string; clinicName: string; surgeonName: string; petName: string; ownerName: string; ownerPhone?: string; }
interface InquiryThreadMessageRecord { senderRole: "owner" | "vet"; body: string; createdAt: string; }
interface SurgeonInquiryRecord { id: string; clinicId: string; clinicName: string; surgeonId: string; surgeonName: string; petId: string; petName: string; message: string; messages: InquiryThreadMessageRecord[]; status: "awaiting_vet" | "answered" | "closed"; remainingMessages: number; maxMessages: number; createdAt: string; }
const OWNER_TABS = ["home", "pets", "ai", "clinics", "stays", "shop", "profile"] as const;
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
  weightKg: "",
  photoDataUrl: "",
  vaccinationName: "",
  vaccinationDate: "",
  vaccinationFrequency: "Annual",
  nextVaccinationDate: "",
};

const navItems: Array<{ id: Tab; labelKey: string; icon: typeof Home }> = [
  { id: "home", labelKey: "navOverview", icon: Home },
  { id: "pets", labelKey: "navPets", icon: PawPrint },
  { id: "ai", labelKey: "navAiChat", icon: MessageCircleMore },
  { id: "clinics", labelKey: "navClinics", icon: MapPin },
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

  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [pets, setPets] = useState<PetRecord[]>(() => removeLegacySeedPets(loadJson<PetRecord[]>(petsStorageKey, [])));
  const [predictions, setPredictions] = useState<PredictionDisplay[]>([]);
  const [deletingAssessment, setDeletingAssessment] = useState<PredictionDisplay | null>(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [clinicsView, setClinicsView] = useState<"find" | "appointments" | "messages">("find");
  const isPhone = useIsPhone();
  // The conversation open under Messages (null = the list of conversations).
  const [openInquiryId, setOpenInquiryId] = useState<string | null>(null);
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
        setPredictions(
          items.map((item) =>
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
  const [deletingPetId, setDeletingPetId] = useState<string | null>(null);
  const [newPet, setNewPet] = useState(EMPTY_PET_FORM);
  const [profile, setProfile] = useState<OwnerProfile>(() => loadJson(profileStorageKey, { displayName: fallbackName, email: "", phone: "", address: "", dateOfBirth: "" }));
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  // What the server last returned, so Cancel can put the form back.
  const [savedProfile, setSavedProfile] = useState<OwnerProfile | null>(null);
  const [lastLoginAt, setLastLoginAt] = useState<string | undefined>(undefined);
  const [profileErrors, setProfileErrors] = useState<{ name?: string; phone?: string }>({});
  const [appointments, setAppointments] = useState<AppointmentRecord[]>(() => loadJson(appointmentsStorageKey, []));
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
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number; accuracyKm?: number } | null>(null);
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
  const [addressQuery, setAddressQuery] = useState("");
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
          pets.find((pet) => pet.id === appointment.petId)?.name || appointment.petId,
          profile.displayName.trim() || fallbackName,
          profile.phone.trim() || undefined,
        ));
        setAppointments(mappedAppointments);
        localStorage.setItem(appointmentsStorageKey, JSON.stringify(mappedAppointments));
      }
    }).catch((error: unknown) => {
      if (!active) return;
      toast({ title: tr("failedLoadClinics"), description: error instanceof Error ? error.message : "Unable to load clinic data", variant: "error" });
    });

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
    const months = monthsForFrequency(p.vaccinationFrequency ?? "");
    return p.vaccinationDate && months ? addMonths(p.vaccinationDate, months) : "";
  }
  function withPetAutoDue<T extends PetVaccineFields>(prev: T, patch: Partial<T>): T {
    const next = { ...prev, ...patch };
    const auto = !prev.nextVaccinationDate || prev.nextVaccinationDate === petSuggestedDue(prev);
    return auto ? { ...next, nextVaccinationDate: petSuggestedDue(next) } : next;
  }

  function persistPets(next: PetRecord[]) { setPets(next); localStorage.setItem(petsStorageKey, JSON.stringify(next)); }
  async function handleAddPet(): Promise<boolean> {
    if (!newPet.name.trim() || !newPet.sex || !newPet.breed.trim() || !newPet.age.trim() || !newPet.weightKg.trim()) {
      toast({ title: tr("missingFields"), description: tr("fillPetInfoCreate"), variant: "error" });
      return false;
    }

    const ageYears = Number(newPet.age);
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
    if (!newPet.name.trim() || !newPet.sex || !newPet.breed.trim() || !newPet.age.trim() || !newPet.weightKg.trim()) {
      toast({ title: tr("missingFields"), description: tr("fillPetInfoUpdate"), variant: "error" });
      return false;
    }

    const ageYears = Number(newPet.age);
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
  async function handleSaveProfile() {
    const errors = {
      name: profile.displayName.trim() ? undefined : tr("pfErrName"),
      phone: !profile.phone.trim() ? tr("pfErrPhone") : isValidPhone(normalizePhone(profile.phone)) ? undefined : tr("errPhoneInvalid"),
    };
    setProfileErrors(errors);
    if (errors.name || errors.phone) return;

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
      return;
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
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save profile";
      toast({ title: tr("failedSaveProfile"), description: message, variant: "error" });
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
        : tr(navItems.find((n) => n.id === activeTab)?.labelKey ?? "navOverview");

  useEffect(() => {
    if (!isCreatePetRoute) return;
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

  // ── RENDER ──
  return (
    <>
      <AppShell
        navItems={navItems.map((item) => ({ id: item.id, label: tr(item.labelKey), icon: item.icon }))}
        featuredId="ai"
        // Sub-pages (pet profile, add/edit pet, clinic details) belong to a
        // section even though they are not tabs; highlight that section.
        tintHeader={isPhone && !(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute || clinicRouteClinicId || stayPlaceRouteId || shopProductRouteId || isCheckoutRoute || isFlowRoute) && (activeTab === "ai" || activeTab === "shop") || (isPhone && !!(clinicRouteClinicId || stayPlaceRouteId || shopProductRouteId || isCheckoutRoute))}
        roundBack={isPhone && (!!stayPlaceRouteId || !!shopProductRouteId || isCheckoutRoute || (activeTab === "shop" && !isFlowRoute && !(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute || clinicRouteClinicId || stayPlaceRouteId)) || (activeTab === "stays" && !isFlowRoute && !(petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute || clinicRouteClinicId || shopProductRouteId || isCheckoutRoute)))}
        activeId={petProfileRoutePetId || symptomsRoutePetId || predictionRoutePetId || isCreatePetRoute ? "pets" : clinicRouteClinicId ? "clinics" : stayPlaceRouteId ? "stays" : shopProductRouteId || isCheckoutRoute ? "shop" : activeTab}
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
          : symptomsRoutePetId || (isPhone && (clinicRouteClinicId || stayPlaceRouteId || petProfileRoutePetId || isCheckoutRoute)) || (!isFlowRoute && activeTab !== "home") ? goBack : undefined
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

            {isCreatePetRoute && (
              <div className="mx-auto max-w-3xl animate-in">
                <button type="button" onClick={() => navigate("/pets?tab=pets")} className="mb-2 inline-flex min-h-[40px] items-center gap-1.5 py-2 pr-3 text-sm font-medium text-accent-subtle hover:text-accent max-lg:font-semibold max-lg:text-primary">
                  <ArrowLeft className="h-4 w-4" />{tr("back")}
                </button>
                <div className="max-lg:hidden"><SectionHeader icon={PawPrint} title={editingPetId ? tr("editPetTitle") : tr("createPetTitle")} subtitle={tr("petFormSubtitle")} /></div>
                {/* Phones: mint banner with the pets (design). */}
                <div className="relative isolate mb-4 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#e7f5ee] to-[#d9efe4] px-4 py-4 dark:from-surface-tertiary dark:to-surface-tertiary lg:hidden">
                  <img src={petsCutoutImg} alt="" aria-hidden="true" className="pointer-events-none absolute -bottom-1 -right-2 -z-10 w-[36%] max-w-[150px]" />
                  <div className="flex max-w-[66%] items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-sm"><PawPrint className="h-6 w-6 fill-current" /></span>
                    <div className="min-w-0">
                      <h1 className="text-[19px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent">{editingPetId ? tr("editPetTitle") : tr("createPetTitle")}</h1>
                      <p className="mt-1 text-[12px] leading-snug text-accent-subtle">{tr("petFormSubtitle")}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-6 max-lg:space-y-4">
                  <Panel title={<span className="flex items-center gap-2.5"><span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary lg:hidden"><UserRound className="h-4 w-4" /></span>{tr("basicDetails")}</span>} className="max-lg:rounded-[22px]">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2"><div className="flex gap-3"><span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white lg:hidden"><PawPrint className="h-4 w-4" /></span><div className="min-w-0 flex-1 space-y-1.5"><Label>{tr("name")}</Label>
                        <div className="relative">
                          <PawPrint aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint lg:hidden" />
                          <Input className="max-lg:rounded-full max-lg:pl-10" value={newPet.name} onInput={nameCaseOnInput} onChange={(e) => setNewPet((p) => ({ ...p, name: e.target.value }))} placeholder={tr("petName")} />
                        </div>
                      </div></div></div>
                      <div><div className="flex gap-3"><span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white lg:hidden"><PawPrint className="h-4 w-4" /></span><div className="min-w-0 flex-1 space-y-1.5">
                        <Label>{tr("species")}</Label>
                        {/* Values stay the canonical "Dog"/"Cat": the save code and
                            the breed list key on them. Using the translated label as
                            the value saved a cat as a dog in Sinhala and Tamil. */}
                        <div className="grid grid-cols-2 gap-2">
                          {(["Dog", "Cat"] as const).map((species) => (
                            <button
                              key={species}
                              type="button"
                              onClick={() => setNewPet((p) => ({ ...p, species, breed: p.species === species ? p.breed : "" }))}
                              aria-pressed={newPet.species === species}
                              className={cn(
                                "relative flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors max-lg:h-11 max-lg:rounded-full",
                                newPet.species === species ? "border-primary bg-primary/10 text-primary" : "border-border-strong text-accent-subtle hover:bg-surface-tertiary",
                              )}
                            >
                              {species === "Dog" ? <Dog className="h-4 w-4" /> : <Cat className="h-4 w-4" />}
                              {tr(species === "Dog" ? "dog" : "cat")}
                              {newPet.species === species && <CircleCheck aria-hidden="true" className="absolute right-3 h-5 w-5 fill-primary text-white lg:hidden" />}
                            </button>
                          ))}
                        </div>
                      </div></div></div>
                      <div><div className="flex gap-3"><span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white lg:hidden"><Mars className="h-4 w-4" /></span><div className="min-w-0 flex-1 space-y-1.5">
                        <Label>{tr("petSex")}</Label>
                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tr("petSex")}>
                          {(["male", "female"] as const).map((sex) => (
                            <button
                              key={sex}
                              type="button"
                              role="radio"
                              aria-checked={newPet.sex === sex}
                              onClick={() => setNewPet((p) => ({ ...p, sex }))}
                              className={cn(
                                "relative flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors max-lg:h-11 max-lg:rounded-full",
                                newPet.sex === sex ? "border-primary bg-primary/10 text-primary" : "border-border-strong text-accent-subtle hover:bg-surface-tertiary",
                              )}
                            >
                              {sex === "male" ? <Mars className="h-4 w-4" /> : <Venus className="h-4 w-4" />}
                              {tr(sex)}
                              {newPet.sex === sex && <CircleCheck aria-hidden="true" className="absolute right-3 h-5 w-5 fill-primary text-white lg:hidden" />}
                            </button>
                          ))}
                        </div>
                      </div></div></div>
                      <div><div className="flex gap-3"><span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white lg:hidden"><PawPrint className="h-4 w-4" /></span><div className="min-w-0 flex-1 space-y-1.5">
                        <Label>{tr("breed")}</Label>
                        <SelectField
                          aria-label={tr("breed")}
                          value={newPet.breed}
                          onValueChange={(v) => setNewPet((p) => ({ ...p, breed: v }))}
                          placeholder={tr("selectBreed")}
                          options={(breedsBySpecies[newPet.species] ?? []).map((b) => ({ value: b, label: b }))}
                          triggerClassName="max-lg:rounded-full"
                        />
                      </div></div></div>
                      <div><div className="flex gap-3"><span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white lg:hidden"><CalendarDays className="h-4 w-4" /></span><div className="min-w-0 flex-1 space-y-1.5"><Label>{tr("ageYearsLabel")}</Label><Input className="max-lg:rounded-full" inputMode="decimal" value={newPet.age} onChange={(e) => setNewPet((p) => ({ ...p, age: e.target.value }))} placeholder="3" /></div></div></div>
                      <div><div className="flex gap-3"><span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white lg:hidden"><Scale className="h-4 w-4" /></span><div className="min-w-0 flex-1 space-y-1.5"><Label>{tr("weightKgLabel")}</Label><Input className="max-lg:rounded-full" inputMode="decimal" value={newPet.weightKg} onChange={(e) => setNewPet((p) => ({ ...p, weightKg: e.target.value }))} placeholder="12" /></div></div></div>
                    </div>
                  </Panel>

                  <Panel title={tr("vaccinationDetails")} className="max-lg:rounded-[22px] max-lg:[&_input]:rounded-full max-lg:[&_button[role=combobox]]:rounded-full max-lg:[&_button[aria-haspopup]]:rounded-full">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5"><Label>{tr("vaccineName")}</Label><Input value={newPet.vaccinationName} onChange={(e) => setNewPet((p) => ({ ...p, vaccinationName: e.target.value }))} placeholder={tr("egRabies")} /></div>
                      <div className="space-y-1.5"><Label>{tr("lastVaccinationDate")}</Label><DateField aria-label={tr("lastVaccinationDate")} value={newPet.vaccinationDate} max={new Date().toISOString().slice(0, 10)} onChange={(v) => setNewPet((p) => withPetAutoDue(p, { vaccinationDate: v }))} /></div>
                      <div className="space-y-1.5">
                        <Label>{tr("frequency")}</Label>
                        <SelectField
                          aria-label={tr("frequency")}
                          value={newPet.vaccinationFrequency}
                          onValueChange={(v) => setNewPet((p) => withPetAutoDue(p, { vaccinationFrequency: v }))}
                          options={[{ value: "Annual", label: tr("annual") }, { value: "Every 6 months", label: tr("everySixMonths") }, { value: "Custom", label: tr("custom") }]}
                        />
                      </div>
                      <div className="space-y-1.5"><Label>{tr("nextDueDateOptional")}</Label><DateField aria-label={tr("nextDueDateOptional")} value={newPet.nextVaccinationDate} min={newPet.vaccinationDate || undefined} onChange={(v) => setNewPet((p) => ({ ...p, nextVaccinationDate: v }))} />
                        {newPet.nextVaccinationDate && newPet.nextVaccinationDate === petSuggestedDue(newPet) && (
                          <p className="text-xs text-accent-subtle">{tr("autoDueHint").replace("{n}", String(monthsForFrequency(newPet.vaccinationFrequency)))}</p>
                        )}</div>
                    </div>
                  </Panel>

                  <Panel title={tr("petPhoto")} className="max-lg:rounded-[22px]">
                    <Dropzone
                      value={newPet.photoDataUrl || undefined}
                      cropShape="rect"
                      onChange={(url) => setNewPet((p) => ({ ...p, photoDataUrl: url }))}
                      onClear={() => setNewPet((p) => ({ ...p, photoDataUrl: "" }))}
                      label={tr("dragDropBrowse")}
                      hint={tr("photoHint")}
                    />
                  </Panel>

                  <div className="flex flex-wrap items-center justify-between gap-3 max-lg:pb-2">
                    {editingPetId ? (
                      <Button
                        variant="dangerGhost"
                        disabled={deletingPetId === editingPetId}
                        onClick={() => { const pet = pets.find((p) => p.id === editingPetId); if (pet) setConfirmingPetDelete(pet); }}
                      >
                        <Trash2 />{tr("delete")}
                      </Button>
                    ) : <span className="max-lg:hidden" />}
                    <div className="flex gap-2 max-lg:w-full">
                      <Button variant="secondary" className="max-lg:hidden" onClick={() => navigate("/pets?tab=pets")}>{tr("cancel")}</Button>
                      <Button
                        className="max-lg:h-12 max-lg:flex-1 max-lg:rounded-full max-lg:text-[15px] max-lg:shadow-[0_6px_16px_rgba(17,115,101,0.22)]"
                        disabled={savingPet}
                        onClick={async () => {
                          const success = editingPetId ? await handleUpdatePet(editingPetId) : await handleAddPet();
                          if (success) navigate("/pets?tab=pets");
                        }}
                      >
                        {editingPetId ? <Save /> : <Plus />}
                        {savingPet ? tr("savingEllipsis") : editingPetId ? tr("saveChanges") : tr("createPetTitle")}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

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
              const nextStay = stays.filter((st) => st.phase !== "completed").sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];
              const stayToReview = stays.find((st) => st.canReview);
              const stayDays = nextStay ? daysUntil(nextStay.checkIn) : 0;
              const openAppointments = () => { setClinicsView("appointments"); handleSelectTab("clinics"); };
              const upcoming: OverviewUpcoming[] = [
                ...activeAppts.map((a) => ({
                  key: `appt-${a.id}`, icon: PawPrint, title: a.clinicName,
                  subtitle: [a.petName, a.surgeonName].filter(Boolean).join(" · "),
                  avatar: <VetAvatar name={a.surgeonName} photoUrl={vetPhotoFor(a.clinicId, a.surgeonId)} />,
                  when: a.slot, actionLabel: tr("viewAppointment"), onAction: openAppointments,
                })),
                ...(dueVaccination ? [{
                  key: "vacc", icon: Syringe, title: dueVaccination.vaccineName, subtitle: dueVaccination.petName,
                  when: dueVaccination.days <= 0 ? tr("today") : `${tr("statNextVaccine")} · ${dueVaccination.days}d`,
                  actionLabel: tr("viewPet"), onAction: () => handleSelectTab("pets"),
                }] : []),
                ...(nextStay ? [{
                  key: "stay", icon: Luggage, title: nextStay.placeName, subtitle: nextStay.petName,
                  when: nextStay.phase === "current" ? tr("bdStayingNow") : stayDays <= 0 ? tr("today") : stayDays === 1 ? tr("bdTomorrow") : tr("bdInDays").replace("{n}", String(stayDays)),
                  actionLabel: tr("bdTripChecklist"), onAction: () => navigate("/pets?tab=stays&view=mine"),
                }] : []),
                ...(stayToReview ? [{
                  key: "review", icon: Sparkles, title: tr("bdHowWasStay").replace("{pet}", stayToReview.petName), subtitle: stayToReview.placeName,
                  when: stayToReview.checkOut, actionLabel: tr("bdWriteReview"), onAction: () => navigate("/pets?tab=stays&view=mine"),
                }] : []),
              ];
              return (
                <OwnerOverview
                  tr={tr}
                  locale={locale}
                  firstName={firstName}
                  pets={pets.map((pet) => ({ id: pet.id, name: pet.name, species: pet.species, breed: pet.breed, age: pet.age, photoUrl: pet.photoDataUrl }))}
                  petsLoading={petsLoading}
                  checks={predictions.map((p) => ({ id: p.id, petId: p.petId, pet: p.pet, title: p.title, risk: p.risk, createdAt: p.createdAt }))}
                  checksLoading={checksLoading}
                  upcoming={upcoming}
                  upcomingAppointments={activeAppts.length}
                  showAllChecks={showAllChecks}
                  onToggleAllChecks={() => setShowAllChecks((v) => !v)}
                  onCheckPet={(petId) => navigate(`/pets/symptoms/${petId}`)}
                  onOpenPet={(petId) => navigate(`/pets/profile/${petId}`)}
                  onAddPet={() => navigate("/pets/create")}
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
                      {highRisk ? (
                        <div className={cn("flex items-center gap-3 rounded-2xl border border-danger/25 bg-danger-light p-4 max-sm:gap-2.5 max-sm:border-[#f6c9c9] max-sm:bg-[#fdecec] max-sm:p-2.5 max-sm:pr-2 sm:p-5 max-[359px]:flex-wrap", language !== "en" && "max-sm:flex-wrap")}>
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger/15 text-danger-fg max-sm:bg-transparent max-sm:text-[#e5484d] lg:h-14 lg:w-14 lg:rounded-2xl lg:bg-white/70 lg:text-[#e03131] lg:dark:bg-danger/15"><AlertTriangle className="h-5 w-5 max-sm:h-9 max-sm:w-9 max-sm:fill-[#e5484d] max-sm:text-white lg:h-9 lg:w-9 lg:fill-[#e03131] lg:text-white" strokeWidth={2.2} /></span>
                          <div className={cn("min-w-0 flex-1", language !== "en" ? "max-sm:basis-[calc(100%-3.25rem)]" : "max-[359px]:basis-[calc(100%-3.25rem)]")}>
                            <p className="font-semibold text-danger-fg lg:text-[16px] lg:font-bold max-sm:text-[14px] max-sm:font-bold max-sm:text-[#d92d20]">{tr("attentionRequired")}</p>
                            <p className="mt-0.5 text-sm text-danger-fg/90 max-sm:line-clamp-2 max-sm:text-xs max-sm:leading-snug max-sm:text-[#4b2a2a] dark:max-sm:text-danger-fg/90">
                              {tr("highRiskAlert").replace("{pet}", highRisk.pet).replace("{condition}", highRisk.title).replace("{n}", String(highRisk.confidence))}
                            </p>
                          </div>
                          <Button className="shrink-0 max-sm:hidden lg:h-12 lg:rounded-full lg:bg-[#14614f] lg:px-6 lg:text-[15px] lg:shadow-[0_6px_16px_rgba(20,97,79,0.25)] lg:hover:bg-[#0f4f40] lg:dark:bg-primary" onClick={() => { setClinicsView("find"); handleSelectTab("clinics"); }}>
                            <CalendarDays className="max-lg:hidden" />{tr("bookAppointment")}<ArrowRight />
                          </Button>
                          {/* Phones: a red "Book now" pill, as in the design */}
                          <button type="button" onClick={() => { setClinicsView("find"); handleSelectTab("clinics"); }} className={cn("inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-full bg-[#e5484d] px-3 py-1.5 text-xs font-semibold leading-tight text-white shadow-[0_4px_10px_rgba(229,72,77,0.3)] active:scale-[0.98] sm:hidden", language === "en" ? "max-w-[38%] max-[359px]:ml-auto max-[359px]:max-w-none" : "ml-auto")}>
                            <span className="min-w-0">{tr("phBookNow")}</span><ArrowRight className="h-3.5 w-3.5 shrink-0" />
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
                  onFindClinic={() => { setClinicsView("find"); handleSelectTab("clinics"); }}
                  // One pet: straight to its vaccinations; several: the Pets list to pick one.
                  onOpenVaccinations={pets.length === 1 ? () => navigate(`/pets/profile/${pets[0].id}?section=vaccinations`) : () => handleSelectTab("pets")}
                />
              </div>
            )}

            {/* ═══ CLINICS ═══ */}
            {activeTab === "clinics" && !isFlowRoute && (
              <div className="animate-in">
                {/* Phones: the Appointments / Messages banner from the phone designs, above the tabs. */}
                {isPhone && clinicsView !== "find" && !(clinicsView === "messages" && openInquiryId) && (
                  <PhoneHero
                    art="photo"
                    className="mb-3"
                    icon={clinicsView === "appointments" ? CalendarDays : MessageCircleMore}
                    title={tr(clinicsView === "appointments" ? "phApptTitle" : "phMsgTitle")}
                    subtitle={tr(clinicsView === "appointments" ? "phApptSub" : "phMsgSub")}
                  />
                )}
                {/* Desktop: the finder and My Appointments have their own banners. */}
                {!(clinicsView === "messages" && openInquiryId) && (isPhone || clinicsView === "messages") && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4 max-sm:mb-3 max-sm:gap-2.5">
                  <div className={cn("flex items-center gap-4", isPhone && "hidden", clinicsView === "find" && "max-sm:w-full max-sm:gap-3 max-sm:rounded-2xl max-sm:border max-sm:border-[#d9eee6] max-sm:bg-[#eef8f4] max-sm:px-3 max-sm:py-2.5 max-sm:dark:border-border max-sm:dark:bg-surface")}>
                    <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary", clinicsView === "find" && "max-sm:h-10 max-sm:w-10 max-sm:!bg-[#1b6f5e] max-sm:!text-white max-sm:dark:!bg-primary")}>
                      {clinicsView === "find" ? <><MapPin className="h-5 w-5 sm:hidden" /><Hospital className="h-7 w-7 max-sm:hidden" /></> : <Hospital className="h-7 w-7" />}
                    </span>
                    <div className="min-w-0">
                      <h2 className={cn("text-[22px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[24px]/[1.2]", clinicsView === "find" && "max-sm:hidden")}>{tr("navClinics")}</h2>
                      <p className={cn("mt-0.5 text-[14px] text-accent-subtle", clinicsView === "find" && "max-sm:hidden")}>{tr("clinicsPageSubtitle")}</p>
                      {clinicsView === "find" && (
                        <div className="sm:hidden">
                          <h2 className="text-[15.5px]/[1.25] font-bold text-[#0e3b43] dark:text-accent">{tr("clFindTitle")}</h2>
                          <p className="text-xs leading-snug text-accent-subtle">{tr("clFindSub")}</p>
                        </div>
                      )}
                    </div>
                  </div>
                {isPhone ? (
                  <div className="w-full">
                    <PhonePillTabs
                      wideIcons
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
                ) : (
                <SegmentedTabs
                  value={clinicsView}
                  onChange={setClinicsView}
                  className="w-full sm:w-auto [&>button]:flex-1 [&>button]:justify-center [&>button]:gap-1 [&>button]:px-1.5 max-sm:[&>button]:min-w-[30%] max-sm:[&>button]:flex-auto max-sm:[&>button]:flex-wrap max-sm:[&>button]:whitespace-normal max-sm:[&>button]:[overflow-wrap:break-word] max-sm:[&>button]:text-center max-sm:[&>button]:leading-tight sm:[&>button]:flex-none sm:[&>button]:gap-2 sm:[&>button]:px-4"
                  options={[
                    { value: "find", label: tr(isPhone ? "phTabFind" : "tabFindVet") },
                    // A count only when there is something to count ("0" crowded the tabs on phones).
                    { value: "appointments", label: tr(isPhone ? "phTabAppts" : "tabMyAppointments"), count: isPhone ? undefined : appointments.filter((a) => a.status !== "cancelled").length || undefined },
                    { value: "messages", label: tr("navMessages"), count: isPhone ? undefined : surgeonInquiries.length || undefined },
                  ]}
                />
                )}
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
                  if (!isPhone) {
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
                  }
                  return (
                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
                      <div className="flex min-w-0 flex-col gap-5 max-sm:gap-2.5">
                        {/* Search row */}
                        <div className="flex flex-wrap gap-3 max-sm:order-3 max-sm:flex-nowrap max-sm:gap-2">
                          <div className="relative min-w-[220px] flex-1 max-sm:min-w-0">
                            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint max-sm:left-3.5 max-sm:h-5 max-sm:w-5 max-sm:text-[#4b6475]" />
                            <input
                              type="search"
                              value={clinicQuery}
                              onChange={(e) => setClinicQuery(e.target.value)}
                              // Phones have one box for both: Enter on an area no clinic matches moves the search there.
                              onKeyDown={(e) => {
                                if (!isPhone || e.key !== "Enter") return;
                                const text = clinicQuery.trim().toLowerCase();
                                if (text.length >= 2 && !clinics.some((c) => `${c.name} ${c.address} ${c.specialization}`.toLowerCase().includes(text))) {
                                  e.preventDefault();
                                  setClinicQuery("");
                                  void findAddress(text);
                                }
                              }}
                              placeholder={tr(isPhone ? "pdClinicSearchPh" : "searchClinicsPh")}
                              aria-label={tr(isPhone ? "pdClinicSearchPh" : "searchClinicsPh")}
                              className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-sm text-accent shadow-xs max-sm:h-11 max-sm:border-[#dfeae6] max-sm:pl-10 max-sm:pr-2 max-sm:text-[13px] placeholder:text-accent-faint max-sm:placeholder:text-[#6b7f8c] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                          </div>
                          <SelectField
                            size="lg"
                            className="min-w-[11rem] max-sm:w-auto max-sm:min-w-0 max-sm:max-w-[40%] max-sm:shrink-0"
                            triggerClassName="rounded-full font-medium max-sm:h-11 max-sm:gap-1 max-sm:border-transparent max-sm:bg-[#e4f3ec] max-sm:px-3 max-sm:text-[13px] max-sm:text-[#0e3b43] max-sm:dark:bg-primary/15 max-sm:dark:text-accent"
                            aria-label={tr("allServices")}
                            value={clinicService}
                            onValueChange={setClinicService}
                            options={[{ value: "", label: tr("allServices"), icon: isPhone ? SlidersHorizontal : Stethoscope }, ...allServices.map((sv) => ({ value: sv, label: sv }))]}
                          />
                          <Button variant="outline" onClick={locateMe} disabled={locating} className="h-10 rounded-full border-border bg-surface px-4 text-[#0e3b43] shadow-xs hover:border-primary/40 dark:text-accent max-sm:hidden">
                            <MapPin className="text-primary" />{locating ? tr("locating") : tr("nearMe")}
                          </Button>
                        </div>

                        {/* Map */}
                        {/* ClinicMap draws nothing without a point; don't leave an empty box (or a floating button). */}
                        {(userLocation || mapClinics.length > 0) && (
                        <div className="relative isolate overflow-hidden rounded-2xl border border-border shadow-xs max-sm:order-1 max-sm:rounded-[22px] max-sm:border-[#e3efea]">
                          <ClinicMap userLocation={userLocation} clinics={mapClinics} pins={isPhone} className="h-[320px] max-sm:h-[240px] max-sm:rounded-[22px] max-sm:border-0" />
                          <button type="button" onClick={locateMe} disabled={locating} className="absolute right-2 top-2 z-[500] inline-flex h-9 max-w-[62%] items-center gap-2 rounded-full bg-surface px-3.5 text-[13px] font-semibold text-[#0e3b43] shadow-md disabled:opacity-60 dark:text-accent sm:hidden">
                            <LocateFixed className="h-4 w-4 shrink-0 text-primary" /><span className="truncate">{locating ? tr("locating") : tr("useMyLocationShort")}</span>
                          </button>
                          {userLocation && (
                            <p className="flex flex-wrap items-center gap-2 border-t border-border bg-surface px-4 py-2.5 text-xs text-accent-subtle max-sm:hidden">
                              <MapPin className="h-3.5 w-3.5 text-primary" />{tr("yourLocation")}: {locationLabel ?? `${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}`}
                              {userLocation.accuracyKm != null && userLocation.accuracyKm > 2 ? <span className="text-warning-fg">±{userLocation.accuracyKm} km, {tr("locationApprox")}</span> : null}
                            </p>
                          )}
                        </div>
                        )}

                        {/* Phones: where you are + how far to look */}
                        <div className="grid grid-cols-2 items-center rounded-[20px] border border-[#e3efea] bg-surface px-3 py-2.5 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border max-sm:order-2 sm:hidden">
                          <div className="flex min-w-0 items-center gap-2.5 border-r border-[#dfeae6] pr-2 dark:border-border">
                            <MapPin className="h-[18px] w-[18px] shrink-0 text-[#1b6f5e] dark:text-primary" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[#1b6f5e] dark:text-primary">{tr("yourLocation")}</p>
                              <p className="truncate text-[14px] font-bold text-[#0e3b43] dark:text-accent">{userLocation ? (locationLabel ?? `${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}`) : tr("locationNotSet")}</p>
                            </div>
                          </div>
                          <div className="flex min-w-0 items-center gap-2 pl-3">
                            <Navigation className="h-4 w-4 shrink-0 text-[#1b6f5e] dark:text-primary" aria-hidden="true" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-[#1b6f5e] dark:text-primary">{tr("searchDistance")}</p>
                              <SelectField
                                size="sm"
                                className="w-full"
                                triggerClassName="h-6 border-0 bg-transparent px-0 text-[14px] font-bold text-[#0e3b43] shadow-none dark:text-accent"
                                aria-label={tr("searchDistance")}
                                value={clinicRadius}
                                onValueChange={setClinicRadius}
                                disabled={!userLocation}
                                options={[{ value: "", label: tr("anyDistance") }, ...["5", "10", "25", "50"].map((km) => ({ value: km, label: tr("pdKm").replace("{km}", km) }))]}
                              />
                            </div>
                          </div>
                        </div>

                        <form className="relative hidden" onSubmit={(e) => { e.preventDefault(); void findAddress(); }}>
                          <MapPin aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
                          <input
                            value={addressQuery}
                            onChange={(e) => setAddressQuery(e.target.value)}
                            placeholder={tr("enterAddressArea")}
                            aria-label={tr("enterAddressArea")}
                            className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-12 text-[13.5px] text-accent max-sm:h-9 placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                          />
                          <button type="submit" disabled={locating || addressQuery.trim().length < 2} aria-label={tr("search")} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-fg disabled:opacity-40"><Search className="h-4 w-4" /></button>
                        </form>
                        {(locationError || addressError) && (
                          <p className="flex items-start gap-2 rounded-xl bg-[#fff6e8] px-3 py-2 text-xs text-[#b45309] dark:bg-warning/10 dark:text-warning-fg max-sm:order-2 sm:hidden"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{addressError || locationError}</p>
                        )}

                        {userLocation && shown.length > 0 && Math.min(...shown.map((c) => distOf(c) ?? Infinity)) > 25 && (
                          <>
                            <div className="max-sm:hidden"><Alert variant="info"><Info />{tr("noNearbyRegistered").replace("{km}", "25")}</Alert></div>
                            {/* Phones: a one-line note, not a full alert box */}
                            <p className="flex items-start gap-1.5 rounded-xl bg-info-light px-3 py-2 text-xs leading-snug text-info-fg max-sm:order-4 sm:hidden"><Info className="mt-px h-3.5 w-3.5 shrink-0" />{tr("noNearbyRegistered").replace("{km}", "25")}</p>
                          </>
                        )}

                        {/* List header */}
                        <div className="flex flex-wrap items-center justify-between gap-3 max-sm:order-5 max-sm:flex-nowrap max-sm:gap-2">
                          <h3 className="flex items-center gap-2 text-lg font-bold text-[#0e3b43] dark:text-accent max-sm:min-w-0 max-sm:text-[18px]">
                            <PawPrint aria-hidden="true" className="h-6 w-6 shrink-0 fill-[#1b6f5e] text-[#1b6f5e] dark:fill-primary dark:text-primary sm:hidden" />
                            {userLocation ? tr("nearbyClinics") : tr("clinicsOnSathsuwa")} <span className="font-normal text-accent-subtle max-sm:hidden">{tr("nFound").replace("{n}", String(shown.length))}</span>
                            <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-[#dff1e9] px-2 text-[13px] font-semibold tabular-nums text-[#1b6f5e] dark:bg-primary/15 dark:text-primary sm:hidden">{shown.length}</span>
                          </h3>
                          {userLocation && (
                            <SortMenu<"nearest" | "name">
                              label={tr("sortBy")}
                              value={clinicSort}
                              onChange={setClinicSort}
                              className="max-sm:shrink-0 max-sm:[&>span:first-child]:sr-only max-sm:[&_button]:h-10 max-sm:[&_button]:min-w-0 max-sm:[&_button]:gap-2 max-sm:[&_button]:rounded-full max-sm:[&_button]:border-[#dfeae6] max-sm:[&_button]:px-4 max-sm:[&_button]:text-[13px] max-sm:[&_button]:text-[#0e3b43]"
                              options={[
                                { key: "nearest", icon: Navigation, label: tr("sortNearest"), hint: tr("sortNearestHint") },
                                { key: "name", icon: ArrowDownAZ, label: tr("sortName"), hint: tr("sortNameHint") },
                              ]}
                            />
                          )}
                        </div>

                        <div className="max-sm:order-6">
                        {clinics.length === 0 ? (
                          <Panel><EmptyState icon={MapPin} title={tr("noClinicsYet")} /></Panel>
                        ) : shown.length === 0 ? (
                          <Panel><EmptyState icon={Search} title={clinicRadius && userLocation ? tr("noClinicsInRange").replace("{km}", clinicRadius) : tr("noClinicsMatch")} /></Panel>
                        ) : (
                          <ul className="space-y-4 max-sm:space-y-2">
                            {shown.map((clinic) => {
                              const dist = distOf(clinic);
                              const services = servicesOf(clinic);
                              const status = openStatus(clinic.openingHours);
                              const today = todayHours(clinic.openingHours, locale, tr("closedNow"));
                              const expanded = expandedClinic === clinic.id;
                              const slotCount = clinic.surgeons.reduce((n, sg) => n + sg.availableSlots.length, 0);
                              return (
                                <li key={clinic.id} className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-shadow hover:shadow-md max-sm:rounded-[20px] max-sm:border-[#e8f0ed] max-sm:shadow-[0_2px_10px_rgba(14,59,67,0.05)]">
                                  <div className="flex flex-col gap-4 p-4 max-sm:flex-row max-sm:items-center max-sm:gap-3 max-sm:p-2.5 sm:flex-row">
                                    <button type="button" onClick={() => navigate(`/pets/clinic/${clinic.id}`)} className="group relative h-40 w-full shrink-0 overflow-hidden rounded-xl bg-surface-tertiary max-sm:h-[66px] max-sm:w-[80px] max-sm:rounded-[14px] sm:h-[120px] sm:w-[160px]" aria-label={clinic.name}>
                                      <PlaceCover src={clinic.thumbnail} alt="" className="transition-transform duration-300 group-hover:scale-[1.04]" />
                                      {status.state !== "unknown" && (
                                        <span className={cn(
                                          "absolute bottom-2 left-2 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white shadow-sm max-sm:hidden",
                                          status.state === "closed" ? "bg-[#b42318]/90" : status.state === "open" && status.soon ? "bg-[#c2700c]/90" : "bg-[#17734f]/90",
                                        )}>
                                          {status.state === "always" ? tr("open24h") : status.state === "closed" ? tr("closedNow") : status.soon ? tr("closesAt").replace("{time}", formatTime(status.closesAt, locale)) : tr("openNow")}
                                        </span>
                                      )}
                                    </button>
                                    <div className="min-w-0 flex-1">
                                      <button type="button" onClick={() => navigate(`/pets/clinic/${clinic.id}`)} className="text-left text-[16px] font-bold text-[#0e3b43] hover:text-primary dark:text-accent max-sm:block max-sm:w-full max-sm:truncate max-sm:text-[15px]">{clinic.name}</button>
                                      <ClinicRatingLine avg={clinic.ratingAvg} count={clinic.ratingCount} className="ml-2 align-middle max-sm:hidden" />
                                      {/* Phones: rating · open status · distance on one line */}
                                      <p className="mt-1 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[13px] sm:hidden">
                                        {clinic.ratingCount && clinic.ratingAvg !== undefined ? <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-accent"><Star className="h-4 w-4 fill-star text-star" />{clinic.ratingAvg.toFixed(1)}</span> : null}
                                        {status.state !== "unknown" && (
                                          <span className={cn("inline-flex min-w-0 items-center gap-1 truncate font-semibold", status.state === "closed" ? "text-danger-fg" : status.state === "open" && status.soon ? "text-warning-fg" : "text-[#17734f] dark:text-success-fg")}>
                                            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current" />
                                            {status.state === "always" ? tr("open24h") : status.state === "closed" ? tr("closedNow") : status.soon ? tr("closesAt").replace("{time}", formatTime(status.closesAt, locale)) : tr("openNow")}
                                          </span>
                                        )}
                                        {dist !== null ? <span className="shrink-0 text-accent-subtle">· {dist.toFixed(1)} km</span> : null}
                                      </p>
                                      <div className="mt-1.5 flex flex-wrap gap-1.5 max-sm:hidden">
                                        {services.slice(0, 3).map((s) => (
                                          <span key={s} className="inline-flex items-center gap-1 rounded-full bg-[#dff4ec] px-2.5 py-0.5 text-xs font-medium text-[#17734f] dark:bg-success/15 dark:text-success-fg"><ShieldCheck className="h-3 w-3" />{s}</span>
                                        ))}
                                        {services.length > 3 && <span className="rounded-full bg-surface-secondary px-2.5 py-0.5 text-xs font-medium text-accent-subtle">+{services.length - 3} {tr("moreWord")}</span>}
                                      </div>
                                      <p className="mt-2 flex items-start gap-1.5 text-[13px] text-accent-subtle max-sm:mt-1 max-sm:items-center max-sm:text-[13px] max-sm:text-[#24485a]"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-faint max-sm:mt-0 max-sm:h-4 max-sm:w-4 max-sm:text-[#4b6475]" /><span className="max-sm:truncate">{clinic.address}</span></p>
                                      {clinic.phone && <a href={`tel:${clinic.phone}`} className="mt-1 flex items-center gap-1.5 text-[13px] text-accent-muted hover:text-primary max-sm:hidden"><Phone className="h-3.5 w-3.5 shrink-0 text-accent-faint" />{clinic.phone}</a>}
                                      {today && <p className="mt-1 flex items-center gap-1.5 text-[13px] text-accent-muted max-sm:hidden"><Clock className="h-3.5 w-3.5 shrink-0 text-accent-faint" />{tr("todayHours").replace("{hours}", today)}</p>}
                                                                          </div>
                                    <button type="button" onClick={() => navigate(`/pets/clinic/${clinic.id}`)} aria-label={`${tr("viewDetails")}: ${clinic.name}`} className="-ml-1 flex h-9 w-7 shrink-0 items-center justify-center text-[#0e3b43] dark:text-accent sm:hidden">
                                      <ChevronRight className="h-5 w-5" />
                                    </button>
                                    <div className="flex shrink-0 flex-col justify-between gap-3 max-sm:hidden sm:items-end">
                                      {dist !== null ? (
                                        <p className="flex items-center gap-1.5 text-sm text-accent-muted"><Navigation className="h-4 w-4 text-primary" />{dist.toFixed(1)} {tr("kmAway")}</p>
                                      ) : <span />}
                                      <div className="flex flex-wrap gap-2">
                                        <Button variant="outline" onClick={() => navigate(`/pets/clinic/${clinic.id}`)} className="h-9 rounded-full border-border-strong px-4 text-[#0e3b43] hover:bg-surface-secondary dark:text-accent">{tr("viewDetails")}<ArrowRight /></Button>
                                        {typeof clinic.latitude === "number" && typeof clinic.longitude === "number" && (
                                          <Button asChild className="h-9 rounded-full px-4">
                                            <a href={`https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`} target="_blank" rel="noreferrer"><Navigation />{tr("getDirections")}</a>
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Vets, open times and the week's hours, on demand */}
                                  <button
                                    type="button"
                                    onClick={() => setExpandedClinic(expanded ? null : clinic.id)}
                                    aria-expanded={expanded}
                                    className="flex w-full items-center gap-3 border-t border-border bg-surface-secondary/50 px-4 py-2.5 text-left text-sm transition-colors hover:bg-surface-secondary max-sm:hidden"
                                  >
                                    <span className="flex -space-x-2">
                                      {clinic.surgeons.slice(0, 3).map((sg) => (
                                        <VetAvatar key={sg.id} name={sg.name} photoUrl={sg.userId ? vetPhotos.get(sg.userId) || undefined : undefined} className="h-7 w-7 text-xs ring-2 ring-surface" />
                                      ))}
                                    </span>
                                    <span className="min-w-0 flex-1 font-medium text-[#0e4c5f] dark:text-accent">
                                      {tr("vetsTimesHours")}
                                      <span className="ml-2 text-xs font-normal text-accent-subtle">
                                        {tr(clinic.surgeons.length === 1 ? "oneVet" : "nVets").replace("{n}", String(clinic.surgeons.length))} · {tr(slotCount === 1 ? "oneOpenTime" : "nOpenTimes").replace("{n}", String(slotCount))}
                                      </span>
                                    </span>
                                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-accent-faint transition-transform", expanded && "rotate-180")} />
                                  </button>
                                  {expanded && bookingPanel(clinic)}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        </div>

                        {externalPanel}
                      </div>

                      {/* Right column */}
                      <aside className="space-y-5 max-sm:hidden">
                        <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
                          <div className="flex items-start gap-3.5">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><MapPin className="h-5 w-5" /></span>
                            <div>
                              <h3 className="text-[16px] font-bold text-[#0e3b43] dark:text-accent">{tr("findNearbyClinics")}</h3>
                              <p className="mt-1 text-[13px] text-accent-subtle">{tr("findNearbyClinicsDesc")}</p>
                            </div>
                          </div>
                          <Button onClick={locateMe} disabled={locating} className="mt-4 h-10 w-full rounded-full max-sm:h-auto max-sm:min-h-10 max-sm:whitespace-normal max-sm:py-2 max-sm:text-center max-sm:leading-snug"><LocateFixed />{locating ? tr("locating") : tr("useMyLocation")}</Button>
                          <p className="my-3 text-center text-xs font-medium uppercase tracking-wide text-accent-faint">{tr("orWord")}</p>
                          <form className="relative" onSubmit={(e) => { e.preventDefault(); void findAddress(); }}>
                            <MapPin aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
                            <input
                              value={addressQuery}
                              onChange={(e) => setAddressQuery(e.target.value)}
                              placeholder={tr("enterAddressArea")}
                              aria-label={tr("enterAddressArea")}
                              className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-12 text-sm text-accent placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                            <button type="submit" disabled={locating || addressQuery.trim().length < 2} aria-label={tr("search")} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-fg disabled:opacity-40"><Search className="h-4 w-4" /></button>
                          </form>
                          {(locationError || addressError) && (
                            <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#fff6e8] px-3 py-2.5 text-xs text-[#b45309] dark:bg-warning/10 dark:text-warning-fg"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{addressError || locationError}</p>
                          )}
                          <p className="mt-3 flex items-start gap-2.5 rounded-xl bg-[#eef6fb] px-3 py-2.5 text-xs leading-relaxed text-[#1d4f7a] dark:bg-info/10 dark:text-info-fg">
                            <Info className="mt-0.5 h-4 w-4 shrink-0" />{tr("locationDeniedNote")}
                          </p>
                        </section>

                        <section className="relative isolate overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-surface to-[#eef8f4] p-5 shadow-xs dark:to-surface-secondary max-sm:hidden">
                          <h3 className="flex items-center gap-3 text-[16px] font-bold text-[#0e3b43] dark:text-accent">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><PawPrint className="h-5 w-5 fill-current" /></span>
                            {tr("whyLocalClinics")}
                          </h3>
                          <ul className="mt-4 space-y-4 pb-24">
                            {([
                              [BadgeCheck, "whyClinic1", "whyClinic1Desc"],
                              [Stethoscope, "whyClinic2", "whyClinic2Desc"],
                              [MapPinned, "whyClinic3", "whyClinic3Desc"],
                              [PhoneCall, "whyClinic4", "whyClinic4Desc"],
                            ] as const).map(([Icon, title, desc]) => (
                              <li key={title} className="flex gap-3">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
                                <span>
                                  <span className="block text-sm font-semibold text-primary">{tr(title)}</span>
                                  <span className="block text-xs text-accent-subtle">{tr(desc)}</span>
                                </span>
                              </li>
                            ))}
                          </ul>
                          <div aria-hidden="true" className="pointer-events-none absolute bottom-3 right-4 -z-10">
                            <Heart className="absolute -left-16 top-4 h-8 w-8 text-primary/25" strokeWidth={1.5} />
                            <span className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10"><BrandMark className="h-16 w-16 opacity-90" /></span>
                          </div>
                        </section>
                      </aside>
                    </div>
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
                    onOpenThread={(id) => { setOpenInquiryId(id); setClinicsView("messages"); window.scrollTo({ top: 0 }); }}
                    onFindVet={() => setClinicsView("find")}
                    onReviewed={(id) => setAppointments((prev) => prev.map((x) => (x.id === id ? { ...x, canReview: false, reviewId: "posted" } : x)))}
                  />
                )}

                {clinicsView === "messages" && (
                  <OwnerMessages
                    threads={surgeonInquiries}
                    openId={openInquiryId}
                    onOpen={(id) => { setOpenInquiryId(id); window.scrollTo({ top: 0 }); }}
                    onBack={() => setOpenInquiryId(null)}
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
              />
            )}

            {activeTab === "shop" && !isFlowRoute && (
              <ShopSection />
            )}

            {activeTab === "profile" && !isFlowRoute && (
              <div className="animate-in space-y-5">
                <div className="max-lg:hidden"><FeatureBanner icon={User} title={tr("pfOwnerTitle")} subtitle={tr("pfOwnerSub")} /></div>
                <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)]">
                  <ProfileSummaryCard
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
                  <ProfileDetailsCard
                    loading={profileLoading}
                    saving={profileSaving}
                    onSave={() => void handleSaveProfile()}
                    onCancel={() => { if (savedProfile) setProfile(savedProfile); setProfileErrors({}); }}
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
                      <Label htmlFor="pf-dob" className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{tr("pfDob")}</Label>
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
                </div>
              </div>
            )}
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
        confirmLabel={tr("cancelAppointment")}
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
