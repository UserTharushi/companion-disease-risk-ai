import { LeafBanner } from "../components/owner/OwnerDesk";
import { AppShell } from "../components/AppShell";
import { PhotoPicker } from "../components/PhotoPicker";
import { OpeningHoursEditor } from "../components/OpeningHours";
import type { OpeningHours } from "../lib/opening-hours";
import { EmptyState, SearchInput, Skeleton } from "../components/ui/page";
import { AdminDeskStat, AdminQuickTiles, AdminStatCard, PlatformActivityChart, RecentActivities, type Activity } from "../components/admin/AdminOverview";
import { OwnerGreetingBanner } from "../components/owner/OwnerDesk";
import { listOrders, type ShopOrder } from "../lib/shop-api";
import { PawPrint, ShoppingCart, Ticket as TicketIcon, UserRound } from "lucide-react";
import { AdminTopHero } from "../components/ui/phone-art-hero";
import { FilterBar, FilterSelect, InfoBar, MoreMenu, StatusChip } from "../components/admin/AdminUI";
import { summarizeHours } from "../lib/opening-hours";
import { ClinicReviewModeration } from "../components/admin/ClinicReviewModeration";
import { DoctorAvailability } from "../components/admin/DoctorSchedule";
import { Fragment, useCallback, useEffect, useState } from "react";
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
  clearDecidedApprovals,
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
import { initialTab, useTabRoute } from "../lib/use-tab-route";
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
import { CircleMinus, AlarmClock, ArrowDownAZ, ArrowRight, Ban, CalendarCheck, CalendarDays, CalendarClock, Clock, Hospital, CircleCheck, CirclePause, CircleX, FileText, IdCard, LayoutGrid, Power, Settings, Star, ShieldCheck as ShieldCheckIcon, ShoppingBag as ShopBagIcon, Users, Home as HomeIcon } from "lucide-react";
import { AdminSupportSection } from "../components/admin/AdminSupportSection";
import { PhonePillTabs } from "../components/ui/role-phone";
import { PhoneDetailPage, PhoneSearch } from "../components/ui/role-phone";
import { AD_CARD, AD_NAVY, AD_SUB, AdminFilterMenu, AdminHero, AdminNoteCard, AdminPill, PILL } from "../components/admin/AdminPhone";
import { SolidPaw } from "../components/ui/solid-paw";
import { FormShell } from "../components/ui/form-shell";
import vetApptsHero from "../assets/images/vet-appts-hero-d1.webp";
import admApprArt from "../assets/images/adm-appr-card-d2.webp";
import admVetsArt from "../assets/images/adm-vets-card-d2.webp";
import admClinicsArt from "../assets/images/adm-clinics-card-d2.webp";
import adminShield from "../assets/images/admin-shield.webp";
import { SortMenu } from "../components/ui/sort-menu";
import { useIsPhone } from "../lib/use-phone";
import { AdminAnnouncements } from "../components/admin/AdminAnnouncements";
import { AdminAiAudit, type ModelInfo } from "../components/admin/AdminAiAudit";
import { BioField, PROFILE_FIELD, ProfileDetailsCard, ProfileField, ProfileSummaryCard, openProfileEdit } from "../components/profile/ProfileLayout";
import { OwnerAccountDesk } from "../components/owner/OwnerAccountDesk";
import { PhoneField, formatPhone, isValidPhone, normalizePhone } from "../components/ui/phone-field";
import { nameCaseOnInput } from "../lib/name-case";
import { AdminShopSection, shopAttentionCount } from "../components/shop/AdminShopSection";
import { ShieldCheck as VcslShield, RefreshCw as VcslRefreshIcon, FileImage as VcslCertIcon } from "lucide-react";
import { confirmAction, confirmWithNote, fill } from "../components/ConfirmHost";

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

  const [activeSection, setActiveSection] = useState<AdminSection>(() => initialTab(ADMIN_SECTIONS, "overview"));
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
  // Desktop Overview "Recent Activities": the newest shop orders (failures leave the list without them).
  const [recentOrders, setRecentOrders] = useState<ShopOrder[]>([]);
  useEffect(() => { listOrders().then(setRecentOrders).catch(() => setRecentOrders([])); }, []);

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
  // Desktop account page: the form shows while editing (as on the owner and vet profiles).
  const [profileEditing, setProfileEditing] = useState(false);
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
  const openApprovals = approvals.filter((item) => item.status === "pending").length;
  const aiOnline = Boolean(modelInfo?.condition_model_loaded && modelInfo?.risk_model_loaded);


  const displayName = adminProfile.name.trim() || defaultAdminName;
  const firstName = displayName.trim().split(/\s+/)[0] || "Admin";

  const openTicketCount = tickets.filter((ticket) => ticket.status !== "resolved").length;
  const sidebarItems: Array<{ id: AdminSection; label: string; shortLabel?: string; icon: typeof User; badge?: number }> = [
    { id: "overview", label: tr("navOverview"), shortLabel: tr("phNavOverview"), icon: HomeIcon },
    { id: "approvals", label: tr("approvals"), shortLabel: tr("phNavApprovals"), icon: ClipboardCheck, badge: openApprovals },
    { id: "veterinarians", label: tr("veterinarians"), shortLabel: tr("vetsShort"), icon: Stethoscope },
    { id: "clinics", label: tr("clinics"), shortLabel: tr("phNavClinics"), icon: Building2 },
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
  const { selectTab, goBack } = useTabRoute<AdminSection>({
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
  // Phones ("SathSuwā Veterinary Approvals Dashboard.png"): Pending / Approved / All.
  const [approvalView, setApprovalView] = useState<"pending" | "approved" | "rejected" | "all">("all");
  const [vetFilter, setVetFilter] = useState<"all" | "active" | "pending" | "inactive">("all");
  const [vetSearch, setVetSearch] = useState("");
  const [vetSpec, setVetSpec] = useState<string>("all");
  const [vetDetails, setVetDetails] = useState<ManagedUser | null>(null);
  const [approvalType, setApprovalType] = useState<"all" | "clinic" | "veterinarian">("all");
  const [approvalSearch, setApprovalSearch] = useState("");
  const isPhone = useIsPhone();
  const [clinicSearch, setClinicSearch] = useState("");
  const [clinicStatus, setClinicStatus] = useState<"all" | "active" | "inactive">("all");
  const [clinicSpec, setClinicSpec] = useState<string>("all");
  const [clinicSort, setClinicSort] = useState<"name" | "rating">("name");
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
    // Rejecting a vet's sign-up asks for an optional reason, which goes into the notice they get.
    let reason = "";
    if (decision === "rejected" && item?.type === "veterinarian" && item.subjectUid) {
      const typed = await confirmWithNote({ tone: "danger", title: fill(tr("cfRejectTitle"), { name }), description: tr("cfRejectDesc"), confirmLabel: tr("reject"), note: { label: tr("k1RejectReason"), placeholder: tr("k1RejectReasonPh"), maxLength: 300 } });
      if (typed === null) return false;
      reason = typed;
    } else {
      const ok = await confirmAction(decision === "approved"
        ? { tone: "success", title: fill(tr("cfApproveTitle"), { name }), description: tr(item?.type === "clinic" ? "cfApproveClinicDesc" : "cfApproveVetDesc"), confirmLabel: tr("approve") }
        : { tone: "danger", title: fill(tr("cfRejectTitle"), { name }), description: tr("cfRejectDesc"), confirmLabel: tr("reject") });
      if (!ok) return false;
    }
    try {
      const updated = await decideApproval(id, decision, reason);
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

  // Decided requests can be cleared from the list so the page doesn't fill up
  // (and are cleared automatically 90 days after the decision); the record
  // stays on the server and the decision in the audit trail.
  async function handleClearDecided() {
    const count = approvals.filter((a) => a.status !== "pending").length;
    if (!count) return;
    const ok = await confirmAction({ tone: "danger", title: fill(tr("k1ApprClearTitle"), { n: String(count) }), description: tr("k1ApprRemoveDesc"), confirmLabel: tr("k1ApprClear") });
    if (!ok) return;
    try {
      await clearDecidedApprovals();
      setApprovals((prev) => prev.filter((a) => a.status === "pending"));
      audit(tr("k1ApprAuditCleared"), String(count));
      toast({ title: tr("k1ApprRemoved"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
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
    if (!isValidPhone(normalizePhone(vetDraft.phone))) {
      toast({ title: tr("errPhoneInvalid"), variant: "error" });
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
        phoneNumber: normalizePhone(vetDraft.phone),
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
      setProfileEditing(false);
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
    // Phones: sign-up requests are decided in Approvals, so the list holds active and inactive vets only.
    if (isPhone && (vet.status === "pending" || vet.status === "rejected")) return false;
    if (vetFilter !== "all" && vet.status !== vetFilter) return false;
    if (vetSpec !== "all" && vet.specialization.trim() !== vetSpec) return false;
    return !vetQuery || [vet.name, vet.email, vet.doctorRegistrationNumber].some((v) => (v || "").toLowerCase().includes(vetQuery));
  });
  // Phones, "All" tab: one group per status (requests first), each under a small heading.
  const VET_STATUS_ORDER: Record<string, number> = { pending: 0, active: 1, inactive: 2, rejected: 3 };
  const listedVets = isPhone && vetFilter === "all" ? [...visibleVets].sort((a, b) => (VET_STATUS_ORDER[a.status] ?? 9) - (VET_STATUS_ORDER[b.status] ?? 9)) : visibleVets;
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
        // Phones: as in the owner app — the floating tab bar, and a back arrow on every section but the Overview.
        floatingTabs
        // Vets as the raised middle button (as AI Chat for owners); a menu button by the logo.
        featuredId="veterinarians"
        phoneMenu
        // Phones: every section opens with a Bookings-style hero under a floating header.
        tintHeader={isPhone}
        // Desktop: the owner / vet shell ("SathSuwā Pet Care Admin Dashboard mn.png") — logo in the sidebar,
        // controls floating on the page, mint page; the active item is the mint pill with the green edge bar.
        deskTheme
        onBack={isPhone && activeSection !== "overview" ? goBack : undefined}
      >

            {/* ─── Dashboard (phones: SathSuwa Admin Dashboard Overview) ─── */}
            {activeSection === "overview" && isPhone && (
              <div className="space-y-3 animate-in">
                {/* "Mint Pet Health Dashboard.png": the design's whole top, greeting / name / line / View Details on its left. */}
                <AdminTopHero eyebrow={`${greeting},`} title={`${firstName}!`} subtitle={tr("g1AdmSub")} footer={(
                  <button type="button" onClick={() => document.getElementById("adm-ov-chart")?.scrollIntoView({ behavior: "smooth", block: "center" })}
                    className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-left text-[12px]/[1.2] font-semibold text-[#156b55] shadow-[0_3px_12px_rgba(14,59,67,0.10)] active:scale-[0.98] dark:bg-surface dark:text-primary">
                    <span className="min-w-0">{tr("g1ViewDetails")}</span><ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )} />

                {/* Four white number cards, 2 x 2: tinted icon disc, number, label, a small chevron disc */}
                <div className="relative grid grid-cols-2 gap-2.5">
                  {([
                    { icon: CalendarCheck, value: openApprovals, label: tr("d3AdmPending"), disc: "bg-[#dcf3e8] text-[#156b55]", go: () => handleSelectSection("approvals") },
                    { icon: Stethoscope, value: activeVetCount, label: tr("g1AdmVets"), disc: "bg-[#e1ecfb] text-[#2f6fd0]", go: () => handleSelectSection("veterinarians") },
                    { icon: Building2, value: clinicsLoading ? "…" : activeClinicCount, label: tr("d3AdmClinics"), disc: "bg-[#ece4fb] text-[#7c4ddb]", go: () => handleSelectSection("clinics") },
                    // Same four numbers as the desktop Overview (owner, Dec 4): the fourth is open support tickets, opening Support.
                    { icon: TicketIcon, value: ticketsLoaded ? openTicketCount : "…", label: tr("d4AdmTickets"), disc: "bg-[#fde3e6] text-[#d0435a]", go: () => handleSelectSection("support") },
                  ] as const).map((c) => (
                    language === "en" ? (
                      <button key={c.label} type="button" onClick={c.go} className="relative flex min-w-0 items-center gap-2.5 rounded-[18px] bg-white py-3 pl-2.5 pr-2 text-left max-[389px]:gap-2 max-[389px]:pl-2 shadow-[0_4px_16px_rgba(14,59,67,0.07)] active:scale-[0.99] disabled:cursor-default dark:bg-surface">
                        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full max-[389px]:h-10 max-[389px]:w-10 dark:bg-primary/15 dark:text-primary", c.disc)}><c.icon className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1 max-[389px]:pr-4">
                          <span className="block text-[18px] font-bold leading-tight tabular-nums text-[#13304a] dark:text-accent">{c.value}</span>
                          <span className="line-clamp-2 block text-[11.5px]/[1.25] text-[#3a5468] max-[389px]:text-[11px]/[1.25] dark:text-accent-subtle">{c.label}</span>
                        </span>
                        {/* Under 390px the chevron sits in the card's corner so long words ("veterinarians") keep the room. */}
                        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 max-[389px]:absolute max-[389px]:right-1.5 max-[389px]:top-1.5 max-[389px]:h-5 max-[389px]:w-5 items-center justify-center rounded-full bg-[#e6f4ee] text-[#13304a] dark:bg-primary/15 dark:text-primary"><ChevronRight className="h-3.5 w-3.5" /></span>
                      </button>
                    ) : (
                      // Sinhala / Tamil: disc, number and chevron on top, the label across the whole card (no split words).
                      <button key={c.label} type="button" onClick={c.go} className="flex min-w-0 flex-col gap-1.5 rounded-[18px] bg-white p-2.5 text-left shadow-[0_4px_16px_rgba(14,59,67,0.07)] active:scale-[0.99] disabled:cursor-default dark:bg-surface">
                        <span className="flex w-full items-center gap-2">
                          <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", c.disc)}><c.icon className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1 text-[18px] font-bold leading-tight tabular-nums text-[#13304a] dark:text-accent">{c.value}</span>
                          <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#13304a] dark:bg-primary/15 dark:text-primary"><ChevronRight className="h-3.5 w-3.5" /></span>
                        </span>
                        <span className="line-clamp-2 block w-full text-[11.5px]/[1.3] text-[#3a5468] dark:text-accent-subtle">{c.label}</span>
                      </button>
                    )
                  ))}
                </div>

                <div id="adm-ov-chart"><PlatformActivityChart appointments={appointments} /></div>
                {(() => {
                  // "Stay on top!": only the real counts that are waiting, joined into one line; Take Action opens the first.
                  const waiting: Array<[number, AdminSection, string]> = [[openApprovals, "approvals", "g1Appr"], [shopAttention, "shop", "g1Orders"], [boardingAttention, "stays", "g1Places"], [openTicketCount, "support", "g1Tickets"]];
                  const open = waiting.filter(([c]) => c > 0);
                  const paw = <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#d4efe2] text-[#156b55] dark:bg-primary/15 dark:text-primary"><SolidPaw className="h-7 w-7" /></span>;
                  if (!open.length) return <AdminNoteCard icon={paw} title={tr("d2CaughtUp")} sub={tr("d2CaughtUpSub")} />;
                  const parts = open.map(([c, , key]) => (c === 1 ? tr(key + "1") : tr(key).replace("{n}", String(c))));
                  const list = parts.length > 1 ? parts.slice(0, -1).join(", ") + tr("g1And") + parts[parts.length - 1] : parts[0];
                  return (
                    <div className={cn("flex items-center gap-3 rounded-[20px] bg-gradient-to-r from-[#e6f6ee] to-[#dcf1e6] p-3 dark:from-surface dark:to-surface", language !== "en" && "flex-wrap")}>
                      {paw}
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-bold text-[#13304a] dark:text-accent">{tr("g1StayTitle")}</span>
                        <span className="mt-0.5 block text-[11.5px]/[1.35] text-[#3a5468] dark:text-accent-muted">{tr("g1StaySub").replace("{list}", list)}</span>
                      </span>
                      <button type="button" onClick={() => handleSelectSection(open[0][1])} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full bg-[#156b55] px-3 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(21,107,85,0.25)] active:scale-[0.98] dark:bg-primary dark:text-[#04211c]", language === "en" ? "h-9" : "ml-[64px] min-h-9 py-1 leading-tight")}>
                        {tr("g1TakeAction")}<ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* ─── Dashboard ─── */}
            {activeSection === "overview" && !isPhone && (() => {
              // "SathSuwā Pet Care Admin Dashboard mn.png": banner, four stat cards, Platform Overview + Recent
              // Activities, then the latest announcement, Quick Actions and the AI service card. Every figure and
              // activity is real; the design's "Need help? Contact support" became the AI service card, since the
              // admin is the support desk.
              const clinicName = (id: string) => clinics.find((c) => c.id === id)?.name || tr("clinic");
              const activities: Activity[] = [
                ...appointments.filter((a) => a.createdAt).map((a) => ({ id: `a-${a.id}`, icon: PawPrint, title: tr("mnActNewAppt"), detail: clinicName(a.clinicId), at: a.createdAt })),
                ...approvals.filter((a) => a.submittedAt).map((a) => ({ id: `p-${a.id}`, icon: a.type === "clinic" ? Building2 : UserRound, title: tr(a.type === "clinic" ? "mnActClinicReq" : "mnActVetReq"), detail: a.name, at: a.submittedAt, onClick: () => handleSelectSection("approvals") })),
                ...recentOrders.map((o) => ({ id: `o-${o.id}`, icon: ShoppingCart, title: tr("mnActOrder"), detail: o.items[0]?.name || o.orderNumber, at: o.createdAt, onClick: () => handleSelectSection("shop") })),
                ...tickets.filter((x) => x.createdAt).map((x) => ({ id: `t-${x.id}`, icon: TicketIcon, title: tr("mnActTicket"), detail: `#${x.number}`, at: x.createdAt as string, onClick: () => handleSelectSection("support") })),
              ];
              const latestAnn = [...announcements].filter((a) => a.active && (!a.expiresAt || new Date(a.expiresAt).getTime() > Date.now()))
                .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())[0];
              return (
              <div className="space-y-5 animate-in">
                {/* The owner's greeting panel (leaves, dog and cat, sun / moon by the hour), as on the owner and vet Overviews. */}
                <OwnerGreetingBanner greeting={greeting} name={firstName} subtitle={tr("mnAdminSub")} />

                {/* Only when it needs someone: a healthy AI service is not news. */}
                {modelInfo && !aiOnline && (
                  <button type="button" onClick={() => handleSelectSection("ai-insights")} className="flex w-full items-center gap-3 rounded-2xl border border-warning/30 bg-warning-light px-4 py-3 text-left text-sm text-warning-fg">
                    <Brain className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 flex-1"><span className="font-semibold">{tr("aiSystems")}</span> · {tr("degradedStatus")}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                )}

                {/* As drawn: the four numbers in one row. */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <AdminDeskStat tone="mint" icon={CalendarDays} value={openApprovals} label={tr("pendingApprovals")} hint={tr("mnStatPendingHint")} onClick={() => handleSelectSection("approvals")} />
                  <AdminDeskStat tone="blue" icon={Stethoscope} value={activeVetCount} label={tr("mnStatVets")} hint={tr("mnStatVetsHint")} onClick={() => handleSelectSection("veterinarians")} />
                  <AdminDeskStat tone="lavender" icon={Building2} value={clinicsLoading ? "…" : activeClinicCount} label={tr("mnStatClinics")} hint={tr("mnStatClinicsHint")} onClick={() => handleSelectSection("clinics")} />
                  <AdminDeskStat tone="rose" icon={TicketIcon} value={ticketsLoaded ? openTicketCount : "…"} label={tr("mnStatTickets")} hint={tr(openTicketCount ? "mnStatTicketsHint" : "mnStatTicketsNone")} onClick={() => handleSelectSection("support")} />
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
                  <PlatformActivityChart appointments={appointments} />
                  <RecentActivities items={activities} loading={!ticketsLoaded} />
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.72fr)]">
                  <section className="relative isolate flex items-center gap-5 overflow-hidden rounded-[20px] bg-gradient-to-r from-[#eef9f4] to-[#d8f1e7] p-5 shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:from-surface dark:to-surface">
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#156b55] dark:bg-primary/15 dark:text-primary"><Megaphone className="h-8 w-8" strokeWidth={1.7} /></span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[15px] font-bold text-[#13304a] dark:text-accent">{latestAnn ? latestAnn.title : tr("mnLatestAnn")}</h3>
                      <p className="mt-1 line-clamp-2 text-[13.5px]/[1.45] text-[#13304a] dark:text-accent-muted">{latestAnn ? latestAnn.body : tr("mnNoAnn")}</p>
                      <button type="button" onClick={() => handleSelectSection("announcements")} className="mt-2 inline-flex items-center gap-1.5 py-1 text-[14px] font-semibold text-[#156b55] underline underline-offset-2 dark:text-primary">
                        {tr(latestAnn ? "mnViewDetails" : "mnNewAnn")}<ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                    <CalendarClock aria-hidden="true" className="h-20 w-20 shrink-0 text-[#156b55]/20 dark:text-primary/25 max-2xl:hidden" strokeWidth={1.3} />
                  </section>
                  <AdminQuickTiles title={tr("mnQuickActions")} items={[
                    { icon: CircleCheck, label: tr("mnQaApprovals"), onClick: () => handleSelectSection("approvals") },
                    { icon: Users, label: tr("mnQaVets"), onClick: () => handleSelectSection("veterinarians") },
                    { icon: Building2, label: tr("mnQaClinics"), onClick: () => handleSelectSection("clinics") },
                    { icon: LifeBuoy, label: tr("mnQaTickets"), onClick: () => handleSelectSection("support") },
                  ]} />
                  <section className="relative isolate overflow-hidden rounded-[20px] bg-[#156b55] p-5 text-white shadow-[0_8px_22px_rgba(21,107,85,0.28)] dark:border dark:border-border dark:bg-surface">
                    <div className="flex items-start gap-3">
                      <Brain className="h-9 w-9 shrink-0" strokeWidth={1.6} />
                      <div className="min-w-0">
                        <h3 className="flex items-center gap-2 text-[17px] font-bold">
                          {tr("mnAiTitle")}
                          <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", aiOnline ? "bg-[#7ee2b5]" : "bg-[#fbbf24]")} />
                        </h3>
                        <p className="mt-1 text-[13px]/[1.45] text-white/85 dark:text-accent-muted">{tr(aiOnline ? "mnAiOnline" : "mnAiDegraded")}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => handleSelectSection("ai-insights")} className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/15 px-4 text-[13.5px] font-semibold hover:bg-white/25">
                      {tr("mnAiOpen")}<ArrowRight className="h-4 w-4" />
                    </button>
                    <PawPrint aria-hidden="true" className="absolute -bottom-2 right-3 h-12 w-12 text-white/15" />
                  </section>
                </div>
              </div>
              );
            })()}

            {/* ─── Approvals (Veterinary Approvals design) ─── */}
            {activeSection === "approvals" && (() => {
              const base = isPhone
                ? approvalView === "pending" ? pendingApprovalItems : approvalView === "approved" || approvalView === "rejected" ? approvals.filter((item) => item.status === approvalView) : approvals
                : approvalTab === "pending" ? pendingApprovalItems : decidedApprovalItems;
              const q = approvalSearch.trim().toLowerCase();
              const shownApprovals = base.filter((item) => {
                if (approvalType !== "all" && item.type !== approvalType) return false;
                if (!q) return true;
                const vet = item.subjectUid ? veterinarians.find((v) => v.id === item.subjectUid) : undefined;
                return [item.name, item.notes, vet?.email, vet?.doctorRegistrationNumber].some((v) => (v || "").toLowerCase().includes(q));
              });
              if (isPhone) {
                const approvedCount = approvals.filter((item) => item.status === "approved").length;
                return (
                  <div className="space-y-3 animate-in">
                    {/* "SathSuwā Veterinary Approvals Dashboard.png": art card, four tiles (Pending / Approved pick the list,
                        Clinics / Veterinarians the type), Pending / Approved / All pills, request cards, closing pill. */}
                    <AdminHero wide={1} art={admApprArt} ratio={0.2593} left={0.216} clear={0.57} title={tr("approvals")} subtitle={tr("d2ApprSub")} />
                    <PhonePillTabs
                      solid
                      label={tr("approvals")}
                      value={approvalView}
                      onChange={setApprovalView}
                      tabs={[
                        { key: "all", icon: LayoutGrid, label: tr("d2All"), count: approvals.length },
                        { key: "pending", icon: Clock, label: tr("tabPending"), count: pendingApprovalItems.length },
                        { key: "approved", icon: CircleCheck, label: tr("d2Approved"), count: approvedCount },
                        { key: "rejected", icon: CircleX, label: statusLabel("rejected"), count: approvals.filter((item) => item.status === "rejected").length },
                      ]}
                    />
                    {approvalView !== "pending" && decidedApprovalItems.length > 0 ? (
                      <div className="flex items-center justify-between gap-3 px-1">
                        <p className={cn("min-w-0 text-[12px]", AD_SUB)}>{tr("k1ApprClearHint")}</p>
                        <button type="button" onClick={() => void handleClearDecided()} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-danger/10 px-3.5 text-[12.5px] font-semibold text-danger"><Trash2 className="h-4 w-4" />{tr("k1ApprClear")}</button>
                      </div>
                    ) : null}
                    {shownApprovals.length === 0 ? (
                      <div className={AD_CARD}>
                        {base.length === 0
                          ? approvalView === "pending"
                            ? <EmptyState icon={ClipboardCheck} title={tr("noPendingApprovals")} description={tr("noPendingApprovalsDesc")} />
                            : <EmptyState icon={ClipboardCheck} title={tr("noDecidedApprovals")} />
                          : <EmptyState icon={ClipboardCheck} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
                      </div>
                    ) : (
                      <ul className="space-y-3">
                        {shownApprovals.map((item) => {
                          const isClinic = item.type === "clinic";
                          const vet = item.subjectUid ? veterinarians.find((v) => v.id === item.subjectUid) : undefined;
                          const TypeIcon = isClinic ? Building2 : Stethoscope;
                          const status = item.status === "pending"
                            ? <AdminPill tone={PILL.pending} dot="bg-[#f08c1a]">{statusLabel(item.status)}</AdminPill>
                            : item.status === "approved" ? <AdminPill tone={PILL.active} icon={CircleCheck}>{statusLabel(item.status)}</AdminPill>
                              : <AdminPill tone={PILL.red} icon={CircleX}>{statusLabel(item.status)}</AdminPill>;
                          const when = new Date(item.submittedAt);
                          const canOpen = true;
                          return (
                            <li key={item.id} className={cn(AD_CARD, "p-3")}>
                              {/* Photo | name, email, reg. no, applied date | status (always top right) over remove / ›. */}
                              <div className="flex items-stretch gap-2">
                              <button type="button" disabled={!canOpen} onClick={() => openApprovalDetails(item.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default">
                                <span className="relative shrink-0">
                                  {vet?.photoDataUrl
                                    ? <img src={vet.photoDataUrl} alt="" className="h-[60px] w-[60px] rounded-[18px] object-cover" />
                                    : <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[18px] bg-[#e6f5ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><TypeIcon className="h-7 w-7" strokeWidth={1.8} /></span>}
                                  {vet?.vcslVerified ? <span title={tr("vcslVerifiedBadge")} className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#2f80ed] text-white dark:border-surface"><Check className="h-3 w-3" strokeWidth={3} /></span> : null}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className={cn("block min-w-0 text-[14.5px] font-bold leading-snug [overflow-wrap:anywhere]", AD_NAVY)}>{isClinic ? item.name : drName(item.name)}</span>
                                  {isClinic ? (
                                    <span className={cn("mt-0.5 block truncate text-[12px]", AD_SUB)}>{[item.submittedBy && !/^[a-f0-9]{24}$/i.test(item.submittedBy) ? tr("byName").replace("{name}", item.submittedBy) : null, item.notes].filter(Boolean).join(" · ")}</span>
                                  ) : (
                                    <>
                                      {vet?.email ? <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px]", AD_SUB)}><Mail className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{vet.email}</span></span> : null}
                                      {vet?.doctorRegistrationNumber ? <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px]", AD_SUB)}><FileText className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{tr("regNoLabel").replace("{n}", vet.doctorRegistrationNumber)}</span></span> : null}
                                    </>
                                  )}
                                  <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px]", AD_SUB)}><CalendarDays className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0">{tr("d3AppliedOn").replace("{d}", `${formatDate(item.submittedAt)} · ${when.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true })}`)}</span></span>
                                  {item.status === "rejected" && item.decisionNote ? <span className="mt-1 block rounded-lg bg-danger/10 px-2 py-1 text-[12px] text-danger [overflow-wrap:anywhere]">{tr("k1ReasonLabel").replace("{reason}", item.decisionNote)}</span> : null}
                                </span>
                              </button>
                              <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                                <span className="[&>span]:px-2 [&>span]:py-0.5 [&>span]:text-[11px] [&_svg]:h-3 [&_svg]:w-3">{status}</span>
                                <span className="flex items-center gap-1">
                                  <button type="button" onClick={() => openApprovalDetails(item.id)} aria-label={tr("viewDetails")} className="flex h-9 w-7 items-center justify-center"><ChevronRight className="h-5 w-5 text-[#13304a] dark:text-accent-faint" /></button>
                                </span>
                              </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <p className="mx-auto flex w-fit items-center gap-2 rounded-full bg-[#dff3e9] px-4 py-2 text-[12.5px] font-medium text-[#156b55] dark:bg-primary/15 dark:text-primary">
                      <ShieldCheckIcon className="h-5 w-5 shrink-0" />{tr("vvTagline")}
                    </p>
                  </div>
                );
              }
              return (
                <div className="space-y-4 animate-in">
                  <LeafBanner icon={<ClipboardCheck className="h-9 w-9" strokeWidth={1.8} />} title={tr("approvals")} subtitle={tr("approvalsSubtitle")} />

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
                          className={cn("inline-flex h-11 items-center gap-2.5 rounded-full px-6 text-[15px] font-semibold transition-colors", active ? "bg-[#156b55] text-white shadow-sm dark:bg-primary" : "text-[#13304a] hover:bg-surface-secondary dark:text-accent")}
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
                        className={cn("inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors", approvalType === value ? "border-primary bg-primary/[0.08] text-[#156b55] dark:text-primary" : "border-[#dfece7] bg-surface text-[#13304a] hover:border-primary/40 dark:border-border dark:text-accent")}
                      >
                        <Icon className="h-5 w-5 text-[#156b55] dark:text-primary" />{label}
                      </button>
                    ))}
                    <SearchInput value={approvalSearch} onChange={setApprovalSearch} placeholder={tr("searchApprovalsPh")} className="ml-auto w-full sm:w-80" />
                    {approvalTab === "decided" && decidedApprovalItems.length > 0 ? (
                      <Button variant="dangerOutline" className="h-11" onClick={() => void handleClearDecided()}><Trash2 />{tr("k1ApprClear")}</Button>
                    ) : null}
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
                              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><TypeIcon className="h-7 w-7" strokeWidth={1.75} /></span>
                              <div className="min-w-0">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex rounded-md bg-[#e6f4ee] px-2 py-0.5 text-xs font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">{isClinic ? tr("clinic") : tr("veterinarian")}</span>
                                  <StatusChip tone={item.status === "approved" ? "success" : item.status === "rejected" ? "danger" : "warning"} className="px-2.5 py-0.5 text-xs">{statusLabel(item.status)}</StatusChip>
                                </span>
                                <p className="mt-1.5 truncate text-[17px] font-bold text-[#13304a] dark:text-accent">{isClinic ? item.name : drName(item.name)}</p>
                                {!isClinic && <p className="text-[13px] text-accent-subtle">{vet?.specialization || tr("veterinarian")}</p>}
                                {vet?.address ? <p className="mt-1.5 flex items-center gap-2 text-[13px] text-[#3a5468] dark:text-accent-muted"><MapPin className="h-4 w-4 shrink-0" />{vet.address}</p> : null}
                                <p className="mt-1.5 flex items-center gap-2 text-[13px] text-[#3a5468] dark:text-accent-muted"><Calendar className="h-4 w-4 shrink-0" />{tr("requestedOn").replace("{date}", formatDate(item.submittedAt))}</p>
                              </div>
                            </div>

                            {/* Who sent it */}
                            <div className="min-w-0 space-y-1.5 border-[#e3efea] text-[13px] dark:border-border lg:border-l lg:pl-6">
                              <p className="flex items-center gap-2 text-accent-subtle"><User className="h-4 w-4" />{tr("submittedBy")}</p>
                              <p className="truncate text-[15px] font-semibold text-[#13304a] dark:text-accent">{vet ? drName(vet.name) : item.submittedBy && !/^[a-f0-9]{24}$/i.test(item.submittedBy) ? item.submittedBy : isClinic ? item.name : drName(item.name)}</p>
                              {vet?.phone ? <p className="flex items-center gap-2 text-[#3a5468] dark:text-accent-muted"><Phone className="h-4 w-4 shrink-0" />{vet.phone}</p> : null}
                              {vet?.email ? <p className="flex items-center gap-2 truncate text-[#3a5468] dark:text-accent-muted"><Mail className="h-4 w-4 shrink-0" />{vet.email}</p> : null}
                            </div>

                            {/* What they sent with it */}
                            <div className="flex min-w-0 items-start gap-3 rounded-2xl bg-[#eef8f4] p-4 dark:bg-surface-secondary">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#156b55] dark:bg-surface dark:text-primary"><FileText className="h-5 w-5" /></span>
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-[#156b55] dark:text-primary">{tr("documentsLabel")}</p>
                                <p className="mt-1 text-[13px] text-[#3a5468] dark:text-accent-muted">
                                  {isClinic
                                    ? item.notes || tr("noDocuments")
                                    : [vet?.doctorRegistrationNumber ? tr("regNoLabel").replace("{n}", vet.doctorRegistrationNumber) : null, vet?.hasVcslCertificate ? tr("vcslCertificateTitle") : null].filter(Boolean).join(" · ") || item.notes || tr("noDocuments")}
                                </p>
                                {!isClinic && item.subjectUid ? (
                                  <button type="button" onClick={() => openApprovalDetails(item.id)} className="mt-2 inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-[#156b55] hover:underline dark:text-primary">{tr("viewDocuments")}<ArrowRight className="h-4 w-4" /></button>
                                ) : null}
                              </div>
                            </div>

                            {/* Decision */}
                            <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:flex-col lg:items-stretch lg:border-l lg:border-[#e3efea] lg:pl-5 dark:lg:border-border">
                              {item.status === "pending" ? (
                                <>
                                  <Button variant="success" className="h-11 min-w-[128px] rounded-full" onClick={() => void handleApprovalDecision(item.id, "approved")}><CircleCheck />{tr("approve")}</Button>
                                  <Button variant="dangerOutline" className="h-11 min-w-[128px] rounded-full" onClick={() => void handleApprovalDecision(item.id, "rejected")}><X />{tr("reject")}</Button>
                                </>
                              ) : (
                                <div className="min-w-[150px] max-w-[220px] text-[13px] text-[#3a5468] dark:text-accent-muted">
                                  {item.decidedAt ? <p className="flex items-center gap-2"><CalendarCheck className="h-4 w-4 shrink-0" />{tr("k1DecidedOn").replace("{d}", formatDate(item.decidedAt))}</p> : null}
                                  {item.status === "rejected" && item.decisionNote ? <p className="mt-1.5 rounded-lg bg-danger/10 px-2 py-1 text-[12.5px] text-danger [overflow-wrap:anywhere]">{tr("k1ReasonLabel").replace("{reason}", item.decisionNote)}</p> : null}
                                </div>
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
              }).sort((a, b) => (clinicSort === "rating" ? (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0) : 0) || a.name.localeCompare(b.name));
              const pendingClinicRequests = pendingApprovalItems.filter((a) => a.type === "clinic").length;
              return (
              <div className="space-y-4 animate-in max-sm:space-y-3">
                {isPhone ? (
                  <>
                    {/* Phone (Pastel Green Clinic Finder admin design): banner, Add clinic, 2 × 2 numbers */}
                    {/* "SathSuwā Veterinary Clinic Dashboard.png" */}
                    <AdminHero wide={2} art={admClinicsArt} ratio={0.267} left={0.255} clear={0.545} title={tr("clinics")} subtitle={tr("d2ClinicsSub")} />
                    <PhonePillTabs<typeof clinicStatus>
                      solid
                      value={clinicStatus}
                      onChange={setClinicStatus}
                      tabs={[
                        { key: "all", icon: Hospital, label: tr("filterAll"), count: clinicsLoading ? undefined : clinics.length },
                        { key: "active", icon: CircleCheck, label: tr("active"), count: clinicsLoading ? undefined : activeClinicCount },
                        { key: "inactive", icon: Ban, tone: "text-[#13304a] dark:text-accent", label: tr("inactive"), count: clinicsLoading ? undefined : clinics.length - activeClinicCount },
                      ]} />
                    {pendingClinicRequests > 0 && (
                      <button type="button" onClick={() => handleSelectSection("approvals")} className="flex w-full items-center gap-2 rounded-xl bg-[#fff6e8] px-3 py-2.5 text-left text-[13px] font-medium text-[#b45309] dark:bg-warning/10 dark:text-warning-fg">
                        <CirclePause className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1">{tr("phClinicRequestsWaiting").replace("{n}", String(pendingClinicRequests))}</span><ChevronRight className="h-4 w-4 shrink-0" />
                      </button>
                    )}
                  </>
                ) : (
                <>
                {/* "Modern Veterinary Clinic Management Dashboard.png": icon tile, title, line, Add Clinic; the clinic building on the right. */}
                {/* The Overview's leafy banner on every admin page (owner, Dec 4); Add Clinic sits in the search row. */}
                <LeafBanner icon={<Hospital className="h-9 w-9" strokeWidth={1.8} />} title={tr("clinics")} subtitle={tr("vvClinicsSub")} />

                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <AdminStatCard tint="mint" icon={Hospital} value={clinicsLoading ? "…" : clinics.length} label={tr("vvTotalClinics")} onClick={() => setClinicStatus("all")} />
                  <AdminStatCard tint="mint" icon={CircleCheck} value={clinicsLoading ? "…" : activeClinicCount} label={tr("vvActiveClinics")} onClick={() => setClinicStatus("active")} />
                  <AdminStatCard tint="sun" icon={Clock} value={pendingClinicRequests} label={tr("vvAwaitingApproval")} onClick={() => handleSelectSection("approvals")} />
                  <AdminStatCard tint="rose" icon={CircleX} value={clinicsLoading ? "…" : clinics.length - activeClinicCount} label={tr("vvInactiveClinics")} onClick={() => setClinicStatus("inactive")} />
                </div>
                </>
                )}

                <ClinicReviewModeration />

                {(isPhone || showAddClinic) && (() => {
                  const clinicForm = (
                    <>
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
                    <Button className="mt-3 max-lg:mt-5 max-lg:h-11 max-lg:w-full max-lg:rounded-full" onClick={handleCreateClinic} disabled={savingClinic}>{savingClinic ? "..." : tr("save")}</Button>
                    </>
                  );
                  return isPhone ? (
                    <FormShell admin open={showAddClinic} onClose={() => setShowAddClinic(false)} title={tr("addClinic")} subtitle={tr("f1AddClinicSub")}>{clinicForm}</FormShell>
                  ) : (
                    <div className={cn(card, "border-primary/40")}>
                      <p className="text-[13px] font-semibold text-accent dark:text-white">{tr("addClinic")}</p>
                      <p className="mt-0.5 text-xs text-accent-subtle">{tr("newClinicHint")}</p>
                      {clinicForm}
                    </div>
                  );
                })()}

                {isPhone ? (
                  <PhoneSearch value={clinicSearch} onChange={setClinicSearch} placeholder={tr("d2SearchClinics")}>
                    <AdminFilterMenu
                      label={tr("d2Filter")}
                      active={clinicSpec !== "all" || clinicSort !== "name"}
                      groups={[
                        { label: tr("sortBy"), value: clinicSort, onChange: (k) => setClinicSort(k as "name" | "rating"), options: [{ key: "name", label: tr("sortName") }, { key: "rating", label: tr("sortHighestRated") }] },
                        { label: tr("specialization"), value: clinicSpec, onChange: setClinicSpec, options: [{ key: "all", label: tr("allSpecializations") }, ...specs.map((sp) => ({ key: sp, label: sp }))] },
                      ]}
                    />
                    <button type="button" aria-label={tr("addClinic")} onClick={() => setShowAddClinic((v) => !v)} className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-[0_4px_10px_rgba(21,107,85,0.28)]", showAddClinic ? "bg-surface text-[#156b55] dark:text-primary" : "bg-[#156b55] text-white dark:bg-primary")}>{showAddClinic ? <X className="h-5 w-5" /> : <Plus className="h-5 w-5" />}</button>
                  </PhoneSearch>
                ) : (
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
                  <SortMenu<"name" | "rating">
                    label={tr("sortBy")}
                    value={clinicSort}
                    onChange={setClinicSort}
                    className="ml-auto [&_button]:h-11 [&_button]:rounded-full [&_button]:px-4 [&>span:first-child]:sr-only"
                    options={[{ key: "name", icon: ArrowDownAZ, label: tr("sortName") }, { key: "rating", icon: Star, label: tr("sortHighestRated") }]}
                  />
                  <Button className="h-11 shrink-0 rounded-full px-5" variant={showAddClinic ? "secondary" : "default"} onClick={() => setShowAddClinic((v) => !v)}>
                    {showAddClinic ? <X /> : <Plus />}{showAddClinic ? tr("cancel") : tr("addClinic")}
                  </Button>
                </FilterBar>
                )}

                {clinicsLoading ? (
                  <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 w-full rounded-[18px]" />)}</div>
                ) : shownClinics.length === 0 ? (
                  <div className="rounded-2xl border border-border bg-surface shadow-xs">
                    {clinics.length === 0
                      ? <EmptyState icon={Building2} title={tr("noClinicsYet")} action={<Button onClick={() => setShowAddClinic(true)}><Plus />{tr("addClinic")}</Button>} />
                      : !clinicSearch.trim() && clinicSpec === "all" && clinicStatus !== "all"
                        ? <EmptyState icon={Building2} title={tr(`d4NoClinics_${clinicStatus}`)} />
                        : <EmptyState icon={Building2} title={tr("d4NoClinicsMatch")} description={tr("noMatchesDesc")} />}
                  </div>
                ) : (
                  <ul className="space-y-3 max-sm:space-y-2">
                    {shownClinics.map((clinic) => {
                      const isEditing = editingClinicId === clinic.id;
                      const open = clinic.isOpen !== false;
                      const showDoctors = expandedClinicId === clinic.id;
                      const lead = clinic.surgeons[0];
                      const hoursLines = clinic.openingHours ? (clinic.openingHours.alwaysOpen ? [{ days: tr("open24h"), time: "", closed: false }] : summarizeHours(clinic.openingHours, locale, tr("closedNow"))) : [];
                      return (
                        <li key={clinic.id} className="rounded-[18px] border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border sm:p-4 max-sm:border-[#e8f0ed] max-sm:p-2.5 max-sm:pr-1 max-sm:shadow-[0_4px_14px_rgba(14,59,67,0.05)]">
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
                          ) : isPhone ? (
                            // Card (design): photo with a pin badge | name (2 lines), address, phone; Active pill + ⋮ on the right;
                            // View Details (doctors & slots) | Edit underneath.
                            <div className="relative">
                              <button type="button" onClick={() => setExpandedClinicId(showDoctors ? null : clinic.id)} aria-expanded={showDoctors} aria-label={showDoctors ? tr("hideDetails") : tr("d1ViewDetails")} className="flex w-full items-center gap-3 pr-1 text-left">
                                <span className="block h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[14px] bg-surface-tertiary">
                                  {clinic.thumbnail ? <img src={clinic.thumbnail} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-accent-faint"><Building2 className="h-6 w-6" /></span>}
                                </span>
                                <span className="min-w-0 flex-1 pr-5">
                                  <span className={cn("block text-[14px] font-bold leading-snug [overflow-wrap:anywhere]", AD_NAVY)}>{clinic.name}</span>
                                  <span className="mt-1 flex min-w-0 items-center gap-2">
                                    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-semibold", open ? "bg-[#e3f5ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg" : "bg-[#fde8e8] text-[#c62828] dark:bg-danger/15 dark:text-danger-fg")}>
                                      <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", open ? "bg-[#22a06b]" : "bg-[#dc2626]")} />{open ? tr("active") : tr("inactive")}
                                    </span>
                                    {clinic.ratingCount && clinic.ratingAvg !== undefined
                                      ? <span className="flex min-w-0 items-center gap-1 text-[12px]"><Star className="h-3.5 w-3.5 shrink-0 fill-star text-star" /><span className={cn("font-semibold", AD_NAVY)}>{clinic.ratingAvg.toFixed(1)}</span><span className={AD_SUB}>({clinic.ratingCount})</span></span>
                                      : null}
                                  </span>
                                  <span className={cn("mt-1 flex min-w-0 items-center gap-1.5 text-[12px]", AD_SUB)}><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{clinic.address}</span></span>
                                </span>
                                <ChevronRight aria-hidden="true" className={cn("h-5 w-5 shrink-0 text-[#13304a] transition-transform dark:text-accent-faint", showDoctors && "rotate-90")} />
                              </button>
                              <span className="absolute -right-1.5 -top-1.5 [&_button]:h-8 [&_button]:w-7 [&_button]:border-0 [&_button]:bg-transparent [&_button]:shadow-none">
                                <MoreMenu
                                  label={tr("moreActions")}
                                  actions={[
                                    { icon: Pencil, label: tr("edit"), onSelect: () => startClinicEdit(clinic) },
                                    open ? { icon: Power, label: tr("deactivateAction"), onSelect: () => void setClinicOpen(clinic, false), danger: true } : { icon: Power, label: tr("activateAction"), onSelect: () => void setClinicOpen(clinic, true) },
                                    { icon: Trash2, label: tr("delete"), onSelect: () => void handleDeleteClinic(clinic), danger: true },
                                  ]}
                                />
                              </span>
                            </div>
                          ) : (
                            <div className="grid gap-4 lg:grid-cols-[176px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
                              {/* Photo with its status */}
                              <div className="relative h-36 overflow-hidden rounded-xl bg-surface-tertiary lg:h-[104px]">
                                {clinic.thumbnail ? <img src={clinic.thumbnail} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-accent-faint"><Building2 className="h-8 w-8" /></span>}
                                <StatusChip tone={open ? "success" : "danger"} className="absolute left-2 top-2 shadow-sm">{open ? tr("active") : tr("inactive")}</StatusChip>
                              </div>
                              {/* Name, address, services */}
                              <div className="min-w-0">
                                <p className="truncate text-[17px] font-bold text-[#13304a] dark:text-accent">{clinic.name}</p>
                                <p className="mt-1.5 flex items-start gap-2 text-[13px] text-[#3a5468] dark:text-accent-muted"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /><span className="line-clamp-2">{clinic.address}{clinic.phone ? ` · ${clinic.phone}` : ""}</span></p>
                                {(clinic.specializations ?? []).length > 0 && (
                                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {(clinic.specializations ?? []).slice(0, 4).map((spec, i) => (
                                      <span key={spec} className={cn("rounded-full px-3 py-1 text-xs font-medium", ["bg-[#e6f4ee] text-[#156b55]", "bg-[#e1ecfb] text-[#2f62b8]", "bg-[#ece8fe] text-[#6c4fd6]", "bg-[#fdebd8] text-[#b45f14]"][i % 4], "dark:bg-surface-tertiary dark:text-accent-muted")}>{spec}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              {/* Who runs it and how to reach it */}
                              <div className="min-w-0 space-y-1.5 border-[#e3efea] text-[13px] text-[#3a5468] dark:border-border dark:text-accent-muted lg:border-l lg:pl-5">
                                <p className="flex items-center gap-2"><User className="h-4 w-4 shrink-0 text-[#13304a] dark:text-accent" /><span className="truncate font-semibold text-[#13304a] dark:text-accent">{lead ? lead.name : tr("noSurgeonsAssigned")}</span></p>
                                {lead ? <p className="pl-6 text-xs text-accent-subtle">{clinic.surgeons.length > 1 ? tr("clinicDoctorsMore").replace("{n}", String(clinic.surgeons.length - 1)) : tr("clinicDoctor")}</p> : null}
                                {clinic.phone ? <p className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" />{clinic.phone}</p> : null}
                                {clinic.email ? <p className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0" /><span className="truncate">{clinic.email}</span></p> : null}
                              </div>
                              {/* Opening hours */}
                              <div className="flex min-w-0 items-start gap-3 border-[#e3efea] dark:border-border lg:border-l lg:pl-5">
                                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#3a5468] dark:text-accent-subtle" />
                                <div className="min-w-0 text-[13px]">
                                  <p className="font-semibold text-[#13304a] dark:text-accent">{tr("operatingHours")}</p>
                                  {hoursLines.length ? hoursLines.slice(0, 3).map((line) => (
                                    <p key={line.days} className="text-[#3a5468] dark:text-accent-muted">{line.days}{line.time ? `: ${line.time}` : ""}</p>
                                  )) : <p className="text-accent-faint">{tr("adminHoursNotSet")}</p>}
                                </div>
                              </div>
                              {/* Actions */}
                              <div className="flex items-center gap-1.5 lg:justify-end">
                                {open ? (
                                  <button type="button" className="inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] border-[#156b55] bg-surface px-5 text-[14px] font-medium text-[#156b55] transition-colors hover:bg-[#eef8f3] dark:border-primary dark:text-primary dark:hover:bg-primary/10" onClick={() => setExpandedClinicId(showDoctors ? null : clinic.id)}><Eye className="h-4 w-4" />{showDoctors ? tr("hideDetails") : tr("viewDetails")}</button>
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
                            <div className="mt-4 border-t border-border px-1 pt-4 max-sm:mt-3 max-sm:px-0 max-sm:pr-1.5 max-sm:pt-3">
                              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent">{tr("surgeonsSlots")}<Badge>{clinic.surgeons.length}</Badge></p>
                        {clinic.surgeons.length === 0 && <p className="mt-2 text-[13px] text-accent-subtle">{tr("noSurgeonsAssigned")}</p>}
                        <div className="mt-2 space-y-2">
                          {clinic.surgeons.map((surgeon) => (
                            <div key={surgeon.id} className="min-w-0 rounded-lg border border-border/60 p-3 dark:border-neutral-800 max-sm:rounded-xl max-sm:p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {editingSurgeonId === surgeon.id ? (
                                  // Inline edit: clinics were editable but surgeons were
                                  // delete-only, even though the API already accepted a
                                  // name/specialization update.
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      className={cn(inputClass, "h-8 w-44 max-sm:h-10 max-sm:w-full")}
                                      placeholder={tr("surgeonName")}
                                      value={editingSurgeonDraft.name}
                                      onInput={nameCaseOnInput}
                                      onChange={(e) => setEditingSurgeonDraft((d) => ({ ...d, name: e.target.value }))}
                                    />
                                    <input
                                      className={cn(inputClass, "h-8 w-40 max-sm:h-10 max-sm:w-full")}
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
                                <div className="flex items-center gap-2 max-sm:w-full">
                                  {/* Which login account this clinic listing belongs to */}
                                  <SelectField
                                    size="sm"
                                    className="w-56 max-sm:w-full"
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

                        <div className="mt-3 flex flex-wrap items-center gap-2 max-sm:rounded-xl max-sm:bg-surface-secondary max-sm:p-2.5">
                          <input
                            className={cn(inputClass, "h-8 w-44 max-sm:h-10 max-sm:w-full")}
                            placeholder={tr("surgeonName")}
                            value={surgeonDraftByClinic[clinic.id]?.name || ""}
                            onInput={nameCaseOnInput}
                            onChange={(e) => setSurgeonDraftByClinic((prev) => ({ ...prev, [clinic.id]: { ...(prev[clinic.id] || { specialization: "", userId: "" }), name: e.target.value } }))}
                          />
                          <input
                            className={cn(inputClass, "h-8 w-40 max-sm:h-10 max-sm:w-full")}
                            placeholder={tr("specialization")}
                            value={surgeonDraftByClinic[clinic.id]?.specialization || ""}
                            onChange={(e) => setSurgeonDraftByClinic((prev) => ({ ...prev, [clinic.id]: { ...(prev[clinic.id] || { name: "", userId: "" }), specialization: e.target.value } }))}
                          />
                          {/* Optional: bind this listing to the vet's login account */}
                          <SelectField
                            size="sm"
                            className="w-56 max-sm:w-full"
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

                {!isPhone && <InfoBar linkLabel={tr("manageApprovals")} onLink={() => handleSelectSection("approvals")}>{tr("clinicsInfoBar")}</InfoBar>}
                {isPhone && !clinicsLoading && clinics.length > 0 && (
                  <AdminNoteCard icon={<ShieldCheckIcon className="h-11 w-11 fill-[#156b55] text-white dark:fill-primary" strokeWidth={1.6} />} title={tr("d2ClinicsRegistered").replace("{n}", String(clinics.length))} sub={tr("d2HelpingPets")} />
                )}
              </div>
              );
            })()}

            {/* ─── Veterinarians (SathSuwā Veterinarian Dashboard design) ─── */}
            {activeSection === "veterinarians" && (
              <div className="space-y-4 animate-in max-sm:space-y-3">
                {isPhone ? (
                  <>
                    {/* "SathSuwā Veterinarian Approvals.png" */}
                    <AdminHero wide={0} art={admVetsArt} ratio={0.2944} left={0.208} clear={0.56} title={tr("veterinarians")} subtitle={tr("d2VetsSub")} />
                    {/* One slim bar that also filters the list, as on the vet app */}
                    <PhonePillTabs<typeof vetFilter>
                      solid
                      value={vetFilter}
                      onChange={setVetFilter}
                      tabs={[
                        { key: "all", icon: Users, label: tr("filterAll"), count: veterinarians.filter((v) => v.status === "active" || v.status === "inactive").length },
                        { key: "active", icon: CircleCheck, tone: "text-[#22a06b]", label: tr("active"), count: veterinarians.filter((v) => v.status === "active").length },
                        { key: "inactive", icon: CircleMinus, tone: "text-[#7b8794]", label: tr("inactive"), count: veterinarians.filter((v) => v.status === "inactive").length },
                      ]} />
                  </>
                ) : (
                <>
                <LeafBanner icon={<Stethoscope className="h-9 w-9" strokeWidth={1.8} />} title={tr("veterinarians")} subtitle={tr("vetsBannerSubtitle")} />

                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <AdminStatCard labelFirst tint="mint" icon={Users} value={veterinarians.length} label={tr("statTotalVets")} hint={tr("hintRegisteredVets")} onClick={() => setVetFilter("all")} />
                  <AdminStatCard labelFirst tint="blue" icon={ShieldCheckIcon} value={veterinarians.filter((v) => v.status === "active").length} label={tr("active")} hint={tr("hintCanReceive")} onClick={() => setVetFilter("active")} />
                  <AdminStatCard labelFirst tint="peach" icon={AlarmClock} value={veterinarians.filter((v) => v.status === "pending").length} label={tr("filterPendingApproval")} hint={tr("hintAwaitingReview")} onClick={() => setVetFilter("pending")} />
                  <AdminStatCard labelFirst tint="lavender" icon={Ban} value={veterinarians.filter((v) => v.status === "inactive").length} label={tr("inactive")} hint={tr("hintUnavailable")} onClick={() => setVetFilter("inactive")} />
                </div>
                </>
                )}

                {!isPhone && <VcslRegisterBar status={vcsl} onStatus={setVcsl} />}

                <section className="space-y-4 rounded-[20px] border border-[#e3efea] bg-surface/60 p-3 shadow-xs dark:border-border sm:p-4 max-sm:space-y-3 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none">
                  {isPhone ? (
                    <PhoneSearch value={vetSearch} onChange={setVetSearch} placeholder={tr("d2SearchVets")}>
                      <AdminFilterMenu label={tr("d2Filter")} active={vetSpec !== "all"} groups={[{ label: tr("specialization"), value: vetSpec, onChange: setVetSpec, options: [{ key: "all", label: tr("allSpecializations") }, ...vetSpecializations.map((x) => ({ key: x, label: x }))] }]} />
                      <button type="button" aria-label={tr("addVet")} onClick={() => setAddingVet(true)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white shadow-[0_4px_10px_rgba(21,107,85,0.28)] dark:bg-primary"><Plus className="h-5 w-5" /></button>
                    </PhoneSearch>
                  ) : (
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
                    <Button onClick={() => setAddingVet(true)} className="ml-auto h-11 rounded-full px-5 max-sm:h-9 max-sm:w-full"><Plus />{tr("addVet")}</Button>
                  </div>
                  )}

                  {visibleVets.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-surface">
                      {veterinarians.length === 0
                        ? <EmptyState icon={Stethoscope} title={tr("noVetsYet")} description={tr("noVetsYetDesc")} action={<Button onClick={() => setAddingVet(true)}><Plus />{tr("addVet")}</Button>} />
                        : !vetQuery && vetSpec === "all" && vetFilter !== "all"
                          ? <EmptyState icon={Stethoscope} title={tr(`d4NoVets_${vetFilter}`)} description={tr(`d4NoVetsSub_${vetFilter}`)} />
                          : <EmptyState icon={Stethoscope} title={tr("d4NoVetsMatch")} description={tr("noMatchesDesc")} />}
                    </div>
                  ) : (
                    <ul className="grid gap-4 max-sm:gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {listedVets.map((vet, vi) => {
                        const isEditing = editingVetId === vet.id;
                        const pendingApproval = approvalFor(vet.id);
                        if (!isPhone && isEditing && editingVetDraft) {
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
                        if (isPhone) {
                          // Compact card: tap opens the details; only a request needing a
                          // decision gets buttons, everything else sits in the ⋮ menu.
                          const groupStart = false as boolean; // phones: one plain list (the tabs already say which status)
                          return (
                            <Fragment key={vet.id}>
                            {groupStart && (
                              <li className={cn(vi > 0 && "pt-2")}>
                                {/* Tinted section row (design): status icon, title, green count, View all. */}
                                <div className="flex items-center gap-2.5 rounded-[16px] bg-[#e4f5ec] px-3 py-1.5 dark:bg-surface-secondary">
                                  {vet.status === "pending" ? <Clock className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" /> : vet.status === "active" ? <CircleCheck className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" /> : <CircleMinus className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />}
                                  <span className={cn("min-w-0 flex-1 text-[15px] font-bold", AD_NAVY)}>{vet.status === "pending" ? tr("d2AwaitingApproval") : statusText}</span>
                                  <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#22a06b] px-1.5 text-[12px] font-bold text-white">{listedVets.filter((v) => v.status === vet.status).length}</span>
                                  <button type="button" onClick={() => setVetFilter(vet.status === "pending" ? "pending" : vet.status === "inactive" ? "inactive" : "active")} className="ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 text-[13px] font-semibold text-[#156b55] dark:text-primary">{tr("viewAll")}<ArrowRight className="h-4 w-4" /></button>
                                </div>
                              </li>
                            )}
                            {/* Card (design): square photo | divider | name, Reg. no, email, specialization; status pill (and the
                                application date) on the right; Reject / Approve under the details while the sign-up waits.
                                Tapping opens the vet's page, which holds every other action. */}
                            <li className={cn(AD_CARD, "p-3")}>
                              <div className="flex items-start gap-3">
                                <button type="button" onClick={() => setVetDetails(vet)} aria-label={drName(vet.name)} className="relative shrink-0">
                                  {vet.photoDataUrl
                                    ? <img src={vet.photoDataUrl} alt="" className="h-[72px] w-[72px] rounded-[16px] object-cover" />
                                    : <span className="flex h-[72px] w-[72px] items-center justify-center rounded-[16px] bg-[#e6f5ee] text-[24px] font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{vet.name.replace(/^dr\.?\s*/i, "").charAt(0).toUpperCase()}</span>}
                                  {vet.vcslVerified ? <span title={tr("vcslVerifiedBadge")} className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#156b55] text-white dark:border-surface"><Check className="h-3 w-3" strokeWidth={3} /></span> : null}
                                </button>
                                <span aria-hidden="true" className="w-px self-stretch bg-[#cfe9dc] dark:bg-border" />
                                <button type="button" onClick={() => setVetDetails(vet)} className="min-w-0 flex-1 text-left">
                                  <span className={cn("block text-[15px] font-bold leading-snug [overflow-wrap:anywhere]", AD_NAVY)}>{drName(vet.name)}</span>
                                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="contents">
                                      {vet.status === "pending" ? <AdminPill tone={PILL.pending} icon={Clock}>{tr("phPendingShort")}</AdminPill>
                                        : vet.status === "active" ? <AdminPill tone={PILL.active} dot="bg-[#22a06b]">{tr("active")}</AdminPill>
                                          : vet.status === "rejected" ? <AdminPill tone={PILL.red} icon={CircleX}>{statusText}</AdminPill>
                                            : <AdminPill tone={PILL.grey} icon={CircleMinus}>{statusText}</AdminPill>}
                                      {vet.status === "pending" && pendingApproval ? <span className={cn("text-[11.5px] leading-tight", AD_SUB)}>{tr("d2AppliedOnShort")} <span className={AD_NAVY}>{formatDate(pendingApproval.submittedAt)}</span></span> : null}
                                    </span>
                                  </span>
                                  {vet.doctorRegistrationNumber ? <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px]", AD_SUB)}><IdCard className="h-4 w-4 shrink-0" /><span className="truncate">{tr("regNoLabel").replace("{n}", vet.doctorRegistrationNumber)}</span></span> : null}
                                  {vet.email ? <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px]", AD_SUB)}><Mail className="h-4 w-4 shrink-0" /><span className="truncate">{vet.email}</span></span> : null}
                                  <span className={cn("mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px]", AD_SUB)}><Stethoscope className="h-4 w-4 shrink-0" /><span className="truncate">{vet.specialization || tr("generalPractice")}</span></span>
                                </button>
                              </div>
                              {vet.status === "pending" && pendingApproval ? (
                                <div className="mt-2.5 grid grid-cols-2 gap-2.5 pl-[84px] max-[359px]:pl-0">
                                  <button type="button" onClick={() => void handleApprovalDecision(pendingApproval.id, "rejected")} className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#fde3e3] px-2 text-[13.5px] font-semibold text-[#dc2626] dark:bg-danger/15 dark:text-danger-fg"><X className="h-4 w-4 shrink-0" />{tr("reject")}</button>
                                  <button type="button" onClick={() => void handleApprovalDecision(pendingApproval.id, "approved")} className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 text-[13.5px] font-semibold text-white shadow-[0_4px_10px_rgba(21,107,85,0.25)] dark:bg-primary"><Check className="h-4 w-4 shrink-0" />{tr("approve")}</button>
                                </div>
                              ) : null}
                            </li>
                            </Fragment>
                          );
                        }
                        return (
                          <li key={vet.id} className="flex flex-col rounded-[18px] border border-[#e3efea] bg-surface p-5 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border max-sm:p-3.5">
                            <div className="flex items-start justify-between gap-3">
                              <span className="relative">
                                <Avatar className="h-[76px] w-[76px] bg-surface ring-2 ring-[#e3efea] dark:ring-border max-sm:h-12 max-sm:w-12">
                                  {vet.photoDataUrl ? <AvatarImage src={vet.photoDataUrl} alt={vet.name} className="object-cover" /> : null}
                                  <AvatarFallback className="text-xl font-bold">{vet.name.charAt(0).toUpperCase()}</AvatarFallback>
                                </Avatar>
                                {vet.status === "active" ? <span aria-hidden="true" className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full bg-[#22a06b] ring-2 ring-surface" /> : null}
                              </span>
                              <StatusChip tone={statusTone}>{statusText}</StatusChip>
                            </div>
                            <p className="mt-4 truncate text-[17px] font-bold text-[#13304a] dark:text-accent max-sm:mt-2 max-sm:text-[15px]">{drName(vet.name)}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[14px] text-accent-subtle">
                              {tr("veterinarian")}
                              {vet.vcslVerified ? <span title={vet.vcslRegisteredName ? `${tr("vcslRegisterName")}: ${vet.vcslRegisteredName}` : undefined} className="inline-flex items-center gap-1 rounded-full bg-[#dff4ec] px-2 py-0.5 text-xs font-semibold text-[#156b55] dark:bg-success/15 dark:text-success-fg"><VcslShield className="h-3 w-3" />{tr("vcslVerifiedBadge")}</span> : null}
                            </p>
                            <ul className="mt-4 space-y-2.5 text-[13px] text-[#3a5468] dark:text-accent-muted max-sm:mt-2 max-sm:space-y-1">
                              <li className="flex items-center gap-2.5"><Stethoscope className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="truncate">{vet.specialization || tr("generalPractice")}</span></li>
                              {vet.doctorRegistrationNumber ? <li className="flex items-center gap-2.5"><IdCard className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="truncate">{tr("regNoLabel").replace("{n}", vet.doctorRegistrationNumber)}</span></li> : null}
                              <li className="flex items-center gap-2.5"><Mail className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="truncate">{vet.email}</span></li>
                              {vet.phone ? <li className="flex items-center gap-2.5"><Phone className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" /><span className="truncate">{vet.phone}</span></li> : null}
                            </ul>
                            <div className="mt-auto flex items-center gap-2 pt-5 max-sm:pt-3">
                              <Button variant="secondary" className="h-10 flex-1 rounded-full px-3 max-sm:h-9" onClick={() => setVetDetails(vet)}><Eye />{tr("viewDetails")}</Button>
                              {vet.status === "pending"
                                ? <Button className="h-10 flex-1 rounded-full px-3" onClick={() => (pendingApproval ? openApprovalDetails(pendingApproval.id) : handleSelectSection("approvals"))}><Eye />{tr("reviewAction")}</Button>
                                : <Button className="h-10 flex-1 rounded-full px-3" onClick={() => { setEditingVetId(vet.id); setEditingVetDraft({ ...vet }); }}><Settings />{tr("manageAction")}</Button>}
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

                  {!isPhone && <InfoBar linkLabel={tr("approvals")} onLink={() => handleSelectSection("approvals")}>{tr("vetsInfoBar")}</InfoBar>}
                  {isPhone && (
                    <>
                      <AdminNoteCard icon={<ShieldCheckIcon className="h-11 w-11 fill-[#156b55] text-white dark:fill-primary" strokeWidth={1.6} />} title={tr("d2KeepTrusted")} sub={tr("d2KeepTrustedSub")} />
                      <VcslRegisterBar status={vcsl} onStatus={setVcsl} phone />
                    </>
                  )}
                </section>
              </div>
            )}

            {/* A vet's full record, from "View details" */}
            {/* Phones: the vet's own page (details, or the edit form after Manage) */}
            {(() => {
              const v = vetDetails ? veterinarians.find((x) => x.id === vetDetails.id) ?? null : null;
              const editing = Boolean(v && editingVetId === v.id && editingVetDraft);
              const close = () => { setVetDetails(null); setEditingVetId(null); setEditingVetDraft(null); };
              const pending = v ? approvalFor(v.id) : undefined;
              const statusText = !v ? "" : v.status === "active" ? tr("active") : v.status === "inactive" ? tr("inactive") : v.status === "pending" ? tr("filterPendingApproval") : statusLabel(v.status);
              const tone = !v ? "neutral" : v.status === "active" ? "success" : v.status === "pending" ? "warning" : v.status === "rejected" ? "danger" : "neutral";
              const field = (label: string, key: "name" | "phone" | "specialization" | "age" | "address", required?: boolean) => (
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-semibold text-[#13304a] dark:text-accent">{label}{required ? <span className="text-danger" aria-hidden="true"> *</span> : null}</Label>
                  <Input
                    value={editingVetDraft?.[key] ?? ""}
                    onInput={key === "name" ? nameCaseOnInput : undefined}
                    onChange={(e) => setEditingVetDraft((d) => (d ? { ...d, [key]: e.target.value } : d))}
                    className="h-11 rounded-xl"
                  />
                </div>
              );
              return (
                <PhoneDetailPage
                  open={isPhone && Boolean(v)}
                  title={editing ? tr("manageAction") : v ? drName(v.name) : ""}
                  backLabel={tr("goBack")}
                  onClose={close}
                  footer={!v ? null : editing ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="secondary" className="h-11 rounded-full" onClick={() => { setEditingVetId(null); setEditingVetDraft(null); }}>{tr("cancel")}</Button>
                      <Button className="h-11 rounded-full" onClick={() => void saveVetEdit()}><Check />{tr("save")}</Button>
                    </div>
                  ) : v.status === "pending" && pending ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="dangerOutline" className="h-11 rounded-full" onClick={() => void handleApprovalDecision(pending.id, "rejected")}><X />{tr("reject")}</Button>
                      <Button variant="success" className="h-11 rounded-full" onClick={() => void handleApprovalDecision(pending.id, "approved")}><Check />{tr("approve")}</Button>
                    </div>
                  ) : v.status === "active" || v.status === "inactive" ? (
                    <div className="grid grid-cols-2 gap-2">
                      {v.status === "active"
                        ? <Button variant="dangerOutline" className="h-11 rounded-full" onClick={() => void toggleVeterinarianStatus(v.id)}><Ban />{tr("deactivateAction")}</Button>
                        : <Button variant="success" className="h-11 rounded-full" onClick={() => void toggleVeterinarianStatus(v.id)}><CircleCheck />{tr("activateAction")}</Button>}
                      <Button className="h-11 rounded-full" onClick={() => { setEditingVetId(v.id); setEditingVetDraft({ ...v }); }}><Settings />{tr("manageAction")}</Button>
                    </div>
                  ) : null}
                >
                  {v && (editing ? (
                    <section className="space-y-3.5 rounded-2xl border border-[#e3efea] bg-surface p-4 dark:border-border">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-14 w-14 bg-[#e6f4ee] dark:bg-primary/15">
                          {v.photoDataUrl ? <AvatarImage src={v.photoDataUrl} alt={v.name} className="object-cover" /> : null}
                          <AvatarFallback className="bg-[#e6f4ee] text-lg font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{v.name.replace(/^dr\.?\s*/i, "").charAt(0).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <Button variant="secondary" size="sm" className="rounded-full" onClick={() => setPhotoVetId(v.id)}><Camera />{v.photoDataUrl ? tr("changePhoto") : tr("addPhoto")}</Button>
                      </div>
                      {field(tr("name"), "name", true)}
                      {field(tr("phone"), "phone", true)}
                      {field(tr("specialization"), "specialization", true)}
                      {field(tr("age"), "age")}
                      {field(tr("address"), "address")}
                    </section>
                  ) : (
                    <>
                      {/* Who: photo, name, specialization, status */}
                      <section className="flex items-center gap-3.5 rounded-2xl border border-[#e3efea] bg-surface p-4 dark:border-border">
                        <span className="relative shrink-0">
                          <Avatar className="h-16 w-16 bg-[#e6f4ee] dark:bg-primary/15">
                            {v.photoDataUrl ? <AvatarImage src={v.photoDataUrl} alt={v.name} className="object-cover" /> : null}
                            <AvatarFallback className="bg-[#e6f4ee] text-xl font-bold text-[#156b55] dark:bg-primary/15 dark:text-primary">{v.name.replace(/^dr\.?\s*/i, "").charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          {v.status === "active" ? <span aria-hidden="true" className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-[#22a06b] ring-2 ring-surface" /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[17px] font-bold text-[#13304a] dark:text-accent">{drName(v.name)}</p>
                          <p className="truncate text-[13px] text-accent-subtle">{v.specialization || tr("generalPractice")}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-1.5">
                            <StatusChip tone={tone as "success" | "warning" | "danger" | "neutral"}>{statusText}</StatusChip>
                            {v.vcslVerified ? <span className="inline-flex items-center gap-1 rounded-full bg-[#dff4ec] px-2 py-0.5 text-xs font-semibold text-[#156b55] dark:bg-success/15 dark:text-success-fg"><VcslShield className="h-3 w-3" />{tr("vcslVerifiedBadge")}</span> : null}
                          </p>
                        </div>
                      </section>
                      {/* Details as rows */}
                      <section className="divide-y divide-[#eef3f1] rounded-2xl border border-[#e3efea] bg-surface px-4 dark:divide-border dark:border-border">
                        {([
                          [IdCard, tr("regNumber"), v.doctorRegistrationNumber, undefined],
                          v.vcslVerified ? [VcslShield, tr("vcslRegisterName"), v.vcslRegisteredName || tr("vcslVerifiedBadge"), undefined] : null,
                          [Mail, tr("email"), v.email, v.email ? `mailto:${v.email}` : undefined],
                          [Phone, tr("phone"), v.phone, v.phone ? `tel:${v.phone}` : undefined],
                          [MapPin, tr("address"), v.address, undefined],
                          [Calendar, tr("joinedOn"), v.createdAt ? formatDate(v.createdAt) : "", undefined],
                        ] as Array<[typeof Mail, string, string | undefined, string | undefined] | null>).filter((row): row is [typeof Mail, string, string, string | undefined] => Boolean(row && row[2])).map(([Icon, label, value, href]) => {
                          const body = (
                            <>
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-4 w-4" /></span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-xs text-accent-subtle">{label}</span>
                                <span className="block text-[14px] font-medium text-accent [overflow-wrap:anywhere]">{value}</span>
                              </span>
                            </>
                          );
                          return href
                            ? <a key={label} href={href} className="flex items-center gap-3 py-3">{body}<ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" /></a>
                            : <div key={label} className="flex items-center gap-3 py-3">{body}</div>;
                        })}
                      </section>
                      {v.hasVcslCertificate && (
                        <button type="button" onClick={() => openVcslCertificate(v)} className="flex w-full items-center gap-3 rounded-2xl border border-[#e3efea] bg-surface px-4 py-3 text-left dark:border-border">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><VcslCertIcon className="h-4 w-4" /></span>
                          <span className="min-w-0 flex-1 text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr("vcslViewCertificate")}</span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
                        </button>
                      )}
                      <button type="button" onClick={() => handleDeleteVeterinarian(v.id, v.name)} className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[14px] font-semibold text-danger-fg">
                        <Trash2 className="h-4 w-4" />{tr("delete")}
                      </button>
                    </>
                  ))}
                </PhoneDetailPage>
              );
            })()}
            <Dialog open={Boolean(vetDetails) && !isPhone} onOpenChange={(open) => { if (!open) setVetDetails(null); }}>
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
                    <div className="mt-5 flex flex-wrap justify-end gap-2 max-sm:grid max-sm:grid-cols-1 max-sm:[&>button]:h-11 max-sm:[&>button]:rounded-full">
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
              const adminDetailsCard = (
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
                      <Label htmlFor="pf-designation" className="text-[14px] font-medium text-[#13304a] dark:text-accent">{tr("pfDesignation")}<span className="ml-0.5 text-danger" aria-hidden="true">*</span></Label>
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
              );
              const saved = savedAdminProfile ?? adminProfile;
              // Desktop: the owner's / vet's account page (owner, Dec 4: one profile layout for all three roles).
              if (!isPhone) return (
                <OwnerAccountDesk
                  tr={tr}
                  locale={locale}
                  name={displayName}
                  photoUrl={adminProfile.photoDataUrl || undefined}
                  roleLabel={adminProfile.designation ? (designations.find((d) => d.value === adminProfile.designation)?.label ?? adminProfile.designation) : tr("pfDes_administrator")}
                  email={adminProfile.email}
                  phone={saved.phone}
                  dateOfBirth=""
                  address=""
                  lastLoginAt={adminLastLogin}
                  title={tr("pfAdminTitle")}
                  subtitle={tr("pfAdminSub")}
                  details={[
                    [tr("dacFullName"), saved.name],
                    [tr("pfDesignation"), saved.designation ? (designations.find((d) => d.value === saved.designation)?.label ?? saved.designation) : tr("pfDes_administrator")],
                    [tr("dacEmail"), adminProfile.email],
                    [tr("dacPhone"), saved.phone ? formatPhone(saved.phone) : ""],
                    [tr("j1Bio"), saved.bio],
                  ]}
                  statIcons={[Stethoscope, Building2, ClipboardCheck]}
                  stats={[
                    [veterinarians.length, tr("veterinarians"), () => handleSelectSection("veterinarians")],
                    [clinics.length, tr("clinics"), () => handleSelectSection("clinics")],
                    [openApprovals, tr("approvals"), () => handleSelectSection("approvals")],
                  ]}
                  help={false}
                  editing={profileEditing}
                  editForm={adminDetailsCard}
                  onEdit={() => setProfileEditing(true)}
                  onCloseEdit={() => { if (savedAdminProfile) setAdminProfile(savedAdminProfile); setProfileErrors({}); setProfileEditing(false); }}
                  onEditPhoto={() => { setProfileEditing(true); window.setTimeout(() => openProfileEdit(true), 60); }}
                  onLogout={() => setConfirmingSignOut(true)}
                />
              );
              return (
                <div className="animate-in space-y-5">
                  <div className="grid gap-5">
                    <ProfileSummaryCard
                      onSignOut={() => setConfirmingSignOut(true)}
                      name={displayName}
                      photoUrl={adminProfile.photoDataUrl || undefined}
                      roleLabel={adminProfile.designation ? (designations.find((d) => d.value === adminProfile.designation)?.label ?? adminProfile.designation) : tr("pfDes_administrator")}
                      roleIcon={ShieldCheck}
                      // phones: the tab bar's short words, so SI/TA labels fit a third of the screen without breaking
                      stats={[[veterinarians.length, tr(isPhone ? "vetsShort" : "veterinarians")], [clinics.length, tr(isPhone ? "phNavClinics" : "clinics")], [openApprovals, tr(isPhone ? "phNavApprovals" : "approvals")]]}
                      statIcons={[Stethoscope, Building2, ClipboardCheck]}
                      statActions={[() => handleSelectSection("veterinarians"), () => handleSelectSection("clinics"), () => handleSelectSection("approvals")]}
                      tagline={tr("phPfTaglineAdmin")}
                      footer={{ title: tr("phPfFootOwnerT"), text: tr("phPfFootOwnerS") }}
                      email={adminProfile.email}
                      phone={(savedAdminProfile ?? adminProfile).phone}
                      lastLoginAt={adminLastLogin}
                      phoneHero={{ art: vetApptsHero, clear: 0.45, ratio: 0.458, card: true, admin: true }}
                      underHeader
                      heroLine={tr("d2ProfileLine")}
                      appearance
                    />
                    {adminDetailsCard}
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

      <FormShell admin open={addingVet} onClose={() => setAddingVet(false)} title={tr("addVet")} subtitle={isPhone ? tr("f1AddVetSub") : tr("addVetSubtitle")} className="max-w-2xl">
          <div className="mt-6 grid gap-4 max-lg:mt-0 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>{tr("fullName")} *</Label><Input value={vetDraft.name} onInput={nameCaseOnInput} onChange={(e) => setVetDraft((d) => ({ ...d, name: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("registrationNumber")} *</Label><Input value={vetDraft.doctorRegistrationNumber} onChange={(e) => setVetDraft((d) => ({ ...d, doctorRegistrationNumber: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("email")} *</Label><Input type="email" value={vetDraft.email} onChange={(e) => setVetDraft((d) => ({ ...d, email: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("password")} *</Label><Input type="password" autoComplete="new-password" value={vetDraft.initialPassword} onChange={(e) => setVetDraft((d) => ({ ...d, initialPassword: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>{tr("phone")} *</Label><PhoneField aria-label={tr("phone")} value={vetDraft.phone} onChange={(v) => setVetDraft((d) => ({ ...d, phone: v }))} /></div>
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
          <div className="mt-6 flex justify-end gap-2 max-lg:grid max-lg:grid-cols-2">
            <Button variant="secondary" className="max-lg:h-11 max-lg:rounded-full" onClick={() => setAddingVet(false)}>{tr("cancel")}</Button>
            <Button className="max-lg:h-11 max-lg:rounded-full" onClick={handleAddVeterinarian}><Plus />{tr("addVet")}</Button>
          </div>
      </FormShell>

      {/* Veterinarian sign-up: everything they entered, reviewed before deciding. */}
      <Dialog open={reviewingApproval !== null} onOpenChange={(open) => { if (!open) setReviewingApprovalId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewingApproval?.type === "clinic" ? tr("clinic") : tr("vetApplicationTitle")}</DialogTitle>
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
              {/* Phones: the decision as two equal buttons, Close underneath */}
              <div className="mt-4 flex flex-wrap justify-end gap-2 max-sm:grid max-sm:grid-cols-2">
                <Button variant="secondary" className="max-sm:order-last max-sm:col-span-2 max-sm:h-10 max-sm:rounded-full" onClick={() => setReviewingApprovalId(null)}>{tr("closeAction")}</Button>
                {reviewingApproval.status === "pending" && (
                  <>
                    <Button variant="dangerOutline" className="max-sm:h-11 max-sm:rounded-full" onClick={() => void decideFromDetails("rejected")}><X className="h-3.5 w-3.5" />{tr("reject")}</Button>
                    <Button variant="success" className="max-sm:h-11 max-sm:rounded-full" onClick={() => void decideFromDetails("approved")}><Check className="h-3.5 w-3.5" />{tr("approve")}</Button>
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
function VcslRegisterBar({ status, onStatus, phone }: { status: VcslRegisterStatus | null; onStatus: (s: VcslRegisterStatus) => void; phone?: boolean }) {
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

  const refresh = () => refreshVcslRegister().then((s) => onStatus({ ...s, running: true })).catch(() => toast({ title: tr("vcslRefreshFailed"), variant: "error" }));
  if (phone) {
    return (
      <div className="flex items-center gap-3 rounded-[18px] border border-[#e8f0ed] bg-surface py-2.5 pl-3 pr-2.5 shadow-[0_4px_14px_rgba(14,59,67,0.05)] dark:border-border">
        <img src={adminShield} alt="" aria-hidden="true" className="h-9 w-8 shrink-0 select-none object-contain" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold leading-snug text-[#0d2a4a] dark:text-accent">{tr("vcslRegisterShort")}</p>
          {status ? (
            <p className="text-xs leading-snug text-accent-subtle">{running ? tr("vcslRefreshing") : summary}{!running && status.lastError ? ` · ${tr("vcslLastUpdateFailed")}` : ""}</p>
          ) : <Skeleton className="mt-1 h-3 w-32" />}
        </div>
        <button type="button" disabled={!status || running} onClick={() => void refresh()} aria-label={tr("vcslRefresh")} title={tr("vcslRefresh")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3f5ec] text-[#156b55] disabled:text-accent-faint dark:bg-primary/15 dark:text-primary">
          <VcslRefreshIcon className={cn("h-[18px] w-[18px]", running && "animate-spin")} />
        </button>
      </div>
    );
  }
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
        onClick={() => void refresh()}
      >
        <VcslRefreshIcon className={cn(running && "animate-spin")} />{tr("vcslRefresh")}
      </Button>
    </div>
  );
}
