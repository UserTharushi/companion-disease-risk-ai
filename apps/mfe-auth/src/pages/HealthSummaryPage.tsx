import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Copy, MessageCircle, PawPrint, Printer, Share2, TriangleAlert } from "lucide-react";
import { Button } from "../components/ui/button";
import { EmptyState, Skeleton } from "../components/ui/page";
import { PetAvatar } from "../components/PetAvatar";
import { useDocumentTitle } from "../components/AppStatus";
import { useTr } from "../components/boarding/BoardingUI";
import { loadPetVaccinations } from "../components/boarding/pet-vaccinations";
import { formatRange } from "../components/boarding/PetStaysSection";
import { toast } from "../lib/use-toast";
import { getAccessToken } from "../lib/session";
import { getMyProfile, type AuthProfile } from "../lib/auth-api";
import { getOwnerId, listOwnerPets, type BackendPet } from "../lib/pet-api";
import { getPredictionHistory, type PredictionHistoryItem } from "../lib/prediction-api";
import { getPlace, listMyStays, whatsappLink, type BoardingPlaceDetail, type PetStay } from "../lib/boarding-api";
import { checkReadiness } from "../lib/vaccine-readiness";
import type { VaccinationRecord } from "../lib/vaccination-api";

type Data = {
  stay: PetStay;
  pet?: BackendPet;
  place?: BoardingPlaceDetail;
  vaccines: VaccinationRecord[];
  latestCheck?: PredictionHistoryItem;
  owner?: AuthProfile;
};

/**
 * One page an owner hands to the boarding place: who the pet is, how to care
 * for it, its vaccinations (checked against the place's requirements for the
 * stay dates), its latest AI health check, and who to call. Printable, and
 * shareable as text over WhatsApp or the phone's share sheet.
 */
export function HealthSummaryPage() {
  const { stayId = "" } = useParams();
  const navigate = useNavigate();
  const { tr, language } = useTr();
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [data, setData] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  useDocumentTitle(data ? `${tr("bdHealthSummary")} · ${data.stay.petName}` : tr("bdHealthSummary"));

  useEffect(() => {
    let active = true;
    (async () => {
      const stay = (await listMyStays().catch(() => [] as PetStay[])).find((s) => s.id === stayId);
      if (!stay) { if (active) setMissing(true); return; }
      const token = getAccessToken();
      const [pets, place, history, owner] = await Promise.all([
        listOwnerPets(getOwnerId()).catch(() => [] as BackendPet[]),
        getPlace(stay.placeId).catch(() => undefined),
        getPredictionHistory(stay.petId, 1).catch(() => [] as PredictionHistoryItem[]),
        token ? getMyProfile(token).catch(() => undefined) : Promise.resolve(undefined),
      ]);
      const pet = pets.find((p) => (p.id || p._id) === stay.petId);
      const vaccines = await loadPetVaccinations({
        id: stay.petId,
        vaccinationName: pet?.vaccinationName,
        vaccinationDate: pet?.vaccinationDate,
        nextVaccinationDate: pet?.nextVaccinationDate,
      });
      if (active) setData({ stay, pet, place, vaccines, latestCheck: history[0], owner });
    })();
    return () => { active = false; };
  }, [stayId]);

  const fmtDate = (iso?: string) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "-");

  if (missing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-secondary px-4">
        <EmptyState icon={TriangleAlert} title={tr("bdSummaryMissing")} description={tr("bdSummaryMissingDesc")} action={<Button onClick={() => navigate("/pets?tab=stays&view=mine")}>{tr("bdMyStays")}</Button>} />
      </div>
    );
  }

  const readiness = data?.place ? checkReadiness(data.place.vaccinesRequired, data.stay.petSpecies, data.vaccines, data.stay.checkOut) : null;
  const notes = data?.stay.careNotes ?? {};
  const disease = data?.latestCheck?.predicted_diseases?.[0];

  /** Plain-text version for WhatsApp / share sheet / clipboard. */
  function asText(): string {
    if (!data) return "";
    const { stay, pet, owner } = data;
    const lines = [
      `${tr("bdHealthSummary")}: ${stay.petName}`,
      `${tr("bdStayAt")}: ${stay.placeName} (${formatRange(stay, locale)})`,
      pet ? `${pet.breed || ""} · ${pet.ageYears} ${tr("bdYears")} · ${pet.weightKg} kg · ${tr(pet.sex === "female" ? "bdFemale" : "bdMale")}${pet.neutered ? ` · ${tr("bdNeutered")}` : ""}` : "",
      "",
      `${tr("bdVaccinations")}:`,
      ...(data.vaccines.length ? data.vaccines.map((v) => `- ${v.vaccineName}: ${tr("bdNextDue")} ${fmtDate(v.nextDueAt)}`) : [`- ${tr("bdNoVaccineRecords")}`]),
      "",
      notes.feeding ? `${tr("bdFeeding")}: ${notes.feeding}` : "",
      notes.medication ? `${tr("bdMedication")}: ${notes.medication}` : "",
      notes.allergies ? `${tr("bdAllergies")}: ${notes.allergies}` : "",
      notes.behaviour ? `${tr("bdBehaviour")}: ${notes.behaviour}` : "",
      "",
      owner ? `${tr("bdOwner")}: ${owner.displayName}${owner.phoneNumber ? `, ${owner.phoneNumber}` : ""}` : "",
      notes.emergencyContact ? `${tr("bdEmergencyContact")}: ${notes.emergencyContact}` : "",
    ];
    return lines.filter((line, i, all) => line !== "" || (all[i - 1] ?? "") !== "").join("\n").trim();
  }

  async function share() {
    const text = asText();
    if (navigator.share) {
      try { await navigator.share({ title: tr("bdHealthSummary"), text }); return; } catch { /* cancelled: fall through to copy */ }
    }
    await copy();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(asText());
      toast({ title: tr("bdCopied"), variant: "success" });
    } catch {
      toast({ title: tr("bdCopyFailed"), variant: "error" });
    }
  }

  return (
    <div className="min-h-screen bg-surface-secondary print:bg-white">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur print:hidden" style={{ top: "env(safe-area-inset-top, 0px)" }}>
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-2 px-4 sm:px-6">
          <button type="button" onClick={() => navigate(-1)} aria-label={tr("goBack")} className="-ml-2 rounded-lg p-2 text-accent-subtle hover:bg-surface-tertiary hover:text-accent">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-accent">{tr("bdHealthSummary")}</h1>
          <Button size="sm" variant="secondary" onClick={() => window.print()} disabled={!data}><Printer /><span className="hidden sm:inline">{tr("bdPrint")}</span></Button>
          <Button size="sm" onClick={() => void share()} disabled={!data}><Share2 /><span className="hidden sm:inline">{tr("bdShare")}</span></Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
        {!data ? (
          <div className="space-y-4"><Skeleton className="h-28 w-full rounded-2xl" /><Skeleton className="h-48 w-full rounded-2xl" /><Skeleton className="h-40 w-full rounded-2xl" /></div>
        ) : (
          <article className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs print:rounded-none print:border-0 print:shadow-none">
            {/* Header */}
            <div className="flex flex-wrap items-center gap-4 border-b border-border bg-primary/5 p-5 sm:p-6">
              <PetAvatar name={data.stay.petName} species={data.stay.petSpecies} photoUrl={data.pet?.photoURL} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">{tr("bdHealthSummary")}</p>
                <h2 className="text-xl font-bold tracking-tight text-accent">{data.stay.petName}</h2>
                {data.pet && (
                  <p className="text-sm text-accent-subtle">
                    {[data.pet.breed, `${data.pet.ageYears} ${tr("bdYears")}`, `${data.pet.weightKg} kg`, tr(data.pet.sex === "female" ? "bdFemale" : "bdMale"), data.pet.neutered ? tr("bdNeutered") : ""].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <div className="text-sm sm:text-right">
                <p className="font-semibold text-accent">{data.stay.placeName}</p>
                <p className="text-accent-subtle">{formatRange(data.stay, locale)} · {data.stay.nights} {tr(data.stay.nights === 1 ? "bdNight" : "bdNights")}</p>
              </div>
            </div>

            <div className="divide-y divide-border">
              {/* Care notes */}
              <Section title={tr("bdCareNotes")}>
                {notes.feeding || notes.medication || notes.allergies || notes.behaviour ? (
                  <dl className="grid gap-3 sm:grid-cols-2">
                    {notes.feeding && <Item label={tr("bdFeeding")} value={notes.feeding} />}
                    {notes.medication && <Item label={tr("bdMedication")} value={notes.medication} />}
                    {notes.allergies && <Item label={tr("bdAllergies")} value={notes.allergies} highlight />}
                    {notes.behaviour && <Item label={tr("bdBehaviour")} value={notes.behaviour} />}
                  </dl>
                ) : (
                  <p className="text-sm text-accent-subtle">{tr("bdNoCareNotes")} <button type="button" onClick={() => navigate(`/pets?tab=stays&view=mine&edit=${data.stay.id}`)} className="font-medium text-primary hover:underline print:hidden">{tr("bdAddCareNotes")}</button></p>
                )}
              </Section>

              {/* Vaccinations */}
              <Section title={tr("bdVaccinations")}>
                {readiness && readiness.checks.length > 0 && (
                  <p className={readiness.ready ? "mb-3 text-sm font-semibold text-success-fg" : "mb-3 text-sm font-semibold text-warning-fg"}>
                    {readiness.ready ? tr("bdVaccinesReady").replace("{pet}", data.stay.petName) : tr("bdVaccinesNotReady").replace("{pet}", data.stay.petName)}
                  </p>
                )}
                {data.vaccines.length === 0 ? (
                  <p className="text-sm text-accent-subtle">{tr("bdNoVaccineRecords")}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs text-accent-subtle">
                        <tr><th className="py-1.5 pr-4 font-medium">{tr("bdVaccine")}</th><th className="py-1.5 pr-4 font-medium">{tr("bdGiven")}</th><th className="py-1.5 font-medium">{tr("bdNextDue")}</th></tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {data.vaccines.map((v) => {
                          const lapses = v.nextDueAt && String(v.nextDueAt).slice(0, 10) <= data.stay.checkOut;
                          return (
                            <tr key={v.id}>
                              <td className="py-2 pr-4 font-medium text-accent">{v.vaccineName}</td>
                              <td className="py-2 pr-4 text-accent-muted">{fmtDate(v.administeredAt)}</td>
                              <td className={lapses ? "py-2 font-medium text-warning-fg" : "py-2 text-accent-muted"}>{fmtDate(v.nextDueAt)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              {/* Latest AI health check */}
              <Section title={tr("bdLatestCheck")}>
                {data.latestCheck ? (
                  <>
                    <p className="text-sm text-accent">
                      <span className="font-semibold">{disease?.disease_localized || disease?.disease || tr("healthAssessment")}</span>
                      {" · "}{tr(data.latestCheck.risk_level === "high" ? "levelHigh" : data.latestCheck.risk_level === "medium" ? "levelModerate" : "levelLow")}
                      {" · "}{fmtDate(data.latestCheck.created_at)}
                    </p>
                    <p className="mt-1 text-xs text-accent-faint">{tr("bdCheckDisclaimer")}</p>
                  </>
                ) : (
                  <p className="text-sm text-accent-subtle">{tr("bdNoChecks")}</p>
                )}
              </Section>

              {/* Contacts */}
              <Section title={tr("bdContacts")}>
                <dl className="grid gap-3 sm:grid-cols-2">
                  {data.owner && <Item label={tr("bdOwner")} value={[data.owner.displayName, data.owner.phoneNumber].filter(Boolean).join(" · ")} />}
                  {notes.emergencyContact && <Item label={tr("bdEmergencyContact")} value={notes.emergencyContact} />}
                </dl>
              </Section>
            </div>

            <p className="flex items-center gap-1.5 border-t border-border px-5 py-3 text-xs text-accent-faint sm:px-6">
              <PawPrint className="h-3.5 w-3.5" />{tr("bdGeneratedBy").replace("{date}", fmtDate(new Date().toISOString()))}
            </p>
          </article>
        )}

        {data && (
          <div className="mt-5 flex flex-wrap justify-center gap-2 print:hidden">
            {data.place?.whatsapp && (
              <Button asChild className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
                <a href={whatsappLink(data.place.whatsapp, asText())} target="_blank" rel="noreferrer"><MessageCircle />{tr("bdSendToPlace")}</a>
              </Button>
            )}
            <Button variant="secondary" onClick={() => void copy()}><Copy />{tr("bdCopyText")}</Button>
          </div>
        )}
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="p-5 sm:p-6 print:break-inside-avoid">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-accent-faint">{title}</h3>
      {children}
    </section>
  );
}

function Item({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={highlight ? "rounded-lg bg-danger-light p-3" : ""}>
      <dt className={highlight ? "text-xs font-semibold text-danger-fg" : "text-xs text-accent-subtle"}>{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-sm text-accent">{value}</dd>
    </div>
  );
}
