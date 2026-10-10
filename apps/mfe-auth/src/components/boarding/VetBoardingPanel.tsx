import { useEffect, useState } from "react";
import { Info, Loader2, Luggage, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "../../lib/use-toast";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { Panel, Skeleton } from "../ui/page";
import { PlaceCover, RatingInline, useTr } from "./BoardingUI";
import { PlaceFormDialog } from "./PlaceFormDialog";
import { deletePlace, listManagedPlaces, listMyClinics, type BoardingPlace, type ManagedClinic } from "../../lib/boarding-api";

/**
 * "Does your clinic offer boarding?" — lets a vet list boarding at the clinic
 * their account is linked to. Listings go live only after an admin approves.
 */
export function VetBoardingPanel() {
  const { tr } = useTr();
  const [clinics, setClinics] = useState<ManagedClinic[] | null>(null);
  const [places, setPlaces] = useState<BoardingPlace[] | null>(null);
  const [form, setForm] = useState<{ place?: BoardingPlace } | null>(null);
  const [deleting, setDeleting] = useState<BoardingPlace | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = () => listManagedPlaces().then(setPlaces).catch(() => setPlaces([]));
  useEffect(() => {
    listMyClinics().then(setClinics).catch(() => setClinics([]));
    void reload();
  }, []);

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deletePlace(deleting.id);
      toast({ title: tr("bdListingRemoved"), variant: "success" });
      setDeleting(null);
      void reload();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : tr("bdSaveFailed"), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const loading = clinics === null || places === null;
  const canAdd = Boolean(clinics?.length);

  return (
    <Panel
      title={tr("bdVetPanelTitle")}
      description={tr("bdVetPanelDesc")}
      action={canAdd && places && places.length > 0 ? <Button size="sm" variant="secondary" onClick={() => setForm({})}><Plus />{tr("bdAddListing")}</Button> : undefined}
    >
      {loading ? (
        <Skeleton className="h-20 w-full" />
      ) : !canAdd ? (
        <p className="flex items-start gap-2.5 rounded-xl bg-info-light px-4 py-3 text-sm text-info-fg">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />{tr("bdVetNoClinic")}
        </p>
      ) : places!.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border-strong p-5 sm:flex-row sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Luggage className="h-5 w-5" /></span>
          <p className="flex-1 text-sm text-accent-muted">{tr("bdVetOffer").replace("{clinic}", clinics![0].name)}</p>
          <Button onClick={() => setForm({})}><Plus />{tr("bdAddListing")}</Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {places!.map((place) => (
            <li key={place.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-border p-3">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg"><PlaceCover src={place.thumbnail} alt={place.name} /></div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-accent">{place.name}</span>
                  <Badge variant={place.status === "approved" ? "success" : place.status === "pending" ? "warning" : "danger"}>
                    {tr(place.status === "approved" ? "bdLive" : place.status === "pending" ? "bdPendingReview" : "bdNotApproved")}
                  </Badge>
                </div>
                <div className="mt-1 text-sm">
                  {place.status === "approved" ? <RatingInline rating={place.rating} /> : place.status === "pending" ? <span className="text-accent-subtle">{tr("bdPendingHint")}</span> : null}
                </div>
                {place.status === "rejected" && place.reviewNote && (
                  <p className="mt-2 rounded-lg bg-danger-light px-3 py-2 text-sm text-danger-fg"><span className="font-semibold">{tr("bdAdminSaid")}</span> {place.reviewNote}</p>
                )}
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setForm({ place })}><Pencil />{tr("bdEdit")}</Button>
                <Button size="sm" variant="dangerGhost" aria-label={tr("bdRemoveListing")} onClick={() => setDeleting(place)}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <PlaceFormDialog open={Boolean(form)} onOpenChange={(o) => !o && setForm(null)} role="vet" clinics={clinics ?? []} place={form?.place} onSaved={() => void reload()} />
      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("bdRemoveListingQ")}</DialogTitle>
            <DialogDescription>{tr("bdRemoveListingDesc")}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>{tr("cancel")}</Button>
            <Button variant="danger" disabled={busy} onClick={() => void remove()}>{busy && <Loader2 className="animate-spin" />}{tr("bdRemove")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
