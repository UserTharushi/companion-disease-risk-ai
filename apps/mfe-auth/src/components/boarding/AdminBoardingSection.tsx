import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, BadgeCheck, CalendarDays, Cat, Check, CheckCircle2, Clock, Dog, Eye, EyeOff, Flag, HouseHeart, Loader2, Luggage, MapPin, PawPrint, Pencil,
  MessageSquareText, Phone, Plus, RotateCcw, Search, Star, Trash2, User, Wallet, X,
} from "lucide-react";
import { toast } from "../../lib/use-toast";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, Panel, Skeleton } from "../ui/page";
import { VetDeskBanner } from "../vet/VetDesk";
import adminBoardingArt from "../../assets/images/admin-boarding-desk-art.webp";
import { AdminStatCard } from "../admin/AdminOverview";
import { PhoneDetailPage, PhoneListHeading, PhonePillTabs, PhoneSearch, VetPageCard } from "../ui/role-phone";
import { SolidPaw } from "../ui/solid-paw";
import boardingCardArt from "../../assets/images/boarding-card-art.webp";
import { SortMenu } from "../ui/sort-menu";
import { useIsPhone } from "../../lib/use-phone";
import { DateRangeFilter, FilterBar, FilterSelect, InfoBar, MoreMenu, StatusChip, inDateRange } from "../admin/AdminUI";
import { nextOpenDay } from "../../lib/opening-hours";
import { OpeningHoursSummary } from "../OpeningHours";
import { FEATURE_ICONS, PlaceCover, RatingInline, SolidHousePaw, Stars, useTr } from "./BoardingUI";
import { PlaceFormDialog } from "./PlaceFormDialog";
import { textareaClass } from "./StayDialogs";
import {
  decidePlace, deletePlace, deleteReview, formatPrice, listManagedPlaces, listMyClinics, listReportedReviews, moderateReview,
  type BoardingPlace, type BoardingReview, type ManagedClinic,
} from "../../lib/boarding-api";
import { confirmAction, fill } from "../ConfirmHost";

type Status = "all" | "approved" | "pending" | "rejected";
type Kind = "all" | "dog" | "cat" | "both";

/** Badge count for the admin nav: listings awaiting approval + reviews awaiting moderation. */
export async function boardingAttentionCount(): Promise<number> {
  const [pending, reports] = await Promise.all([
    listManagedPlaces("pending").catch(() => []),
    listReportedReviews().catch(() => []),
  ]);
  return pending.length + reports.filter((r) => r.status === "published").length;
}

/** White pill with an outline (design: View Details, Edit, Reject). */
const OUTLINE_BTN = "inline-flex h-10 items-center justify-center gap-2 rounded-full border bg-white px-4 text-[13px] font-medium shadow-xs transition-colors disabled:opacity-50 dark:bg-surface lg:w-[132px]";

// Tag colours from the design: species first, then what the place offers.
const TAG_TINTS = [
  "bg-[#ece8fe] text-[#6c4fd6]",
  "bg-[#e6f4ee] text-[#156b55]",
  "bg-[#e1ecfb] text-[#2f62b8]",
];

const STATUS_ORDER: Record<BoardingPlace["status"], number> = { pending: 0, approved: 1, rejected: 2 };

function kindOf(place: BoardingPlace): Exclude<Kind, "all"> {
  const dog = place.species.includes("dog");
  const cat = place.species.includes("cat");
  return dog && cat ? "both" : cat ? "cat" : "dog";
}

/** "● Active" / "● Pending approval" / "● Not approved" pill. */
function PlaceStatus({ status }: { status: BoardingPlace["status"] }) {
  const { tr } = useTr();
  const tone = status === "approved" ? "success" : status === "pending" ? "warning" : "danger";
  const label = status === "approved" ? tr("bdStatusActive") : status === "pending" ? tr("bdStatPending") : tr("bdStatusRejected");
  return (
    <StatusChip tone={tone} className="gap-1.5">
      <span className={cn("h-2 w-2 rounded-full", tone === "success" ? "bg-[#17a36b]" : tone === "warning" ? "bg-[#e3a008]" : "bg-[#d92d20]")} aria-hidden="true" />
      {label}
    </StatusChip>
  );
}

export function AdminBoardingSection({ onAttentionChange }: { onAttentionChange?: (n: number) => void }) {
  const { tr, language } = useTr();
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  // Design dates read "Oct 16, 2025".
  const rowLocale = language === "en" ? "en-US" : locale;
  const [view, setView] = useState<"listings" | "reports">("listings");
  const [status, setStatus] = useState<Status>("all");
  const [kind, setKind] = useState<Kind>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<BoardingPlace[] | null>(null);
  const [reports, setReports] = useState<BoardingReview[] | null>(null);
  const [clinics, setClinics] = useState<ManagedClinic[]>([]);
  const [form, setForm] = useState<{ place?: BoardingPlace } | null>(null);
  const [details, setDetails] = useState<BoardingPlace | null>(null);
  const [rejecting, setRejecting] = useState<BoardingPlace | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [deleting, setDeleting] = useState<{ kind: "place"; item: BoardingPlace } | { kind: "review"; item: BoardingReview } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const isPhone = useIsPhone();

  const reload = () => {
    listManagedPlaces().then(setPlaces).catch(() => setPlaces([]));
    listReportedReviews().then(setReports).catch(() => setReports([]));
  };
  useEffect(() => {
    reload();
    listMyClinics().then(setClinics).catch(() => setClinics([]));
  }, []);

  const all = places ?? [];
  const pendingCount = all.filter((p) => p.status === "pending").length;
  const stayingNow = all.reduce((n, p) => n + (p.stayingNow ?? 0), 0);
  const reviewCount = all.reduce((n, p) => n + (p.rating.count ?? 0), 0);
  // Average over every review (each place weighted by its number of reviews).
  const avgRating = reviewCount
    ? all.reduce((n, p) => n + (p.rating.overall !== null && p.rating.count ? p.rating.overall * p.rating.count : 0), 0) / reviewCount
    : null;
  const openReports = (reports ?? []).filter((r) => r.status === "published").length;
  useEffect(() => { if (places && reports) onAttentionChange?.(pendingCount + openReports); }, [pendingCount, openReports, places, reports, onAttentionChange]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((p) => status === "all" || p.status === status)
      .filter((p) => kind === "all" || kindOf(p) === kind)
      .filter((p) => inDateRange(p.createdAt, from, to))
      .filter((p) => {
        if (!q) return true;
        const typeWords = p.species.map((s) => tr(s === "dog" ? "bdDogs" : "bdCats")).join(" ");
        return [p.name, p.address, p.clinicName ?? "", typeWords, ...p.features.map((f) => tr(`bf_${f}`))].join(" ").toLowerCase().includes(q);
      })
      // Requests needing a decision first, then live listings, then not approved; by name within each.
      .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
  }, [all, status, kind, from, to, query, tr]);
  const filtered = status !== "all" || kind !== "all" || from !== "" || to !== "" || query.trim() !== "";

  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  async function decide(place: BoardingPlace, decision: "approved" | "rejected", note?: string) {
    // Rejecting already goes through its own dialog (with the note to the vet).
    if (decision === "approved" && !(await confirmAction({
      tone: "success", title: fill(tr("cfApproveTitle"), { name: place.name }), description: tr("cfApprovePlaceDesc"), confirmLabel: tr("approve"),
    }))) return;
    setBusyId(place.id);
    try {
      await decidePlace(place.id, decision, note);
      toast({ title: decision === "approved" ? tr("bdListingApproved") : tr("bdListingRejected"), variant: "success" });
      setRejecting(null);
      setDetails(null);
      reload();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : tr("bdSaveFailed"), variant: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function moderate(review: BoardingReview, action: "hide" | "restore" | "dismiss") {
    if (action === "hide" && !(await confirmAction({ tone: "danger", title: tr("cfHideReviewTitle"), description: tr("cfHideReviewDesc"), confirmLabel: tr("bdHideReview") }))) return;
    if (action === "dismiss" && !(await confirmAction({ tone: "primary", title: tr("cfKeepReviewTitle"), description: tr("cfKeepReviewDesc"), confirmLabel: tr("bdKeepReview") }))) return;
    setBusyId(review.id);
    try {
      await moderateReview(review.id, action);
      toast({ title: tr(action === "hide" ? "bdReviewHidden" : action === "restore" ? "bdReviewRestored" : "bdReportDismissed"), variant: "success" });
      reload();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : tr("bdSaveFailed"), variant: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusyId(deleting.item.id);
    try {
      if (deleting.kind === "place") await deletePlace(deleting.item.id);
      else await deleteReview(deleting.item.id);
      toast({ title: tr(deleting.kind === "place" ? "bdListingRemoved" : "bdReviewRemoved"), variant: "success" });
      setDeleting(null);
      setDetails(null);
      reload();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : tr("bdSaveFailed"), variant: "error" });
    } finally {
      setBusyId(null);
    }
  }

  const rowDay = (d: Date) => d.toLocaleDateString(rowLocale, { month: "short", day: "numeric", year: "numeric" });
  const capacityText = (place: BoardingPlace) => {
    if (!place.capacity) return tr("bdNotGiven");
    const key = kindOf(place) === "both" ? "bdUpToPets" : kindOf(place) === "cat" ? "bdUpToCats" : "bdUpToDogs";
    return fill(tr(key), { n: String(place.capacity) });
  };
  const tags = (place: BoardingPlace) => [
    tr(kindOf(place) === "both" ? "bdDogsCats" : kindOf(place) === "cat" ? "bdCatsOnly" : "bdDogsOnly"),
    ...place.features.slice(0, 2).map((f) => tr(`bf_${f}`)),
  ];
  const runBy = (place: BoardingPlace) =>
    place.clinicName ? fill(tr("bdRunBy"), { name: place.clinicName }) : place.createdByRole === "vet" ? tr("bdSubmittedByVet") : tr("bdAddedByAdmin");

  // Phones: the pet-type menu (beside the search in English, on its own row in Sinhala / Tamil).
  const kindMenu = (className: string) => (
    <SortMenu<Kind>
      label={tr("bdAllTypes")}
      value={kind}
      onChange={setKind}
      className={className}
      options={[
        { key: "all", icon: HouseHeart, label: tr("bdAllTypes") },
        { key: "dog", icon: Dog, label: tr("bdDogsOnly") },
        { key: "cat", icon: Cat, label: tr("bdCatsOnly") },
        { key: "both", icon: PawPrint, label: tr("bdDogsCats") },
      ]}
    />
  );

  return (
    <div className="animate-in space-y-5 max-sm:space-y-3">
      {isPhone ? (
        <>
          {/* Phone (Mint Pet Boarding admin design) */}
          {/* "SathSuwā Pet Boarding Listings.png" */}
          <VetPageCard art={boardingCardArt} clear={0.583} overflow={0.0552} ratio={0.1738} from="#dff5ee" to="#ddf5ed" icon={HouseHeart} iconStyle="solid" title={tr("bdAdmTitle")} subtitle={tr("phBoardingSub")} />
          <PhonePillTabs<Status>
            value={status}
            onChange={(v) => { setView("listings"); setStatus(v); }}
            tabs={[
              { key: "all", icon: HouseHeart, label: tr("filterAll"), count: places ? all.length : undefined },
              { key: "pending", icon: Clock, label: tr("phPendingShort"), count: places ? pendingCount : undefined },
              { key: "approved", icon: BadgeCheck, label: tr("phApprovedShort"), count: places ? all.filter((p) => p.status === "approved").length : undefined },
              { key: "rejected", icon: X, label: tr("phRejectedShort"), count: places ? all.filter((p) => p.status === "rejected").length : undefined },
            ]} />
        </>
      ) : (
      <>
      {/* "SathSuwā Pet Boarding Dashboard.png": banner with the design's dog, cat and dog house, Add Boarding Place in it. */}
      <VetDeskBanner
        art={adminBoardingArt} artW={646} artH={177} band={0} fade
        icon={<SolidHousePaw className="h-[50%] w-[50%] text-[#156b55] dark:text-primary" />}
      >
        <h2 className="text-[clamp(26px,2.05vw,34px)]/[1.15] font-bold tracking-tight text-[#102c4a] [overflow-wrap:anywhere] dark:text-accent">{tr("bdAdmTitle")}</h2>
        <p className="mt-1.5 text-[clamp(14px,1vw,16px)]/[1.4] text-[#1f3f4d] dark:text-accent-muted">{tr("bdAdmSubtitle")}</p>
        <Button className="mt-3.5 h-11 rounded-full px-6 text-[15px]" onClick={() => setForm({})}><Plus />{tr("vvAddBoarding")}</Button>
      </VetDeskBanner>

      {/* Four tiles as drawn: places, bookings (pets staying today — there is no booking system), average rating,
          reviews. Every number is real; the rating is the reviews' own average. */}
      <div className="grid grid-cols-2 gap-3 sm:gap-3.5 xl:grid-cols-4">
        <AdminStatCard tint="mint" icon={HouseHeart} value={places ? all.length : "–"} label={tr("bdStatTotal")} hint={tr("bdStatTotalHint")} onClick={() => { setView("listings"); setStatus("all"); }} />
        <AdminStatCard tint="blue" icon={CalendarDays} value={places ? stayingNow : "–"} label={tr("bdStatStaying")} hint={tr("bdStatStayingHint")} />
        <AdminStatCard tint="sun" icon={Star} value={places ? (avgRating !== null ? avgRating.toFixed(1) : "–") : "–"} label={tr("vvAvgRating")} hint={reviewCount ? (reviewCount === 1 ? tr("vvFromReview1") : fill(tr("vvFromReviews"), { n: String(reviewCount) })) : tr("vvNoRatings")} />
        <AdminStatCard tint="lavender" icon={MessageSquareText} value={places ? reviewCount : "–"} label={tr("bdStatReviews")} hint={tr("bdStatReviewsHint")} onClick={() => setView("reports")} />
      </div>
      </>
      )}

      {view === "listings" ? (
        <>
          {isPhone ? (
            <>
            <PhoneSearch value={query} onChange={setQuery} placeholder={tr("bdSearchPh")}>
              {language === "en" ? kindMenu("[&_button]:h-11 [&_button]:min-w-0 [&_button]:rounded-full [&_button]:border-[#e3ece9] [&_button]:px-3 [&_button]:text-[13px] [&>span:first-child]:sr-only min-w-0 max-w-[38%] [&_button]:max-w-full dark:[&_button]:border-border") : null}
              <Button aria-label={tr("bdAdmAdd")} className="h-11 w-11 shrink-0 rounded-full px-0" onClick={() => setForm({})}><Plus /></Button>
            </PhoneSearch>
            {language !== "en" ? <div>{kindMenu("[&_button]:h-11 [&_button]:min-w-0 [&_button]:rounded-full [&_button]:border-[#e3ece9] [&_button]:px-3 [&_button]:text-[13px] [&>span:first-child]:sr-only w-full [&_button]:w-full [&_button]:justify-between dark:[&_button]:border-border")}</div> : null}
            </>
          ) : (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <FilterBar className="flex-1 border-0 bg-transparent p-0 shadow-none">
              <label className="relative min-w-[220px] flex-[2]">
                <span className="sr-only">{tr("bdSearchPh")}</span>
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" aria-hidden="true" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("bdSearchPh")}
                  className="h-11 w-full rounded-full border border-[#dfece7] bg-surface pl-11 pr-4 text-[14px] text-accent shadow-xs outline-none placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-border"
                />
              </label>
              <FilterSelect<Status> label={tr("bdAllStatuses")} value={status} onChange={setStatus} options={[
                { value: "all", label: tr("bdAllStatuses") },
                { value: "approved", label: tr("bdStatusActive") },
                { value: "pending", label: tr("bdStatPending") },
                { value: "rejected", label: tr("bdNotApproved") },
              ]} />
              <FilterSelect<Kind> label={tr("bdAllTypes")} value={kind} onChange={setKind} options={[
                { value: "all", label: tr("bdAllTypes") },
                { value: "dog", label: tr("bdDogsOnly") },
                { value: "cat", label: tr("bdCatsOnly") },
                { value: "both", label: tr("bdDogsCats") },
              ]} />
              <DateRangeFilter
                className="min-w-[200px] [&>button]:rounded-full"
                from={from}
                to={to}
                onChange={(f, t) => { setFrom(f); setTo(t); }}
                locale={locale}
                labels={{ placeholder: tr("selectDateRange"), from: tr("dateFrom"), to: tr("dateTo"), clear: tr("clearDates") }}
              />
            </FilterBar>
            <Button className="h-11 shrink-0 rounded-full px-5" onClick={() => setForm({})}><Plus />{tr("bdAdmAdd")}</Button>
          </div>
          )}

          {places === null ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[136px] w-full rounded-2xl" />)}</div>
          ) : shown.length === 0 ? (
            <Panel>
              <EmptyState
                icon={Luggage}
                title={filtered ? tr("bdNoMatch") : tr("bdNoListings")}
                description={filtered ? tr("bdNoMatchDesc") : tr("bdNoListingsDesc")}
                action={filtered ? undefined : <Button onClick={() => setForm({})}><Plus />{tr("bdAddListing")}</Button>}
              />
            </Panel>
          ) : (
            <ul className="space-y-3 max-sm:space-y-2">
              {shown.map((place, pi) => {
                const price = formatPrice(place, tr("bdPerDay"));
                const busy = busyId === place.id;
                if (isPhone) {
                  // Compact row: photo, name, area, rating · pets, status when not live; ⋮ for the rest.
                  // The "All" tab groups the rows by status under small headings.
                  const groupStart = status === "all" && (pi === 0 || shown[pi - 1].status !== place.status);
                  return (
                    <Fragment key={place.id}>
                    {groupStart && (
                      <li className={cn(pi > 0 && "pt-1.5")}>
                        <PhoneListHeading
                          title={place.status === "pending" ? tr("phPendingShort") : place.status === "approved" ? tr("phApprovedShort") : tr("phRejectedShort")}
                          count={shown.filter((x) => x.status === place.status).length}
                        />
                      </li>
                    )}
                    {/* Card (design): photo with a paw badge, name + verified, address, pets chip + rating; status pill; ⋮ */}
                    <li className="rounded-[18px] border border-[#e8f0ed] bg-surface shadow-[0_4px_14px_rgba(14,59,67,0.05)] dark:border-border">
                      <div className="flex items-start gap-1.5 p-2.5 pr-1">
                        <button type="button" onClick={() => setDetails(place)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                          <span className="relative h-[60px] w-[76px] shrink-0 overflow-hidden rounded-[12px] bg-surface-tertiary">
                            <PlaceCover src={place.thumbnail} alt="" />
                            <span aria-hidden="true" className="absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/95 text-[#156b55]"><SolidPaw className="h-3.5 w-3.5" /></span>
                          </span>
                          <span className="min-w-0 flex-1">
                            {/* the verified tick follows the name's last word, as in the design */}
                            <span className="line-clamp-2 text-[14px] font-bold leading-snug text-[#0d2a4a] dark:text-accent">
                              {place.status === "approved" ? (
                                <>
                                  {place.name.split(" ").slice(0, -1).join(" ")}{" "}
                                  {/* last word + tick never split, so the tick can't sit on a line of its own */}
                                  <span className="whitespace-nowrap">{place.name.split(" ").slice(-1)[0]}<BadgeCheck aria-label={tr("bdVerified")} className="-mt-0.5 ml-1 inline h-4 w-4 fill-[#22a06b] align-middle text-white dark:fill-primary" /></span>
                                </>
                              ) : place.name}
                            </span>
                            <span className="mt-0.5 flex min-w-0 items-center gap-1 text-[12.5px] text-[#2d3b55] dark:text-accent-subtle"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{place.address}</span></span>
                            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e3f5ec] px-2 py-0.5 text-xs font-medium text-[#14532d] dark:bg-primary/15 dark:text-primary">
                                {kindOf(place) === "cat" ? <Cat className="h-3.5 w-3.5" /> : <SolidPaw className="h-3.5 w-3.5" />}{place.species.map((sp) => tr(sp === "dog" ? "bdDogs" : "bdCats")).join(" & ")}
                              </span>
                              {place.rating.count && place.rating.overall !== null
                                ? <span className="inline-flex min-w-0 items-center gap-0.5"><Star className="h-3.5 w-3.5 shrink-0 fill-star text-star" /><span className="font-semibold text-[#0d2a4a] dark:text-accent">{place.rating.overall.toFixed(1)}</span><span className="text-[#5a6678] dark:text-accent-subtle">{place.rating.count === 1 ? tr("ppReview1") : tr("ppReviews").replace("{n}", String(place.rating.count))}</span></span>
                                : <span className="text-[#5a6678] dark:text-accent-subtle">{tr("bdNew")}</span>}
                            </span>
                          </span>
                        </button>
                        {/* Status pill top right (design), ⋮ under it — the name keeps the width beside them */}
                        <span className="flex shrink-0 flex-col items-end gap-0.5 self-stretch pr-1.5">
                          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
                            place.status === "approved" ? "bg-[#e3f5ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg"
                              : place.status === "pending" ? "bg-[#fdebd0] text-[#c2410c] dark:bg-warning/15 dark:text-warning-fg" : "bg-danger-light text-danger-fg")}>
                            {place.status === "approved" ? <CheckCircle2 className="h-3.5 w-3.5 fill-current text-[#156b55] [&>path]:stroke-white" /> : place.status === "pending" ? <Clock className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                            <span className={language === "en" ? "max-[359px]:hidden" : "sr-only"}>{place.status === "approved" ? tr("phApprovedShort") : place.status === "pending" ? tr("bdStatPending") : tr("bdNotApproved")}</span>
                          </span>
                          <MoreMenu
                            label={tr("moreActions")}
                            actions={[
                              { icon: Eye, label: place.status === "pending" ? tr("bdReviewAction") : tr("bdViewDetails"), onSelect: () => setDetails(place) },
                              { icon: Pencil, label: tr("edit"), onSelect: () => setForm({ place }) },
                              place.status === "pending" ? { icon: X, label: tr("reject"), onSelect: () => { setRejecting(place); setRejectNote(""); }, danger: true } : null,
                              place.status === "rejected" ? { icon: Check, label: tr("bdApproveListing"), onSelect: () => void decide(place, "approved") } : null,
                              { icon: Trash2, label: tr("bdRemoveListing"), onSelect: () => setDeleting({ kind: "place", item: place }), danger: true },
                            ]}
                          />
                        </span>
                      </div>
                      {place.status === "pending" && (
                        <div className="flex gap-2 border-t border-[#eef3f1] px-2.5 py-2.5 dark:border-border">
                          <Button variant="dangerOutline" className="h-auto min-h-10 min-w-0 flex-1 whitespace-normal rounded-full px-2 py-1.5 text-[14px] leading-tight max-[360px]:[&>svg]:hidden" disabled={busy} onClick={() => { setRejecting(place); setRejectNote(""); }}><X />{tr("reject")}</Button>
                          <Button variant="success" className="h-auto min-h-10 min-w-0 flex-1 whitespace-normal rounded-full px-2 py-1.5 text-[14px] leading-tight max-[360px]:[&>svg]:hidden" disabled={busy} onClick={() => void decide(place, "approved")}><Check />{tr("approve")}</Button>
                        </div>
                      )}
                      {place.status === "rejected" && place.reviewNote && (
                        <p className="mx-2.5 mb-2.5 rounded-lg bg-danger-light px-3 py-2 text-[13px] text-danger-fg">{place.reviewNote}</p>
                      )}
                    </li>
                    </Fragment>
                  );
                }
                return (
                  <li key={place.id} className="rounded-2xl border border-[#e3efea] bg-surface p-3.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border">
                    <div className="grid gap-4 lg:grid-cols-[150px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] lg:items-center">
                      {/* Photo */}
                      <div className="relative h-40 overflow-hidden rounded-xl bg-surface-tertiary lg:h-[104px]">
                        <PlaceCover src={place.thumbnail} alt={place.name} />
                        {place.status === "approved" && (
                          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-xs font-semibold text-[#156b55] shadow-sm dark:bg-surface">
                            <BadgeCheck className="h-3.5 w-3.5" />{tr("bdVerified")}
                          </span>
                        )}
                      </div>

                      {/* Name, place, tags, who runs it */}
                      <div className="min-w-0">
                        <p className="truncate text-[16px] font-bold text-[#0e3b43] dark:text-accent">{place.name}</p>
                        <p className="mt-1 flex items-center gap-2 text-[13px] text-[#4b6475] dark:text-accent-muted"><MapPin className="h-4 w-4 shrink-0" /><span className="truncate">{place.address}</span></p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {tags(place).map((label, i) => (
                            <span key={label} className={cn("rounded-full px-3 py-1 text-xs font-medium dark:bg-surface-tertiary dark:text-accent-muted", TAG_TINTS[i % TAG_TINTS.length])}>{label}</span>
                          ))}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#4b6475] dark:text-accent-muted">
                          <span className="inline-flex min-w-0 items-center gap-1.5"><User className="h-4 w-4 shrink-0" /><span className="truncate">{place.ownerName ? fill(tr("bdOwnedBy"), { name: place.ownerName }) : runBy(place)}</span></span>
                          <span className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
                          {place.rating.count && place.rating.overall !== null ? (
                            <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-star text-star" /><span className="font-semibold text-[#0e3b43] dark:text-accent">{place.rating.overall.toFixed(1)}</span><span>({place.rating.count === 1 ? tr("bdOneReview") : fill(tr("bdNReviews"), { n: String(place.rating.count) })})</span></span>
                          ) : <RatingInline rating={place.rating} />}
                        </div>
                      </div>

                      {/* What it takes, price, contact */}
                      <div className="min-w-0 space-y-1.5 border-[#e3efea] text-[13px] dark:border-border lg:border-l lg:pl-5">
                        <p className="flex items-start gap-2.5"><User className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#0e3b43] dark:text-accent" strokeWidth={1.75} /><span className="min-w-0"><span className="block text-xs text-[#0e3b43] dark:text-accent">{tr("bdCapacity")}</span><span className="block text-xs text-accent-subtle">{capacityText(place)}</span></span></p>
                        <p className="flex items-start gap-2.5"><Clock className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#0e3b43] dark:text-accent" strokeWidth={1.75} /><span className="min-w-0"><span className="block text-xs text-[#0e3b43] dark:text-accent">{tr("bdPrice")}</span><span className="block text-xs text-accent-subtle">{price ?? tr("bdNoPrice")}</span></span></p>
                        <p className="flex items-start gap-2.5"><Phone className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#0e3b43] dark:text-accent" strokeWidth={1.75} /><span className="min-w-0"><span className="block text-xs text-[#0e3b43] dark:text-accent">{tr("bdContactLabel")}</span><span className="flex items-center gap-1 truncate text-xs text-accent-subtle"><Phone className="h-3 w-3 shrink-0" />{place.phone || "-"}</span></span></p>
                      </div>

                      {/* Status, and either who is staying or when it was asked for */}
                      <div className="min-w-0 space-y-2.5 border-[#e3efea] dark:border-border lg:border-l lg:pl-5">
                        <PlaceStatus status={place.status} />
                        <p className="flex items-start gap-2 text-[13px]">
                          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-accent-subtle" />
                          {place.status === "approved" ? (
                            <span className="min-w-0"><span className="block text-xs text-accent-subtle">{tr("bdNextAvailable")}</span><span className="block font-medium text-[#0e3b43] dark:text-accent">{rowDay(nextOpenDay(place.openingHours))}</span></span>
                          ) : (
                            <span className="min-w-0"><span className="block text-xs text-accent-subtle">{place.status === "pending" ? tr("bdRequestedOnLabel") : tr("bdUpdatedOn")}</span><span className="block font-medium text-[#0e3b43] dark:text-accent">{rowDay(new Date(place.updatedAt))}</span></span>
                          )}
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex items-start gap-1.5 lg:min-w-[178px] lg:justify-end">
                        <div className="flex flex-1 flex-col gap-2 sm:flex-row lg:flex-col">
                          {place.status === "pending" ? (
                            <>
                              <Button size="sm" className="h-10 rounded-full lg:w-[132px]" disabled={busy} onClick={() => setDetails(place)}><Eye />{tr("bdReviewAction")}</Button>
                              <button type="button" className={cn(OUTLINE_BTN, "border-[#e9a6a0] text-[#d92d20] hover:bg-[#fff5f4] dark:border-danger/50 dark:text-danger-fg")} disabled={busy} onClick={() => { setRejecting(place); setRejectNote(""); }}><X className="h-4 w-4" />{tr("reject")}</button>
                            </>
                          ) : (
                            <>
                              <button type="button" className={cn(OUTLINE_BTN, "border-[#d6e6e0] text-[#0e3b43] hover:bg-[#f3f9f7] dark:border-border dark:text-accent")} onClick={() => setDetails(place)}><Eye className="h-4 w-4 text-[#156b55] dark:text-primary" />{tr("bdViewDetails")}</button>
                              <button type="button" className={cn(OUTLINE_BTN, "border-[#d6e6e0] text-[#0e3b43] hover:bg-[#f3f9f7] dark:border-border dark:text-accent")} onClick={() => setForm({ place })}><Pencil className="h-4 w-4 text-[#156b55] dark:text-primary" />{tr("edit")}</button>
                            </>
                          )}
                        </div>
                        <MoreMenu
                          label={tr("moreActions")}
                          actions={[
                            place.status === "pending" ? { icon: Pencil, label: tr("edit"), onSelect: () => setForm({ place }) } : null,
                            place.status === "rejected" ? { icon: Check, label: tr("bdApproveListing"), onSelect: () => void decide(place, "approved") } : null,
                            { icon: Trash2, label: tr("bdRemoveListing"), onSelect: () => setDeleting({ kind: "place", item: place }), danger: true },
                          ]}
                        />
                      </div>
                    </div>
                    {place.status === "rejected" && place.reviewNote && (
                      <p className="mt-3 rounded-lg bg-danger-light px-3 py-2 text-sm text-danger-fg">{place.reviewNote}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {openReports > 0 ? (
            <InfoBar linkLabel={tr("bdOpenReports")} onLink={() => setView("reports")}>
              {openReports === 1 ? tr("bdReportsWaiting1") : fill(tr("bdReportsWaiting"), { n: String(openReports) })}
            </InfoBar>
          ) : isPhone ? null : (
            <InfoBar linkLabel={tr("bdReportedReviews")} onLink={() => setView("reports")}>{tr("bdAdmInfo")}</InfoBar>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="tertiary" className="px-0" onClick={() => setView("listings")}><ArrowLeft />{tr("bdBackToListings")}</Button>
            <h3 className="text-base font-semibold text-accent">{tr("bdReportedReviews")}</h3>
          </div>
          {reports === null ? (
            <Skeleton className="h-40 w-full rounded-2xl" />
          ) : reports.length === 0 ? (
            <Panel><EmptyState icon={Flag} title={tr("bdNoReports")} description={tr("bdNoReportsDesc")} /></Panel>
          ) : (
            <ul className="space-y-3">
              {reports.map((review) => (
                <li key={review.id} className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-accent">{review.placeName}</span>
                    {review.status === "hidden" ? <Badge variant="default">{tr("bdHidden")}</Badge> : <Badge variant="warning">{review.reports?.length ?? 0} {tr((review.reports?.length ?? 0) === 1 ? "bdReportLower" : "bdReportsLower")}</Badge>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-accent-subtle">
                    <Stars value={review.overall} size="xs" />
                    <span>{review.authorName} · {review.petName}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm text-accent-muted">{review.text}</p>
                  {review.photos.length > 0 && (
                    <div className="mt-2 flex gap-2">{review.photos.map((photo, i) => <img key={i} src={photo} alt="" className="h-16 w-16 rounded-lg object-cover" />)}</div>
                  )}
                  {(review.reports?.length ?? 0) > 0 && (
                    <ul className="mt-3 space-y-1 rounded-lg bg-warning-light px-3 py-2 text-sm text-warning-fg">
                      {review.reports!.map((rep, i) => <li key={i}><Flag className="mr-1.5 inline h-3.5 w-3.5" />{rep.reason} <span className="opacity-70">· {day(rep.at)}</span></li>)}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    {review.status === "hidden" ? (
                      <Button size="sm" variant="secondary" disabled={busyId === review.id} onClick={() => void moderate(review, "restore")}><RotateCcw />{tr("bdRestore")}</Button>
                    ) : (
                      <>
                        <Button size="sm" variant="secondary" disabled={busyId === review.id} onClick={() => void moderate(review, "dismiss")}><Check />{tr("bdKeepReview")}</Button>
                        <Button size="sm" variant="dangerOutline" disabled={busyId === review.id} onClick={() => void moderate(review, "hide")}><EyeOff />{tr("bdHideReview")}</Button>
                      </>
                    )}
                    <Button size="sm" variant="dangerGhost" aria-label={tr("bdDeleteReview")} onClick={() => setDeleting({ kind: "review", item: review })}><Trash2 /></Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <PlaceFormDialog open={Boolean(form)} onOpenChange={(o) => !o && setForm(null)} role="admin" clinics={clinics} place={form?.place} onSaved={reload} />

      {/* Phones: the listing as its own page (back arrow, content, actions fixed at the bottom) */}
      <PhoneDetailPage
        open={isPhone && Boolean(details)}
        title={details?.name ?? ""}
        backLabel={tr("back")}
        onClose={() => setDetails(null)}
        footer={details ? (
          <div className="grid grid-cols-2 gap-2">
            {details.status === "pending" ? (
              <>
                <Button variant="dangerOutline" className="h-11 rounded-full" disabled={busyId === details.id} onClick={() => { setRejecting(details); setRejectNote(""); setDetails(null); }}><X />{tr("reject")}</Button>
                <Button variant="success" className="h-11 rounded-full" disabled={busyId === details.id} onClick={() => void decide(details, "approved")}><Check />{tr("approve")}</Button>
                <Button variant="secondary" className="col-span-2 h-10 rounded-full" onClick={() => { const p = details; setDetails(null); setForm({ place: p }); }}><Pencil />{tr("edit")}</Button>
              </>
            ) : (
              <>
                <Button variant="dangerOutline" className="h-11 rounded-full" onClick={() => { const p = details; setDetails(null); setDeleting({ kind: "place", item: p }); }}><Trash2 />{tr("bdRemoveListing")}</Button>
                <Button className="h-11 rounded-full" onClick={() => { const p = details; setDetails(null); setForm({ place: p }); }}><Pencil />{tr("edit")}</Button>
              </>
            )}
          </div>
        ) : null}
      >
        {details && (
          <>
                {/* Photo with the listing status */}
                <div className="relative h-44 overflow-hidden rounded-2xl bg-surface-tertiary">
                  <PlaceCover src={details.thumbnail} alt={details.name} />
                  <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 shadow-sm dark:bg-surface"><PlaceStatus status={details.status} /></span>
                </div>
                <div className="space-y-3 pt-1">
                  <div className="space-y-0.5">
                    <h2 className="text-[18px]/[1.3] font-bold text-[#0e3b43] dark:text-accent">{details.name}</h2>
                    <p className="flex items-start gap-1.5 text-[13px] text-accent-subtle"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{details.address}</p>
                  </div>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-accent-subtle">
                    <RatingInline rating={details.rating} /><span aria-hidden="true">·</span><span>{runBy(details)}</span>
                  </p>

                  {/* Facts as rows of one card */}
                  <dl className="divide-y divide-[#eef3f1] rounded-2xl border border-[#e3efea] bg-surface px-3 text-[14px] dark:divide-border dark:border-border">
                    {([
                      [PawPrint, tr("bdTakes"), tr(kindOf(details) === "both" ? "bdDogsCats" : kindOf(details) === "cat" ? "bdCatsOnly" : "bdDogsOnly")],
                      [Wallet, tr("bdPrice"), formatPrice(details, tr("bdPerNight")) ?? tr("bdNoPrice")],
                      [User, tr("bdCapacity"), capacityText(details)],
                      [Phone, tr("bdContactLabel"), [details.phone, details.email].filter(Boolean).join(" · ") || "-"],
                    ] as const).map(([Icon, label, value]) => (
                      <div key={label} className="flex items-center gap-3 py-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-4 w-4" /></span>
                        <dt className="w-20 shrink-0 text-xs text-accent-subtle">{label}</dt>
                        <dd className="min-w-0 flex-1 text-right font-medium text-accent [overflow-wrap:anywhere]">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  {details.description && (
                    <section className="rounded-2xl border border-[#e3efea] bg-surface p-3.5 dark:border-border">
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdDescription")}</h4>
                      <p className="mt-1 line-clamp-5 whitespace-pre-line text-[13px] leading-relaxed text-accent-muted">{details.description}</p>
                    </section>
                  )}
                  {details.features.length > 0 && (
                    <section className="rounded-2xl border border-[#e3efea] bg-surface p-3.5 dark:border-border">
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdFeatures")}</h4>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {details.features.map((f) => {
                          const Icon = FEATURE_ICONS[f];
                          return <li key={f} className="inline-flex items-center gap-1 rounded-full bg-[#f1f8f5] px-2.5 py-1 text-xs font-medium text-[#0e4c5f] dark:bg-surface-secondary dark:text-accent-muted"><Icon className="h-3.5 w-3.5 text-[#156b55] dark:text-primary" />{tr(`bf_${f}`)}</li>;
                        })}
                      </ul>
                    </section>
                  )}
                  {details.vaccinesRequired.length > 0 && (
                    <section className="rounded-2xl border border-[#e3efea] bg-surface p-3.5 dark:border-border">
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdVaccinesRequired")}</h4>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {details.vaccinesRequired.map((v) => <li key={v} className="rounded-full bg-[#eef5fc] px-2.5 py-1 text-xs font-medium text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg">{tr(`bv_${v}`)}</li>)}
                      </ul>
                    </section>
                  )}
                  {details.openingHours && (
                    <section className="rounded-2xl border border-[#e3efea] bg-surface p-3.5 dark:border-border">
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("dropOffHours")}</h4>
                      <OpeningHoursSummary hours={details.openingHours} className="mt-1 !bg-transparent px-0 py-0" />
                    </section>
                  )}
                </div>
          </>
        )}
      </PhoneDetailPage>

      {/* Details, also the place to approve a pending listing after reading it. */}
      <Dialog open={Boolean(details) && !isPhone} onOpenChange={(o) => !o && setDetails(null)}>
        <DialogContent className="max-w-xl overflow-hidden rounded-3xl p-0 max-sm:max-h-[calc(100dvh-1.5rem)] max-sm:w-[calc(100%-1.5rem)]">
          {details && (
            <div className="flex max-h-[inherit] flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto">
                {/* Photo with the listing status */}
                <div className="relative h-40 bg-surface-tertiary sm:h-48">
                  <PlaceCover src={details.thumbnail} alt={details.name} />
                  <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 shadow-sm dark:bg-surface"><PlaceStatus status={details.status} /></span>
                </div>
                <div className="space-y-3 px-4 pb-4 pt-3.5 sm:px-6">
                  <DialogHeader className="space-y-0.5 text-left">
                    <DialogTitle className="text-[18px]/[1.3]">{details.name}</DialogTitle>
                    <DialogDescription className="flex items-start gap-1.5 text-[13px]"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{details.address}</DialogDescription>
                  </DialogHeader>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-accent-subtle">
                    <RatingInline rating={details.rating} /><span aria-hidden="true">·</span><span>{runBy(details)}</span>
                  </p>

                  {/* Facts as rows of one card */}
                  <dl className="divide-y divide-[#eef3f1] rounded-2xl border border-[#e3efea] px-3 text-[14px] dark:divide-border dark:border-border">
                    {([
                      [PawPrint, tr("bdTakes"), tr(kindOf(details) === "both" ? "bdDogsCats" : kindOf(details) === "cat" ? "bdCatsOnly" : "bdDogsOnly")],
                      [Wallet, tr("bdPrice"), formatPrice(details, tr("bdPerNight")) ?? tr("bdNoPrice")],
                      [User, tr("bdCapacity"), capacityText(details)],
                      [Phone, tr("bdContactLabel"), [details.phone, details.email].filter(Boolean).join(" · ") || "-"],
                    ] as const).map(([Icon, label, value]) => (
                      <div key={label} className="flex items-center gap-3 py-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-4 w-4" /></span>
                        <dt className="w-20 shrink-0 text-xs text-accent-subtle">{label}</dt>
                        <dd className="min-w-0 flex-1 text-right font-medium text-accent [overflow-wrap:anywhere]">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  {details.description && (
                    <section>
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdDescription")}</h4>
                      <p className="mt-1 line-clamp-5 whitespace-pre-line text-[13px] leading-relaxed text-accent-muted">{details.description}</p>
                    </section>
                  )}
                  {details.features.length > 0 && (
                    <section>
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdFeatures")}</h4>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {details.features.map((f) => {
                          const Icon = FEATURE_ICONS[f];
                          return <li key={f} className="inline-flex items-center gap-1 rounded-full bg-[#f1f8f5] px-2.5 py-1 text-xs font-medium text-[#0e4c5f] dark:bg-surface-secondary dark:text-accent-muted"><Icon className="h-3.5 w-3.5 text-[#156b55] dark:text-primary" />{tr(`bf_${f}`)}</li>;
                        })}
                      </ul>
                    </section>
                  )}
                  {details.vaccinesRequired.length > 0 && (
                    <section>
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("bdVaccinesRequired")}</h4>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {details.vaccinesRequired.map((v) => <li key={v} className="rounded-full bg-[#eef5fc] px-2.5 py-1 text-xs font-medium text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg">{tr(`bv_${v}`)}</li>)}
                      </ul>
                    </section>
                  )}
                  {details.openingHours && (
                    <section>
                      <h4 className="text-[14px] font-bold text-[#0e3b43] dark:text-accent">{tr("dropOffHours")}</h4>
                      <OpeningHoursSummary hours={details.openingHours} className="mt-1 !bg-transparent px-0 py-0" />
                    </section>
                  )}
                </div>
              </div>

              {/* Actions: the decision while pending, otherwise edit and close */}
              <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-[#eef3f1] px-4 py-3 dark:border-border sm:px-6">
                {details.status === "pending" ? (
                  <>
                    <Button variant="dangerOutline" className="h-11 rounded-full" disabled={busyId === details.id} onClick={() => { setRejecting(details); setRejectNote(""); setDetails(null); }}><X />{tr("reject")}</Button>
                    <Button variant="success" className="h-11 rounded-full" disabled={busyId === details.id} onClick={() => void decide(details, "approved")}><Check />{tr("approve")}</Button>
                    <Button variant="secondary" className="col-span-2 h-10 rounded-full" onClick={() => { const p = details; setDetails(null); setForm({ place: p }); }}><Pencil />{tr("edit")}</Button>
                  </>
                ) : (
                  <>
                    <Button variant="secondary" className="h-11 rounded-full" onClick={() => setDetails(null)}>{tr("close")}</Button>
                    <Button className="h-11 rounded-full" onClick={() => { const p = details; setDetails(null); setForm({ place: p }); }}><Pencil />{tr("edit")}</Button>
                  </>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejecting)} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("bdRejectTitle")}</DialogTitle>
            <DialogDescription>{tr("bdRejectDesc")}</DialogDescription>
          </DialogHeader>
          <textarea rows={3} value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder={tr("bdRejectPh")} className={`${textareaClass} mt-4`} maxLength={500} />
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejecting(null)}>{tr("cancel")}</Button>
            <Button variant="danger" disabled={rejectNote.trim().length < 5 || busyId === rejecting?.id} onClick={() => rejecting && void decide(rejecting, "rejected", rejectNote.trim())}>
              {busyId === rejecting?.id && <Loader2 className="animate-spin" />}{tr("reject")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{deleting?.kind === "place" ? tr("bdRemoveListingQ") : tr("bdDeleteReviewQ")}</DialogTitle>
            <DialogDescription>{deleting?.kind === "place" ? tr("bdRemoveListingDesc") : tr("bdDeleteReviewDesc")}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>{tr("cancel")}</Button>
            <Button variant="danger" disabled={busyId === deleting?.item.id} onClick={() => void confirmDelete()}>{busyId === deleting?.item.id && <Loader2 className="animate-spin" />}{tr("bdRemove")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
