import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Building2, CalendarDays, Clock, Flag, Lightbulb, Loader2, MapPin, PawPrint, Pencil, Send, Star, Stethoscope, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import {
  createClinicReview, deleteClinicReview, listClinicReviews, reportClinicReview, updateClinicReview,
  type ClinicReview, type ClinicReviewRatings, type ClinicReviewSummary, type ReviewableVisit,
} from "../lib/clinic-api";
import { t, useLanguageStore } from "../lib/language";
import { toast } from "../lib/use-toast";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { FieldError } from "./ui/field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { EmptyState, Skeleton } from "./ui/page";
import { StarInput, Stars } from "./boarding/BoardingUI";
import { textareaClass } from "./boarding/StayDialogs";
import { confirmAction } from "./ConfirmHost";

/**
 * Clinic reviews. Every review belongs to a visit that happened (the owner's
 * own confirmed appointment, after its time), one per visit, so a rating
 * always comes from a real visit. No seeding: reviews are real or absent.
 */

const ASPECTS: Array<keyof ClinicReviewRatings> = ["care", "communication", "waiting"];
const REPORT_REASONS = ["bdReasonFake", "bdReasonOffensive", "bdReasonPrivate", "crReasonWrongClinic"] as const;

function useCrTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { tr: (key: string) => t(language, key), locale };
}

const fmtDate = (iso: string, locale: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
};

/** "★ 4.6 (12)" for clinic cards. Nothing until the clinic has a review: never an invented rating. */
export function ClinicRatingLine({ avg, count, className }: { avg?: number; count?: number; className?: string }) {
  const { tr } = useCrTr();
  if (!count || avg === undefined) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[13px]", className)} aria-label={tr("crRatingAria").replace("{rating}", avg.toFixed(1)).replace("{n}", String(count))}>
      <Star className="h-4 w-4 fill-star text-star" />
      <span className="font-semibold text-accent">{avg.toFixed(1)}</span>
      <span className="text-accent-subtle">({count})</span>
    </span>
  );
}

/** Rating summary, "rate your visit" prompt and the reviews, for the clinic page. */
export function ClinicReviewsSection({ clinicId, clinicName, clinicAddress, clinicPhoto, openForAppointment, className }: {
  clinicId: string;
  clinicName: string;
  clinicAddress?: string;
  clinicPhoto?: string;
  /** From the "How was the visit?" notification: open the form for this visit. */
  openForAppointment?: string | null;
  className?: string;
}) {
  const { tr, locale } = useCrTr();
  const [data, setData] = useState<{ summary: ClinicReviewSummary; reviews: ClinicReview[]; reviewable: ReviewableVisit[] } | null>(null);
  const [writing, setWriting] = useState<{ visit?: ReviewableVisit; review?: ClinicReview } | null>(null);
  const [reporting, setReporting] = useState<ClinicReview | null>(null);
  const [reported, setReported] = useState<Set<string>>(new Set());

  const load = useCallback(() => {
    listClinicReviews(clinicId)
      .then(setData)
      .catch(() => setData({ summary: { count: 0, overall: null, care: null, communication: null, waiting: null, recommendPercent: null, breakdown: [] }, reviews: [], reviewable: [] }));
  }, [clinicId]);
  useEffect(() => { setData(null); load(); }, [load]);

  // Opened from the notification: once the visits load, open that one's form.
  useEffect(() => {
    if (!openForAppointment || !data) return;
    const visit = data.reviewable.find((v) => v.appointmentId === openForAppointment);
    if (visit) setWriting({ visit });
  }, [openForAppointment, data]);

  async function remove(review: ClinicReview) {
    const ok = await confirmAction({ tone: "danger", title: tr("crDeleteQ"), description: tr("crDeleteDesc"), confirmLabel: tr("bdDeleteReview") });
    if (!ok) return;
    try { await deleteClinicReview(review.id); toast({ title: tr("crDeleted"), variant: "success" }); load(); }
    catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
  }

  if (!data) return <section className={cn("space-y-3", className)}><Skeleton className="h-32 w-full rounded-2xl" /><Skeleton className="h-24 w-full rounded-2xl" /></section>;
  const { summary, reviews, reviewable } = data;
  const max = Math.max(1, ...summary.breakdown.map((b) => b.count));

  return (
    <section className={cn("rounded-2xl border border-border bg-surface p-4 shadow-xs max-sm:p-3.5 sm:p-5", className)} aria-labelledby="clinic-reviews-title">
      <h3 id="clinic-reviews-title" className="flex items-center gap-2 text-[15px] font-bold text-accent"><Star className="h-5 w-5 fill-star text-star" />{tr("crTitle")}</h3>

      {/* Visits this owner can review */}
      {reviewable.map((visit) => (
        // Text on the left (title, date · vet, one line of why), the Rate visit button on the right —
        // on phones the button drops under the text, right-aligned, so the words keep the full width.
        <div key={visit.appointmentId} className="mt-3 flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/[0.06] p-3.5 max-sm:flex-col max-sm:items-stretch max-sm:gap-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-accent [overflow-wrap:anywhere]">{tr("crHowWasVisit").replace("{pet}", visit.petName || tr("crYourPet"))}</p>
            <p className="mt-0.5 text-[12.5px] font-medium text-accent-subtle [overflow-wrap:anywhere]">{fmtDate(visit.visitedAt, locale)}{visit.surgeonName ? ` · ${visit.surgeonName}` : ""}</p>
            <p className="mt-1 text-[12.5px] leading-snug text-accent-subtle">{tr("crHowWasVisitDesc")}</p>
          </div>
          <Button size="sm" className="h-9 shrink-0 px-4 text-[13px] max-sm:self-end" onClick={() => setWriting({ visit })}><Star />{tr("crRateVisit")}</Button>
        </div>
      ))}

      {summary.count === 0 || summary.overall === null ? (
        <EmptyState icon={Star} title={tr("crNoReviews")} description={tr("crNoReviewsDesc")} className="py-6 max-sm:py-4" />
      ) : (
        <>
          <div className="mt-4 grid gap-5 max-sm:mt-3 max-sm:gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
            {/* Phones: the score on one row beside its stars, not a big centred block */}
            <div className="text-center max-sm:flex max-sm:items-center max-sm:gap-3 max-sm:text-left sm:pr-6">
              <p className="text-[40px] font-bold leading-none text-accent max-sm:text-[28px]">{summary.overall.toFixed(1)}</p>
              <div className="max-sm:min-w-0">
                <Stars value={summary.overall} size="md" className="mt-1.5 max-sm:mt-0" />
                <p className="mt-1 text-xs text-accent-subtle max-sm:mt-0.5">{summary.count === 1 ? tr("crOneReview") : tr("crReviewsCount").replace("{n}", String(summary.count))}{summary.recommendPercent !== null ? <span className="font-semibold text-success-fg sm:hidden"> · {tr("crRecommendPct").replace("{n}", String(summary.recommendPercent))}</span> : null}</p>
              </div>
              {summary.recommendPercent !== null && <p className="mt-2 text-xs font-semibold text-success-fg max-sm:hidden">{tr("crRecommendPct").replace("{n}", String(summary.recommendPercent))}</p>}
            </div>
            <div className="space-y-3">
              <ul className="space-y-1">
                {summary.breakdown.map((b) => (
                  <li key={b.stars} className="flex items-center gap-2 text-xs text-accent-subtle">
                    <span className="w-3 tabular-nums">{b.stars}</span>
                    <Star className="h-3.5 w-3.5 fill-star text-star" />
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-tertiary"><span className="block h-full rounded-full bg-star" style={{ width: `${(b.count / max) * 100}%` }} /></span>
                    <span className="w-6 text-right tabular-nums">{b.count}</span>
                  </li>
                ))}
              </ul>
              <dl className="grid grid-cols-3 gap-2 text-center max-sm:grid-cols-1 max-sm:gap-0 max-sm:divide-y max-sm:divide-border max-sm:text-left">
                {ASPECTS.map((a) => (
                  <div key={a} className="rounded-xl bg-surface-secondary px-2 py-2 max-sm:flex max-sm:items-center max-sm:justify-between max-sm:rounded-none max-sm:bg-transparent max-sm:px-0 max-sm:py-1.5">
                    <dt className="text-xs leading-tight text-accent-subtle [overflow-wrap:break-word] max-sm:text-[13px] max-sm:text-accent">{tr(`crAspect_${a}`)}</dt>
                    <dd className="text-sm font-bold text-accent max-sm:inline-flex max-sm:items-center max-sm:gap-1"><Star className="h-3.5 w-3.5 fill-star text-star sm:hidden" />{summary[a]?.toFixed(1) ?? "-"}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <ul className="mt-5 space-y-3 max-sm:mt-3 max-sm:space-y-2">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-xl border border-border p-4 max-sm:rounded-2xl max-sm:p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-accent">{r.mine ? tr("crYou") : r.authorName}{r.petName ? <span className="font-normal text-accent-subtle"> · {r.petName}</span> : null}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-accent-subtle">
                      <BadgeCheck className="h-3.5 w-3.5 text-success-fg" />{tr("crVerifiedVisit")} · {fmtDate(r.visitedAt || r.createdAt, locale)}{r.surgeonName ? ` · ${r.surgeonName}` : ""}
                    </p>
                  </div>
                  <Stars value={r.overall} />
                </div>
                {r.text ? <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-accent-muted">{r.text}</p> : null}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className={cn("inline-flex items-center gap-1 text-xs font-medium", r.wouldRecommend ? "text-success-fg" : "text-accent-subtle")}>
                    {r.wouldRecommend ? <ThumbsUp className="h-3.5 w-3.5" /> : <ThumbsDown className="h-3.5 w-3.5" />}{tr(r.wouldRecommend ? "crRecommends" : "crNotRecommends")}
                  </span>
                  {r.mine ? (
                    <span className="flex gap-1">
                      <Button size="sm" variant="secondary" onClick={() => setWriting({ review: r })}><Pencil />{tr("bdEditReview")}</Button>
                      <Button size="sm" variant="dangerGhost" aria-label={tr("bdDeleteReview")} onClick={() => void remove(r)}><Trash2 /></Button>
                    </span>
                  ) : reported.has(r.id) ? (
                    <span className="text-xs text-accent-faint">{tr("crReportedNote")}</span>
                  ) : (
                    <button type="button" onClick={() => setReporting(r)} className="inline-flex items-center gap-1 py-2 text-xs font-medium text-accent-subtle hover:text-danger-fg"><Flag className="h-3.5 w-3.5" />{tr("bdReport")}</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <ClinicReviewDialog
        open={Boolean(writing)}
        clinicName={clinicName}
        clinicAddress={clinicAddress}
        clinicPhoto={clinicPhoto}
        visit={writing?.visit}
        review={writing?.review}
        onClose={() => setWriting(null)}
        onSaved={() => { setWriting(null); load(); }}
      />
      <ReportClinicReviewDialog review={reporting} onClose={() => setReporting(null)} onReported={(id) => setReported((s) => new Set(s).add(id))} />
    </section>
  );
}

const ASPECT_ICON: Record<keyof ClinicReviewRatings, typeof Star> = { care: PawPrint, communication: Stethoscope, waiting: Clock };
const REVIEW_MAX = 500;

/**
 * Write or edit a visit review (Clinic Review Modal design): the clinic and the
 * visit at the top, overall stars, the three aspects with their own stars and
 * score, would you recommend, optional words, Cancel / Submit review.
 */
export function ClinicReviewDialog({ open, clinicName, clinicAddress, clinicPhoto, visit, review, onClose, onSaved }: {
  open: boolean;
  clinicName: string;
  clinicAddress?: string;
  clinicPhoto?: string;
  visit?: Pick<ReviewableVisit, "appointmentId" | "petName" | "visitedAt">;
  review?: ClinicReview;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { tr, locale } = useCrTr();
  const [overall, setOverall] = useState(0);
  const [ratings, setRatings] = useState<ClinicReviewRatings>({ care: 0, communication: 0, waiting: 0 });
  const [recommend, setRecommend] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOverall(review?.overall ?? 0);
    setRatings(review?.ratings ?? { care: 0, communication: 0, waiting: 0 });
    setRecommend(review ? review.wouldRecommend : null);
    setText(review?.text ?? "");
  }, [open, review]);

  async function save() {
    setError(null);
    if (!overall || ASPECTS.some((a) => !ratings[a])) return setError(tr("crRateEverything"));
    if (recommend === null) return setError(tr("crAnswerRecommend"));
    setSaving(true);
    try {
      const input = { overall, ratings, wouldRecommend: recommend, text: text.trim() };
      if (review) await updateClinicReview(review.id, input);
      else if (visit) await createClinicReview(visit.appointmentId, input);
      toast({ title: review ? tr("crUpdated") : tr("crPosted"), variant: "success" });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("actionFailed"));
    } finally {
      setSaving(false);
    }
  }

  const pet = review?.petName || visit?.petName || tr("crYourPet");
  const when = review?.visitedAt || visit?.visitedAt;
  const max = Math.max(REVIEW_MAX, review?.text?.length ?? 0);
  const score = (v: number) => (v ? `${v.toFixed(1)} / 5` : "– / 5");
  const choice = (on: boolean) => cn(
    "inline-flex h-11 min-w-[110px] flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] px-5 text-[14px] font-semibold transition-colors sm:flex-none",
    on ? "border-transparent bg-[#156b55] text-white dark:bg-primary" : "border-[#156b55]/70 bg-surface text-[#156b55] hover:bg-primary/5 dark:border-primary dark:text-primary",
  );
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-w-lg rounded-[24px] p-5 sm:p-6">
        {/* The clinic and the visit being rated */}
        <DialogHeader className="flex-row items-center gap-3.5 pr-6 sm:gap-4">
          <span className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl bg-primary/10 sm:h-20 sm:w-20">
            {clinicPhoto ? <img src={clinicPhoto} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-primary"><Building2 className="h-8 w-8" /></span>}
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="pr-0 text-[17px]/[1.25] font-bold text-[#13304a] dark:text-accent sm:text-[18px]/[1.25]">{review ? tr("bdEditReview") : clinicName}</DialogTitle>
            {clinicAddress ? <p className="mt-1 flex items-start gap-1.5 text-[12.5px] text-accent-subtle"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="line-clamp-2">{clinicAddress}</span></p> : null}
            <DialogDescription className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#eef6f3] px-3 py-1 text-xs font-medium text-[#13304a] dark:bg-surface-secondary dark:text-accent-muted">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate">{when ? tr("crVisitOn").replace("{pet}", pet).replace("{date}", fmtDate(when, locale)) : pet}</span>
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="mt-5 space-y-4">
          <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-[#eef6f3] px-3 py-4 dark:bg-surface-secondary">
            <p className="text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr("crOverallRating")}</p>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <StarInput value={overall} onChange={setOverall} label={tr("crOverallRating")} size="lg" />
              <span className="text-[22px] font-bold tabular-nums text-[#13304a] dark:text-accent">{overall ? overall.toFixed(1) : "–"}<span className="text-[15px] font-semibold text-accent-subtle"> / 5</span></span>
            </div>
          </div>

          <ul className="divide-y divide-border">
            {ASPECTS.map((a) => {
              const Icon = ASPECT_ICON[a];
              return (
                <li key={a} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3 first:pt-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-5 w-5" /></span>
                  <span className="min-w-[9rem] flex-1">
                    <span className="block text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr(`crAspect_${a}`)}</span>
                    <span className="block text-xs leading-snug text-accent-subtle">{tr(`crAspectHint_${a}`)}</span>
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <StarInput value={ratings[a]} onChange={(v) => setRatings((r) => ({ ...r, [a]: v }))} label={tr(`crAspect_${a}`)} size="sm" />
                    <span className="w-[3.25rem] text-right text-[13px] font-bold tabular-nums text-[#13304a] dark:text-accent">{score(ratings[a])}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex gap-3 border-t border-border pt-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e6f4ee] text-[#156b55] dark:bg-primary/15 dark:text-primary"><ThumbsUp className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr("crRecommendQ")}</p>
              <div className="mt-2 flex flex-wrap gap-2.5" role="radiogroup" aria-label={tr("crRecommendQ")}>
                <button type="button" role="radio" aria-checked={recommend === true} onClick={() => setRecommend(true)} className={choice(recommend === true)}><ThumbsUp className="h-4 w-4" />{tr("bdYes")}</button>
                <button type="button" role="radio" aria-checked={recommend === false} onClick={() => setRecommend(false)} className={choice(recommend === false)}><ThumbsDown className="h-4 w-4" />{tr("bdNo")}</button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="clinic-review-text" className="text-[14px] font-semibold text-[#13304a] dark:text-accent">{tr("crYourReviewOptional")}</Label>
            <div className="relative">
              <textarea id="clinic-review-text" rows={4} maxLength={max} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("crReviewPhShort")} className={cn(textareaClass, "rounded-2xl pb-7")} />
              <span className="pointer-events-none absolute bottom-2 right-3 text-xs tabular-nums text-accent-faint">{text.length}/{max}</span>
            </div>
          </div>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-accent-subtle"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />{tr("crHelpsOthers")}</p>
          <FieldError>{error}</FieldError>
          <div className="flex justify-end gap-2.5 border-t border-border pt-4">
            <Button variant="secondary" className="h-auto min-h-12 flex-1 whitespace-normal rounded-full py-2 leading-tight sm:flex-none sm:px-8" onClick={onClose} disabled={saving}>{tr("cancel")}</Button>
            <Button className="h-auto min-h-12 flex-[1.4] whitespace-normal rounded-full py-2 leading-tight bg-[#156b55] hover:bg-[#0f5545] dark:bg-primary sm:flex-none sm:px-7" onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Send />}{review ? tr("bdSaveChanges") : tr("crSubmitReview")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ReportClinicReviewDialog({ review, onClose, onReported }: { review: ClinicReview | null; onClose: () => void; onReported: (id: string) => void }) {
  const { tr } = useCrTr();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setReason(""); setDetails(""); }, [review?.id]);

  async function send() {
    if (!review || !reason) return;
    setSaving(true);
    try {
      await reportClinicReview(review.id, `${tr(reason)}${details.trim() ? `: ${details.trim()}` : ""}`);
      toast({ title: tr("bdReported"), variant: "success" });
      onReported(review.id);
      onClose();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(review)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr("bdReportTitle")}</DialogTitle>
          <DialogDescription>{tr("bdReportDesc")}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-2">
          {REPORT_REASONS.map((key) => (
            <label key={key} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors", reason === key ? "border-primary bg-primary/5 text-accent" : "border-border text-accent-muted hover:border-border-strong")}>
              <input type="radio" name="clinic-report-reason" className="h-4 w-4 accent-[rgb(var(--color-primary))]" checked={reason === key} onChange={() => setReason(key)} />
              {tr(key)}
            </label>
          ))}
          <textarea rows={2} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={tr("bdReportDetailsPh")} className={cn(textareaClass, "mt-2")} maxLength={200} />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tr("cancel")}</Button>
          <Button variant="danger" disabled={!reason || saving} onClick={() => void send()}>{saving && <Loader2 className="animate-spin" />}{tr("bdReport")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
