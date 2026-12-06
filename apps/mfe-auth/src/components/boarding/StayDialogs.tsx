import { useEffect, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, Loader2, NotebookText, PawPrint, ThumbsDown, ThumbsUp } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { FieldError, FieldHint } from "../ui/field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { PetAvatar } from "../PetAvatar";
import { DateField } from "../ui/date-field";
import { PhotoListInput, StarInput, useTr } from "./BoardingUI";
import {
  addDays, createReview, createStay, reportReview, todayLocal, updateReview, updateStay,
  type BoardingReview, type CareNotes, type PetStay, type ReviewRatings,
} from "../../lib/boarding-api";

/** Same shortening the server applies: "Nimal Perera" -> "Nimal P.". */
function publicName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

export const textareaClass =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-accent shadow-xs outline-none transition-colors placeholder:text-accent-faint focus:border-primary focus:ring-2 focus:ring-primary/20";

export type PetOption = {
  id: string;
  name: string;
  species: "dog" | "cat";
  photoUrl?: string;
  // The vaccine typed on the add-pet form (see pet-vaccinations.ts).
  vaccinationName?: string;
  vaccinationDate?: string;
  nextVaccinationDate?: string;
};

/** A toggle pill used for multi-choice fields (pets, species, features). */
export function ChoicePill({ selected, onClick, children, disabled }: { selected: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        selected ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface text-accent-muted hover:border-border-strong hover:text-accent",
      )}
    >
      {children}
    </button>
  );
}

// ── Log / edit a stay ──────────────────────────────────────────────────────

const TRIP_DATES_KEY = "companion_ai_trip_dates";

/** Dates typed in the Pet Boarding search bar, offered again when logging a stay. */
export function saveTripDates(dates: { checkIn: string; checkOut: string } | null) {
  try {
    if (dates) sessionStorage.setItem(TRIP_DATES_KEY, JSON.stringify(dates));
    else sessionStorage.removeItem(TRIP_DATES_KEY);
  } catch { /* storage unavailable */ }
}

export function loadTripDates(): { checkIn: string; checkOut: string } | null {
  try {
    const raw = sessionStorage.getItem(TRIP_DATES_KEY);
    const dates = raw ? (JSON.parse(raw) as { checkIn: string; checkOut: string }) : null;
    return dates && dates.checkIn && dates.checkOut > dates.checkIn ? dates : null;
  } catch {
    return null;
  }
}

export function StayDialog({
  open, onOpenChange, place, pets, stay, onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The place for a new stay. */
  place?: { id: string; name: string; species: Array<"dog" | "cat"> };
  pets: PetOption[];
  /** Editing an existing stay instead of creating one. */
  stay?: PetStay;
  onSaved: (stay: PetStay) => void;
}) {
  const { tr } = useTr();
  const today = todayLocal();
  const eligible = place ? pets.filter((p) => place.species.includes(p.species)) : pets;
  const [petId, setPetId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [notes, setNotes] = useState<CareNotes>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (stay) {
      setPetId(stay.petId);
      setCheckIn(stay.checkIn);
      setCheckOut(stay.checkOut);
      setNotes(stay.careNotes ?? {});
    } else {
      setPetId(eligible[0]?.id ?? "");
      const planned = loadTripDates();
      const usable = planned && planned.checkIn >= today;
      setCheckIn(usable ? planned.checkIn : addDays(today, 7));
      setCheckOut(usable ? planned.checkOut : addDays(today, 10));
      setNotes({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stay?.id]);

  async function save() {
    setError(null);
    const pet = pets.find((p) => p.id === petId);
    if (!stay && !pet) return setError(tr("bdChoosePet"));
    if (!checkIn || !checkOut) return setError(tr("bdChooseDates"));
    if (checkOut < checkIn) return setError(tr("bdPickupBeforeDropoff"));
    setSaving(true);
    try {
      const saved = stay
        ? await updateStay(stay.id, { ...(stay.reviewId ? {} : { checkIn, checkOut }), careNotes: notes })
        : await createStay({ placeId: place!.id, petId: pet!.id, petName: pet!.name, petSpecies: pet!.species, checkIn, checkOut, careNotes: notes });
      toast({ title: stay ? tr("bdStayUpdated") : tr("bdStaySaved"), variant: "success" });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("bdSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  const note = (key: keyof CareNotes, label: string, placeholder: string, rows = 2) => (
    <div className="space-y-1.5">
      <Label htmlFor={`note-${key}`} className="text-[13px]">{label}</Label>
      <textarea id={`note-${key}`} rows={rows} value={notes[key] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [key]: e.target.value }))} placeholder={placeholder} className={textareaClass} />
    </div>
  );

  // Pets this place doesn't take are not offered at all (picking one could only fail); a short note says which and why.
  const others = place ? pets.filter((p) => !place.species.includes(p.species)) : [];
  const kind = place && place.species.length === 1 ? tr(place.species[0] === "cat" ? "h1KindCats" : "h1KindDogs") : "";
  const nights = checkIn && checkOut && checkOut >= checkIn ? Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000) : null;
  const card = "rounded-2xl border border-[#e3efea] bg-surface p-3 dark:border-border";
  const step = (n: number, Icon: typeof PawPrint, title: string, extra?: ReactNode) => (
    <div className="mb-2.5 flex items-center gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-[12px] font-bold text-white dark:bg-primary dark:text-primary-fg">{n}</span>
      <Icon className="h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />
      <p className="min-w-0 flex-1 text-[14px] font-bold text-[#13304a] dark:text-accent">{title}</p>
      {extra}
    </div>
  );
  const [notesOpen, setNotesOpen] = useState(false);
  const notesFilled = Object.values(notes).filter((v) => v?.trim()).length;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto bg-[#f6fbf9] p-0 dark:bg-surface">
        <DialogHeader className="rounded-t-[inherit] bg-gradient-to-br from-[#eef9f4] to-[#dff2e9] px-4 pb-3.5 pt-4 text-left dark:from-surface-tertiary dark:to-surface-tertiary sm:px-5">
          <DialogTitle className="pr-8 text-[16.5px]/[1.3] text-[#13304a] dark:text-accent">{stay ? tr("bdEditStay") : tr("bdLogStayAt").replace("{place}", place?.name ?? "")}</DialogTitle>
          <DialogDescription className="text-[12.5px]/[1.45] text-[#3a5468] dark:text-accent-muted">{tr("bdLogStayDesc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 px-4 pb-4 pt-3.5 sm:px-5">
          {!stay && (
            <section className={card}>
              {step(1, PawPrint, tr("h1StepPet"))}
              {eligible.length === 0 ? (
                <p className="rounded-xl bg-warning-light px-3 py-2 text-[12.5px] text-warning-fg">{tr("bdNoEligiblePets")}</p>
              ) : (
                <div role="radiogroup" aria-label={tr("bdWhichPet")} className="grid grid-cols-2 gap-2">
                  {eligible.map((pet) => {
                    const on = petId === pet.id;
                    return (
                      <button key={pet.id} type="button" role="radio" aria-checked={on} onClick={() => setPetId(pet.id)}
                        className={cn("flex min-w-0 items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left transition-colors",
                          on ? "border-[#156b55] bg-[#e9f6f0] ring-1 ring-[#156b55] dark:border-primary dark:bg-primary/10 dark:ring-primary" : "border-[#e3efea] bg-white dark:border-border dark:bg-surface")}>
                        <PetAvatar species={pet.species} photoUrl={pet.photoUrl} name={pet.name} size="sm" className="h-9 w-9 shrink-0 rounded-full" />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-[13px]/[1.25] font-semibold text-[#13304a] dark:text-accent">{pet.name}</span>
                          <span className="block text-[11.5px]/[1.3] text-[#3a5468] dark:text-accent-subtle">{tr(pet.species === "cat" ? "cat" : "dog")}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {others.length > 0 && kind ? (
                <p className="mt-2.5 rounded-xl bg-[#f3f6f8] px-3 py-2 text-[12px]/[1.4] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle">
                  {tr("h1NotTakenNote").replace("{place}", place?.name ?? "").replace("{kind}", kind).replace("{pets}", others.map((p) => p.name).join(", "))}
                </p>
              ) : null}
            </section>
          )}

          <section className={card}>
            {step(stay ? 1 : 2, CalendarDays, tr("h1StepDates"), nights != null ? <span className="shrink-0 rounded-full bg-[#e6f4ee] px-2.5 py-0.5 text-[12px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary">{stayLength(nights, tr)}</span> : null)}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="stay-in" className="text-[12.5px] text-[#3a5468]">{tr("bdDropOff")}</Label>
                <DateField id="stay-in" clearable={false} value={checkIn} disabled={Boolean(stay?.reviewId)} onChange={(v) => { setCheckIn(v); if (checkOut < v) setCheckOut(v); }} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="stay-out" className="text-[12.5px] text-[#3a5468]">{tr("bdPickUp")}</Label>
                <DateField id="stay-out" clearable={false} value={checkOut} min={checkIn} disabled={Boolean(stay?.reviewId)} onChange={setCheckOut} />
              </div>
            </div>
            <FieldHint className="mt-2 text-[12px]">{checkIn && checkIn < today ? tr("bdPastStayHint") : tr("bdDatesHint")}</FieldHint>
          </section>

          {/* Care notes are optional: folded until opened (open when there are some already). */}
          <section className={card}>
            <button type="button" onClick={() => setNotesOpen((v) => !v)} aria-expanded={notesOpen || notesFilled > 0} className="w-full text-left">
              {step(stay ? 2 : 3, NotebookText, tr("h1StepNotes"), <span className="flex shrink-0 items-center gap-1 text-[12px] text-[#3a5468] dark:text-accent-subtle">{notesFilled ? notesFilled : tr("h1Optional")}<ChevronDown className={cn("h-4 w-4 transition-transform", (notesOpen || notesFilled > 0) && "rotate-180")} /></span>)}
            </button>
            <p className="-mt-1 text-[12px]/[1.4] text-[#3a5468] dark:text-accent-subtle">{tr("bdCareNotesDesc")}</p>
            {(notesOpen || notesFilled > 0) && (
              <div className="mt-3 space-y-3">
                {note("feeding", tr("bdFeeding"), tr("bdFeedingPh"))}
                {note("medication", tr("bdMedication"), tr("bdMedicationPh"))}
                {note("allergies", tr("bdAllergies"), tr("bdAllergiesPh"), 1)}
                {note("behaviour", tr("bdBehaviour"), tr("bdBehaviourPh"))}
                <div className="space-y-1.5">
                  <Label htmlFor="note-emergency" className="text-[13px]">{tr("bdEmergencyContact")}</Label>
                  <Input id="note-emergency" value={notes.emergencyContact ?? ""} onChange={(e) => setNotes((n) => ({ ...n, emergencyContact: e.target.value }))} placeholder={tr("bdEmergencyContactPh")} />
                </div>
              </div>
            )}
          </section>

          <FieldError>{error}</FieldError>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" className="h-11 bg-[#e6f4ee] text-[13.5px] text-[#156b55] hover:bg-[#d8efe5] dark:bg-primary/15 dark:text-primary" onClick={() => onOpenChange(false)}>{tr("cancel")}</Button>
            <Button className="h-11 text-[13.5px]" onClick={() => void save()} disabled={saving || (!stay && eligible.length === 0)}>
              {saving && <Loader2 className="animate-spin" />}{stay ? tr("bdSaveChanges") : tr("bdSaveStay")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Write / edit a review ──────────────────────────────────────────────────

const CATEGORIES: Array<keyof ReviewRatings> = ["care", "cleanliness", "communication", "value"];

export function ReviewDialog({
  open, onOpenChange, stay, review, authorName, onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stay: Pick<PetStay, "id" | "placeName" | "petName">;
  review?: BoardingReview;
  authorName: string;
  onSaved: (review: BoardingReview) => void;
}) {
  const { tr } = useTr();
  const [overall, setOverall] = useState(0);
  const [ratings, setRatings] = useState<ReviewRatings>({ care: 0, cleanliness: 0, communication: 0, value: 0 });
  const [wouldReturn, setWouldReturn] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOverall(review?.overall ?? 0);
    setRatings(review?.ratings ?? { care: 0, cleanliness: 0, communication: 0, value: 0 });
    setWouldReturn(review ? review.wouldReturn : null);
    setText(review?.text ?? "");
    setPhotos(review?.photos ?? []);
  }, [open, review]);

  async function save() {
    setError(null);
    if (!overall || CATEGORIES.some((c) => !ratings[c])) return setError(tr("bdRateEverything"));
    if (wouldReturn === null) return setError(tr("bdAnswerWouldReturn"));
    if (text.trim().length < 20) return setError(tr("bdReviewTooShort"));
    setSaving(true);
    try {
      const payload = { overall, ratings, wouldReturn, text: text.trim(), photos, authorName };
      const saved = review ? await updateReview(review.id, payload) : await createReview(stay.id, payload);
      toast({ title: review ? tr("bdReviewUpdated") : tr("bdReviewPosted"), variant: "success" });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("bdSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  const part = "rounded-2xl border border-border bg-surface p-3.5";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-sm:px-4">
        <DialogHeader>
          <DialogTitle className="text-[16px]/[1.3] sm:text-lg">{review ? tr("bdEditReview") : tr("bdReviewTitle").replace("{place}", stay.placeName)}</DialogTitle>
          <DialogDescription className="text-[12.5px]/[1.45]">{tr("bdReviewDesc").replace("{pet}", stay.petName)}</DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-3">
          {/* Overall, then the four aspects as rows of one card */}
          <section className={part}>
            <div className="flex flex-col items-center gap-1 border-b border-border pb-3">
              <p className="text-[13px] font-semibold text-accent">{tr("bdOverall")}</p>
              <StarInput value={overall} onChange={setOverall} label={tr("bdOverall")} size="lg" />
            </div>
            <div className="mt-2.5 space-y-1.5">
              {CATEGORIES.map((category) => (
                <div key={category} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-[12.5px] text-accent-muted">{tr(`bdCat_${category}`)}</span>
                  <StarInput value={ratings[category]} onChange={(v) => setRatings((r) => ({ ...r, [category]: v }))} label={tr(`bdCat_${category}`)} size="sm" />
                </div>
              ))}
            </div>
          </section>

          <section className={cn(part, "flex flex-wrap items-center justify-between gap-2")}>
            <p className="text-[13px] font-semibold text-accent">{tr("bdWouldReturnQ")}</p>
            <div className="flex gap-2">
              {([[true, ThumbsUp, "bdYes"], [false, ThumbsDown, "bdNo"]] as const).map(([v, Icon, k]) => (
                <button key={k} type="button" aria-pressed={wouldReturn === v} onClick={() => setWouldReturn(v)}
                  className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors",
                    wouldReturn === v ? "bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "bg-surface-secondary text-accent-muted")}>
                  <Icon className="h-3.5 w-3.5" />{tr(k)}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <Label htmlFor="review-text" className="text-[13px]">{tr("bdYourReview")}</Label>
            <textarea id="review-text" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("bdReviewPh")} className={cn(textareaClass, "rounded-xl text-[13px]")} />
            <p className="text-right text-xs text-accent-faint tabular-nums">{text.trim().length} / 2000</p>
          </section>

          <section className="space-y-1.5">
            <Label className="text-[13px]">{tr("bdReviewPhotos")}</Label>
            <PhotoListInput value={photos} onChange={setPhotos} max={4} />
          </section>

          <p className="text-xs text-accent-subtle">{tr("bdReviewPublicNote").replace("{name}", publicName(authorName))}</p>
          <FieldError>{error}</FieldError>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button variant="secondary" className="h-10" onClick={() => onOpenChange(false)}>{tr("cancel")}</Button>
            <Button className="h-10" onClick={() => void save()} disabled={saving}>{saving && <Loader2 className="animate-spin" />}{review ? tr("bdSaveChanges") : tr("bdPostReview")}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Report a review ────────────────────────────────────────────────────────

const REPORT_REASONS = ["bdReasonFake", "bdReasonOffensive", "bdReasonPrivate", "bdReasonWrongPlace"] as const;

export function ReportDialog({ review, onClose, onReported }: { review: BoardingReview | null; onClose: () => void; onReported: (id: string) => void }) {
  const { tr } = useTr();
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { setReason(""); setDetails(""); }, [review?.id]);

  async function send() {
    if (!review || !reason) return;
    setSaving(true);
    try {
      await reportReview(review.id, `${tr(reason)}${details.trim() ? `: ${details.trim()}` : ""}`);
      toast({ title: tr("bdReported"), variant: "success" });
      onReported(review.id);
      onClose();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : tr("bdSaveFailed"), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(review)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr("bdReportTitle")}</DialogTitle>
          <DialogDescription>{tr("bdReportDesc")}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-2">
          {REPORT_REASONS.map((key) => (
            <label key={key} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors", reason === key ? "border-primary bg-primary/5 text-accent" : "border-border text-accent-muted hover:border-border-strong")}>
              <input type="radio" name="report-reason" className="h-4 w-4 accent-[rgb(var(--color-primary))]" checked={reason === key} onChange={() => setReason(key)} />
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

/** "4 days · 3 nights": drop-off and pick-up days both count as days; a same-day stay is "1 day". */
export function stayLength(nights: number, tr: (k: string) => string): string {
  const days = nights + 1;
  const d = `${days} ${tr(days === 1 ? "stayDay" : "stayDays")}`;
  return nights > 0 ? `${d} · ${nights} ${tr(nights === 1 ? "bdNight" : "bdNights")}` : d;
}
