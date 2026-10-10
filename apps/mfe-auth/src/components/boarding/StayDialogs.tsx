import { useEffect, useState, type ReactNode } from "react";
import { Loader2, ThumbsDown, ThumbsUp } from "lucide-react";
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
      <Label htmlFor={`note-${key}`}>{label}</Label>
      <textarea id={`note-${key}`} rows={rows} value={notes[key] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [key]: e.target.value }))} placeholder={placeholder} className={textareaClass} />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{stay ? tr("bdEditStay") : tr("bdLogStayAt").replace("{place}", place?.name ?? "")}</DialogTitle>
          <DialogDescription>{tr("bdLogStayDesc")}</DialogDescription>
        </DialogHeader>

        <div className="mt-5 space-y-5">
          {!stay && (
            <div className="space-y-2">
              <Label>{tr("bdWhichPet")}</Label>
              {eligible.length === 0 ? (
                <p className="rounded-lg bg-warning-light px-3 py-2 text-sm text-warning-fg">{tr("bdNoEligiblePets")}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {eligible.map((pet) => (
                    <ChoicePill key={pet.id} selected={petId === pet.id} onClick={() => setPetId(pet.id)}>
                      <PetAvatar species={pet.species} photoUrl={pet.photoUrl} name={pet.name} size="sm" className="h-6 w-6 rounded-md" />{pet.name}
                    </ChoicePill>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="stay-in">{tr("bdDropOff")}</Label>
              <DateField id="stay-in" clearable={false} value={checkIn} disabled={Boolean(stay?.reviewId)} onChange={(v) => { setCheckIn(v); if (checkOut < v) setCheckOut(v); }} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stay-out">{tr("bdPickUp")}</Label>
              <DateField id="stay-out" clearable={false} value={checkOut} min={checkIn} disabled={Boolean(stay?.reviewId)} onChange={setCheckOut} />
            </div>
          </div>
          <FieldHint>{checkIn && checkIn < today ? tr("bdPastStayHint") : tr("bdDatesHint")}</FieldHint>

          <div className="space-y-3 rounded-xl border border-border bg-surface-secondary p-4">
            <div>
              <p className="text-sm font-semibold text-accent">{tr("bdCareNotes")}</p>
              <p className="text-xs text-accent-subtle">{tr("bdCareNotesDesc")}</p>
            </div>
            {note("feeding", tr("bdFeeding"), tr("bdFeedingPh"))}
            {note("medication", tr("bdMedication"), tr("bdMedicationPh"))}
            {note("allergies", tr("bdAllergies"), tr("bdAllergiesPh"), 1)}
            {note("behaviour", tr("bdBehaviour"), tr("bdBehaviourPh"))}
            <div className="space-y-1.5">
              <Label htmlFor="note-emergency">{tr("bdEmergencyContact")}</Label>
              <Input id="note-emergency" value={notes.emergencyContact ?? ""} onChange={(e) => setNotes((n) => ({ ...n, emergencyContact: e.target.value }))} placeholder={tr("bdEmergencyContactPh")} />
            </div>
          </div>

          <FieldError>{error}</FieldError>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>{tr("cancel")}</Button>
            <Button onClick={() => void save()} disabled={saving || (!stay && eligible.length === 0)}>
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{review ? tr("bdEditReview") : tr("bdReviewTitle").replace("{place}", stay.placeName)}</DialogTitle>
          <DialogDescription>{tr("bdReviewDesc").replace("{pet}", stay.petName)}</DialogDescription>
        </DialogHeader>

        <div className="mt-5 space-y-5">
          <div className="flex flex-col items-center gap-1 rounded-xl bg-surface-secondary py-4">
            <p className="text-sm font-medium text-accent">{tr("bdOverall")}</p>
            <StarInput value={overall} onChange={setOverall} label={tr("bdOverall")} size="lg" />
          </div>

          <div className="space-y-2.5">
            {CATEGORIES.map((category) => (
              <div key={category} className="flex items-center justify-between gap-3">
                <span className="text-sm text-accent-muted">{tr(`bdCat_${category}`)}</span>
                <StarInput value={ratings[category]} onChange={(v) => setRatings((r) => ({ ...r, [category]: v }))} label={tr(`bdCat_${category}`)} />
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <Label>{tr("bdWouldReturnQ")}</Label>
            <div className="flex gap-2">
              <ChoicePill selected={wouldReturn === true} onClick={() => setWouldReturn(true)}><ThumbsUp className="h-4 w-4" />{tr("bdYes")}</ChoicePill>
              <ChoicePill selected={wouldReturn === false} onClick={() => setWouldReturn(false)}><ThumbsDown className="h-4 w-4" />{tr("bdNo")}</ChoicePill>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="review-text">{tr("bdYourReview")}</Label>
            <textarea id="review-text" rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("bdReviewPh")} className={textareaClass} />
            <p className="text-right text-xs text-accent-faint tabular-nums">{text.trim().length} / 2000</p>
          </div>

          <div className="space-y-1.5">
            <Label>{tr("bdReviewPhotos")}</Label>
            <PhotoListInput value={photos} onChange={setPhotos} max={4} />
          </div>

          <p className="text-xs text-accent-faint">{tr("bdReviewPublicNote").replace("{name}", publicName(authorName))}</p>
          <FieldError>{error}</FieldError>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>{tr("cancel")}</Button>
            <Button onClick={() => void save()} disabled={saving}>{saving && <Loader2 className="animate-spin" />}{review ? tr("bdSaveChanges") : tr("bdPostReview")}</Button>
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
      await reportReview(review.id, `${tr(reason)}${details.trim() ? ` — ${details.trim()}` : ""}`);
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
