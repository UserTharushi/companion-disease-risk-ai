import { useEffect, useRef, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CalendarDays, CarFront, CheckCircle2, ChevronRight, ClipboardCheck, Clock, HeartPulse, HouseHeart, Pill, Star, UtensilsCrossed, NotebookText, type LucideIcon } from "lucide-react";
import type { PetStay } from "../../lib/boarding-api";
import { cn } from "../../lib/utils";
import { PetAvatar } from "../PetAvatar";
import { SolidPaw } from "../ui/solid-paw";
import { useTr } from "./BoardingUI";
import type { PetOption } from "./StayDialogs";
import stayHeroArt from "../../assets/images/stay-hero-mn.webp";

/**
 * Phone stay summary ("SathSuwā Pet Stay Summary mn.png"), opened from My Stays: the pet, the stay period and its
 * status, the stay as recorded (place, drop-off and pick-up days, the trip checklist), the owner's own care notes
 * with feeding and medication side by side, a review prompt, then View place / Back to my stays.
 *
 * Everything shown is what the owner logged. The design's staff photos, drop-off times and "your pet was well
 * cared for" line describe things the app doesn't record, so they are not drawn; there is no "Book again"
 * either — boarding has no booking system.
 */
export function PhoneStaySummary({ stay, pet, locale, checklistTotal, onClose, onOpenPlace, onReview }: {
  stay: PetStay | null;
  pet?: PetOption;
  locale: string;
  checklistTotal: number;
  onClose: () => void;
  onOpenPlace: (id: string) => void;
  onReview: (stay: PetStay) => void;
}) {
  const { tr } = useTr();
  const navigate = useNavigate();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const open = Boolean(stay);
  // The phone back button / gesture closes the page (as PhoneDetailPage does).
  useEffect(() => {
    if (!open) return;
    let popped = false;
    window.history.pushState({ sathsuwaDetail: true }, "");
    const onPop = () => { popped = true; closeRef.current(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && window.history.state?.sathsuwaDetail) window.history.back();
    };
  }, [open]);
  if (!stay) return null;

  const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });
  const species = tr(stay.petSpecies === "cat" ? "cat" : "dog");
  const phaseTone = stay.phase === "completed" ? "bg-[#156b55] text-white" : stay.phase === "current" ? "bg-[#2a64b8] text-white" : "bg-[#fdf0d8] text-[#8a4b05]";
  const phaseLabel = tr(stay.phase === "completed" ? "phCompleted" : stay.phase === "current" ? "mnStayNow" : "mnStayUpcoming");
  const notes = stay.careNotes ?? {};
  const otherNotes = ([["behaviour", "bdBehaviour"], ["allergies", "bdAllergies"], ["emergencyContact", "bdEmergencyContact"]] as const).filter(([k]) => notes[k]?.trim());
  const card = "rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(14,59,67,0.06)] dark:border dark:border-border";
  const summaryRows: Array<[LucideIcon | ComponentType<{ className?: string }>, string, string]> = [
    [HouseHeart, tr("mnStayPlace"), stay.placeName],
    [SolidPawIcon, tr("mnStayDropOff"), day(stay.checkIn)],
    [CarFront, tr("mnStayPickUp"), day(stay.checkOut)],
    [ClipboardCheck, tr("bdTripChecklist"), tr("msChecklistDone").replace("{n}", String(stay.checklist.length)).replace("{t}", String(checklistTotal))],
  ];

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr("mnStayTitle")} className="fixed inset-0 z-[45] overflow-y-auto bg-[#f3faf7] animate-in dark:bg-background">
      <div className="relative isolate px-4 pb-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]" style={{ minHeight: "30.3vw" }}>
        <img src={stayHeroArt} alt="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 w-full select-none dark:opacity-40" />
        <button type="button" onClick={() => window.history.back()} aria-label={tr("back")} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#102c4a] shadow-[0_3px_12px_rgba(14,59,67,0.12)] dark:bg-surface dark:text-accent">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="mt-3 max-w-[56%]">
          <h1 className="text-[min(5.4vw,22px)]/[1.15] font-bold text-[#102c4a] [overflow-wrap:anywhere] dark:text-accent">{tr("mnStayTitle")}</h1>
          <p className="mt-1 line-clamp-2 text-[15px] text-[#1f3f4d] dark:text-accent-muted">{stay.placeName}</p>
        </div>
      </div>

      <div className="relative space-y-3 rounded-t-[28px] bg-[#f3faf7] px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-4 dark:bg-background">
        {/* Pet */}
        <section className={cn(card, "flex items-center gap-3.5 bg-gradient-to-r from-[#f1faf6] to-[#e3f5ec] p-3.5 dark:from-surface dark:to-surface")}>
          <PetAvatar name={stay.petName} species={stay.petSpecies} photoUrl={pet?.photoUrl} size="lg" className="h-[72px] w-[72px] shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[20px] font-bold text-[#102c4a] dark:text-accent">{stay.petName}</p>
            <span className="mt-1 inline-flex rounded-full bg-[#d4efe3] px-2.5 py-0.5 text-[13px] text-[#156b55] dark:bg-primary/15 dark:text-primary">{species}</span>
          </div>
          <button type="button" onClick={() => { onClose(); navigate(`/pets/profile/${stay.petId}`); }} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#156b55]/50 bg-surface px-3 text-[13px] font-semibold text-[#156b55] dark:border-primary dark:text-primary">
            {tr("mnStayPetProfile")}<ChevronRight className="h-4 w-4" />
          </button>
        </section>

        {/* Stay period + status */}
        <section className={cn(card, "flex items-center gap-3.5 p-3.5")}>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg"><CalendarDays className="h-7 w-7" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-[#4b5d6b] dark:text-accent-subtle">{tr("mnStayPeriod")}</p>
            <p className="text-[15px] font-semibold leading-snug text-[#102c4a] dark:text-accent">{day(stay.checkIn)} – {day(stay.checkOut)}</p>
            <p className="text-[13px] text-[#4b5d6b] dark:text-accent-subtle">{stay.nights} {tr(stay.nights === 1 ? "bdNight" : "bdNights")}</p>
          </div>
          <span className={cn("inline-flex shrink-0 items-center gap-1 self-center rounded-full px-2.5 py-1.5 text-[12.5px] font-semibold", phaseTone, "dark:bg-primary/20 dark:text-primary")}>
            {stay.phase === "completed" ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}{phaseLabel}
          </span>
        </section>

        {/* Stay summary */}
        <section className={cn(card, "overflow-hidden")}>
          <h2 className="flex items-center gap-2.5 bg-gradient-to-r from-[#eef9f4] to-[#e1f4eb] px-4 py-3 text-[16px] font-semibold text-[#102c4a] dark:from-surface-tertiary dark:to-surface-tertiary dark:text-accent">
            <HeartPulse className="h-5 w-5 text-[#156b55] dark:text-primary" />{tr("mnStaySummary")}
          </h2>
          <dl className="px-4 py-1">
            {summaryRows.map(([Icon, label, value]) => (
              <div key={label} className="flex items-center gap-3 py-2.5">
                <Icon className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />
                <dt className="w-[38%] shrink-0 text-[14px] text-[#3a5468] dark:text-accent-subtle">{label}</dt>
                <dd className="min-w-0 flex-1 border-l border-[#e3ece9] pl-3 text-[14.5px] font-medium text-[#102c4a] [overflow-wrap:anywhere] dark:border-border dark:text-accent">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* The owner's care notes */}
        <section className={cn(card, "bg-gradient-to-br from-[#f1faf6] to-[#e6f6ee] p-4 dark:from-surface dark:to-surface")}>
          <h2 className="flex items-center gap-2.5 text-[16px] font-semibold text-[#102c4a] dark:text-accent"><NotebookText className="h-5 w-5 text-[#156b55] dark:text-primary" />{tr("bdCareNotes")}</h2>
          {otherNotes.length ? (
            <dl className="mt-2 space-y-2">
              {otherNotes.map(([k, label]) => (
                <div key={k}>
                  <dt className="text-[12.5px] font-semibold text-[#3a5468] dark:text-accent-subtle">{tr(label)}</dt>
                  <dd className="whitespace-pre-line text-[14px]/[1.45] text-[#102c4a] [overflow-wrap:anywhere] dark:text-accent">{notes[k]}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="mt-1.5 text-[14px] text-[#3a5468] dark:text-accent-subtle">{tr("msNoNotes")}</p>}
        </section>

        <section className={cn(card, "grid grid-cols-2 divide-x divide-[#e3ece9] py-3.5 dark:divide-border")}>
          {([[UtensilsCrossed, "bdFeeding", notes.feeding], [Pill, "bdMedication", notes.medication]] as const).map(([Icon, label, value]) => (
            <div key={label} className="flex min-w-0 items-start gap-2.5 px-3.5">
              <Icon className="mt-0.5 h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#102c4a] dark:text-accent">{tr(label)}</p>
                <p className={cn("whitespace-pre-line text-[13.5px]/[1.4] [overflow-wrap:anywhere]", value?.trim() ? "text-[#3a5468] dark:text-accent-subtle" : "italic text-accent-faint")}>{value?.trim() || tr("pfNotGiven")}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Review prompt (the design's "well cared for" note: only the owner can say that, in a review). */}
        {(stay.canReview || stay.reviewId) && (
          <button type="button" onClick={() => onReview(stay)} className="relative flex w-full items-center gap-3 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#eef9f4] to-[#dcf2e7] px-4 py-3.5 text-left dark:from-surface-tertiary dark:to-surface-tertiary">
            {stay.reviewId ? <CheckCircle2 className="h-8 w-8 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} /> : <Star className="h-8 w-8 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />}
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-[#102c4a] dark:text-accent">{tr(stay.reviewId ? "mnStayReviewedTitle" : "mnStayReviewTitle")}</span>
              <span className="block text-[13px] text-[#3a5468] dark:text-accent-subtle">{tr(stay.reviewId ? "mnStayReviewedSub" : "mnStayReviewSub")}</span>
            </span>
            <SolidPaw className="h-9 w-9 shrink-0 text-[#156b55]/25 dark:text-primary/30" />
          </button>
        )}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button type="button" onClick={() => onOpenPlace(stay.placeId)} className="flex h-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-[#156b55] bg-surface px-2 text-[15px] font-semibold text-[#156b55] dark:border-primary dark:text-primary">
            <HouseHeart className="h-5 w-5 shrink-0" /><span className="truncate">{tr("msViewPlace")}</span>
          </button>
          <button type="button" onClick={() => window.history.back()} className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#156b55] px-2 text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(21,107,85,0.25)] dark:bg-primary dark:text-primary-fg">
            <CalendarDays className="h-5 w-5 shrink-0" /><span className="truncate">{tr("mnStayBack")}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** SolidPaw shaped like a lucide icon (className only) for the summary rows. */
function SolidPawIcon({ className }: { className?: string }) {
  return <SolidPaw className={className} />;
}
