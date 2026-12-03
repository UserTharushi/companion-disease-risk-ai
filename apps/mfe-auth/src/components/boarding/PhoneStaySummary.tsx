import { useEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, CarFront, CheckCircle2, ChevronRight, ClipboardCheck, Clock, HeartPulse, HouseHeart, Pill, Star, UtensilsCrossed, NotebookText, type LucideIcon } from "lucide-react";
import type { PetStay } from "../../lib/boarding-api";
import { cn } from "../../lib/utils";
import { PetAvatar } from "../PetAvatar";
import { SolidPaw } from "../ui/solid-paw";
import { useTr } from "./BoardingUI";
import type { PetOption } from "./StayDialogs";
import stayHeroArt from "../../assets/images/stays-hero-kk.webp";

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
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const open = Boolean(stay);
  const [scrolled, setScrolled] = useState(false);
  // The phone back button / gesture closes the page (as AddFormPage does); `addPage` makes the app header's back
  // arrow and the tab bar close it first.
  useEffect(() => {
    if (!open) return;
    let popped = false;
    window.history.pushState({ sathsuwaDetail: true }, "");
    document.body.dataset.addPage = "1";
    const onPop = () => { popped = true; closeRef.current(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      delete document.body.dataset.addPage;
      if (!popped && window.history.state?.sathsuwaDetail) window.history.back();
    };
  }, [open]);
  if (!stay) return null;

  const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });
  const species = tr(stay.petSpecies === "cat" ? "cat" : "dog");
  const phaseTone = stay.phase === "completed" ? "bg-white text-[#156b55] ring-1 ring-[#cfe6dc] dark:bg-surface dark:text-primary dark:ring-border" : stay.phase === "current" ? "bg-[#e5eefb] text-[#2a64b8]" : "bg-[#fdf0d8] text-[#8a4b05]";
  const phaseLabel = tr(stay.phase === "completed" ? "phCompleted" : stay.phase === "current" ? "mnStayNow" : "mnStayUpcoming");
  const notes = stay.careNotes ?? {};
  const noteRows = ([["feeding", "bdFeeding", UtensilsCrossed], ["medication", "bdMedication", Pill], ["behaviour", "bdBehaviour", HeartPulse], ["allergies", "bdAllergies", NotebookText], ["emergencyContact", "bdEmergencyContact", Clock]] as const)
    .filter(([k]) => notes[k]?.trim());
  const card = "rounded-[20px] bg-surface shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border dark:border-border";
  const heading = "flex items-center gap-2 text-[14px] font-bold text-[#13304a] dark:text-accent";
  const summaryRows: Array<[LucideIcon | ComponentType<{ className?: string }>, string, string]> = [
    [HouseHeart, tr("mnStayPlace"), stay.placeName],
    [SolidPawIcon, tr("mnStayDropOff"), day(stay.checkIn)],
    [CarFront, tr("mnStayPickUp"), day(stay.checkOut)],
    [ClipboardCheck, tr("bdTripChecklist"), tr("msChecklistDone").replace("{n}", String(stay.checklist.length)).replace("{t}", String(checklistTotal))],
  ];

  // Same look as the other owner pages: the My Stays picture (dog by the kennel) drawn at its own shape, the
  // title on its left, then small grouped cards.
  // Opens under the app's own floating header (logo, bell, account — z-20) and above the page, like the other owner
  // pages: the My Stays picture at its own shape with the title on its left, then small grouped cards. The bottom
  // padding keeps the buttons clear of the floating tab bar.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr("mnStayTitle")} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
      className="fixed inset-0 z-[19] overflow-y-auto overflow-x-hidden bg-[#f3faf7] animate-in dark:bg-background lg:hidden">
      <div aria-hidden="true" className={cn("pointer-events-none fixed inset-x-0 top-0 z-[1] h-[calc(env(safe-area-inset-top)+64px)] bg-[#eef7f3] shadow-[0_2px_10px_rgba(14,59,67,0.08)] transition-opacity dark:bg-surface", scrolled ? "opacity-100" : "opacity-0")} />
      <div className="relative isolate" style={{ minHeight: "50.47vw" }}>
        <img src={stayHeroArt} alt="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-auto w-full select-none dark:opacity-30" />
        <div className="flex min-h-[50.47vw] flex-col justify-end px-4 pb-4 pt-[calc(env(safe-area-inset-top)+76px)]">
          <div className="max-w-[46%]">
            <h1 className="text-[min(5.4vw,22px)]/[1.15] font-bold text-[#13304a] dark:text-accent">{tr("mnStayTitle")}</h1>
            <p className="mt-1 line-clamp-3 text-[12.5px]/[1.35] text-[#3a5468] dark:text-accent-muted">{stay.placeName}</p>
            <span aria-hidden="true" className="mt-2 block h-[3px] w-10 rounded-full bg-[#156b55] dark:bg-primary" />
          </div>
        </div>
      </div>

      <div className="space-y-3 px-4 pb-[calc(env(safe-area-inset-bottom)+110px)]">
        {/* Pet, then the period with the stay's status beside it */}
        <section className={cn(card, "p-3")}>
          <div className="flex items-center gap-3">
            <PetAvatar name={stay.petName} species={stay.petSpecies} photoUrl={pet?.photoUrl} size="lg" className="h-[52px] w-[52px] shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-[15px]/[1.25] font-bold text-[#13304a] dark:text-accent">{stay.petName}</p>
              <p className="text-[12px] text-[#3a5468] dark:text-accent-muted">{species} · {stay.nights} {tr(stay.nights === 1 ? "bdNight" : "bdNights")}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-[#eef8f3] px-3 py-2 dark:bg-surface-secondary">
            <CalendarDays className="h-[18px] w-[18px] shrink-0 text-[#156b55] dark:text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] text-[#3a5468] dark:text-accent-subtle">{tr("mnStayPeriod")}</span>
              <span className="block text-[13px] font-semibold text-[#13304a] dark:text-accent">{day(stay.checkIn)} – {day(stay.checkOut)}</span>
            </span>
            <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold", phaseTone)}>
              {stay.phase === "completed" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}{phaseLabel}
            </span>
          </div>
        </section>

        {/* The stay as logged */}
        <section className={cn(card, "p-3")}>
          <h2 className={heading}><HeartPulse className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("mnStaySummary")}</h2>
          <dl className="mt-1.5 divide-y divide-[#edf3f1] dark:divide-border">
            {summaryRows.map(([Icon, label, value]) => (
              <div key={label} className="flex items-start gap-2.5 py-2">
                <Icon className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />
                <dt className="w-[36%] shrink-0 text-[12.5px] text-[#3a5468] dark:text-accent-subtle">{label}</dt>
                <dd className="min-w-0 flex-1 text-right text-[12.5px] font-semibold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* The owner's own care notes, only the ones filled in */}
        <section className={cn(card, "p-3")}>
          <h2 className={heading}><NotebookText className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("bdCareNotes")}</h2>
          {noteRows.length ? (
            <dl className="mt-1.5 divide-y divide-[#edf3f1] dark:divide-border">
              {noteRows.map(([k, label, Icon]) => (
                <div key={k} className="flex items-start gap-2.5 py-2">
                  <Icon className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />
                  <div className="min-w-0 flex-1">
                    <dt className="text-[11.5px] font-semibold text-[#3a5468] dark:text-accent-subtle">{tr(label)}</dt>
                    <dd className="whitespace-pre-line text-[12.5px]/[1.45] text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{notes[k]}</dd>
                  </div>
                </div>
              ))}
            </dl>
          ) : <p className="mt-1 text-[12.5px] text-[#3a5468] dark:text-accent-subtle">{tr("msNoNotes")}</p>}
        </section>

        {/* Review prompt (only the owner can say the pet was well cared for, in a review) */}
        {(stay.canReview || stay.reviewId) && (
          <button type="button" onClick={() => onReview(stay)} className="flex w-full items-center gap-3 rounded-[20px] bg-gradient-to-r from-[#eef9f4] to-[#dcf2e7] px-3.5 py-3 text-left dark:from-surface-tertiary dark:to-surface-tertiary">
            {stay.reviewId ? <CheckCircle2 className="h-7 w-7 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} /> : <Star className="h-7 w-7 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />}
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold text-[#13304a] dark:text-accent">{tr(stay.reviewId ? "mnStayReviewedTitle" : "mnStayReviewTitle")}</span>
              <span className="block text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr(stay.reviewId ? "mnStayReviewedSub" : "mnStayReviewSub")}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />
          </button>
        )}

        <button type="button" onClick={() => onOpenPlace(stay.placeId)} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-3 text-[13.5px] font-semibold text-white shadow-[0_6px_14px_rgba(21,107,85,0.22)] dark:bg-primary dark:text-primary-fg">
          <HouseHeart className="h-4 w-4 shrink-0" />{tr("msViewPlace")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** SolidPaw shaped like a lucide icon (className only) for the summary rows. */
function SolidPawIcon({ className }: { className?: string }) {
  return <SolidPaw className={className} />;
}
