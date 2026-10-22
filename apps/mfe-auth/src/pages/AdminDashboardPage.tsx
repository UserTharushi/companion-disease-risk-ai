import { AppShell } from "../components/AppShell";
import { PhotoPicker } from "../components/PhotoPicker";
import { OpeningHoursEditor } from "../components/OpeningHours";
import type { OpeningHours } from "../lib/opening-hours";
import { EmptyState, FeatureBanner, timeOfDayIcon, SearchInput, Skeleton } from "../components/ui/page";
import { AdminStatCard, PlatformActivityChart, QuickAction } from "../components/admin/AdminOverview";
import { AdminPageHeader, FilterBar, FilterSelect, InfoBar, MoreMenu, StatusChip } from "../components/admin/AdminUI";
import { summarizeHours } from "../lib/opening-hours";
import { ClinicReviewModeration } from "../components/admin/ClinicReviewModeration";
import { DoctorAvailability } from "../components/admin/DoctorSchedule";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAccessToken,
  getProfileNameForRole,
  getVerifiedRole,
  logout,
  saveProfileName,
} from "../lib/session";
import { NotificationCenter } from "../components/NotificationCenter";
import { AdminBoardingSection, boardingAttentionCount } from "../components/boarding/AdminBoardingSection";
import { PhotoListInput } from "../components/boarding/BoardingUI";
import { makeThumbnail } from "../lib/image";
import { deleteManagedUser, getMyProfile, getVcslCertificate, getVcslStatus, listUsersByRole, refreshVcslRegister, registerUser, updateManagedUser, updateMyProfile, type ManagedUser, type VcslRegisterStatus } from "../lib/auth-api";
import {
  addSurgeon,
  createClinic,
  deleteClinic,
  deleteSurgeon,
  geocodeAddress,
  getClinic,
  listAllAppointments,
  listClinics,
  updateClinic,
  updateSurgeon,
  type GeocodeMatch,
} from "../lib/clinic-api";
import { getFeedbackSummary, getModelInfo, type FeedbackSummary } from "../lib/prediction-api";
import { sendNotification } from "../lib/notification-api";
import {
  decideApproval,
  listAnnouncements,
  listApprovals,
  listAudit,
  listTickets,
  recordAudit,
  type Announcement,
  type ApprovalItem,
  type AuditEntry,
  type Ticket,
} from "../lib/admin-api";
import { toast } from "../lib/use-toast";
import { useTabRoute } from "../lib/use-tab-route";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dropzone } from "../components/ui/dropzone";
import { SelectField } from "../components/ui/select-field";
import { DateField } from "../components/ui/date-field";
import { cn } from "../lib/utils";
import { t, useLanguageStore } from "../lib/language";
import type { Appointment, VetClinic } from "@companion-ai/shared-types";
import {
  Brain,
  Building2,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  Eye,
  LayoutDashboard,
  LifeBuoy,
  House,
  Mail,
  MapPin,
  Megaphone,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Stethoscope,
  Trash2,
  User,
  X,
} from "lucide-react";
import { AlarmClock, ArrowRight, Ban, CalendarClock, CircleCheck, CirclePause, CircleX, FileText, IdCard, Power, Settings, ShieldCheck as ShieldCheckIcon, ShoppingBag as ShopBagIcon, Users } from "lucide-react";
import { AdminSupportSection } from "../components/admin/AdminSupportSection";
import { AdminAnnouncements } from "../components/admin/AdminAnnouncements";
import { AdminAiAudit, type ModelInfo } from "../components/admin/AdminAiAudit";
import { BioField, PROFILE_FIELD, ProfileDetailsCard, ProfileField, ProfileSummaryCard } from "../components/profile/ProfileLayout";
import { PhoneField, isValidPhone, normalizePhone } from "../components/ui/phone-field";
import { nameCaseOnInput } from "../lib/name-case";
import { AdminShopSection, shopAttentionCount } from "../components/shop/AdminShopSection";
import { ShieldCheck as VcslShield, RefreshCw as VcslRefreshIcon, FileImage as VcslCertIcon } from "lucide-react";
import { confirmAction, fill } from "../components/ConfirmHost";

const ADMIN_PROFILE_KEY = "companion_ai_admin_profile";

/**
 * Admin workspace.
 *
 *   Dashboard      platform KPIs, one "needs attention" queue, capacity, activity
 *   Approvals      veterinarian sign-ups and clinic requests (Pending / Decided)
 *   Veterinarians  the roster; "Add veterinarian" opens a form in place
 *   Clinics        clinics, their doctors and bookable slots
 *   Support        tickets raised by owners and vets
 *   Announcements  broadcast messages shown on dashboards
 *   AI & audit     live model metrics, prediction feedback, audit trail
 *   Profile        the admin's own account
 */
const ADMIN_SECTIONS = ["overview", "approvals", "veterinarians", "clinics", "stays", "shop", "support", "announcements", "ai-insights", "profile"] as const;
type AdminSection = (typeof ADMIN_SECTIONS)[number];

// ApprovalItem, Ticket and AuditEntry now come from ../lib/admin-api — the
// shapes are owned by admin-service rather than redeclared per page.

interface AdminProfile {
  name: string;
  email: string;
  phone: string;
  designation: string;
  bio: string;
  photoDataUrl: string;
}

interface ClinicDraft {
  name: string;
  address: string;
  phone: string;
  email: string;
  specializations: string;
  latitude: string;
  longitude: string;
  /** Gallery shown to owners on the clinic page; the first is the cover. */
  photos: string[];
  /** Weekly opening hours; null = not given. */
  openingHours: OpeningHours | null;
}

const EMPTY_CLINIC_DRAFT: ClinicDraft = { name: "", address: "", phone: "", email: "", specializations: "", latitude: "", longitude: "", photos: [], openingHours: null };

/** Photos plus the small list thumbnail derived from the cover ("" clears it). */
async function photoFields(photos: string[]): Promise<{ photos: string[]; thumbnail: string }> {
  return { photos, thumbnail: photos[0] ? await makeThumbnail(photos[0]) : "" };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const role = getVerifiedRole();
  const defaultAdminName = getProfileNameForRole("admin", "Admin");
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);

  // Localize backend enum values so nothing renders as raw English in si/ta.
  const STATUS_KEY: Record<string, string> = {
    pending: "statusPending", approved: "statusApproved", rejected: "statusRejected",
    open: "statusOpen", "in-progress": "statusInProgress", resolved: "statusResolved",
  };
  const statusLabel = (status: string) => (STATUS_KEY[status] ? tr(STATUS_KEY[status]) : status);

  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  // Pet-stay listings awaiting approval + reported reviews, for the nav badge.
  const [boardingAttention, setBoardingAttention] = useState(0);
  useEffect(() => { boardingAttentionCount().then(setBoardingAttention).catch(() => undefined); }, []);
  // Deposit slips waiting to be checked.
  const [shopAttention, setShopAttention] = useState(0);
  useEffect(() => { shopAttentionCount().then(setShopAttention).catch(() => undefined); }, []);

  // ── Live platform data ──
  const [clinics, setClinics] = useState<VetClinic[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clinicsLoading, setClinicsLoading] = useState(true);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [feedbackSummary, setFeedbackSummary] = useState<FeedbackSummary | null>(null);

  const refreshClinics = useCallback(() => {
    setClinicsLoading(true);
    listClinics()
      .then(setClinics)
      .catch(() => toast({ title: tr("failedLoadClinics"), variant: "error" }))
      .finally(() => setClinicsLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    refreshClinics();
    listAllAppointments().then(setAppointments).catch(() => undefined);
  }, [refreshClinics]);

  // The AI model / ontology reference panels were removed. modelInfo is still
  // fetched because the operational snapshot's "AI Systems" tile reports
  // online/degraded from whether both models actually loaded.
  useEffect(() => {
    if (activeSection !== "ai-insights" && activeSection !== "overview") return;
    getModelInfo()
      .then((data) => setModelInfo((data as ModelInfo) ?? null))
      .catch(() => undefined);
    getFeedbackSummary()
      .then(setFeedbackSummary)
      .catch(() => undefined);
  }, [activeSection, language]);

  // ── Server-backed queues + audit trail (admin-service on :4006) ──
  // Previously localStorage-only, so a second administrator — or the same one
  // on another machine — saw an empty queue and no audit history.
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketsLoaded, setTicketsLoaded] = useState(false);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [auditLoaded, setAuditLoaded] = useState(false);

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementsLoaded, setAnnouncementsLoaded] = useState(false);

  const refreshAnnouncements = useCallback(async () => {
    const rows = await listAnnouncements(true).catch(() => [] as Announcement[]);
    setAnnouncements(rows);
    setAnnouncementsLoaded(true);
  }, []);

  useEffect(() => { void refreshAnnouncements(); }, [refreshAnnouncements]);

  const refreshAdminQueues = useCallback(async () => {
    const [nextApprovals, nextTickets, nextAudit] = await Promise.all([
      listApprovals().catch(() => [] as ApprovalItem[]),
      listTickets().catch(() => [] as Ticket[]),
      listAudit(200).catch(() => [] as AuditEntry[]),
    ]);
    setApprovals(nextApprovals);
    setTickets(nextTickets);
    setTicketsLoaded(true);
    setAuditLog(nextAudit);
    setAuditLoaded(true);
  }, []);

  useEffect(() => { void refreshAdminQueues(); }, [refreshAdminQueues]);

  // Fire-and-forget: an audit write must never block or fail the action it
  // records. Refresh afterwards so the trail reflects the server, not a guess.
  function audit(action: string, target: string) {
    recordAudit(action, target)
      .then((entry) => setAuditLog((prev) => [entry, ...prev].slice(0, 200)))
      .catch(() => undefined);
  }

  // ── Veterinarians (managed accounts, server-backed) ──
  // The roster is auth-service's list of role=vet accounts. It used to be a
  // localStorage mirror, so a second admin — or the same admin on another
  // machine — saw an empty list even though the accounts existed.
  const [veterinarians, setVeterinarians] = useState<ManagedUser[]>([]);
  const [editingVetId, setEditingVetId] = useState<string | null>(null);
  const [editingVetDraft, setEditingVetDraft] = useState<ManagedUser | null>(null);
  // Vet whose photo is being changed from the card's camera button.
  const [photoVetId, setPhotoVetId] = useState<string | null>(null);
  // VCSL register copy (automatic vet verification) and a certificate being viewed.
  const [vcsl, setVcsl] = useState<VcslRegisterStatus | null>(null);
  const [certView, setCertView] = useState<{ name: string; image: string | null } | null>(null);
  const [savingVetPhoto, setSavingVetPhoto] = useState(false);
  const [vetDraft, setVetDraft] = useState({
    doctorRegistrationNumber: "", name: "", age: "", email: "", phone: "",
    gender: "", dateOfBirth: "", specialization: "", address: "", photoDataUrl: "", initialPassword: "",
  });

  const refreshVeterinarians = useCallback(async () => {
    const rows = await listUsersByRole("veterinarian").catch(() => [] as ManagedUser[]);
    setVeterinarians(rows);
  }, []);

  useEffect(() => { void refreshVeterinarians(); }, [refreshVeterinarians]);

  // ── Clinic management drafts ──
  const [showAddClinic, setShowAddClinic] = useState(false);
  const [clinicDraft, setClinicDraft] = useState<ClinicDraft>(EMPTY_CLINIC_DRAFT);
  const [editingClinicId, setEditingClinicId] = useState<string | null>(null);
  const [editingClinicDraft, setEditingClinicDraft] = useState<ClinicDraft & { isOpen: boolean }>({ ...EMPTY_CLINIC_DRAFT, isOpen: true });
  const [editingPhotosLoading, setEditingPhotosLoading] = useState(false);
  const [surgeonDraftByClinic, setSurgeonDraftByClinic] = useState<Record<string, { name: string; specialization: string; userId: string }>>({});
  const [editingSurgeonId, setEditingSurgeonId] = useState<string | null>(null);
  const [editingSurgeonDraft, setEditingSurgeonDraft] = useState({ name: "", specialization: "" });
  const [savingClinic, setSavingClinic] = useState(false);
  const [locatingClinic, setLocatingClinic] = useState(false);
  const [geocodeTarget, setGeocodeTarget] = useState<"create" | "edit" | null>(null);
  const [geocodeMatches, setGeocodeMatches] = useState<GeocodeMatch[]>([]);

  // ── Admin profile ──
  const [adminProfile, setAdminProfile] = useState<AdminProfile>(() => {
    const stored = loadJson<Partial<AdminProfile> | null>(ADMIN_PROFILE_KEY, null);
    return {
      name: stored?.name ?? defaultAdminName,
      email: stored?.email ?? "",
      phone: stored?.phone ?? "",
      designation: stored?.designation ?? "",
      bio: stored?.bio ?? "",
      photoDataUrl: stored?.photoDataUrl ?? "",
    };
  });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  // What the server last returned, so Cancel can put the form back.
  const [savedAdminProfile, setSavedAdminProfile] = useState<AdminProfile | null>(null);
  const [adminLastLogin, setAdminLastLogin] = useState<string | undefined>(undefined);
  const [profileErrors, setProfileErrors] = useState<{ name?: string; phone?: string }>({});

  // The server (auth-service User record) is the source of truth for the admin
  // profile. The "designation" maps to the generic `specialization` title field.
  // localStorage is only a render cache.
  useEffect(() => {
    let active = true;
    const token = getAccessToken();
    if (!token) return;

    setProfileLoading(true);
    getMyProfile(token)
      .then((remote) => {
        if (!active) return;
        const normalized: AdminProfile = {
          name: remote.displayName || defaultAdminName,
          email: remote.email || "",
          phone: remote.phoneNumber || "",
          designation: remote.specialization || "",
          bio: remote.bio || "",
          photoDataUrl: remote.photoURL || "",
        };
        setAdminProfile(normalized);
        setSavedAdminProfile(normalized);
        setAdminLastLogin(remote.lastLoginAt);
        localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(normalized));
        saveProfileName(normalized.name, "admin");
      })
      .catch((err: Error) => {
        if (active) toast({ title: tr("failedLoadProfile"), description: err.message, variant: "error" });
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [confirmingSignOut, setConfirmingSignOut] = useState(false);

  // ── Derived, real stats ──
  const activeClinicCount = clinics.filter((clinic) => clinic.isOpen !== false).length;
  const activeVetCount = veterinarians.filter((vet) => vet.status === "active").length;
  // Clinic-facing doctor listings across every clinic (a different concept from
  // the login accounts counted above; a listing may or may not be linked to one).
  const clinicDoctorCount = clinics.reduce((total, clinic) => total + (clinic.surgeons?.length ?? 0), 0);
  const cancellationRate = useMemo(() => {
    if (!appointments.length) return 0;
    const cancelled = appointments.filter((a) => a.status === "cancelled").length;
    return Math.round((cancelled / appointments.length) * 1000) / 10;
  }, [appointments]);
  const openApprovals = approvals.filter((item) => item.status === "pending").length;
  const aiOnline = Boolean(modelInfo?.condition_model_loaded && modelInfo?.risk_model_loaded);

  const clinicUtilization = useMemo(
    () =>
      clinics.map((clinic) => {
        const slots = clinic.surgeons.flatMap((surgeon) => surgeon.availableSlots ?? []);
        const booked = slots.filter((slot) => slot.isBooked).length;
        return { id: clinic.id, name: clinic.name, booked, total: slots.length };
      }),
    [clinics],
  );

  const displayName = adminProfile.name.trim() || defaultAdminName;
  const firstName = displayName.trim().split(/\s+/)[0] || "Admin";

  const openTicketCount = tickets.filter((ticket) => ticket.status !== "resolved").length;
  const sidebarItems: Array<{ id: AdminSection; label: string; shortLabel?: string; icon: typeof User; badge?: number }> = [
    { id: "overview", label: tr("navOverview"), icon: LayoutDashboard },
    { id: "approvals", label: tr("approvals"), icon: ClipboardCheck, badge: openApprovals },
    { id: "veterinarians", label: tr("veterinarians"), shortLabel: tr("vetsShort"), icon: Stethoscope },
    { id: "clinics", label: tr("clinics"), icon: Building2 },
    { id: "stays", label: tr("navStays"), icon: House, badge: boardingAttention },
    { id: "shop", label: tr("navShop"), icon: ShopBagIcon, badge: shopAttention },
    { id: "support", label: tr("navSupport"), icon: LifeBuoy, badge: openTicketCount },
    { id: "announcements", label: tr("navAnnouncements"), icon: Megaphone },
    { id: "ai-insights", label: tr("navAiAudit"), icon: Brain },
    { id: "profile", label: tr("profile"), icon: User },
  ];

  const headerTitle = sidebarItems.find((item) => item.id === activeSection)?.label ?? tr("navOverview");

  // Section lives in the URL so the PWA's back gesture walks sections rather
  // than dropping the admin out of the dashboard entirely.
  const { selectTab } = useTabRoute<AdminSection>({
    basePath: "/admin-dashboard",
    tabs: ADMIN_SECTIONS,
    defaultTab: "overview",
    activeTab: activeSection,
    setActiveTab: setActiveSection,
  });

  function handleSelectSection(section: AdminSection) {
    selectTab(section);
    
  }

  // Confirm first — an unsaved approval or ticket reply should not be lost to a
  // stray click on the sidebar.
  function performLogout() {
    logout();
    navigate("/auth/login", { replace: true });
  }

  function handleLogout() {
    setConfirmingSignOut(true);
  }

  // ── Approvals / tickets / broadcast ──
  // The vet sign-up whose full details are open for review.
  const [reviewingApprovalId, setReviewingApprovalId] = useState<string | null>(null);
  const [approvalTab, setApprovalTab] = useState<"pending" | "decided">("pending");
  const [vetFilter, setVetFilter] = useState<"all" | "active" | "pending" | "inactive">("all");
  const [vetSearch, setVetSearch] = useState("");
  const [vetSpec, setVetSpec] = useState<string>("all");
  const [vetDetails, setVetDetails] = useState<ManagedUser | null>(null);
  const [approvalType, setApprovalType] = useState<"all" | "clinic" | "veterinarian">("all");
  const [approvalSearch, setApprovalSearch] = useState("");
  const [clinicSearch, setClinicSearch] = useState("");
  const [clinicStatus, setClinicStatus] = useState<"all" | "active" | "inactive">("all");
  const [clinicSpec, setClinicSpec] = useState<string>("all");
  // The clinic whose doctors & slots are open below its row.
  const [expandedClinicId, setExpandedClinicId] = useState<string | null>(null);
  const [addingVet, setAddingVet] = useState(false);
  const reviewingApproval = approvals.find((a) => a.id === reviewingApprovalId) ?? null;
  const reviewingVet = reviewingApproval?.subjectUid
    ? veterinarians.find((vet) => vet.id === reviewingApproval.subjectUid) ?? null
    : null;

  function openApprovalDetails(id: string) {
    setReviewingApprovalId(id);
    // The roster loads once on mount; a vet who signed up since isn't in it yet.
    void refreshVeterinarians();
  }

  async function decideFromDetails(decision: "approved" | "rejected") {
    if (!reviewingApproval) return;
    if (await handleApprovalDecision(reviewingApproval.id, decision)) setReviewingApprovalId(null);
  }

  async function handleApprovalDecision(id: string, decision: "approved" | "rejected") {
    const item = approvals.find((a) => a.id === id);
    const name = item?.name || tr("veterinarian");
    const ok = await confirmAction(decision === "approved"
      ? { tone: "success", title: fill(tr("cfApproveTitle"), { name }), description: tr(item?.type === "clinic" ? "cfApproveClinicDesc" : "cfApproveVetDesc"), confirmLabel: tr("approve") }
      : { tone: "danger", title: fill(tr("cfRejectTitle"), { name }), description: tr("cfRejectDesc"), confirmLabel: tr("reject") });
    if (!ok) return false;
    try {
      const updated = await decideApproval(id, decision);
      setApprovals((prev) => prev.map((a) => (a.id === id ? updated : a)));
      if (item) audit(decision === "approved" ? tr("approve") : tr("reject"), item.name);
      // A vet sign-up decision changes that account's status in the roster.
      if (item?.type === "veterinarian") void refreshVeterinarians();
      return true;
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
      return false;
    }
  }

  /**
   * Look the coordinates up from the address that was typed.
   *
   * This is the right default. "Use my location" only fits an administrator
   * standing inside the clinic they are registering; used from anywhere else it
   * silently files the clinic at the administrator's own position, which is how
   * a Colombo clinic came to sit in Warakapola.
   */
  async function findCoordsFromAddress(target: "create" | "edit") {
    const draft = target === "create" ? clinicDraft : editingClinicDraft;
    const query = [draft.name, draft.address].filter(Boolean).join(", ").trim();
    if (query.length < 3) {
      toast({ title: tr("enterAddressFirst"), variant: "error" });
      return;
    }
    setGeocodeTarget(target);
    setGeocodeMatches([]);
    try {
      const matches = await geocodeAddress(query);
      if (matches.length === 0) {
        // Business names are usually not in the map data; a town or street is.
        const fallback = await geocodeAddress(draft.address || draft.name);
        if (fallback.length === 0) {
          toast({ title: tr("addressNotFound"), description: tr("addressNotFoundHint"), variant: "error" });
          setGeocodeTarget(null);
          return;
        }
        setGeocodeMatches(fallback);
        return;
      }
      setGeocodeMatches(matches);
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
      setGeocodeTarget(null);
    }
  }

  function applyGeocodeMatch(match: { label: string; latitude: number; longitude: number }) {
    const lat = match.latitude.toFixed(6);
    const lng = match.longitude.toFixed(6);
    if (geocodeTarget === "edit") {
      setEditingClinicDraft((d) => ({ ...d, latitude: lat, longitude: lng }));
    } else {
      setClinicDraft((d) => ({ ...d, latitude: lat, longitude: lng }));
    }
    setGeocodeTarget(null);
    setGeocodeMatches([]);
    toast({ title: tr("locationCaptured"), description: `${lat}, ${lng}`, variant: "success" });
  }

  /**
   * Fill the latitude/longitude fields from the device's own position.
   *
   * Only correct when the administrator is physically at the clinic — the label
   * says so. Otherwise use the address lookup above.
   */
  function fillCoordsFromDevice(target: "create" | "edit") {
    if (!navigator.geolocation) {
      toast({ title: tr("locationUnavailable"), variant: "error" });
      return;
    }
    setLocatingClinic(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(6);
        const lng = position.coords.longitude.toFixed(6);
        if (target === "create") {
          setClinicDraft((d) => ({ ...d, latitude: lat, longitude: lng }));
        } else {
          setEditingClinicDraft((d) => ({ ...d, latitude: lat, longitude: lng }));
        }
        setLocatingClinic(false);
        toast({ title: tr("locationCaptured"), description: `${lat}, ${lng}`, variant: "success" });
      },
      () => {
        setLocatingClinic(false);
        toast({ title: tr("locationDenied"), variant: "error" });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // ── Clinic management (live API) ──
  async function handleCreateClinic() {
    if (!clinicDraft.name.trim() || !clinicDraft.address.trim()) {
      toast({ title: tr("missingFields"), variant: "error" });
      return;
    }
    setSavingClinic(true);
    try {
      await createClinic({
        name: clinicDraft.name.trim(),
        address: clinicDraft.address.trim(),
        phone: clinicDraft.phone.trim() || undefined,
        email: clinicDraft.email.trim() || undefined,
        specializations: clinicDraft.specializations.split(",").map((s) => s.trim()).filter(Boolean),
        latitude: Number.parseFloat(clinicDraft.latitude) || undefined,
        longitude: Number.parseFloat(clinicDraft.longitude) || undefined,
        isOpen: true,
        openingHours: clinicDraft.openingHours,
        ...(await photoFields(clinicDraft.photos)),
      });
      audit(tr("addClinic"), clinicDraft.name.trim());
      toast({ title: tr("clinicCreated"), variant: "success" });
      setClinicDraft(EMPTY_CLINIC_DRAFT);
      setShowAddClinic(false);
      refreshClinics();
    } catch (err) {
      toast({ title: err instanceof Error && err.message !== "Request failed" ? err.message : tr("actionFailed"), variant: "error" });
    } finally {
      setSavingClinic(false);
    }
  }

  function startClinicEdit(clinic: VetClinic) {
    setEditingClinicId(clinic.id);
    setEditingClinicDraft({
      name: clinic.name,
      address: clinic.address,
      phone: clinic.phone ?? "",
      email: clinic.email ?? "",
      specializations: (clinic.specializations ?? []).join(", "),
      latitude: String(clinic.latitude ?? ""),
      longitude: String(clinic.longitude ?? ""),
      isOpen: clinic.isOpen !== false,
      photos: [],
      openingHours: clinic.openingHours ?? null,
    });
    // Lists carry only the thumbnail; load the gallery for editing.
    setEditingPhotosLoading(true);
    getClinic(clinic.id)
      .then((full) => setEditingClinicDraft((d) => ({ ...d, photos: full.photos ?? [] })))
      .catch(() => undefined)
      .finally(() => setEditingPhotosLoading(false));
  }

  async function saveClinicEdit() {
    if (!editingClinicId) return;
    setSavingClinic(true);
    try {
      await updateClinic(editingClinicId, {
        name: editingClinicDraft.name.trim(),
        address: editingClinicDraft.address.trim(),
        phone: editingClinicDraft.phone.trim(),
        email: editingClinicDraft.email.trim(),
        specializations: editingClinicDraft.specializations.split(",").map((s) => s.trim()).filter(Boolean),
        latitude: Number.parseFloat(editingClinicDraft.latitude) || undefined,
        longitude: Number.parseFloat(editingClinicDraft.longitude) || undefined,
        isOpen: editingClinicDraft.isOpen,
        openingHours: editingClinicDraft.openingHours,
        // Never overwrite the gallery with an empty list if it had not finished loading.
        ...(editingPhotosLoading ? {} : await photoFields(editingClinicDraft.photos)),
      });
      audit(tr("editClinic"), editingClinicDraft.name);
      toast({ title: tr("clinicSaved"), variant: "success" });
      setEditingClinicId(null);
      refreshClinics();
    } catch (err) {
      toast({ title: err instanceof Error && err.message !== "Request failed" ? err.message : tr("actionFailed"), variant: "error" });
    } finally {
      setSavingClinic(false);
    }
  }

  async function handleDeleteClinic(clinic: VetClinic) {
    if (!(await confirmAction({ tone: "danger", title: fill(tr("cfDeleteClinicTitle"), { name: clinic.name }), description: tr("cfDeleteClinicDesc"), confirmLabel: tr("delete") }))) return;
    try {
      await deleteClinic(clinic.id);
      audit(tr("deleteClinic"), clinic.name);
      toast({ title: tr("clinicDeleted"), variant: "success" });
      refreshClinics();
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  async function handleAddSurgeon(clinic: VetClinic) {
    const draft = surgeonDraftByClinic[clinic.id];
    if (!draft?.name.trim()) {
      toast({ title: tr("missingFields"), variant: "error" });
      return;
    }
    try {
      await addSurgeon(clinic.id, {
        name: draft.name.trim(),
        specialization: draft.specialization.trim() || undefined,
        userId: draft.userId || undefined,
      });
      audit(tr("addSurgeonAction"), `${draft.name.trim()} → ${clinic.name}`);
      toast({ title: tr("surgeonAdded"), variant: "success" });
      setSurgeonDraftByClinic((prev) => ({ ...prev, [clinic.id]: { name: "", specialization: "", userId: "" } }));
      refreshClinics();
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  async function handleSaveSurgeonEdit(surgeonId: string) {
    const name = editingSurgeonDraft.name.trim();
    if (!name) {
      toast({ title: tr("missingFields"), variant: "error" });
      return;
    }
    try {
      await updateSurgeon(surgeonId, {
        name,
        specialization: editingSurgeonDraft.specialization.trim() || undefined,
      });
      audit(tr("edit"), name);
      setEditingSurgeonId(null);
      refreshClinics();
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  // Link an existing clinic listing to a veterinarian's login account.
  async function handleLinkSurgeonAccount(surgeonId: string, surgeonName: string, userId: string) {
    try {
      await updateSurgeon(surgeonId, { userId: userId || null });
      const vet = veterinarians.find((v) => v.id === userId);
      audit(userId ? tr("linkAccount") : tr("unlinkAccount"), vet ? `${surgeonName} ↔ ${vet.email}` : surgeonName);
      refreshClinics();
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  async function handleRemoveSurgeon(surgeonId: string, surgeonName: string) {
    if (!(await confirmAction({ tone: "danger", title: fill(tr("cfRemoveDoctorTitle"), { name: surgeonName }), description: tr("cfRemoveDoctorDesc"), confirmLabel: tr("cfRemoveLabel") }))) return;
    try {
      await deleteSurgeon(surgeonId);
      audit(tr("surgeonRemoved"), surgeonName);
      toast({ title: tr("surgeonRemoved"), variant: "success" });
      refreshClinics();
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
    }
  }

  // ── Veterinarian management ──
  async function handleAddVeterinarian() {
    const required = [
      vetDraft.doctorRegistrationNumber, vetDraft.name, vetDraft.age, vetDraft.email,
      vetDraft.phone, vetDraft.gender, vetDraft.dateOfBirth, vetDraft.specialization, vetDraft.initialPassword,
    ];
    if (required.some((field) => !field.trim())) {
      toast({ title: tr("missingFields"), variant: "error" });
      return;
    }
    const normalizedEmail = vetDraft.email.trim().toLowerCase();
    const normalizedRegNo = vetDraft.doctorRegistrationNumber.trim().toUpperCase();
    const duplicate = veterinarians.some(
      (vet) => vet.email.trim().toLowerCase() === normalizedEmail || vet.doctorRegistrationNumber.trim().toUpperCase() === normalizedRegNo,
    );
    if (duplicate) {
      toast({ title: tr("duplicateVet"), variant: "error" });
      return;
    }
    try {
      await registerUser({
        email: normalizedEmail,
        password: vetDraft.initialPassword,
        displayName: vetDraft.name.trim(),
        phoneNumber: vetDraft.phone.trim(),
        role: "veterinarian",
        mustChangePassword: true,
        doctorRegistrationNumber: normalizedRegNo,
        age: vetDraft.age.trim(),
        gender: vetDraft.gender.trim(),
        dateOfBirth: vetDraft.dateOfBirth,
        specialization: vetDraft.specialization.trim(),
        address: vetDraft.address.trim(),
        photoURL: vetDraft.photoDataUrl || undefined,
      });
    } catch (error: unknown) {
      toast({ title: tr("actionFailed"), description: error instanceof Error ? error.message : undefined, variant: "error" });
      return;
    }

    // Deliver credentials to the veterinarian ("email" via notification-service;
    // SMTP integration is a deployment concern — the payload is identical)
    void sendNotification({
      type: "vet_credentials",
      recipientEmail: normalizedEmail,
      subject: "Your SathSuwā veterinarian account",
      message: `Hello Dr. ${vetDraft.name.trim()}, an administrator created your SathSuwā account. Sign in with username ${normalizedEmail} and your temporary password, then set a new password when prompted.`,
      metadata: { username: normalizedEmail, registrationNumber: normalizedRegNo },
    }).catch(() => undefined);
    // Re-read the roster from auth-service rather than optimistically pushing a
    // client-built row — the server owns the id and the created timestamp.
    await refreshVeterinarians();
    audit(tr("addVet"), vetDraft.name.trim());
    setVetDraft({
      doctorRegistrationNumber: "", name: "", age: "", email: "", phone: "",
      gender: "", dateOfBirth: "", specialization: "", address: "", photoDataUrl: "", initialPassword: "",
    });
    toast({ title: tr("addVet"), description: normalizedEmail, variant: "success" });
    setAddingVet(false);
  }

  async function saveVetEdit() {
    if (!editingVetId || !editingVetDraft) return;
    if (!editingVetDraft.name.trim() || !editingVetDraft.phone.trim() || !editingVetDraft.specialization.trim()) {
      toast({ title: tr("missingFields"), variant: "error" });
      return;
    }
    try {
      // Status changes go through the activate toggle or the Approvals queue,
      // never a details edit (the server refuses to activate a pending vet here).
      const { status: _status, ...details } = editingVetDraft;
      const updated = await updateManagedUser(editingVetId, details);
      setVeterinarians((prev) => prev.map((vet) => (vet.id === editingVetId ? updated : vet)));
      audit(tr("edit"), updated.name);
      setEditingVetId(null);
      setEditingVetDraft(null);
    } catch (error: unknown) {
      toast({ title: tr("actionFailed"), description: error instanceof Error ? error.message : undefined, variant: "error" });
    }
  }

  // Saves (or, with "", removes) a vet's profile photo straight from the card.
  // It is the same photoURL the vet sets on their own Profile page.
  async function saveVetPhoto(id: string, dataUrl: string) {
    setSavingVetPhoto(true);
    try {
      const updated = await updateManagedUser(id, { photoDataUrl: dataUrl });
      setVeterinarians((prev) => prev.map((vet) => (vet.id === id ? updated : vet)));
      audit(dataUrl ? tr("changePhoto") : tr("removePhoto"), updated.name);
      setPhotoVetId(null);
    } catch (error: unknown) {
      toast({ title: tr("actionFailed"), description: error instanceof Error ? error.message : undefined, variant: "error" });
    } finally {
      setSavingVetPhoto(false);
    }
  }

  // Really removes the account. Recorded diagnoses are unaffected: they are
  // stored as text on the prediction document and the AI-vs-vet agreement
  // metric joins on that text, not on the vet's id. Use the status toggle
  // instead when the intent is to suspend rather than remove.
  async function handleDeleteVeterinarian(id: string, name: string) {
    if (!(await confirmAction({ tone: "danger", title: fill(tr("cfDeleteVetTitle"), { name }), description: tr("cfDeleteVetDesc"), confirmLabel: tr("delete") }))) return;
    try {
      await deleteManagedUser(id);
      setVeterinarians((prev) => prev.filter((vet) => vet.id !== id));
      audit(tr("delete"), name);
      toast({ title: tr("delete"), description: name, variant: "success" });
    } catch (error: unknown) {
      toast({ title: tr("actionFailed"), description: error instanceof Error ? error.message : undefined, variant: "error" });
    }
  }

  /** "Nimal Perera" → "Dr. Nimal Perera" in English (as on the vet dashboard); other languages as entered. */
  function drName(name: string) {
    return language === "en" && name && !/^dr\.?\s/i.test(name) ? `Dr. ${name}` : name;
  }

  function openVcslCertificate(vet: ManagedUser) {
    setCertView({ name: vet.name, image: null });
    getVcslCertificate(vet.id)
      .then((image) => setCertView({ name: vet.name, image }))
      .catch(() => { setCertView(null); toast({ title: tr("vcslCertLoadFailed"), variant: "error" }); });
  }

  /** Activate or deactivate a clinic from its row; asks first, as it changes what owners can book. */
  async function setClinicOpen(clinic: VetClinic, open: boolean) {
    const ok = await confirmAction(open
      ? { tone: "success", title: fill(tr("cfActivateClinicTitle"), { name: clinic.name }), description: tr("cfActivateClinicDesc"), confirmLabel: tr("activateAction") }
      : { tone: "danger", title: fill(tr("cfDeactivateClinicTitle"), { name: clinic.name }), description: tr("cfDeactivateClinicDesc"), confirmLabel: tr("deactivateAction") });
    if (!ok) return;
    try {
      await updateClinic(clinic.id, { isOpen: open });
      audit(open ? tr("activateAction") : tr("deactivateAction"), clinic.name);
      refreshClinics();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    }
  }

  async function toggleVeterinarianStatus(id: string) {
    const vet = veterinarians.find((v) => v.id === id);
    if (!vet) return;
    const next = vet.status === "active" ? "inactive" : "active";
    const ok = await confirmAction(next === "inactive"
      ? { tone: "danger", title: fill(tr("cfDeactivateTitle"), { name: vet.name }), description: tr("cfDeactivateDesc"), confirmLabel: tr("deactivateAction") }
      : { tone: "success", title: fill(tr("cfActivateTitle"), { name: vet.name }), description: tr("cfActivateDesc"), confirmLabel: tr("activateAction") });
    if (!ok) return;
    try {
      const updated = await updateManagedUser(id, { status: next });
      setVeterinarians((prev) => prev.map((v) => (v.id === id ? updated : v)));
      audit(next === "active" ? tr("activate") : tr("deactivate"), vet.name);
    } catch (error: unknown) {
      toast({ title: tr("actionFailed"), description: error instanceof Error ? error.message : undefined, variant: "error" });
    }
  }

  async function handleSaveProfile() {
    const errors = {
      name: adminProfile.name.trim() ? undefined : tr("pfErrName"),
      phone: !adminProfile.phone.trim() ? tr("pfErrPhone") : isValidPhone(normalizePhone(adminProfile.phone)) ? undefined : tr("errPhoneInvalid"),
    };
    setProfileErrors(errors);
    if (errors.name || errors.phone) return;
    const normalizedName = adminProfile.name.trim() || defaultAdminName;
    const nextProfile: AdminProfile = { ...adminProfile, name: normalizedName };

    const token = getAccessToken();
    if (!token) {
      setAdminProfile(nextProfile);
      localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(nextProfile));
      saveProfileName(normalizedName, "admin");
      toast({ title: tr("profileSaved"), variant: "success" });
      return;
    }

    try {
      setProfileSaving(true);
      const updated = await updateMyProfile(token, {
        displayName: normalizedName,
        phoneNumber: normalizePhone(nextProfile.phone),
        specialization: nextProfile.designation.trim(),
        bio: nextProfile.bio.trim(),
        photoURL: nextProfile.photoDataUrl || "",
      });
      const normalizedRemote: AdminProfile = {
        name: updated.displayName || normalizedName,
        email: updated.email || nextProfile.email,
        phone: updated.phoneNumber || "",
        designation: updated.specialization || "",
        bio: updated.bio || "",
        photoDataUrl: updated.photoURL || "",
      };
      setAdminProfile(normalizedRemote);
      setSavedAdminProfile(normalizedRemote);
      localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(normalizedRemote));
      saveProfileName(normalizedRemote.name, "admin");
      toast({ title: tr("pfSaved"), variant: "success" });
    } catch (err) {
      toast({ title: tr("failedSaveProfile"), description: (err as Error).message, variant: "error" });
    } finally {
      setProfileSaving(false);
    }
  }

  // ── Shared UI helpers ──
  const card = "rounded-2xl border border-border bg-surface p-5 shadow-xs";
  const inputClass = "h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-accent outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  };
  const hour = new Date().getHours();
  const greeting = tr(hour < 12 ? "goodMorning" : hour < 17 ? "goodAfternoon" : "goodEvening");
  const pendingApprovalItems = approvals.filter((item) => item.status === "pending");
  const decidedApprovalItems = approvals.filter((item) => item.status !== "pending");
  const vetQuery = vetSearch.trim().toLowerCase();
  const vetSpecializations = [...new Set(veterinarians.map((v) => v.specialization.trim()).filter(Boolean))].sort();
  const visibleVets = veterinarians.filter((vet) => {
    if (vetFilter !== "all" && vet.status !== vetFilter) return false;
    if (vetSpec !== "all" && vet.specialization.trim() !== vetSpec) return false;
    return !vetQuery || [vet.name, vet.email, vet.doctorRegistrationNumber].some((v) => (v || "").toLowerCase().includes(vetQuery));
  });
  const approvalFor = (vetId: string) => approvals.find((a) => a.subjectUid === vetId && a.status === "pending");




  if (role !== "admin") {
    navigate("/pets");
    return null;
  }

  return (
    <>
      <AppShell
        navItems={sidebarItems}
        activeId={activeSection}
        onNavigate={handleSelectSection}
        title={headerTitle}
        user={{ name: displayName, roleLabel: tr("administrator"), photoUrl: adminProfile.photoDataUrl || undefined }}
        onOpenProfile={() => handleSelectSection("profile")}
        onSignOut={handleLogout}
        headerActions={<NotificationCenter />}
      >

            {/* ─── Dashboard ─── */}
            {activeSection === "overview" && (
              <div className="space-y-5 animate-in">
                {/* Sun, sunset or moon by time of day, as on the owner and vet dashboards. */}
                <FeatureBanner
                  icon={timeOfDayIcon(hour).icon}
                  iconClassName={timeOfDayIcon(hour).className}
                  iconShape="circle"
                  title={`${greeting}, ${firstName}`}
                  subtitle={tr("adminDashSubtitle")}
                  tagline={[tr("adminTagline1"), tr("adminTagline2")]}
                />

                {/* Only when it needs someone: a healthy AI service is not news. */}
                {modelInfo && !aiOnline && (
                  <button type="button" onClick={() => handleSelectSection("ai-insights")} className="flex w-full items-center gap-3 rounded-2xl border border-warning/30 bg-warning-light px-4 py-3 text-left text-sm text-warning-fg">
                    <Brain className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 flex-1"><span className="font-semibold">{tr("aiSystems")}</span> · {tr("degradedStatus")}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                )}

                {/* Vet accounts and clinic doctors are different things: an
                    account can log in and record diagnoses, a clinic listing is
                    who patients book with. So both are surfaced. */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
                  <AdminStatCard tint="mint" icon={FileText} value={openApprovals} label={tr("pendingApprovals")} onClick={() => handleSelectSection("approvals")} />
                  <AdminStatCard tint="blue" icon={Stethoscope} value={activeVetCount} label={tr("activeVeterinarians")} onClick={() => handleSelectSection("veterinarians")} />
                  <AdminStatCard tint="lavender" icon={Building2} value={clinicsLoading ? "…" : activeClinicCount} label={tr("activeClinics")} hint={`${clinicDoctorCount} ${tr("clinicDoctors").toLowerCase()}`} onClick={() => handleSelectSection("clinics")} />
                  <AdminStatCard tint="peach" icon={Calendar} value={appointments.length} label={tr("totalBookings")} hint={`${cancellationRate}% ${tr("cancellationRate").toLowerCase()}`} />
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
                  <PlatformActivityChart appointments={appointments} />

                  <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
                    <header className="mb-4 flex items-center justify-between gap-3">
                      <h3 className="flex items-center gap-2.5 text-[16px] font-bold text-[#0e3b43] dark:text-accent">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Building2 className="h-5 w-5" /></span>
                        {tr("clinicCapacity")}
                      </h3>
                      {clinicUtilization.length > 0 && (
                        <button type="button" onClick={() => handleSelectSection("clinics")} className="inline-flex items-center gap-1 py-2 text-sm font-semibold text-primary hover:underline">
                          {tr("viewAll")}<ChevronRight className="h-4 w-4" />
                        </button>
                      )}
                    </header>
                    {clinicUtilization.length === 0 ? (
                      clinicsLoading
                        ? <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
                        : <p className="text-sm text-accent-subtle">{tr("noClinicsYet")}</p>
                    ) : (
                      <ul className="space-y-4">
                        {[...clinicUtilization].sort((a, b) => b.total - a.total).slice(0, 4).map((clinic) => {
                          const pct = clinic.total ? Math.round((clinic.booked / clinic.total) * 100) : 0;
                          return (
                            <li key={clinic.id} className="flex items-center gap-3">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-[#0e4c5f] dark:text-accent-muted"><Building2 className="h-5 w-5" /></span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-3 text-sm">
                                  <span className="truncate font-medium text-accent">{clinic.name}</span>
                                  <span className="shrink-0 text-xs tabular-nums text-accent-subtle">{clinic.booked}/{clinic.total} {tr("slotsBooked")}</span>
                                </div>
                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-tertiary">
                                  <div className={cn("h-full rounded-full", pct >= 85 ? "bg-danger" : pct >= 60 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.max(pct, clinic.booked ? 3 : 0)}%` }} />
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                  <QuickAction tint="mint" icon={FileText} title={tr("qaReviewApprovals")} desc={tr("qaPendingN").replace("{n}", String(openApprovals))} onClick={() => handleSelectSection("approvals")} />
                  <QuickAction tint="blue" icon={Stethoscope} title={tr("qaManageVets")} desc={tr("qaManageVetsDesc")} onClick={() => handleSelectSection("veterinarians")} />
                  <QuickAction tint="lavender" icon={Building2} title={tr("qaManageClinics")} desc={tr("qaManageClinicsDesc")} onClick={() => handleSelectSection("clinics")} />
                  <QuickAction tint="peach" icon={LifeBuoy} title={tr("navSupport")} desc={tr("qaSupportDesc").replace("{n}", String(openTicketCount))} onClick={() => handleSelectSection("support")} />
                  <QuickAction tint="mint" icon={Megaphone} title={tr("qaAnnounce")} desc={tr("qaAnnounceDesc")} onClick={() => handleSelectSection("announcements")} />
                </div>
              </div>
            )}

            {/* ─── Approvals (Veterinary Approvals design) ─── */}
            {activeSection === "approvals" && (() => {
              const base = approvalTab === "pending" ? pendingApprovalItems : decidedApprovalItems;
              const q = approvalSearch.trim().toLowerCase();
              const shownApprovals = base.filter((item) => {
                if (approvalType !== "all" && item.type !== approvalType) return false;
                if (!q) return true;
                const vet = item.subjectUid ? veterinarians.find((v) => v.id === item.subjectUid) : undefined;
                return [item.name, item.notes, vet?.email, vet?.doctorRegistrationNumber].some((v) => (v || "").toLowerCase().includes(q));
              });
              return (
                <div className="space-y-4 animate-in">
                  <FeatureBanner icon={ClipboardCheck} title={tr("approvals")} subtitle={tr("approvalsSubtitle")} />

                  {/* Pending / Decided */}
                  <div role="tablist" className="inline-flex gap-1 rounded-full border border-[#e3efea] bg-surface p-1 shadow-xs dark:border-border">
                    {([["pending", tr("tabPending"), pendingApprovalItems.length], ["decided", tr("tabDecided"), decidedApprovalItems.length]] as const).map(([value, label, count]) => {
                      const active = approvalTab === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setApprovalTab(value)}
                          className={cn("inline-flex h-11 items-center gap-2.5 rounded-full px-6 text-[15px] font-semibold transition-colors", active ? "bg-[#1b6f5e] text-white shadow-sm dark:bg-primary" : "text-[#0e3b43] hover:bg-surface-secondary dark:text-accent")}
                        >
                          {label}
                          <span className={cn("flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums", active ? "bg-white/25" : "bg-surface-secondary")}>{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <FilterBar>
                    <FilterSelect
                      label={tr("allTypes")}
                      value={approvalType}
                      onChange={setApprovalType}
                      options={[
                        { value: "all", label: tr("allTypes") },
                        { value: "clinic", label: tr("clinicsWord") },
                        { value: "veterinarian", label: tr("veterinarians") },
                      ]}
                    />
                    {([["clinic", Building2, tr("clinicsWord")], ["veterinarian", Stethoscope, tr("veterinarians")]] as const).map(([value, Icon, label]) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={approvalType === value}
                        onClick={() => setApprovalType(approvalType === value ? "all" : value)}
                        className={cn("inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors", approvalType === value ? "border-primary bg-primary/[0.08] text-[#1b6f5e] dark:text-primary" : "border-[#dfece7] bg-surface text-[#0e3b43] hover:border-primary/40 dark:border-border dark:text-accent")}
                      >
                        <Icon className="h-5 w-5 text-[#1d8a76] dark:text-primary" />{label}
                      </button>
                    ))}
                    <SearchInput value={approvalSearch} onChange={setApprovalSearch} placeholder={tr("searchApprovalsPh")} className="ml-auto w-full sm:w-80" />
                  </FilterBar>

                  {shownApprovals.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-surface shadow-xs">
                      {base.length === 0
                        ? approvalTab === "pending"
                          ? <EmptyState icon={ClipboardCheck} title={tr("noPendingApprovals")} description={tr("noPendingApprovalsDesc")} />
                          : <EmptyState icon={ClipboardCheck} title={tr("noDecidedApprovals")} />
                        : <EmptyState icon={ClipboardCheck} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
                    </div>
                  ) : (
                    <ul className="space-y-4">
                      {shownApprovals.map((item) => {
                        const isClinic = item.type === "clinic";
                        const vet = item.subjectUid ? veterinarians.find((v) => v.id === item.subjectUid) : undefined;
                        const TypeIcon = isClinic ? Building2 : Stethoscope;
                        return (
                          <li key={item.id} className="grid gap-5 rounded-[18px] border border-[#e3efea] bg-surface p-5 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1.05fr)_auto] lg:items-center">
                            {/* What is being requested */}
                            <div className="flex min-w-0 items-start gap-4">
                              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#e6f4ee] text-[#1d8a76] dark:bg-primary/15 dark:text-primary"><TypeIcon className="h-7 w-7" strokeWidth={1.75} /></span>
                              <div className="min-w-0">
                                <span className="inline-flex rounded-md bg-[#e6f4ee] px-2 py-0.5 text-xs font-semibold text-[#17734f] dark:bg-primary/15 dark:text-primary">{isClinic ? tr("clinic") : tr("veterinarian")}</span>
                                <p className="mt-1.5 truncate text-[17px] font-bold text-[#0e3b43] dark:text-accent">{isClinic ? item.name : drName(item.name)}</p>
                                {!isClinic && <p className="text-[13px] text-accent-subtle">{vet?.specialization || tr("veterinarian")}</p>}
                                {vet?.address ? <p className="mt-1.5 flex items-center gap-2 text-[13px] text-[#4b6475] dark:text-accent-muted"><MapPin className="h-4 w-4 shrink-0" />{vet.address}</p> : null}
                                <p className="mt-1.5 flex items-center gap-2 text-[13px] text-[#4b6475] dark:text-accent-muted"><Calendar className="h-4 w-4 shrink-0" />{tr("requestedOn").replace("{date}", formatDate(item.submittedAt))}</p>
                              </div>
                            </div>

                            {/* Who sent it */}
                            <div className="min-w-0 space-y-1.5 border-[#e3efea] text-[13px] dark:border-border lg:border-l lg:pl-6">
                              <p className="flex items-center gap-2 text-accent-subtle"><User className="h-4 w-4" />{tr("submittedBy")}</p>
                              <p className="truncate text-[15px] font-semibold text-[#0e3b43] dark:text-accent">{vet ? drName(vet.name) : item.submittedBy || item.name}</p>
                              {vet?.phone ? <p className="flex items-center gap-2 text-[#4b6475] dark:text-accent-muted"><Phone className="h-4 w-4 shrink-0" />{vet.phone}</p> : null}
                              {vet?.email ? <p className="flex items-center gap-2 truncate text-[#4b6475] dark:text-accent-muted"><Mail className="h-4 w-4 shrink-0" />{vet.email}</p> : null}
                            </div>

                            {/* What they sent with it */}
                            <div className="flex min-w-0 items-start gap-3 rounded-2xl bg-[#eef8f4] p-4 dark:bg-surface-secondary">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1d8a76] dark:bg-surface dark:text-primary"><FileText className="h-5 w-5" /></span>
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-[#1b6f5e] dark:text-primary">{tr("documentsLabel")}</p>
                                <p className="mt-1 text-[13px] text-[#4b6475] dark:text-accent-muted">
                                  {isClinic
                                    ? item.notes || tr("noDocuments")
                                    : [vet?.doctorRegistrationNumber ? tr("regNoLabel").replace("{n}", vet.doctorRegistrationNumber) : null, vet?.hasVcslCertificate ? tr("vcslCertificateTitle") : null].filter(Boolean).join(" · ") || item.notes || tr("noDocuments")}
                                </p>
                                {!isClinic && item.subjectUid ? (
                                  <button type="button" onClick={() => openApprovalDetails(item.id)} className="mt-2 inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-[#1b6f5e] hover:underline dark:text-primary">{tr("viewDocuments")}<ArrowRight className="h-4 w-4" /></button>
                                ) : null}
                              </div>
                            </div>

                            {/* Decision */}
                            <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:flex-col lg:items-stretch lg:border-l lg:border-[#e3efea] lg:pl-5 dark:lg:border-border">
                              {item.status === "pending" ? (
                                <>
                                  <Button variant="success" className="h-11 min-w-[128px] rounded-xl" onClick={() => void handleApprovalDecision(item.id, "approved")}><CircleCheck />{tr("approve")}</Button>
                                  <Button variant="dangerOutline" className="h-11 min-w-[128px] rounded-xl" onClick={() => void handleApprovalDecision(item.id, "rejected")}><X />{tr("reject")}</Button>
                                </>
                              ) : (
                                <StatusChip tone={item.status === "approved" ? "success" : "danger"} className="justify-center px-4 py-1.5 text-[13px]">{statusLabel(item.status)}</StatusChip>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <InfoBar>{tr("approvalsInfoBar")}</InfoBar>
                </div>
              );
            })()}

            {/* ─── Support tickets ─── */}
            {activeSection === "support" && (
              <AdminSupportSection
                tickets={ticketsLoaded ? tickets : null}
                onUpdated={(updated) => setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))}
                onAudit={audit}
              />
            )}

            {/* ─── Announcements ─── */}
            {activeSection === "stays" && <AdminBoardingSection onAttentionChange={setBoardingAttention} />}
            {activeSection === "shop" && <AdminShopSection onAttentionChange={setShopAttention} />}

            {activeSection === "announcements" && (
              <AdminAnnouncements announcements={announcementsLoaded ? announcements : null} onChanged={refreshAnnouncements} onAudit={audit} />
            )}

            {/* ─── Clinics (Veterinary Clinic Management design) ─── */}
            {activeSection === "clinics" && (() => {
              const q = clinicSearch.trim().toLowerCase();
              const specs = [...new Set(clinics.flatMap((c) => c.specializations ?? []))].sort();
              const shownClinics = clinics.filter((c) => {
                if (clinicStatus === "active" && c.isOpen === false) return false;
                if (clinicStatus === "inactive" && c.isOpen !== false) return false;
                if (clinicSpec !== "all" && !(c.specializations ?? []).includes(clinicSpec)) return false;
                return !q || [c.name, c.address, c.phone, c.email, ...c.surgeons.map((sg) => sg.name)].some((v) => (v || "").toLowerCase().includes(q));
              });
              const pendingClinicRequests = pendingApprovalItems.filter((a) => a.type === "clinic").length;
              return (
              <div className="space-y-4 animate-in">
                <AdminPageHeader
                  icon={Building2}
                  title={tr("clinics")}
                  subtitle={tr("clinicsBannerSubtitle")}
                  action={
                    <Button className="h-12 rounded-full px-6 text-[15px]" variant={showAddClinic ? "secondary" : "default"} onClick={() => setShowAddClinic((v) => !v)}>
                      {showAddClinic ? <X /> : <Plus />}{showAddClinic ? tr("cancel") : tr("addClinic")}
                    </Button>
                  }
                />

                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <AdminStatCard tint="mint" icon={Building2} value={clinicsLoading ? "…" : clinics.length} label={tr("totalClinics")} onClick={() => setClinicStatus("all")} />
                  <AdminStatCard tint="mint" icon={CircleCheck} value={clinicsLoading ? "…" : activeClinicCount} label={tr("activeClinics")} onClick={() => setClinicStatus("active")} />
                  <AdminStatCard tint="sun" icon={CirclePause} value={pendingClinicRequests} label={tr("filterPendingApproval")} onClick={() => handleSelectSection("approvals")} />
                  <AdminStatCard tint="rose" icon={CircleX} value={clinicsLoading ? "…" : clinics.length - activeClinicCount} label={tr("inactive")} onClick={() => setClinicStatus("inactive")} />
                </div>

                <ClinicReviewModeration />

                {showAddClinic && (
                  <div className={cn(card, "border-primary/40")}>
                    <p className="text-[13px] font-semibold text-accent dark:text-white">{tr("addClinic")}</p>
                    <p className="mt-0.5 text-xs text-accent-subtle">{tr("newClinicHint")}</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div><Label className="text-xs">{tr("name")} *</Label><input className={cn(inputClass, "mt-1")} value={clinicDraft.name} onChange={(e) => setClinicDraft((d) => ({ ...d, name: e.target.value }))} /></div>
                      <div><Label className="text-xs">{tr("address")} *</Label><input className={cn(inputClass, "mt-1")} value={clinicDraft.address} onChange={(e) => setClinicDraft((d) => ({ ...d, address: e.target.value }))} /></div>
                      <div><Label className="text-xs">{tr("phone")}</Label><input className={cn(inputClass, "mt-1")} value={clinicDraft.phone} onChange={(e) => setClinicDraft((d) => ({ ...d, phone: e.target.value }))} /></div>
                      <div><Label className="text-xs">{tr("email")}</Label><input className={cn(inputClass, "mt-1")} value={clinicDraft.email} onChange={(e) => setClinicDraft((d) => ({ ...d, email: e.target.value }))} /></div>
                      <div><Label className="text-xs">{tr("specialization")}</Label><input className={cn(inputClass, "mt-1")} placeholder={tr("specializationPlaceholder")} value={clinicDraft.specializations} onChange={(e) => setClinicDraft((d) => ({ ...d, specializations: e.target.value }))} /></div>
                      <div className="grid grid-cols-2 gap-2">
                        {/* Placeholders are marked as examples: they previously
                            showed bare Colombo coordinates, which were copied in
                            verbatim and put a Kurunegala clinic 93 km away. */}
                        <div><Label className="text-xs">{tr("latitude")}</Label><input className={cn(inputClass, "mt-1")} placeholder="e.g. 7.4863" value={clinicDraft.latitude} onChange={(e) => setClinicDraft((d) => ({ ...d, latitude: e.target.value }))} /></div>
                        <div><Label className="text-xs">{tr("longitude")}</Label><input className={cn(inputClass, "mt-1")} placeholder="e.g. 80.3647" value={clinicDraft.longitude} onChange={(e) => setClinicDraft((d) => ({ ...d, longitude: e.target.value }))} /></div>
                      </div>
                      <div className="col-span-full">
                        <div className="flex flex-wrap gap-2">
                          {/* Address lookup first: it is right wherever the
                              administrator happens to be sitting. */}
                          <Button size="sm" onClick={() => findCoordsFromAddress("create")} disabled={geocodeTarget === "create"}>
                            <MapPin className="h-3 w-3" />
                            {geocodeTarget === "create" ? tr("locating") : tr("findFromAddress")}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => fillCoordsFromDevice("create")} disabled={locatingClinic}>
                            {locatingClinic ? tr("locating") : tr("useMyLocationHere")}
                          </Button>
                        </div>
                        {geocodeTarget === "create" && geocodeMatches.length > 0 && (
                          <div className="mt-2 space-y-1 rounded-lg border border-border/70 bg-surface-secondary p-2 dark:border-neutral-800 dark:bg-neutral-900/50">
                            <p className="text-xs font-medium text-accent-subtle">{tr("pickCorrectPlace")}</p>
                            {geocodeMatches.map((match) => (
                              <button
                                key={`${match.latitude},${match.longitude}`}
                                type="button"
                                onClick={() => applyGeocodeMatch(match)}
                                className="block w-full rounded-md px-2 py-1.5 text-left text-xs text-accent transition hover:bg-surface-tertiary dark:text-neutral-200 dark:hover:bg-neutral-800"
                              >
                                {match.label}
                              </button>
                            ))}
                          </div>
                        )}
                        <p className="mt-1 text-xs text-accent-faint">{tr("coordsMustMatchAddress")}</p>
                      </div>
                      <div className="col-span-full">
                        <Label className="text-xs">{tr("clinicPhotos")}</Label>
                        <p className="mb-2 text-xs text-accent-subtle">{tr("clinicPhotosHint")}</p>
                        <PhotoListInput value={clinicDraft.photos} onChange={(photos) => setClinicDraft((d) => ({ ...d, photos }))} max={6} cover />
                      </div>
                      <div className="col-span-full">
                        <Label className="text-xs">{tr("openingHours")}</Label>
                        <div className="mt-1"><OpeningHoursEditor value={clinicDraft.openingHours} onChange={(openingHours) => setClinicDraft((d) => ({ ...d, openingHours }))} /></div>
                      </div>
                    </div>
                    <Button className="mt-3" onClick={handleCreateClinic} disabled={savingClinic}>{savingClinic ? "..." : tr("save")}</Button>
                  </div>
                )}

                <FilterBar>
                  <SearchInput value={clinicSearch} onChange={setClinicSearch} placeholder={tr("searchClinicsAdminPh")} className="min-w-0 flex-1 basis-64 lg:max-w-[480px]" />
                  <FilterSelect
                    label={tr("status")}
                    value={clinicStatus}
                    onChange={setClinicStatus}
                    options={[{ value: "all", label: tr("allStatuses") }, { value: "active", label: tr("active") }, { value: "inactive", label: tr("inactive") }]}
                  />
                  <FilterSelect
                    label={tr("specialization")}
                    value={clinicSpec}
                    onChange={setClinicSpec}
                    className="min-w-[190px]"
                    options={[{ value: "all", label: tr("allSpecializations") }, ...specs.map((sp) => ({ value: sp, label: sp }))]}
                  />
                </FilterBar>

                {clinicsLoading ? (
                  <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 w-full rounded-[18px]" />)}</div>
                ) : shownClinics.length === 0 ? (
                  <div className="rounded-2xl border border-border bg-surface shadow-xs">
                    {clinics.length === 0
                      ? <EmptyState icon={Building2} title={tr("noClinicsYet")} action={<Button onClick={() => setShowAddClinic(true)}><Plus />{tr("addClinic")}</Button>} />
                      : <EmptyState icon={Building2} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {shownClinics.map((clinic) => {
                      const isEditing = editingClinicId === clinic.id;
                      const open = clinic.isOpen !== false;
                      const showDoctors = expandedClinicId === clinic.id;
                      const lead = clinic.surgeons[0];
                      const hoursLines = clinic.openingHours ? (clinic.openingHours.alwaysOpen ? [{ days: tr("open24h"), time: "", closed: false }] : summarizeHours(clinic.openingHours, locale, tr("closedNow"))) : [];
                      return (
                        <li key={clinic.id} className="rounded-[18px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border sm:p-4">
                          {isEditing ? (
                            <div className="p-1">
                        <div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div><Label className="text-xs">{tr("name")}</Label><input className={cn(inputClass, "mt-1")} value={editingClinicDraft.name} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, name: e.target.value }))} /></div>
                            <div><Label className="text-xs">{tr("address")}</Label><input className={cn(inputClass, "mt-1")} value={editingClinicDraft.address} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, address: e.target.value }))} /></div>
                            <div><Label className="text-xs">{tr("phone")}</Label><input className={cn(inputClass, "mt-1")} value={editingClinicDraft.phone} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, phone: e.target.value }))} /></div>
                            <div><Label className="text-xs">{tr("email")}</Label><input className={cn(inputClass, "mt-1")} value={editingClinicDraft.email} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, email: e.target.value }))} /></div>
                            <div><Label className="text-xs">{tr("specialization")}</Label><input className={cn(inputClass, "mt-1")} value={editingClinicDraft.specializations} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, specializations: e.target.value }))} /></div>
                            {/* Coordinates were not editable at all, so a clinic
                                saved at the wrong position could never be
                                corrected through the interface. */}
                            <div><Label className="text-xs">{tr("latitude")}</Label><input className={cn(inputClass, "mt-1")} placeholder="e.g. 7.4863" value={editingClinicDraft.latitude} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, latitude: e.target.value }))} /></div>
                            <div><Label className="text-xs">{tr("longitude")}</Label><input className={cn(inputClass, "mt-1")} placeholder="e.g. 80.3647" value={editingClinicDraft.longitude} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, longitude: e.target.value }))} /></div>
                            <div className="flex items-end gap-2 pb-0.5">
                              <label className="flex items-center gap-2 text-[13px] text-accent">
                                <input type="checkbox" className="h-4 w-4" checked={editingClinicDraft.isOpen} onChange={(e) => setEditingClinicDraft((d) => ({ ...d, isOpen: e.target.checked }))} />
                                {tr("active")}
                              </label>
                            </div>
                            <div className="sm:col-span-2">
                              <Label className="text-xs">{tr("clinicPhotos")}</Label>
                              <p className="mb-2 text-xs text-accent-subtle">{tr("clinicPhotosHint")}</p>
                              {editingPhotosLoading
                                ? <p className="text-xs text-accent-faint">{tr("loadingData")}</p>
                                : <PhotoListInput value={editingClinicDraft.photos} onChange={(photos) => setEditingClinicDraft((d) => ({ ...d, photos }))} max={6} cover />}
                            </div>
                            <div className="sm:col-span-2">
                              <Label className="text-xs">{tr("openingHours")}</Label>
                              <div className="mt-1"><OpeningHoursEditor value={editingClinicDraft.openingHours} onChange={(openingHours) => setEditingClinicDraft((d) => ({ ...d, openingHours }))} /></div>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <Button size="sm" onClick={saveClinicEdit} disabled={savingClinic}><Check className="h-3.5 w-3.5" />{tr("save")}</Button>
                            <Button size="sm" variant="secondary" onClick={() => setEditingClinicId(null)}><X className="h-3.5 w-3.5" />{tr("cancel")}</Button>
                            {/* Same address lookup as the create form — correcting a
                                wrong position is exactly when it is needed most. */}
                            <Button size="sm" variant="secondary" onClick={() => findCoordsFromAddress("edit")} disabled={geocodeTarget === "edit"}>
                              <MapPin className="h-3 w-3" />
                              {geocodeTarget === "edit" ? tr("locating") : tr("findFromAddress")}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => fillCoordsFromDevice("edit")} disabled={locatingClinic}>
                              {locatingClinic ? tr("locating") : tr("useMyLocationHere")}
                            </Button>
                          </div>
                          {geocodeTarget === "edit" && geocodeMatches.length > 0 && (
                            <div className="mt-2 space-y-1 rounded-lg border border-border/70 bg-surface-secondary p-2 dark:border-neutral-800 dark:bg-neutral-900/50">
                              <p className="text-xs font-medium text-accent-subtle">{tr("pickCorrectPlace")}</p>
                              {geocodeMatches.map((match) => (
                                <button
                                  key={`${match.latitude},${match.longitude}`}
                                  type="button"
                                  onClick={() => applyGeocodeMatch(match)}
                                  className="block w-full rounded-md px-2 py-1.5 text-left text-xs text-accent transition hover:bg-surface-tertiary dark:text-neutral-200 dark:hover:bg-neutral-800"
                                >
                                  {match.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                            </div>
                          ) : (
                            <div className="grid gap-4 lg:grid-cols-[176px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
                              {/* Photo with its status */}
                              <div className="relative h-36 overflow-hidden rounded-xl bg-surface-tertiary lg:h-[104px]">
                                {clinic.thumbnail ? <img src={clinic.thumbnail} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-accent-faint"><Building2 className="h-8 w-8" /></span>}
                                <StatusChip tone={open ? "success" : "danger"} className="absolute right-2 top-2 shadow-sm">{open ? tr("active") : tr("inactive")}</StatusChip>
                              </div>
                              {/* Name, address, services */}
                              <div className="min-w-0">
                                <p className="truncate text-[17px] font-bold text-[#0e3b43] dark:text-accent">{clinic.name}</p>
                                <p className="mt-1.5 flex items-start gap-2 text-[13px] text-[#4b6475] dark:text-accent-muted"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /><span className="line-clamp-2">{clinic.address}{clinic.phone ? ` · ${clinic.phone}` : ""}</span></p>
                                {(clinic.specializations ?? []).length > 0 && (
                                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {(clinic.specializations ?? []).slice(0, 4).map((spec, i) => (
                                      <span key={spec} className={cn("rounded-full px-3 py-1 text-xs font-medium", ["bg-[#e6f4ee] text-[#17734f]", "bg-[#e1ecfb] text-[#2f62b8]", "bg-[#ece8fe] text-[#6c4fd6]", "bg-[#fdebd8] text-[#b45f14]"][i % 4], "dark:bg-surface-tertiary dark:text-accent-muted")}>{spec}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              {/* Who runs it and how to reach it */}
                              <div className="min-w-0 space-y-1.5 border-[#e3efea] text-[13px] text-[#4b6475] dark:border-border dark:text-accent-muted lg:border-l lg:pl-5">
                                <p className="flex items-center gap-2"><User className="h-4 w-4 shrink-0 text-[#0e3b43] dark:text-accent" /><span className="truncate font-semibold text-[#0e3b43] dark:text-accent">{lead ? lead.name : tr("noSurgeonsAssigned")}</span></p>
                                {lead ? <p className="pl-6 text-xs text-accent-subtle">{clinic.surgeons.length > 1 ? tr("clinicDoctorsMore").replace("{n}", String(clinic.surgeons.length - 1)) : tr("clinicDoctor")}</p> : null}
                                {clinic.phone ? <p className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" />{clinic.phone}</p> : null}
                                {clinic.email ? <p className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0" /><span className="truncate">{clinic.email}</span></p> : null}
                              </div>
                              {/* Opening hours */}
                              <div className="flex min-w-0 items-start gap-3 border-[#e3efea] dark:border-border lg:border-l lg:pl-5">
                                <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-[#1d8a76] dark:text-primary" />
                                <div className="min-w-0 text-[13px]">
                                  <p className="font-semibold text-[#0e3b43] dark:text-accent">{tr("operatingHours")}</p>
                                  {hoursLines.length ? hoursLines.slice(0, 3).map((line) => (
                                    <p key={line.days} className="text-[#4b6475] dark:text-accent-muted">{line.days}{line.time ? `: ${line.time}` : ""}</p>
                                  )) : <p className="text-accent-faint">{tr("adminHoursNotSet")}</p>}
                                </div>
                              </div>
                              {/* Actions */}
                              <div className="flex items-center gap-1.5 lg:justify-end">
                                {open ? (
                                  <Button className="h-11 rounded-full px-5" onClick={() => setExpandedClinicId(showDoctors ? null : clinic.id)}><Eye />{showDoctors ? tr("hideDetails") : tr("viewDetails")}</Button>
                                ) : (
                                  <Button variant="secondary" className="h-11 rounded-full px-5" onClick={() => void setClinicOpen(clinic, true)}><Power />{tr("activateAction")}</Button>
                                )}
                                <MoreMenu
                                  label={tr("moreActions")}
                                  actions={[
                                    { icon: Pencil, label: tr("edit"), onSelect: () => startClinicEdit(clinic) },
                                    { icon: Stethoscope, label: `${tr("surgeonsSlots")} (${clinic.surgeons.length})`, onSelect: () => setExpandedClinicId(clinic.id) },
                                    open ? { icon: Power, label: tr("deactivateAction"), onSelect: () => void setClinicOpen(clinic, false), danger: true } : null,
                                    { icon: Trash2, label: tr("delete"), onSelect: () => void handleDeleteClinic(clinic), danger: true },
                                  ]}
                                />
                              </div>
                            </div>
                          )}

                          {/* Doctors & slots, opened from View details or the menu */}
                          {(showDoctors || isEditing) && (
                            <div className="mt-4 border-t border-border px-1 pt-4">
                              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent">{tr("surgeonsSlots")}<Badge>{clinic.surgeons.length}</Badge></p>
                        {clinic.surgeons.length === 0 && <p className="mt-2 text-[13px] text-accent-subtle">{tr("noSurgeonsAssigned")}</p>}
                        <div className="mt-2 space-y-2">
                          {clinic.surgeons.map((surgeon) => (
                            <div key={surgeon.id} className="rounded-lg border border-border/60 p-3 dark:border-neutral-800">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {editingSurgeonId === surgeon.id ? (
                                  // Inline edit: clinics were editable but surgeons were
                                  // delete-only, even though the API already accepted a
                                  // name/specialization update.
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      className={cn(inputClass, "h-8 w-44")}
                                      placeholder={tr("surgeonName")}
                                      value={editingSurgeonDraft.name}
                                      onInput={nameCaseOnInput}
                                      onChange={(e) => setEditingSurgeonDraft((d) => ({ ...d, name: e.target.value }))}
                                    />
                                    <input
                                      className={cn(inputClass, "h-8 w-40")}
                                      placeholder={tr("specialization")}
                                      value={editingSurgeonDraft.specialization}
                                      onChange={(e) => setEditingSurgeonDraft((d) => ({ ...d, specialization: e.target.value }))}
                                    />
                                    <Button size="sm" onClick={() => handleSaveSurgeonEdit(surgeon.id)}>{tr("save")}</Button>
                                    <Button size="sm" variant="secondary" onClick={() => setEditingSurgeonId(null)}>{tr("cancel")}</Button>
                                  </div>
                                ) : (
                                  <div>
                                    <p className="text-[13px] font-medium text-accent dark:text-white">{surgeon.name}</p>
                                    <p className="text-xs text-accent-subtle">{surgeon.specialization}</p>
                                  </div>
                                )}
                                <div className="flex items-center gap-2">
                                  {/* Which login account this clinic listing belongs to */}
                                  <SelectField
                                    size="sm"
                                    className="w-56"
                                    aria-label={tr("noLinkedAccount")}
                                    value={surgeon.userId || ""}
                                    onValueChange={(v) => handleLinkSurgeonAccount(surgeon.id, surgeon.name, v)}
                                    options={[
                                      { value: "", label: tr("noLinkedAccount") },
                                      ...veterinarians.filter((vet) => vet.status === "active" || vet.id === surgeon.userId).map((vet) => ({ value: vet.id, label: vet.name, hint: vet.email })),
                                    ]}
                                  />
                                  {editingSurgeonId !== surgeon.id && (
                                    <button
                                      onClick={() => {
                                        setEditingSurgeonId(surgeon.id);
                                        setEditingSurgeonDraft({ name: surgeon.name, specialization: surgeon.specialization || "" });
                                      }}
                                      className="rounded-lg p-2.5 text-accent-faint transition hover:bg-surface-tertiary hover:text-accent dark:hover:bg-neutral-800"
                                      title={tr("edit")}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  <button onClick={() => handleRemoveSurgeon(surgeon.id, surgeon.name)} className="rounded-lg p-2.5 text-danger-fg transition hover:bg-danger-light">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <DoctorAvailability surgeon={surgeon} clinic={clinic} appointments={appointments} onSaved={refreshClinics} />
                            </div>
                          ))}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            className={cn(inputClass, "h-8 w-44")}
                            placeholder={tr("surgeonName")}
                            value={surgeonDraftByClinic[clinic.id]?.name || ""}
                            onInput={nameCaseOnInput}
                            onChange={(e) => setSurgeonDraftByClinic((prev) => ({ ...prev, [clinic.id]: { ...(prev[clinic.id] || { specialization: "", userId: "" }), name: e.target.value } }))}
                          />
                          <input
                            className={cn(inputClass, "h-8 w-40")}
                            placeholder={tr("specialization")}
                            value={surgeonDraftByClinic[clinic.id]?.specialization || ""}
                            onChange={(e) => setSurgeonDraftByClinic((prev) => ({ ...prev, [clinic.id]: { ...(prev[clinic.id] || { name: "", userId: "" }), specialization: e.target.value } }))}
                          />
                          {/* Optional: bind this listing to the vet's login account */}
                          <SelectField
                            size="sm"
                            className="w-56"
                            aria-label={tr("noLinkedAccount")}
                            value={surgeonDraftByClinic[clinic.id]?.userId || ""}
                            onValueChange={(v) => setSurgeonDraftByClinic((prev) => ({ ...prev, [clinic.id]: { ...(prev[clinic.id] || { name: "", specialization: "" }), userId: v } }))}
                            options={[
                              { value: "", label: tr("noLinkedAccount") },
                              ...veterinarians.filter((vet) => vet.status === "active").map((vet) => ({ value: vet.id, label: vet.name, hint: vet.email })),
                            ]}
                          />
                          <Button size="sm" variant="secondary" onClick={() => handleAddSurgeon(clinic)}>
                            <Plus className="h-3 w-3" />{tr("addSurgeonAction")}
                          </Button>
                        </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                <InfoBar linkLabel={tr("manageApprovals")} onLink={() => handleSelectSection("approvals")}>{tr("clinicsInfoBar")}</InfoBar>
              </div>
              );
            })()}

            {/* ─── Veterinarians (SathSuwā Veterinarian Dashboard design) ─── */}
            {activeSection === "veterinarians" && (
              <div className="space-y-4 animate-in">
                <FeatureBanner icon={Stethoscope} iconShape="circle" title={tr("veterinarians")} subtitle={tr("vetsBannerSubtitle")} />

                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <AdminStatCard labelFirst tint="mint" icon={Users} value={veterinarians.length} label={tr("statTotalVets")} hint={tr("hintRegisteredVets")} onClick={() => setVetFilter("all")} />
                  <AdminStatCard labelFirst tint="blue" icon={ShieldCheckIcon} value={veterinarians.filter((v) => v.status === "active").length} label={tr("active")} hint={tr("hintCanReceive")} onClick={() => setVetFilter("active")} />
                  <AdminStatCard labelFirst tint="peach" icon={AlarmClock} value={veterinarians.filter((v) => v.status === "pending").length} label={tr("filterPendingApproval")} hint={tr("hintAwaitingReview")} onClick={() => setVetFilter("pending")} />
                  <AdminStatCard labelFirst tint="lavender" icon={Ban} value={veterinarians.filter((v) => v.status === "inactive").length} label={tr("inactive")} hint={tr("hintUnavailable")} onClick={() => setVetFilter("inactive")} />
                </div>

                <VcslRegisterBar status={vcsl} onStatus={setVcsl} />

                <section className="space-y-4 rounded-[20px] border border-[#e3efea] bg-surface/60 p-3 shadow-xs dark:border-border sm:p-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <SearchInput value={vetSearch} onChange={setVetSearch} placeholder={tr("searchVetsPlaceholder")} className="min-w-0 flex-1 basis-64 lg:max-w-[480px]" />
                    <FilterSelect
                      label={tr("status")}
                      value={vetFilter}
                      onChange={setVetFilter}
                      options={[
                        { value: "all", label: tr("allStatuses") },
                        { value: "active", label: tr("active") },
                        { value: "pending", label: tr("filterPendingApproval") },
                        { value: "inactive", label: tr("inactive") },
                      ]}
                    />
                    <FilterSelect
                      label={tr("specialization")}
                      value={vetSpec}
                      onChange={setVetSpec}
                      className="min-w-[190px]"
                      options={[{ value: "all", label: tr("allSpecializations") }, ...vetSpecializations.map((s) => ({ value: s, label: s }))]}
                    />
                    <Button onClick={() => setAddingVet(true)} className="ml-auto h-11 rounded-full px-5"><Plus />{tr("addVet")}</Button>
                  </div>

                  {visibleVets.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-surface">
                      {veterinarians.length === 0
                        ? <EmptyState icon={Stethoscope} title={tr("noVetsYet")} description={tr("noVetsYetDesc")} action={<Button onClick={() => setAddingVet(true)}><Plus />{tr("addVet")}</Button>} />
                        : <EmptyState icon={Stethoscope} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
                    </div>
                  ) : (
                    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {visibleVets.map((vet) => {
                        const isEditing = editingVetId === vet.id;
                        const pendingApproval = approvalFor(vet.id);
                        if (isEditing && editingVetDraft) {
                          return (
                            <li key={vet.id} className="col-span-full rounded-2xl border border-primary/40 bg-surface p-5 shadow-xs">
                              <div className="flex flex-col gap-6 md:flex-row md:items-start">
                                <div className="shrink-0 md:w-44">
                                  <PhotoPicker
                                    name={editingVetDraft.name || vet.name}
                                    value={editingVetDraft.photoDataUrl}
                                    onChange={(dataUrl) => setEditingVetDraft((d) => (d ? { ...d, photoDataUrl: dataUrl } : d))}
                                    onClear={() => setEditingVetDraft((d) => (d ? { ...d, photoDataUrl: "" } : d))}
                                  />
                                </div>
                                <div className="grid flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                  <div className="space-y-1.5"><Label>{tr("name")}</Label><Input value={editingVetDraft.name} onInput={nameCaseOnInput} onChange={(e) => setEditingVetDraft((d) => (d ? { ...d, name: e.target.value } : d))} /></div>
                                  <div className="space-y-1.5"><Label>{tr("phone")}</Label><Input value={editingVetDraft.phone} onChange={(e) => setEditingVetDraft((d) => (d ? { ...d, phone: e.target.value } : d))} /></div>
                                  <div className="space-y-1.5"><Label>{tr("specialization")}</Label><Input value={editingVetDraft.specialization} onChange={(e) => setEditingVetDraft((d) => (d ? { ...d, specialization: e.target.value } : d))} /></div>
                                  <div className="space-y-1.5"><Label>{tr("age")}</Label><Input value={editingVetDraft.age} onChange={(e) => setEditingVetDraft((d) => (d ? { ...d, age: e.target.value } : d))} /></div>
                                  <div className="space-y-1.5 sm:col-span-2"><Label>{tr("address")}</Label><Input value={editingVetDraft.address} onChange={(e) => setEditingVetDraft((d) => (d ? { ...d, address: e.target.value } : d))} /></div>
                                </div>
                              </div>
                              <div className="mt-4 flex justify-end gap-2">
                                <Button variant="secondary" onClick={() => { setEditingVetId(null); setEditingVetDraft(null); }}>{tr("cancel")}</Button>
                                <Button onClick={saveVetEdit}><Check />{tr("save")}</Button>
                              </div>
                            </li>
                          );
                        }
                        const statusTone = vet.status === "active" ? "success" : vet.status === "pending" ? "warning" : vet.status === "rejected" ? "danger" : "neutral";
                        const statusText = vet.status === "active" ? tr("active") : vet.status === "inactive" ? tr("inactive") : vet.status === "pending" ? tr("filterPendingApproval") : statusLabel(vet.status);
                        return (
                          <li key={vet.id} className="flex flex-col rounded-[18px] border border-[#e3efea] bg-surface p-5 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border">
                            <div className="flex items-start justify-between gap-3">
                              <span className="relative">
                                <Avatar className="h-[76px] w-[76px] bg-surface ring-2 ring-[#e3efea] dark:ring-border">
                                  {vet.photoDataUrl ? <AvatarImage src={vet.photoDataUrl} alt={vet.name} className="object-cover" /> : null}
                                  <AvatarFallback className="text-xl font-bold">{vet.name.charAt(0).toUpperCase()}</AvatarFallback>
                                </Avatar>
                                {vet.status === "active" ? <span aria-hidden="true" className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full bg-[#22a06b] ring-2 ring-surface" /> : null}
                              </span>
                              <StatusChip tone={statusTone}>{statusText}</StatusChip>
                            </div>
                            <p className="mt-4 truncate text-[17px] font-bold text-[#0e3b43] dark:text-accent">{drName(vet.name)}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[14px] text-accent-subtle">
                              {tr("veterinarian")}
                              {vet.vcslVerified ? <span title={vet.vcslRegisteredName ? `${tr("vcslRegisterName")}: ${vet.vcslRegisteredName}` : undefined} className="inline-flex items-center gap-1 rounded-full bg-[#dff4ec] px-2 py-0.5 text-xs font-semibold text-[#17734f] dark:bg-success/15 dark:text-success-fg"><VcslShield className="h-3 w-3" />{tr("vcslVerifiedBadge")}</span> : null}
                            </p>
                            <ul className="mt-4 space-y-2.5 text-[13px] text-[#4b6475] dark:text-accent-muted">
                              <li className="flex items-center gap-2.5"><Stethoscope className="h-4 w-4 shrink-0 text-[#1d8a76] dark:text-primary" /><span className="truncate">{vet.specialization || tr("generalPractice")}</span></li>
                              {vet.doctorRegistrationNumber ? <li className="flex items-center gap-2.5"><IdCard className="h-4 w-4 shrink-0 text-[#1d8a76] dark:text-primary" /><span className="truncate">{tr("regNoLabel").replace("{n}", vet.doctorRegistrationNumber)}</span></li> : null}
                              <li className="flex items-center gap-2.5"><Mail className="h-4 w-4 shrink-0 text-[#1d8a76] dark:text-primary" /><span className="truncate">{vet.email}</span></li>
                              {vet.phone ? <li className="flex items-center gap-2.5"><Phone className="h-4 w-4 shrink-0 text-[#1d8a76] dark:text-primary" /><span className="truncate">{vet.phone}</span></li> : null}
                            </ul>
                            <div className="mt-auto flex items-center gap-2 pt-5">
                              <Button variant="secondary" className="h-10 flex-1 rounded-xl px-3" onClick={() => setVetDetails(vet)}><Eye />{tr("viewDetails")}</Button>
                              {vet.status === "pending"
                                ? <Button className="h-10 flex-1 rounded-xl px-3" onClick={() => (pendingApproval ? openApprovalDetails(pendingApproval.id) : handleSelectSection("approvals"))}><Eye />{tr("reviewAction")}</Button>
                                : <Button className="h-10 flex-1 rounded-xl px-3" onClick={() => { setEditingVetId(vet.id); setEditingVetDraft({ ...vet }); }}><Settings />{tr("manageAction")}</Button>}
                              <MoreMenu
                                label={tr("moreActions")}
                                actions={[
                                  { icon: Camera, label: vet.photoDataUrl ? tr("changePhoto") : tr("addPhoto"), onSelect: () => setPhotoVetId(vet.id) },
                                  vet.status === "active" ? { icon: Ban, label: tr("deactivateAction"), onSelect: () => void toggleVeterinarianStatus(vet.id), danger: true } : null,
                                  vet.status === "inactive" ? { icon: CircleCheck, label: tr("activateAction"), onSelect: () => void toggleVeterinarianStatus(vet.id) } : null,
                                  vet.hasVcslCertificate ? { icon: VcslCertIcon, label: tr("vcslViewCertificate"), onSelect: () => openVcslCertificate(vet) } : null,
                                  { icon: Trash2, label: tr("delete"), onSelect: () => handleDeleteVeterinarian(vet.id, vet.name), danger: true },
                                ]}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <InfoBar linkLabel={tr("approvals")} onLink={() => handleSelectSection("approvals")}>{tr("vetsInfoBar")}</InfoBar>
                </section>
              </div>
            )}

            {/* A vet's full record, from "View details" */}
            <Dialog open={Boolean(vetDetails)} onOpenChange={(open) => { if (!open) setVetDetails(null); }}>
              <DialogContent className="max-w-lg">
                {vetDetails && (
                  <>
                    <DialogHeader>
                      <div className="mb-2 flex items-center gap-4">
                        <Avatar className="h-16 w-16 ring-2 ring-[#e3efea] dark:ring-border">
                          {vetDetails.photoDataUrl ? <AvatarImage src={vetDetails.photoDataUrl} alt={vetDetails.name} className="object-cover" /> : null}
                          <AvatarFallback className="text-lg font-bold">{vetDetails.name.charAt(0).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <DialogTitle>{drName(vetDetails.name)}</DialogTitle>
                          <DialogDescription>{vetDetails.specialization || tr("generalPractice")}</DialogDescription>
                        </div>
                      </div>
                    </DialogHeader>
                    <dl className="mt-3 divide-y divide-border rounded-xl border border-border text-sm">
                      {([
                        [tr("status"), vetDetails.status === "active" ? tr("active") : vetDetails.status === "inactive" ? tr("inactive") : statusLabel(vetDetails.status)],
                        [tr("regNumber"), vetDetails.doctorRegistrationNumber],
                        vetDetails.vcslVerified ? [tr("vcslRegisterName"), vetDetails.vcslRegisteredName || tr("vcslVerifiedBadge")] : null,
                        [tr("email"), vetDetails.email],
                        [tr("phone"), vetDetails.phone],
                        [tr("address"), vetDetails.address],
                        [tr("joinedOn"), vetDetails.createdAt ? formatDate(vetDetails.createdAt) : ""],
                      ] as Array<[string, string] | null>).filter((row): row is [string, string] => Boolean(row && row[1])).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                          <dt className="text-accent-subtle">{k}</dt>
                          <dd className="text-right font-medium text-accent">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-5 flex flex-wrap justify-end gap-2">
                      {vetDetails.hasVcslCertificate && <Button variant="secondary" onClick={() => openVcslCertificate(vetDetails)}><VcslCertIcon />{tr("vcslViewCertificate")}</Button>}
                      {vetDetails.status !== "pending" && vetDetails.status !== "rejected" && <Button onClick={() => { const v = vetDetails; setVetDetails(null); setEditingVetId(v.id); setEditingVetDraft({ ...v }); }}><Settings />{tr("manageAction")}</Button>}
                    </div>
                  </>
                )}
              </DialogContent>
            </Dialog>

            <Dialog open={Boolean(certView)} onOpenChange={(open) => { if (!open) setCertView(null); }}>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>{tr("vcslCertificateTitle")}</DialogTitle>
                  <DialogDescription>{certView?.name}</DialogDescription>
                </DialogHeader>
                {certView?.image
                  ? <img src={certView.image} alt={tr("vcslCertificateTitle")} className="max-h-[70vh] w-full rounded-xl object-contain" />
                  : <Skeleton className="h-72 w-full rounded-xl" />}
              </DialogContent>
            </Dialog>

            {/* ─── AI & audit ─── */}
            {activeSection === "ai-insights" && (
              <AdminAiAudit modelInfo={modelInfo} feedback={feedbackSummary} audit={auditLoaded ? auditLog : null} />
            )}

            {/* ─── Profile (Administrator Profile design) ─── */}
            {activeSection === "profile" && (() => {
              const designations = ["administrator", "system", "operations", "support", "shop"].map((k) => ({ value: t("en", `pfDes_${k}`), label: tr(`pfDes_${k}`) }));
              // Keep a title typed before the list existed.
              if (adminProfile.designation && !designations.some((d) => d.value === adminProfile.designation)) designations.push({ value: adminProfile.designation, label: adminProfile.designation });
              return (
                <div className="animate-in space-y-5">
                  <FeatureBanner icon={User} title={tr("pfAdminTitle")} subtitle={tr("pfAdminSub")} />
                  <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)]">
                    <ProfileSummaryCard
                      name={displayName}
                      photoUrl={adminProfile.photoDataUrl || undefined}
                      roleLabel={adminProfile.designation ? (designations.find((d) => d.value === adminProfile.designation)?.label ?? adminProfile.designation) : tr("pfDes_administrator")}
                      roleIcon={ShieldCheck}
                      stats={[[veterinarians.length, tr("veterinarians")], [clinics.length, tr("clinics")], [openApprovals, tr("approvals")]]}
                      email={adminProfile.email}
                      phone={(savedAdminProfile ?? adminProfile).phone}
                      lastLoginAt={adminLastLogin}
                    />
                    <ProfileDetailsCard
                      loading={profileLoading}
                      saving={profileSaving}
                      onSave={() => void handleSaveProfile()}
                      onCancel={() => { if (savedAdminProfile) setAdminProfile(savedAdminProfile); setProfileErrors({}); }}
                      photo={{
                        name: displayName,
                        value: adminProfile.photoDataUrl || undefined,
                        onChange: (dataUrl) => setAdminProfile((p) => ({ ...p, photoDataUrl: dataUrl })),
                        onClear: () => setAdminProfile((p) => ({ ...p, photoDataUrl: "" })),
                      }}
                    >
                      <ProfileField id="pf-name" label={tr("pfFullName")} required error={profileErrors.name}>
                        <input id="pf-name" className={PROFILE_FIELD} onInput={nameCaseOnInput} value={adminProfile.name} aria-invalid={profileErrors.name ? true : undefined} onChange={(e) => setAdminProfile((p) => ({ ...p, name: e.target.value }))} />
                      </ProfileField>
                      <div className="space-y-1.5">
                        <Label htmlFor="pf-designation" className="text-[14px] font-medium text-[#0e3b43] dark:text-accent">{tr("pfDesignation")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
                        <SelectField id="pf-designation" size="lg" triggerClassName="h-11 border-[#dfece7] dark:border-border" value={adminProfile.designation || designations[0].value} options={designations} onValueChange={(v) => setAdminProfile((p) => ({ ...p, designation: v }))} />
                      </div>
                      <ProfileField id="pf-email" label={tr("pfEmail")} required icon={Mail}>
                        <input id="pf-email" className={PROFILE_FIELD} value={adminProfile.email} disabled readOnly />
                      </ProfileField>
                      <ProfileField id="pf-phone" label={tr("pfPhone")} required error={profileErrors.phone}>
                        <PhoneField id="pf-phone" value={adminProfile.phone} aria-invalid={profileErrors.phone ? true : undefined} onChange={(v) => setAdminProfile((p) => ({ ...p, phone: v }))} />
                      </ProfileField>
                      <BioField value={adminProfile.bio} onChange={(v) => setAdminProfile((p) => ({ ...p, bio: v }))} />
                    </ProfileDetailsCard>
                  </div>
                </div>
              );
            })()}
      </AppShell>

      {/* Add veterinarian (admin-provisioned: active at once, must change the
          temporary password on first sign-in). */}
      {(() => {
        const photoVet = veterinarians.find((vet) => vet.id === photoVetId);
        return (
          <Dialog open={Boolean(photoVet)} onOpenChange={(open) => { if (!open && !savingVetPhoto) setPhotoVetId(null); }}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{photoVet?.photoDataUrl ? tr("changePhoto") : tr("addPhoto")}{photoVet ? ` · ${photoVet.name}` : ""}</DialogTitle>
                <DialogDescription>{tr("photoHint")}</DialogDescription>
              </DialogHeader>
              {photoVet ? (
                <div className="mt-4 space-y-4">
                  <Dropzone avatar cropShape="round" disabled={savingVetPhoto} label={tr("profilePhotoChoose")} onChange={(dataUrl) => void saveVetPhoto(photoVet.id, dataUrl)} />
                  {photoVet.photoDataUrl ? (
                    <div className="flex justify-end">
                      <Button variant="dangerOutline" size="sm" disabled={savingVetPhoto} onClick={() => void saveVetPhoto(photoVet.id, "")}><Trash2 />{tr("removePhoto")}</Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </DialogContent>
          </Dialog>
        );
      })()}

      <Dialog open={addingVet} onOpenChange={setAddingVet}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{tr("addVet")}</DialogTitle>
            <DialogDescription>{tr("addVetSubtitle")}</DialogDescription>
          </DialogHeader>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>{tr("fullName")} *</Label><Input value={vetDraft.name} onInput={nameCaseOnInput} onChange={(e) => setVetDraft((d) => ({ ...d, name: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("registrationNumber")} *</Label><Input value={vetDraft.doctorRegistrationNumber} onChange={(e) => setVetDraft((d) => ({ ...d, doctorRegistrationNumber: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("email")} *</Label><Input type="email" value={vetDraft.email} onChange={(e) => setVetDraft((d) => ({ ...d, email: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("password")} *</Label><Input type="password" autoComplete="new-password" value={vetDraft.initialPassword} onChange={(e) => setVetDraft((d) => ({ ...d, initialPassword: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("phone")} *</Label><Input value={vetDraft.phone} onChange={(e) => setVetDraft((d) => ({ ...d, phone: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("specialization")} *</Label><Input value={vetDraft.specialization} onChange={(e) => setVetDraft((d) => ({ ...d, specialization: e.target.value }))} /></div>
            <div className="space-y-1.5">
              <Label>{tr("gender")} *</Label>
              <SelectField
                aria-label={tr("gender")}
                value={vetDraft.gender}
                onValueChange={(v) => setVetDraft((d) => ({ ...d, gender: v }))}
                placeholder="-"
                options={[{ value: "male", label: tr("male") }, { value: "female", label: tr("female") }, { value: "other", label: tr("other") }]}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>{tr("dateOfBirth")} *</Label><DateField aria-label={tr("dateOfBirth")} value={vetDraft.dateOfBirth} max={new Date().toISOString().slice(0, 10)} onChange={(v) => setVetDraft((d) => ({ ...d, dateOfBirth: v }))} /></div>
              <div className="space-y-1.5"><Label>{tr("age")} *</Label><Input inputMode="numeric" value={vetDraft.age} onChange={(e) => setVetDraft((d) => ({ ...d, age: e.target.value }))} /></div>
            </div>
            <div className="space-y-1.5 sm:col-span-2"><Label>{tr("address")}</Label><Input value={vetDraft.address} onChange={(e) => setVetDraft((d) => ({ ...d, address: e.target.value }))} /></div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>{tr("profilePhoto")}</Label>
              <Dropzone label={tr("profilePhotoChoose")} value={vetDraft.photoDataUrl} onChange={(dataUrl) => setVetDraft((d) => ({ ...d, photoDataUrl: dataUrl }))} onClear={() => setVetDraft((d) => ({ ...d, photoDataUrl: "" }))} />
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddingVet(false)}>{tr("cancel")}</Button>
            <Button onClick={handleAddVeterinarian}><Plus />{tr("addVet")}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Veterinarian sign-up: everything they entered, reviewed before deciding. */}
      <Dialog open={reviewingApproval !== null} onOpenChange={(open) => { if (!open) setReviewingApprovalId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("vetApplicationTitle")}</DialogTitle>
            <DialogDescription>{tr("vetApplicationSubtitle")}</DialogDescription>
          </DialogHeader>
          {reviewingApproval && (
            <>
              {reviewingVet ? (
                <dl className="mt-4 divide-y divide-border/60 rounded-lg border border-border/80 dark:divide-neutral-800 dark:border-neutral-800">
                  {[
                    { label: tr("fullNameLabel"), value: reviewingVet.name },
                    { label: tr("email"), value: reviewingVet.email },
                    { label: tr("phone"), value: reviewingVet.phone },
                    { label: tr("registrationNumber"), value: reviewingVet.doctorRegistrationNumber },
                    { label: tr("specialization"), value: reviewingVet.specialization },
                    {
                      label: tr("submittedOnLabel"),
                      value: new Date(reviewingApproval.submittedAt).toLocaleString(
                        language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB",
                        { dateStyle: "medium", timeStyle: "short" },
                      ),
                    },
                  ].map((row) => (
                    <div key={row.label} className="flex items-start justify-between gap-4 px-3 py-2.5">
                      <dt className="text-xs text-accent-subtle">{row.label}</dt>
                      <dd className={cn("text-right text-[13px] font-medium break-all", row.value ? "text-accent dark:text-white" : "italic text-accent-faint")}>
                        {row.value || tr("notProvided")}
                      </dd>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-4 px-3 py-2.5">
                    <dt className="text-xs text-accent-subtle">{tr("status")}</dt>
                    <dd>
                      <Badge variant={reviewingApproval.status === "approved" ? "success" : reviewingApproval.status === "rejected" ? "danger" : "warning"}>
                        {statusLabel(reviewingApproval.status)}
                      </Badge>
                    </dd>
                  </div>
                </dl>
              ) : (
                // Account not loadable (e.g. removed since): fall back to the
                // summary auth-service stored on the request.
                <div className="mt-4 space-y-2 rounded-lg border border-border/80 p-3 text-[13px] dark:border-neutral-800">
                  <p className="text-xs text-accent-subtle">{tr("vetDetailsUnavailable")}</p>
                  <p className="font-medium text-accent dark:text-white">{reviewingApproval.name}</p>
                  {reviewingApproval.notes && <p className="text-accent-muted">{reviewingApproval.notes}</p>}
                </div>
              )}
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => setReviewingApprovalId(null)}>{tr("closeAction")}</Button>
                {reviewingApproval.status === "pending" && (
                  <>
                    <Button variant="dangerOutline" onClick={() => void decideFromDetails("rejected")}><X className="h-3.5 w-3.5" />{tr("reject")}</Button>
                    <Button variant="success" onClick={() => void decideFromDetails("approved")}><Check className="h-3.5 w-3.5" />{tr("approve")}</Button>
                  </>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Sign out asks first rather than firing on the click. */}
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

/**
 * Status of the local VCSL register copy that self-registered vets are checked
 * against, with a manual refresh (the copy otherwise updates itself weekly).
 */
function VcslRegisterBar({ status, onStatus }: { status: VcslRegisterStatus | null; onStatus: (s: VcslRegisterStatus) => void }) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const [failed, setFailed] = useState(false);
  const running = Boolean(status?.running);

  useEffect(() => {
    let cancelled = false;
    const load = () => getVcslStatus().then((s) => { if (!cancelled) { onStatus(s); setFailed(false); } }).catch(() => { if (!cancelled) setFailed(true); });
    load();
    // While a refresh runs (a few minutes), check back for the result.
    const timer = running ? window.setInterval(load, 15_000) : undefined;
    return () => { cancelled = true; if (timer) window.clearInterval(timer); };
  }, [running, onStatus]);

  if (failed && !status) return null;
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const summary = !status
    ? null
    : status.count
      ? tr("vcslRegisterSummary").replace("{count}", status.count.toLocaleString(locale)).replace("{date}", status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "-")
      : tr("vcslRegisterEmpty");

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success"><VcslShield className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-accent">{tr("vcslRegisterTitle")}</p>
        <p className="text-xs text-accent-subtle">{tr("vcslRegisterDesc")}</p>
        {status ? (
          <p className="mt-1 text-xs text-accent-muted">
            {running ? tr("vcslRefreshing") : summary}
            {!running && status.lastError ? <span className="text-danger"> · {tr("vcslLastUpdateFailed")}</span> : null}
          </p>
        ) : <Skeleton className="mt-1 h-3 w-40" />}
      </div>
      <Button
        size="sm"
        variant="secondary"
        disabled={!status || running}
        onClick={() => refreshVcslRegister().then((s) => onStatus({ ...s, running: true })).catch(() => toast({ title: tr("vcslRefreshFailed"), variant: "error" }))}
      >
        <VcslRefreshIcon className={cn(running && "animate-spin")} />{tr("vcslRefresh")}
      </Button>
    </div>
  );
}
