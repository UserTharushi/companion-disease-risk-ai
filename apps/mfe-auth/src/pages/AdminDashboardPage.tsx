import { AppShell } from "../components/AppShell";
import { PhotoPicker } from "../components/PhotoPicker";
import { OpenStatusPill, OpeningHoursEditor } from "../components/OpeningHours";
import type { OpeningHours } from "../lib/opening-hours";
import { EmptyState, FilterChips, GreetingHeader, Panel, ProfileCover, SearchInput, SectionHeader, SegmentedTabs, Skeleton, StatTile } from "../components/ui/page";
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
  addTimeSlot,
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
  createAnnouncement,
  decideApproval,
  listAnnouncements,
  listApprovals,
  listAudit,
  listTickets,
  recordAudit,
  setAnnouncementActive,
  updateTicketStatus,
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
  BadgeCheck,
  Brain,
  Building2,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  History,
  LayoutDashboard,
  LifeBuoy,
  Luggage,
  Mail,
  MapPin,
  Megaphone,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Stethoscope,
  ThumbsUp,
  Trash2,
  User,
  X,
} from "lucide-react";
import { ShoppingBag as ShopBagIcon } from "lucide-react";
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

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const minutes = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/**
 * Now, as the local `YYYY-MM-DDTHH:mm` that <input type="datetime-local">
 * expects, for use as the picker's `min`. toISOString() alone would be wrong —
 * it is UTC, so it shifts the floor by the timezone offset.
 */
function minSlotDateTime(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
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
  const levelLabel = (level: string) =>
    level === "high" ? tr("levelHigh") : level === "medium" ? tr("levelMedium") : tr("levelLow");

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
  const [modelInfo, setModelInfo] = useState<{
    condition_model_loaded: boolean;
    risk_model_loaded: boolean;
    condition_metrics?: { accuracy?: number; macro_f1?: number } | null;
    risk_metrics?: { roc_auc?: number; pr_auc?: number } | null;
  } | null>(null);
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
      .then((data) => setModelInfo((data as typeof modelInfo) ?? null))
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
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  const refreshAnnouncements = useCallback(async () => {
    const rows = await listAnnouncements(true).catch(() => [] as Announcement[]);
    setAnnouncements(rows);
  }, []);

  useEffect(() => { void refreshAnnouncements(); }, [refreshAnnouncements]);

  const refreshAdminQueues = useCallback(async () => {
    const [nextApprovals, nextTickets, nextAudit] = await Promise.all([
      listApprovals().catch(() => [] as ApprovalItem[]),
      listTickets().catch(() => [] as Ticket[]),
      listAudit(50).catch(() => [] as AuditEntry[]),
    ]);
    setApprovals(nextApprovals);
    setTickets(nextTickets);
    setAuditLog(nextAudit);
  }, []);

  useEffect(() => { void refreshAdminQueues(); }, [refreshAdminQueues]);

  // Fire-and-forget: an audit write must never block or fail the action it
  // records. Refresh afterwards so the trail reflects the server, not a guess.
  function audit(action: string, target: string) {
    recordAudit(action, target)
      .then((entry) => setAuditLog((prev) => [entry, ...prev].slice(0, 50)))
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
  const [slotDraftBySurgeon, setSlotDraftBySurgeon] = useState<Record<string, string>>({});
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

  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastAudience, setBroadcastAudience] = useState<"all" | "owner" | "vet">("all");
  const [broadcastSeverity, setBroadcastSeverity] = useState<"info" | "warning">("info");
  // Announcements are time-bound: default to two weeks, never open-ended.
  const twoWeeksAhead = () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [broadcastUntil, setBroadcastUntil] = useState<string>(twoWeeksAhead);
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
    { id: "stays", label: tr("navStays"), icon: Luggage, badge: boardingAttention },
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
  const [ticketTab, setTicketTab] = useState<Ticket["status"]>("open");
  const [vetFilter, setVetFilter] = useState<"all" | "active" | "pending" | "inactive">("all");
  const [vetSearch, setVetSearch] = useState("");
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

  async function advanceTicket(id: string) {
    const ticket = tickets.find((t) => t.id === id);
    if (!ticket || ticket.status === "resolved") return;
    const next = ticket.status === "open" ? "in-progress" : "resolved";
    if (next === "resolved" && !(await confirmAction({
      tone: "success", title: tr("cfResolveTitle"), description: fill(tr("cfResolveDesc"), { name: ticket.subject }), confirmLabel: tr("resolveTicket"),
    }))) return;
    try {
      const updated = await updateTicketStatus(id, next);
      setTickets((prev) => prev.map((t) => (t.id === id ? updated : t)));
      audit(next === "resolved" ? tr("resolveTicket") : tr("markInProgress"), ticket.subject);
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    }
  }

  // Previously this only wrote an audit entry and showed a success toast - the
  // message was never transmitted to anyone. It now publishes a real
  // announcement that owners see on their dashboard.
  async function handleBroadcastSend() {
    const body = broadcastMessage.trim();
    if (!body) return;
    try {
      // The audience used to be hard-coded to "owner" while the form promised
      // "all clinics and vets" — vets never received a single announcement.
      await createAnnouncement({
        title: broadcastTitle.trim() || undefined,
        body,
        audience: broadcastAudience,
        severity: broadcastSeverity,
        // End of the chosen day, so "until 12 Oct" includes 12 Oct.
        expiresAt: broadcastUntil ? new Date(`${broadcastUntil}T23:59:59`).toISOString() : undefined,
      });
      audit(tr("broadcastNotice"), (broadcastTitle.trim() || body).slice(0, 60));
      setBroadcastMessage("");
      setBroadcastTitle("");
      setBroadcastUntil(twoWeeksAhead());
      await refreshAnnouncements();
      toast({ title: tr("broadcastSent"), variant: "success" });
    } catch (err) {
      toast({ title: tr("actionFailed"), description: (err as Error).message || undefined, variant: "error" });
    }
  }

  async function handleWithdrawAnnouncement(id: string, title: string) {
    if (!(await confirmAction({ tone: "danger", title: tr("cfWithdrawTitle"), description: tr("cfWithdrawDesc"), confirmLabel: tr("withdraw") }))) return;
    try {
      await setAnnouncementActive(id, false);
      audit(tr("withdrawAnnouncement"), title);
      await refreshAnnouncements();
    } catch {
      toast({ title: tr("actionFailed"), variant: "error" });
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

  async function handleAddSlot(surgeonId: string, surgeonName: string) {
    const value = slotDraftBySurgeon[surgeonId];
    if (!value) {
      toast({ title: tr("missingFields"), variant: "error" });
      return;
    }
    try {
      await addTimeSlot(surgeonId, new Date(value).toISOString());
      audit(tr("addSlotAction"), surgeonName);
      toast({ title: tr("slotAdded"), variant: "success" });
      setSlotDraftBySurgeon((prev) => ({ ...prev, [surgeonId]: "" }));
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
      toast({ title: "Duplicate email or registration number", variant: "error" });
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
        phoneNumber: nextProfile.phone.trim() || undefined,
        specialization: nextProfile.designation.trim() || undefined,
        bio: nextProfile.bio.trim() || undefined,
        photoURL: nextProfile.photoDataUrl || undefined,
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
      localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(normalizedRemote));
      saveProfileName(normalizedRemote.name, "admin");
      toast({ title: tr("profileSaved"), variant: "success" });
    } catch (err) {
      toast({ title: tr("failedSaveProfile"), description: (err as Error).message, variant: "error" });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleDeleteProfile() {
    if (!(await confirmAction({ tone: "danger", title: tr("cfResetProfileTitle"), description: tr("cfResetProfileDesc"), confirmLabel: tr("delete") }))) return;
    const resetProfile: AdminProfile = {
      name: defaultAdminName, email: "", phone: "", designation: "", bio: "", photoDataUrl: "",
    };
    localStorage.removeItem(ADMIN_PROFILE_KEY);
    setAdminProfile(resetProfile);
    saveProfileName(defaultAdminName, "admin");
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
  const visibleVets = veterinarians.filter((vet) => {
    if (vetFilter !== "all" && vet.status !== vetFilter) return false;
    return !vetQuery || [vet.name, vet.email, vet.doctorRegistrationNumber].some((v) => (v || "").toLowerCase().includes(vetQuery));
  });
  const approvalFor = (vetId: string) => approvals.find((a) => a.subjectUid === vetId && a.status === "pending");



  const priorityVariant = (priority: Ticket["priority"]) => (priority === "high" ? "danger" : priority === "medium" ? "warning" : "outline");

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
              <div className="space-y-8 animate-in">
                <GreetingHeader
                  eyebrow={new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
                  greeting={greeting}
                  name={firstName}
                  subtitle={tr("adminDashSubtitle")}
                />

                {/* Vet accounts and clinic doctors are different things — an
                    account can log in and record diagnoses, a clinic listing is
                    who patients book with — so both are surfaced. */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                  <StatTile label={tr("pendingApprovals")} value={openApprovals} icon={ClipboardCheck} tone={openApprovals ? "warning" : "default"} onClick={() => handleSelectSection("approvals")} />
                  <StatTile label={tr("activeVeterinarians")} value={activeVetCount} icon={Stethoscope} tone="primary" onClick={() => handleSelectSection("veterinarians")} />
                  <StatTile label={tr("activeClinics")} value={clinicsLoading ? "…" : activeClinicCount} icon={Building2} hint={`${clinicDoctorCount} ${tr("clinicDoctors").toLowerCase()}`} onClick={() => handleSelectSection("clinics")} />
                  <StatTile label={tr("totalBookings")} value={appointments.length} icon={Calendar} hint={`${cancellationRate}% ${tr("cancellationRate").toLowerCase()}`} />
                </div>

                <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                  <Panel title={tr("needsAttention")} bodyClassName="p-0">
                    {pendingApprovalItems.length === 0 && openTicketCount === 0 && (aiOnline || !modelInfo) ? (
                      <EmptyState icon={Check} title={tr("allCaughtUp")} description={tr("allCaughtUpDesc")} />
                    ) : (
                      <ul className="divide-y divide-border">
                        {/* Only when it needs someone: a healthy AI service is not news. */}
                        {modelInfo && !aiOnline && (
                          <li>
                            <button type="button" onClick={() => handleSelectSection("ai-insights")} className="flex w-full items-center gap-3.5 px-5 py-3.5 text-left transition-colors hover:bg-surface-secondary">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning-light text-warning-fg"><Brain className="h-[18px] w-[18px]" /></span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-accent">{tr("aiSystems")}</span>
                                <span className="block truncate text-sm text-accent-subtle">{tr("degradedStatus")}</span>
                              </span>
                              <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
                            </button>
                          </li>
                        )}
                        {pendingApprovalItems.slice(0, 5).map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => (item.type === "veterinarian" && item.subjectUid ? openApprovalDetails(item.id) : handleSelectSection("approvals"))}
                              className="flex w-full items-center gap-3.5 px-5 py-3.5 text-left transition-colors hover:bg-surface-secondary"
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                {item.type === "clinic" ? <Building2 className="h-[18px] w-[18px]" /> : <Stethoscope className="h-[18px] w-[18px]" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-accent">{item.name}</span>
                                <span className="block truncate text-sm text-accent-subtle">{item.type === "clinic" ? tr("clinic") : tr("attnVetSignup")} · {formatDate(item.submittedAt)}</span>
                              </span>
                              <span className="hidden shrink-0 text-sm font-medium text-primary sm:inline">{tr("reviewAction")}</span>
                              <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
                            </button>
                          </li>
                        ))}
                        {tickets
                          .filter((ticket) => ticket.status !== "resolved")
                          .sort((a, b) => (a.priority === "high" ? -1 : 0) - (b.priority === "high" ? -1 : 0))
                          .slice(0, 3)
                          .map((ticket) => (
                            <li key={ticket.id}>
                              <button type="button" onClick={() => handleSelectSection("support")} className="flex w-full items-center gap-3.5 px-5 py-3.5 text-left transition-colors hover:bg-surface-secondary">
                                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", ticket.priority === "high" ? "bg-danger-light text-danger-fg" : "bg-warning-light text-warning-fg")}>
                                  <LifeBuoy className="h-[18px] w-[18px]" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium text-accent">{ticket.subject}</span>
                                  <span className="block truncate text-sm text-accent-subtle">{tr("attnTicket")} · {levelLabel(ticket.priority)}</span>
                                </span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
                              </button>
                            </li>
                          ))}
                      </ul>
                    )}
                  </Panel>

                  <div className="space-y-6">
                    <Panel title={tr("clinicCapacity")}>
                      <div className="space-y-4">
                        {clinicUtilization.length === 0 && <p className="text-sm text-accent-subtle">{clinicsLoading ? tr("loadingData") : tr("noClinicsYet")}</p>}
                        {clinicUtilization.map((clinic) => {
                          const pct = clinic.total ? Math.round((clinic.booked / clinic.total) * 100) : 0;
                          return (
                            <div key={clinic.id}>
                              <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="truncate font-medium text-accent">{clinic.name}</span>
                                <span className="shrink-0 tabular-nums text-accent-subtle">{clinic.booked}/{clinic.total} {tr("slotsBooked")}</span>
                              </div>
                              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-tertiary">
                                <div className={cn("h-full rounded-full", pct >= 85 ? "bg-danger" : pct >= 60 ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Panel>
                  </div>
                </div>

              </div>
            )}

            {/* ─── Approvals ─── */}
            {activeSection === "approvals" && (
              <div className="animate-in">
                <SectionHeader icon={ClipboardCheck} title={tr("approvals")} subtitle={tr("approvalsSubtitle")} />
                <SegmentedTabs
                  value={approvalTab}
                  onChange={setApprovalTab}
                  className="mb-4"
                  options={[
                    { value: "pending", label: tr("tabPending"), count: pendingApprovalItems.length },
                    { value: "decided", label: tr("tabDecided"), count: decidedApprovalItems.length },
                  ]}
                />
                <Panel bodyClassName="p-0">
                  {(approvalTab === "pending" ? pendingApprovalItems : decidedApprovalItems).length === 0 ? (
                    approvalTab === "pending"
                      ? <EmptyState icon={ClipboardCheck} title={tr("noPendingApprovals")} description={tr("noPendingApprovalsDesc")} />
                      : <EmptyState icon={ClipboardCheck} title={tr("noDecidedApprovals")} />
                  ) : (
                    <ul className="divide-y divide-border">
                      {(approvalTab === "pending" ? pendingApprovalItems : decidedApprovalItems).map((item) => (
                        <li key={item.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                          <div className="flex min-w-0 flex-1 items-center gap-4">
                            <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", item.type === "clinic" ? "bg-info-light text-info-fg" : "bg-primary/10 text-primary")}>
                              {item.type === "clinic" ? <Building2 className="h-5 w-5" /> : <Stethoscope className="h-5 w-5" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate font-semibold text-accent">{item.name}</p>
                                <Badge variant="outline">{item.type === "clinic" ? tr("clinic") : tr("veterinarian")}</Badge>
                                {item.status !== "pending" && <Badge variant={item.status === "approved" ? "success" : "danger"}>{statusLabel(item.status)}</Badge>}
                              </div>
                              <p className="mt-0.5 text-sm text-accent-subtle">{tr("submittedOnLabel")}: {formatDate(item.submittedAt)}</p>
                              {/* Vet sign-ups carry email + registration number for verification */}
                              {item.notes && <p className="mt-0.5 truncate text-sm text-accent-faint">{item.notes}</p>}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {item.type === "veterinarian" && item.subjectUid && (
                              <Button size="sm" variant="secondary" onClick={() => openApprovalDetails(item.id)}><Eye />{tr("viewDetails")}</Button>
                            )}
                            {item.status === "pending" && (
                              <>
                                <Button size="sm" variant="dangerOutline" onClick={() => handleApprovalDecision(item.id, "rejected")}><X />{tr("reject")}</Button>
                                <Button size="sm" variant="success" onClick={() => handleApprovalDecision(item.id, "approved")}><Check />{tr("approve")}</Button>
                              </>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>
            )}

            {/* ─── Support tickets ─── */}
            {activeSection === "support" && (
              <div className="animate-in">
                <SectionHeader icon={LifeBuoy} title={tr("navSupport")} subtitle={tr("supportSubtitle")} />
                <SegmentedTabs
                  value={ticketTab}
                  onChange={setTicketTab}
                  className="mb-4"
                  options={(["open", "in-progress", "resolved"] as const).map((status) => ({
                    value: status, label: statusLabel(status), count: tickets.filter((ticket) => ticket.status === status).length,
                  }))}
                />
                <Panel bodyClassName="p-0">
                  {tickets.filter((ticket) => ticket.status === ticketTab).length === 0 ? (
                    <EmptyState icon={LifeBuoy} title={tr("noTicketsInView")} />
                  ) : (
                    <ul className="divide-y divide-border">
                      {tickets.filter((ticket) => ticket.status === ticketTab).map((ticket) => (
                        <li key={ticket.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-semibold text-accent">{ticket.subject}</p>
                              <Badge variant={priorityVariant(ticket.priority)}>{levelLabel(ticket.priority)}</Badge>
                            </div>
                            <p className="mt-0.5 text-sm text-accent-subtle">{ticket.raisedBy} · {ticket.category}</p>
                            {ticket.body && <p className="mt-1 line-clamp-2 text-sm text-accent-muted">{ticket.body}</p>}
                          </div>
                          {ticket.status !== "resolved" && (
                            <Button size="sm" variant={ticket.status === "open" ? "secondary" : "default"} onClick={() => advanceTicket(ticket.id)}>
                              {ticket.status === "open" ? tr("markInProgress") : tr("resolveTicket")}
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>
            )}

            {/* ─── Announcements ─── */}
            {activeSection === "stays" && <AdminBoardingSection onAttentionChange={setBoardingAttention} />}
            {activeSection === "shop" && <AdminShopSection onAttentionChange={setShopAttention} />}

            {activeSection === "announcements" && (
              <div className="animate-in">
                <SectionHeader icon={Megaphone} title={tr("navAnnouncements")} subtitle={tr("announcementsSubtitle")} />
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                  <Panel title={tr("newAnnouncement")} className="h-fit">
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <Label>{tr("annAudience")}</Label>
                        <SegmentedTabs
                          value={broadcastAudience}
                          onChange={setBroadcastAudience}
                          className="w-full"
                          options={[
                            { value: "all", label: tr("annAudienceAll") },
                            { value: "owner", label: tr("annAudienceOwners") },
                            { value: "vet", label: tr("annAudienceVets") },
                          ]}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ann-title">{tr("annTitle")}</Label>
                        <Input id="ann-title" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} placeholder={tr("annTitlePlaceholder")} maxLength={80} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ann-body">{tr("annMessage")}</Label>
                        <textarea
                          id="ann-body"
                          value={broadcastMessage}
                          onChange={(e) => setBroadcastMessage(e.target.value)}
                          placeholder={tr("broadcastPlaceholder")}
                          className="h-28 w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-accent shadow-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ann-until">{tr("annShowUntil")}</Label>
                        <DateField
                          id="ann-until"
                          value={broadcastUntil}
                          min={new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                          onChange={setBroadcastUntil}
                          clearable={false}
                        />
                        <p className="text-xs text-accent-subtle">{tr("annShowUntilHint")}</p>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-accent-muted">
                        <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--color-warning))]" checked={broadcastSeverity === "warning"} onChange={(e) => setBroadcastSeverity(e.target.checked ? "warning" : "info")} />
                        {tr("annImportant")}
                      </label>
                      <div className="flex justify-end">
                        <Button onClick={handleBroadcastSend} disabled={!broadcastMessage.trim()}><Megaphone />{tr("sendBroadcast")}</Button>
                      </div>
                    </div>
                  </Panel>

                  {/* Published announcements, so an admin can see what is
                      currently live and withdraw it. */}
                  <Panel title={tr("publishedAnnouncements")} bodyClassName="p-0">
                    {announcements.length === 0 ? (
                      <EmptyState icon={Megaphone} title={tr("noAnnouncements")} />
                    ) : (
                      <ul className="divide-y divide-border">
                        {announcements.map((a) => (
                          <li key={a.id} className="flex items-start gap-3.5 px-5 py-4">
                            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", !a.active ? "bg-surface-tertiary text-accent-faint" : a.severity === "warning" ? "bg-[#fde9c8] text-[#b45309]" : "bg-primary/10 text-primary")}>
                              <Megaphone className="h-[18px] w-[18px]" />
                            </span>
                            <div className="min-w-0 flex-1">
                              {a.title && a.title !== "Announcement" ? <p className="font-semibold text-accent">{a.title}</p> : null}
                              <p className="text-sm text-accent-muted">{a.body}</p>
                              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-accent-faint">
                                <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{formatDate(a.publishedAt)}</span>
                                {(() => {
                                  const expired = Boolean(a.expiresAt && a.expiresAt <= new Date().toISOString());
                                  return !a.active
                                    ? <Badge variant="outline">{tr("withdrawn")}</Badge>
                                    : expired
                                      ? <Badge variant="default">{tr("annExpired")}</Badge>
                                      : <Badge variant="success">{tr("statusActive")}{a.expiresAt ? ` · ${tr("annUntil")} ${formatDate(a.expiresAt)}` : ""}</Badge>;
                                })()}
                                <Badge variant="outline">{a.audience === "vet" ? tr("annAudienceVets") : a.audience === "owner" ? tr("annAudienceOwners") : tr("annAudienceAll")}</Badge>
                                {a.severity === "warning" ? <Badge variant="warning">{tr("annImportantShort")}</Badge> : null}
                              </p>
                            </div>
                            {a.active && !(a.expiresAt && a.expiresAt <= new Date().toISOString()) && (
                              <Button size="sm" variant="dangerOutline" onClick={() => handleWithdrawAnnouncement(a.id, a.body.slice(0, 40))}>{tr("withdraw")}</Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Panel>
                </div>
              </div>
            )}

            {/* ─── Clinics (live directory) ─── */}
            {activeSection === "clinics" && (
              <div className="space-y-4 animate-in">
                <SectionHeader icon={Building2}
                  title={tr("clinics")}
                  subtitle={tr("clinicsSubtitle")}
                  action={
                    <Button size="sm" onClick={() => setShowAddClinic((v) => !v)}>
                      {showAddClinic ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {showAddClinic ? tr("cancel") : tr("addClinic")}
                    </Button>
                  }
                />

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

                {clinicsLoading && <p className="text-[13px] text-accent-subtle">{tr("loadingData")}</p>}
                {!clinicsLoading && clinics.length === 0 && (
                  <div className={cn(card, "text-center text-[13px] text-accent-subtle")}>{tr("noClinicsYet")}</div>
                )}

                {clinics.map((clinic) => {
                  const isEditing = editingClinicId === clinic.id;
                  return (
                    <div key={clinic.id} className={card}>
                      {isEditing ? (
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
                      ) : (
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                          {clinic.thumbnail ? (
                            <img src={clinic.thumbnail} alt="" className="h-16 w-20 shrink-0 rounded-lg object-cover" />
                          ) : (
                            <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-lg bg-surface-tertiary text-accent-faint"><Building2 className="h-6 w-6" /></span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="text-[14px] font-semibold text-accent dark:text-white">{clinic.name}</h3>
                              <Badge variant={clinic.isOpen !== false ? "success" : "outline"}>{clinic.isOpen !== false ? tr("active") : tr("inactive")}</Badge>
                            </div>
                            <p className="mt-0.5 text-xs text-accent-subtle">{clinic.address}{clinic.phone ? ` · ${clinic.phone}` : ""}</p>
                            {((clinic.specializations ?? []).length > 0 || clinic.openingHours) && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {(clinic.specializations ?? []).map((spec) => <Badge key={spec} variant="outline">{spec}</Badge>)}
                                <OpenStatusPill hours={clinic.openingHours} />
                              </div>
                            )}
                          </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="secondary" onClick={() => startClinicEdit(clinic)}><Pencil className="h-3.5 w-3.5" />{tr("edit")}</Button>
                            <Button size="sm" variant="dangerGhost" onClick={() => handleDeleteClinic(clinic)}><Trash2 className="h-3.5 w-3.5" /></Button>
                          </div>
                        </div>
                      )}

                      {/* Doctors & slots, collapsed: every clinic showing every doctor,
                          slot and inline form at once made this the densest
                          screen in the app. */}
                      <details className="group mt-4 border-t border-border pt-3">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 text-sm font-semibold text-accent [&::-webkit-details-marker]:hidden">
                          <span className="flex items-center gap-2">{tr("surgeonsSlots")}<Badge>{clinic.surgeons.length}</Badge></span>
                          <ChevronRight className="h-4 w-4 text-accent-faint transition-transform group-open:rotate-90" />
                        </summary>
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
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {(surgeon.availableSlots ?? []).length === 0 && <span className="text-xs text-accent-faint">{tr("noSlotsSpecified")}</span>}
                                {(surgeon.availableSlots ?? []).map((slot) => (
                                  <span key={slot.id} className={cn(
                                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
                                    slot.isBooked
                                      ? "border-warning/30 bg-warning-light text-warning-fg   "
                                      : "border-border text-accent-subtle dark:border-neutral-700",
                                  )}>
                                    <Clock className="h-2.5 w-2.5" />
                                    {new Date(slot.datetime).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit", day: "numeric", month: "short" })}
                                  </span>
                                ))}
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <input
                                  type="datetime-local"
                                  // The picker greys out past times; the service
                                  // rejects them regardless.
                                  min={minSlotDateTime()}
                                  className={cn(inputClass, "h-8 w-auto")}
                                  value={slotDraftBySurgeon[surgeon.id] || ""}
                                  onChange={(e) => setSlotDraftBySurgeon((prev) => ({ ...prev, [surgeon.id]: e.target.value }))}
                                />
                                <Button size="sm" variant="secondary" onClick={() => handleAddSlot(surgeon.id, surgeon.name)}>
                                  <Plus className="h-3 w-3" />{tr("addSlotAction")}
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            className={cn(inputClass, "h-8 w-44")}
                            placeholder={tr("surgeonName")}
                            value={surgeonDraftByClinic[clinic.id]?.name || ""}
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
                      </details>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ─── Veterinarians ─── */}
            {activeSection === "veterinarians" && (
              <div className="animate-in">
                <SectionHeader icon={Stethoscope}
                  title={tr("veterinarians")}
                  subtitle={tr("vetsSubtitle")}
                  action={<Button onClick={() => setAddingVet(true)}><Plus />{tr("addVet")}</Button>}
                />
                <VcslRegisterBar status={vcsl} onStatus={setVcsl} />
                <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <FilterChips
                    value={vetFilter}
                    onChange={setVetFilter}
                    options={[
                      { value: "all", label: tr("filterAll"), count: veterinarians.length },
                      { value: "active", label: tr("filterActive"), count: veterinarians.filter((v) => v.status === "active").length },
                      { value: "pending", label: tr("filterPendingApproval"), count: veterinarians.filter((v) => v.status === "pending").length },
                      { value: "inactive", label: tr("filterInactive"), count: veterinarians.filter((v) => v.status === "inactive").length },
                    ]}
                  />
                  <SearchInput value={vetSearch} onChange={setVetSearch} placeholder={tr("searchVetsPlaceholder")} className="w-full lg:w-80" />
                </div>
                {visibleVets.length === 0 ? (
                  <Panel>
                    {veterinarians.length === 0
                      ? <EmptyState icon={Stethoscope} title={tr("noVetsYet")} description={tr("noVetsYetDesc")} action={<Button onClick={() => setAddingVet(true)}><Plus />{tr("addVet")}</Button>} />
                      : <EmptyState icon={Stethoscope} title={tr("noMatches")} description={tr("noMatchesDesc")} />}
                  </Panel>
                ) : (
                    <ul className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
                      {visibleVets.map((vet) => {
                        const isEditing = editingVetId === vet.id;
                        const pendingApproval = approvalFor(vet.id);
                        return (
                          <li key={vet.id} className={cn("rounded-2xl border border-border bg-surface shadow-xs", isEditing ? "col-span-full p-5" : "flex flex-col")}>
                            {isEditing && editingVetDraft ? (
                              <div>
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
                                  <div className="space-y-1.5"><Label>{tr("name")}</Label><Input value={editingVetDraft.name} onChange={(e) => setEditingVetDraft((d) => (d ? { ...d, name: e.target.value } : d))} /></div>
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
                              </div>
                            ) : (
                              <>
                                <div className="flex items-start gap-3.5 p-4">
                                  <button
                                    type="button"
                                    onClick={() => setPhotoVetId(vet.id)}
                                    aria-label={`${vet.photoDataUrl ? tr("changePhoto") : tr("addPhoto")}: ${vet.name}`}
                                    title={vet.photoDataUrl ? tr("changePhoto") : tr("addPhoto")}
                                    className="group/photo relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                  >
                                    <Avatar className="h-16 w-16 bg-surface ring-2 ring-primary/15">
                                      {vet.photoDataUrl ? <AvatarImage src={vet.photoDataUrl} alt={vet.name} className="object-cover" /> : null}
                                      <AvatarFallback className="text-lg font-bold">{vet.name.charAt(0).toUpperCase()}</AvatarFallback>
                                    </Avatar>
                                    <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-fg shadow-sm ring-2 ring-surface transition-transform group-hover/photo:scale-110">
                                      <Camera className="h-3.5 w-3.5" />
                                    </span>
                                  </button>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-base font-bold text-accent">{vet.name}</p>
                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                      {vet.status === "pending" || vet.status === "rejected" ? (
                                        <Badge variant={vet.status === "pending" ? "warning" : "danger"}>{statusLabel(vet.status)}</Badge>
                                      ) : (
                                        <Badge variant={vet.status === "active" ? "success" : "outline"}>{vet.status === "active" ? tr("active") : tr("inactive")}</Badge>
                                      )}
                                      {vet.vcslVerified ? <Badge variant="success" title={vet.vcslRegisteredName ? `${tr("vcslRegisterName")}: ${vet.vcslRegisteredName}` : undefined}><VcslShield className="h-3 w-3" />{tr("vcslVerifiedBadge")}</Badge> : null}
                                      {vet.specialization ? <Badge variant="info">{vet.specialization}</Badge> : null}
                                    </div>
                                    {vet.vcslVerified && vet.vcslRegisteredName ? <p className="mt-1 truncate text-xs text-accent-subtle">{tr("vcslRegisterName")}: {vet.vcslRegisteredName}</p> : null}
                                  </div>
                                </div>
                                <ul className="space-y-1.5 px-4 pb-4 text-sm text-accent-muted">
                                  <li className="flex items-center gap-2.5"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary"><Mail className="h-3.5 w-3.5" /></span><span className="truncate">{vet.email}</span></li>
                                  {vet.doctorRegistrationNumber ? (
                                    <li className="flex items-center gap-2.5"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary"><BadgeCheck className="h-3.5 w-3.5" /></span><span className="truncate">{vet.doctorRegistrationNumber}</span></li>
                                  ) : null}
                                  {vet.phone ? (
                                    <li className="flex items-center gap-2.5"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary"><Phone className="h-3.5 w-3.5" /></span><span className="truncate">{vet.phone}</span></li>
                                  ) : null}
                                  {vet.hasVcslCertificate ? (
                                    <li>
                                      <button
                                        type="button"
                                        className="flex items-center gap-2.5 py-1 font-medium text-primary hover:underline"
                                        onClick={() => {
                                          setCertView({ name: vet.name, image: null });
                                          getVcslCertificate(vet.id)
                                            .then((image) => setCertView({ name: vet.name, image }))
                                            .catch(() => { setCertView(null); toast({ title: tr("vcslCertLoadFailed"), variant: "error" }); });
                                        }}
                                      >
                                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10"><VcslCertIcon className="h-3.5 w-3.5" /></span>{tr("vcslViewCertificate")}
                                      </button>
                                    </li>
                                  ) : null}
                                </ul>
                                <div className="mt-auto flex items-center justify-end gap-1.5 border-t border-border bg-surface-secondary/50 px-4 py-3">
                                  {vet.status === "pending" ? (
                                    // Self-registered: decided in the Approvals queue, not toggled here
                                    <Button size="sm" onClick={() => (pendingApproval ? openApprovalDetails(pendingApproval.id) : handleSelectSection("approvals"))}>
                                      <Eye />{tr("reviewAction")}
                                    </Button>
                                  ) : vet.status !== "rejected" ? (
                                    <Button size="sm" variant={vet.status === "active" ? "dangerOutline" : "success"} onClick={() => toggleVeterinarianStatus(vet.id)}>
                                      {vet.status === "active" ? tr("deactivateAction") : tr("activateAction")}
                                    </Button>
                                  ) : null}
                                  <Button size="sm" variant="ghost" aria-label={tr("edit")} onClick={() => { setEditingVetId(vet.id); setEditingVetDraft({ ...vet }); }}><Pencil /></Button>
                                  <Button size="sm" variant="dangerGhost" aria-label={tr("delete")} onClick={() => handleDeleteVeterinarian(vet.id, vet.name)}><Trash2 /></Button>
                                </div>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                )}
              </div>
            )}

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
              <div className="space-y-6 animate-in">
                <SectionHeader icon={Brain} title={tr("navAiAudit")} subtitle={tr("aiAuditSubtitle")} />

                <Panel title={tr("modelHealth")} description={tr("offlineTestSet")}>
                  <div className="grid gap-4 md:grid-cols-2">
                    {[
                      {
                        name: tr("conditionModel"),
                        icon: Stethoscope,
                        tile: "from-[#3aa892] to-[#117365]",
                        loaded: modelInfo?.condition_model_loaded,
                        metrics: [
                          [tr("accuracyLabel"), modelInfo?.condition_metrics?.accuracy],
                          [tr("macroF1Label"), modelInfo?.condition_metrics?.macro_f1],
                        ] as Array<[string, number | undefined]>,
                      },
                      {
                        name: tr("riskModel"),
                        icon: ShieldCheck,
                        tile: "from-[#2b86b8] to-[#0f5f8c]",
                        loaded: modelInfo?.risk_model_loaded,
                        metrics: [[tr("rocAucLabel"), modelInfo?.risk_metrics?.roc_auc]] as Array<[string, number | undefined]>,
                      },
                    ].map((model) => (
                      <div key={model.name} className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-surface to-surface-secondary p-5">
                        <div className="flex items-center gap-3">
                          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm", model.tile)}>
                            <model.icon className="h-5 w-5" />
                          </span>
                          <p className="min-w-0 flex-1 truncate font-bold text-accent">{model.name}</p>
                          <Badge variant={model.loaded ? "success" : "warning"}>{model.loaded ? tr("modelLoaded") : tr("modelNotLoaded")}</Badge>
                        </div>
                        <div className="mt-5 space-y-4">
                          {model.metrics.map(([label, value]) => (
                            <div key={label}>
                              <div className="flex items-baseline justify-between gap-3">
                                <span className="text-sm font-medium text-accent-subtle">{label}</span>
                                <span className="text-2xl font-bold tabular-nums text-accent">{value != null ? value.toFixed(3) : "—"}</span>
                              </div>
                              <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary/10">
                                <div className="h-full rounded-full bg-gradient-to-r from-[#3aa892] to-[#117365]" style={{ width: `${Math.round((value ?? 0) * 100)}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </Panel>

                <Panel title={tr("feedbackAnalytics")} description={tr("feedbackAnalyticsDetail")}>
                  {feedbackSummary && feedbackSummary.feedback_count + feedbackSummary.diagnosed_count > 0 ? (
                    <div className="grid gap-4 md:grid-cols-3">
                      {[
                        {
                          icon: ThumbsUp,
                          tone: "bg-[#dff4ec] text-[#17734f]",
                          bar: "bg-[#2f9e6e]",
                          label: tr("ownerHelpfulRate"),
                          value: feedbackSummary.helpful_rate != null ? `${Math.round(feedbackSummary.helpful_rate * 100)}%` : "—",
                          ratio: feedbackSummary.helpful_rate ?? 0,
                          hint: tr("responsesCount").replace("{n}", String(feedbackSummary.feedback_count)),
                        },
                        {
                          icon: ClipboardCheck,
                          tone: "bg-[#cfe6fb] text-[#1d4f7a]",
                          bar: "bg-[#2b86b8]",
                          label: tr("diagnosesConfirmed"),
                          value: String(feedbackSummary.diagnosed_count),
                          ratio: feedbackSummary.total_predictions ? feedbackSummary.diagnosed_count / feedbackSummary.total_predictions : 0,
                          hint: `/ ${feedbackSummary.total_predictions}`,
                        },
                        {
                          icon: Brain,
                          tone: "bg-[#e1dcfe] text-[#4c3fa8]",
                          bar: "bg-[#6c5ce7]",
                          label: tr("aiVetAgreement"),
                          value: feedbackSummary.ai_vs_vet_agreement_rate != null ? `${Math.round(feedbackSummary.ai_vs_vet_agreement_rate * 100)}%` : "—",
                          ratio: feedbackSummary.ai_vs_vet_agreement_rate ?? 0,
                          hint: `${feedbackSummary.ai_vs_vet_agreement}/${feedbackSummary.diagnosed_count}`,
                        },
                      ].map((card) => (
                        <div key={card.label} className="rounded-2xl border border-border bg-surface p-4">
                          <div className="flex items-center gap-3">
                            <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", card.tone)}><card.icon className="h-5 w-5" /></span>
                            <span className="min-w-0">
                              <span className="block text-2xl font-bold leading-tight tabular-nums text-accent">{card.value}</span>
                              <span className="block text-[13px] text-accent-subtle">{card.label}</span>
                            </span>
                          </div>
                          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-tertiary">
                            <div className={cn("h-full rounded-full", card.bar)} style={{ width: `${Math.round(Math.min(1, card.ratio) * 100)}%` }} />
                          </div>
                          <p className="mt-2 text-xs text-accent-faint">{card.hint}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon={Brain} title={tr("noFeedbackYet")} />
                  )}
                </Panel>

                <Panel title={tr("auditTrail")} bodyClassName="p-0">
                  {auditLog.length === 0 ? (
                    <EmptyState icon={History} title={tr("noAuditEntries")} />
                  ) : (
                    <ul className="space-y-1 px-3 pb-3">
                      {auditLog.map((entry) => {
                        const verb = entry.action.toLowerCase();
                        const look = /delete|remove|reject|deactivat|withdraw/.test(verb)
                          ? { icon: Trash2, cls: "bg-danger-light text-danger-fg" }
                          : /approve|activat|restore/.test(verb)
                            ? { icon: Check, cls: "bg-[#dff4ec] text-[#17734f]" }
                            : /add|create|publish|send/.test(verb)
                              ? { icon: Plus, cls: "bg-[#cfe6fb] text-[#1d4f7a]" }
                              : /edit|update|change/.test(verb)
                                ? { icon: Pencil, cls: "bg-[#fde9c8] text-[#b45309]" }
                                : { icon: History, cls: "bg-primary/10 text-primary" };
                        return (
                          <li key={entry.id} className="flex items-center gap-3.5 rounded-xl px-2 py-2.5 transition-colors hover:bg-surface-secondary">
                            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", look.cls)}><look.icon className="h-4 w-4" /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-accent">{entry.action}</span>
                              <span className="block truncate text-sm text-accent-subtle">{entry.target}</span>
                            </span>
                            <span className="shrink-0 rounded-full bg-surface-secondary px-2.5 py-1 text-xs font-medium text-accent-subtle" title={new Date(entry.at).toLocaleString(locale)}>{relativeTime(entry.at)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              </div>
            )}

            {/* ─── Profile ─── */}
            {activeSection === "profile" && (
              <div className="animate-in">
                <SectionHeader icon={User} title={tr("administratorDetails")} subtitle={tr("adminProfileSubtitle")} />
                <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
                  <ProfileCover
                    avatar={
                      <PhotoPicker
                        name={displayName}
                        value={adminProfile.photoDataUrl}
                        onChange={(dataUrl) => setAdminProfile((p) => ({ ...p, photoDataUrl: dataUrl }))}
                        onClear={() => setAdminProfile((p) => ({ ...p, photoDataUrl: "" }))}
                      />
                    }
                    name={displayName}
                    role={adminProfile.designation || tr("administrator")}
                    roleIcon={ShieldCheck}
                    stats={[[veterinarians.length, tr("veterinarians")], [clinics.length, tr("clinics")], [openApprovals, tr("approvals")]]}
                  />
                  <Panel title={tr("manageAccountDetail")}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5"><Label>{tr("fullName")}</Label><Input value={adminProfile.name} onChange={(e) => setAdminProfile((p) => ({ ...p, name: e.target.value }))} /></div>
                      <div className="space-y-1.5"><Label>{tr("designation")}</Label><Input value={adminProfile.designation} onChange={(e) => setAdminProfile((p) => ({ ...p, designation: e.target.value }))} /></div>
                      <div className="space-y-1.5"><Label>{tr("email")}</Label><Input type="email" value={adminProfile.email} readOnly disabled /></div>
                      <div className="space-y-1.5"><Label>{tr("phone")}</Label><Input value={adminProfile.phone} onChange={(e) => setAdminProfile((p) => ({ ...p, phone: e.target.value }))} /></div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label>{tr("bio")}</Label>
                        <textarea
                          value={adminProfile.bio}
                          onChange={(e) => setAdminProfile((p) => ({ ...p, bio: e.target.value }))}
                          className="h-24 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-accent outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </div>
                    </div>
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                      <Button variant="dangerGhost" onClick={handleDeleteProfile}><Trash2 />{tr("deleteProfile")}</Button>
                      <Button onClick={handleSaveProfile} disabled={profileSaving || profileLoading}><Check />{profileSaving ? tr("loadingData") : tr("saveProfile")}</Button>
                    </div>
                  </Panel>
                </div>
              </div>
            )}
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
            <div className="space-y-1.5"><Label>{tr("fullName")} *</Label><Input value={vetDraft.name} onChange={(e) => setVetDraft((d) => ({ ...d, name: e.target.value }))} /></div>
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
                placeholder="—"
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
      ? tr("vcslRegisterSummary").replace("{count}", status.count.toLocaleString(locale)).replace("{date}", status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "—")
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
