import { useEffect, useState } from "react";
import { Check, EyeOff, Flag, HouseHeart, Loader2, Luggage, MapPin, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "../../lib/use-toast";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, FilterChips, Panel, SectionHeader, SegmentedTabs, Skeleton } from "../ui/page";
import { PlaceCover, RatingInline, Stars, useTr } from "./BoardingUI";
import { PlaceFormDialog } from "./PlaceFormDialog";
import { textareaClass } from "./StayDialogs";
import {
  decidePlace, deletePlace, deleteReview, listManagedPlaces, listMyClinics, listReportedReviews, moderateReview,
  type BoardingPlace, type BoardingReview, type ManagedClinic,
} from "../../lib/boarding-api";
import { confirmAction, fill } from "../ConfirmHost";

type Status = "all" | "pending" | "approved" | "rejected";

/** Badge count for the admin nav: listings awaiting approval + reviews awaiting moderation. */
export async function boardingAttentionCount(): Promise<number> {
  const [pending, reports] = await Promise.all([
    listManagedPlaces("pending").catch(() => []),
    listReportedReviews().catch(() => []),
  ]);
  return pending.length + reports.filter((r) => r.status === "published").length;
}

export function AdminBoardingSection({ onAttentionChange }: { onAttentionChange?: (n: number) => void }) {
  const { tr, language } = useTr();
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [view, setView] = useState<"listings" | "reports">("listings");
  const [status, setStatus] = useState<Status>("all");
  const [places, setPlaces] = useState<BoardingPlace[] | null>(null);
  const [reports, setReports] = useState<BoardingReview[] | null>(null);
  const [clinics, setClinics] = useState<ManagedClinic[]>([]);
  const [form, setForm] = useState<{ place?: BoardingPlace } | null>(null);
  const [rejecting, setRejecting] = useState<BoardingPlace | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [deleting, setDeleting] = useState<{ kind: "place"; item: BoardingPlace } | { kind: "review"; item: BoardingReview } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = () => {
    listManagedPlaces().then(setPlaces).catch(() => setPlaces([]));
    listReportedReviews().then(setReports).catch(() => setReports([]));
  };
  useEffect(() => {
    reload();
    listMyClinics().then(setClinics).catch(() => setClinics([]));
  }, []);

  const pendingCount = (places ?? []).filter((p) => p.status === "pending").length;
  const openReports = (reports ?? []).filter((r) => r.status === "published").length;
  useEffect(() => { if (places && reports) onAttentionChange?.(pendingCount + openReports); }, [pendingCount, openReports, places, reports, onAttentionChange]);

  const shown = (places ?? []).filter((p) => status === "all" || p.status === status);
  const count = (s: Status) => (places ?? []).filter((p) => s === "all" || p.status === s).length;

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
      reload();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : tr("bdSaveFailed"), variant: "error" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="animate-in">
      <SectionHeader icon={HouseHeart}
        title={tr("bdTitle")}
        subtitle={tr("bdAdminSubtitle")}
        action={<Button onClick={() => setForm({})}><Plus />{tr("bdAddListing")}</Button>}
      />

      <SegmentedTabs<"listings" | "reports">
        className="mb-5"
        value={view}
        onChange={setView}
        options={[
          { value: "listings", label: tr("bdListings"), count: pendingCount || undefined },
          { value: "reports", label: tr("bdReportedReviews"), count: openReports || undefined },
        ]}
      />

      {view === "listings" ? (
        <>
          <div className="mb-4">
            <FilterChips<Status>
              value={status}
              onChange={setStatus}
              options={[
                { value: "all", label: tr("bdAll"), count: count("all") },
                { value: "pending", label: tr("bdPendingReview"), count: count("pending") },
                { value: "approved", label: tr("bdLive"), count: count("approved") },
                { value: "rejected", label: tr("bdNotApproved"), count: count("rejected") },
              ]}
            />
          </div>
          {places === null ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}</div>
          ) : shown.length === 0 ? (
            <Panel>
              <EmptyState
                icon={Luggage}
                title={status === "pending" ? tr("bdNothingPending") : tr("bdNoListings")}
                description={status === "pending" ? tr("bdNothingPendingDesc") : tr("bdNoListingsDesc")}
                action={status === "all" ? <Button onClick={() => setForm({})}><Plus />{tr("bdAddListing")}</Button> : undefined}
              />
            </Panel>
          ) : (
            <ul className="space-y-3">
              {shown.map((place) => (
                <li key={place.id} className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl"><PlaceCover src={place.thumbnail} alt={place.name} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-accent">{place.name}</h3>
                        <Badge variant={place.status === "approved" ? "success" : place.status === "pending" ? "warning" : "danger"}>
                          {tr(place.status === "approved" ? "bdLive" : place.status === "pending" ? "bdPendingReview" : "bdNotApproved")}
                        </Badge>
                        {place.isVetClinic && <Badge variant="info">{tr("bdVetClinic")}</Badge>}
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-accent-subtle"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{place.address}</span></p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-accent-faint">
                        <RatingInline rating={place.rating} />
                        <span>{place.createdByRole === "vet" ? tr("bdSubmittedByVet") : tr("bdAddedByAdmin")}</span>
                        <span>{tr("bdUpdated")} {new Date(place.updatedAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>
                      </div>
                      {place.status === "rejected" && place.reviewNote && <p className="mt-2 rounded-lg bg-danger-light px-3 py-2 text-sm text-danger-fg">{place.reviewNote}</p>}
                    </div>
                    <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
                      {place.status !== "approved" && (
                        <Button size="sm" variant="success" disabled={busyId === place.id} onClick={() => void decide(place, "approved")}><Check />{tr("approve")}</Button>
                      )}
                      {place.status === "pending" && (
                        <Button size="sm" variant="dangerOutline" disabled={busyId === place.id} onClick={() => { setRejecting(place); setRejectNote(""); }}><X />{tr("reject")}</Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => setForm({ place })}><Pencil />{tr("bdEdit")}</Button>
                      <Button size="sm" variant="dangerGhost" aria-label={tr("bdRemoveListing")} onClick={() => setDeleting({ kind: "place", item: place })}><Trash2 /></Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : reports === null ? (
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
                  {review.reports!.map((rep, i) => <li key={i}><Flag className="mr-1.5 inline h-3.5 w-3.5" />{rep.reason} <span className="opacity-70">· {new Date(rep.at).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</span></li>)}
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

      <PlaceFormDialog open={Boolean(form)} onOpenChange={(o) => !o && setForm(null)} role="admin" clinics={clinics} place={form?.place} onSaved={reload} />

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
