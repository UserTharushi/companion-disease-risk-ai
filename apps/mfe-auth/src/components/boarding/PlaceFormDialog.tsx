import { emailProblem } from "../../lib/validation";
import { PhoneField, isValidPhone, normalizePhone } from "../ui/phone-field";
import { nameCaseOnInput } from "../../lib/name-case";
import { useEffect, useState } from "react";
import { Cat, Dog, Hospital, Loader2, MapPin } from "lucide-react";
import { SelectField } from "../ui/select-field";
import { toast } from "../../lib/use-toast";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { FieldError, FieldHint } from "../ui/field";
import { FormShell } from "../ui/form-shell";
import { FEATURE_ICONS, PhotoListInput, useTr } from "./BoardingUI";
import { ChoicePill, textareaClass } from "./StayDialogs";
import { LocationPicker, type LatLng } from "./LocationPicker";
import { makeThumbnail } from "../../lib/image";
import { OpeningHoursEditor } from "../OpeningHours";
import {
  BOARDING_FEATURES, BOARDING_VACCINES, createPlace, getPlace, locateAddress, updatePlace,
  type BoardingFeature, type BoardingPlace, type BoardingVaccine, type ManagedClinic, type PlaceWritePayload,
} from "../../lib/boarding-api";

type Draft = Omit<PlaceWritePayload, "priceMin" | "priceMax" | "capacity"> & { priceMin: string; priceMax: string; capacity: string; sameWhatsapp: boolean };

const EMPTY: Draft = {
  name: "", description: "", address: "", phone: "", whatsapp: "", email: "", species: ["dog", "cat"],
  priceMin: "", priceMax: "", capacity: "", ownerName: "", features: [], vaccinesRequired: ["rabies"], photos: [], clinicId: "", sameWhatsapp: true,
  openingHours: null,
};

/**
 * Add or edit a boarding listing.
 *  - Admin: may link any clinic (or none); saving publishes immediately.
 *  - Vet:   must pick one of their own clinics; saving sends it for approval,
 *           and so does every later edit (the "Approved" badge must describe
 *           what owners actually see).
 */
export function PlaceFormDialog({
  open, onOpenChange, role, clinics, place, onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: "admin" | "vet";
  clinics: ManagedClinic[];
  place?: BoardingPlace;
  onSaved: () => void;
}) {
  const { tr } = useTr();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  // Map pin, kept apart from the typed address: the address is saved exactly
  // as written, the pin says where it is (many streets are missing from the map).
  const [pin, setPin] = useState<LatLng | null>(null);
  const [pinNote, setPinNote] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [pinZoom, setPinZoom] = useState(16);
  const [locating, setLocating] = useState(false);

  function placePin(next: LatLng) {
    setPin(next);
    setPinNote({ tone: "ok", text: tr("bdPinMoved") });
  }

  async function findOnMap() {
    if (draft.address.trim().length < 3) return setError(tr("bdErrAddress"));
    setError(null);
    setLocating(true);
    try {
      const found = await locateAddress(draft.address.trim());
      if (!found) {
        setPinNote({ tone: "warn", text: tr("bdPinNotFound") });
        return;
      }
      const best = found.matches[0];
      setPinZoom(found.approximate ? 14 : 17);
      setPin({ latitude: best.latitude, longitude: best.longitude });
      setPinNote(found.approximate
        ? { tone: "warn", text: tr("bdPinApprox").replace("{place}", found.matchedText) }
        : { tone: "ok", text: tr("bdPinExact") });
    } catch {
      setPinNote({ tone: "warn", text: tr("bdPinNotFound") });
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPinNote(null);
    if (!place) {
      const clinic = role === "vet" ? clinics[0] : undefined;
      setDraft({ ...EMPTY, ...(clinic ? fromClinic(clinic) : {}) });
      setPin(clinic ? { latitude: clinic.latitude, longitude: clinic.longitude } : null);
      setPinZoom(17);
      return;
    }
    setPin({ latitude: place.latitude, longitude: place.longitude });
    setPinZoom(16);
    // Lists carry the cover only; load the full gallery before editing.
    setLoading(true);
    getPlace(place.id)
      .then((full) => setDraft({
        name: full.name, description: full.description, address: full.address, phone: full.phone,
        whatsapp: full.whatsapp ?? "", email: full.email ?? "", species: full.species,
        priceMin: full.priceMin?.toString() ?? "", priceMax: full.priceMax?.toString() ?? "",
        capacity: full.capacity?.toString() ?? "", ownerName: full.ownerName ?? "",
        features: full.features, vaccinesRequired: full.vaccinesRequired, photos: full.photos ?? [],
        clinicId: full.clinicId ?? "", sameWhatsapp: !full.whatsapp || normalizePhone(full.whatsapp) === normalizePhone(full.phone),
        openingHours: full.openingHours ?? null,
      }))
      .catch(() => setError(tr("bdLoadFailed")))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, place?.id]);

  function fromClinic(clinic: ManagedClinic): Partial<Draft> {
    return { clinicId: clinic.id, name: clinic.name, address: clinic.address, phone: clinic.phone, email: clinic.email ?? "" };
  }

  function pickClinic(id: string) {
    const clinic = clinics.find((c) => c.id === id);
    setDraft((d) => ({ ...d, clinicId: id, ...(clinic && !place ? fromClinic(clinic) : {}) }));
    if (clinic && !place) setPin({ latitude: clinic.latitude, longitude: clinic.longitude });
  }

  const toggle = <T extends string>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  async function save() {
    setError(null);
    if (draft.name.trim().length < 2) return setError(tr("bdErrName"));
    if (draft.address.trim().length < 3) return setError(tr("bdErrAddress"));
    if (!isValidPhone(normalizePhone(draft.phone))) return setError(tr("errPhoneInvalid"));
    if (!draft.sameWhatsapp && draft.whatsapp?.trim() && !isValidPhone(normalizePhone(draft.whatsapp))) return setError(tr("errPhoneInvalid"));
    if (draft.email?.trim() && emailProblem(draft.email)) return setError(tr(emailProblem(draft.email)!));
    if (!draft.species.length) return setError(tr("bdErrSpecies"));
    if (role === "vet" && !draft.clinicId) return setError(tr("bdErrClinic"));
    const min = draft.priceMin === "" ? "" : Number(draft.priceMin);
    const max = draft.priceMax === "" ? "" : Number(draft.priceMax);
    if (min !== "" && max !== "" && max < min) return setError(tr("bdErrPrice"));
    const capacity = draft.capacity.trim() === "" ? "" : Number(draft.capacity);
    if (capacity !== "" && (!Number.isInteger(capacity) || capacity < 1 || capacity > 500)) return setError(tr("bdErrCapacity"));

    // Without a pin the server places it from the address (down to the town).
    const coords = pin ? { latitude: pin.latitude, longitude: pin.longitude } : {};
    let thumbnail = "";
    try {
      thumbnail = draft.photos[0] ? await makeThumbnail(draft.photos[0]) : "";
    } catch {
      /* the list falls back to the cover photo */
    }
    const payload: PlaceWritePayload = {
      name: draft.name.trim(),
      description: draft.description?.trim(),
      address: draft.address.trim(),
      phone: normalizePhone(draft.phone),
      whatsapp: normalizePhone(draft.sameWhatsapp ? draft.phone : draft.whatsapp ?? ""),
      email: draft.email?.trim(),
      species: draft.species,
      priceMin: min,
      priceMax: max,
      capacity,
      ownerName: draft.ownerName?.trim() ?? "",
      features: draft.features,
      vaccinesRequired: draft.vaccinesRequired,
      photos: draft.photos,
      thumbnail,
      clinicId: draft.clinicId || undefined,
      openingHours: draft.openingHours ?? null,
      ...coords,
    };
    setSaving(true);
    try {
      if (place) await updatePlace(place.id, payload);
      else await createPlace(payload);
      toast({ title: role === "vet" ? tr("bdSentForApproval") : place ? tr("bdListingUpdated") : tr("bdListingPublished"), variant: "success" });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("bdSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormShell admin={role === "admin"} open={open} onClose={() => onOpenChange(false)} title={place ? tr("bdEditListing") : tr("bdAddListing")} subtitle={role === "vet" ? tr("bdVetListingDesc") : tr("bdAdminListingDesc")} className="max-w-2xl">

        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-accent-faint" /></div>
        ) : (
          <div className="mt-5 space-y-6 max-lg:mt-0">
            {(role === "vet" ? clinics.length > 1 : clinics.length > 0) && (
              <div className="space-y-1.5">
                <Label htmlFor="pl-clinic">{role === "vet" ? tr("bdYourClinic") : tr("bdLinkClinic")}</Label>
                <SelectField
                  id="pl-clinic"
                  value={draft.clinicId ?? ""}
                  onValueChange={pickClinic}
                  options={[...(role === "admin" ? [{ value: "", label: tr("bdNotAClinic") }] : []), ...clinics.map((c) => ({ value: c.id, label: c.name, icon: Hospital }))]}
                />
                {role === "admin" && <FieldHint>{tr("bdLinkClinicHint")}</FieldHint>}
              </div>
            )}

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 text-sm font-semibold text-accent">{tr("bdBasics")}</legend>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pl-name">{tr("bdPlaceName")}</Label>
                <Input id="pl-name" value={draft.name} onChange={(e) => set("name", e.target.value)} maxLength={120} placeholder={tr("bdPlaceNamePh")} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pl-address">{tr("address")}</Label>
                <Input id="pl-address" value={draft.address} onChange={(e) => set("address", e.target.value)} maxLength={300} placeholder={tr("bdAddressPh")} />
                <FieldHint>{tr("bdAddressHint")}</FieldHint>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>{tr("bdMapLocation")}</Label>
                  <Button type="button" size="sm" variant="secondary" onClick={() => void findOnMap()} disabled={locating || draft.address.trim().length < 3}>
                    {locating ? <Loader2 className="animate-spin" /> : <MapPin />}{locating ? tr("bdFinding") : tr("bdFindOnMap")}
                  </Button>
                </div>
                <LocationPicker value={pin} onChange={placePin} focusZoom={pinZoom} height={240} />
                <p className={pinNote?.tone === "warn" ? "text-xs font-medium text-warning-fg" : "text-xs text-accent-subtle"}>
                  {pinNote?.text ?? (pin ? tr("bdPinHint") : tr("bdPinMissing"))}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-phone">{tr("phone")}</Label>
                <PhoneField id="pl-phone" value={draft.phone} onChange={(v) => set("phone", v)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-email">{tr("email")} <span className="font-normal text-accent-faint">({tr("bdOptional")})</span></Label>
                <Input id="pl-email" type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-accent">
                  <input type="checkbox" checked={draft.sameWhatsapp} onChange={(e) => set("sameWhatsapp", e.target.checked)} className="h-4 w-4 accent-[rgb(var(--color-primary))]" />
                  {tr("bdWhatsappSame")}
                </label>
                {!draft.sameWhatsapp && <PhoneField aria-label="WhatsApp" value={draft.whatsapp ?? ""} onChange={(v) => set("whatsapp", v)} />}
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="mb-3 text-sm font-semibold text-accent">{tr("bdStayDetails")}</legend>
              <div className="space-y-2">
                <Label>{tr("bdTakes")}</Label>
                <div className="flex gap-2">
                  <ChoicePill selected={draft.species.includes("dog")} onClick={() => set("species", toggle(draft.species, "dog"))}><Dog className="h-4 w-4" />{tr("bdDogs")}</ChoicePill>
                  <ChoicePill selected={draft.species.includes("cat")} onClick={() => set("species", toggle(draft.species, "cat"))}><Cat className="h-4 w-4" />{tr("bdCats")}</ChoicePill>
                </div>
              </div>
              <div className="grid grid-cols-2 items-end gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pl-min">{tr("bdPriceFrom")}</Label>
                  <Input id="pl-min" type="number" min={0} step={100} inputMode="numeric" value={draft.priceMin} onChange={(e) => set("priceMin", e.target.value)} placeholder="2500" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pl-max">{tr("bdPriceTo")}</Label>
                  <Input id="pl-max" type="number" min={0} step={100} inputMode="numeric" value={draft.priceMax} onChange={(e) => set("priceMax", e.target.value)} placeholder="4000" />
                </div>
              </div>
              <FieldHint>{tr("bdPriceHint")}</FieldHint>
              <div className="grid grid-cols-2 items-end gap-3 max-lg:grid-cols-1">
                <div className="space-y-1.5">
                  <Label htmlFor="pl-cap">{tr("bdCapacity")} ({tr("bdOptional")})</Label>
                  <Input id="pl-cap" type="number" min={1} max={500} step={1} inputMode="numeric" value={draft.capacity} onChange={(e) => set("capacity", e.target.value)} placeholder="10" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pl-owner">{tr("bdOwnerName")} ({tr("bdOptional")})</Label>
                  <Input id="pl-owner" maxLength={80} onInput={nameCaseOnInput} value={draft.ownerName ?? ""} onChange={(e) => set("ownerName", e.target.value)} placeholder="Mrs. Perera" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{tr("bdFeatures")}</Label>
                <div className="flex flex-wrap gap-2">
                  {BOARDING_FEATURES.map((f: BoardingFeature) => {
                    const Icon = FEATURE_ICONS[f];
                    return <ChoicePill key={f} selected={draft.features.includes(f)} onClick={() => set("features", toggle(draft.features, f))}><Icon className="h-4 w-4" />{tr(`bf_${f}`)}</ChoicePill>;
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <Label>{tr("bdVaccinesRequired")}</Label>
                <div className="flex flex-wrap gap-2">
                  {BOARDING_VACCINES.map((v: BoardingVaccine) => (
                    <ChoicePill key={v} selected={draft.vaccinesRequired.includes(v)} onClick={() => set("vaccinesRequired", toggle(draft.vaccinesRequired, v))}>{tr(`bv_${v}`)}</ChoicePill>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pl-desc">{tr("bdDescription")}</Label>
                <textarea id="pl-desc" rows={4} maxLength={1500} value={draft.description} onChange={(e) => set("description", e.target.value)} placeholder={tr("bdDescriptionPh")} className={textareaClass} />
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold text-accent">{tr("dropOffHours")}</legend>
              <OpeningHoursEditor value={draft.openingHours} onChange={(openingHours) => set("openingHours", openingHours)} hint={tr("boardingHoursHint")} />
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold text-accent">{tr("bdPhotos")}</legend>
              <PhotoListInput value={draft.photos} onChange={(photos) => set("photos", photos)} max={6} cover />
            </fieldset>

            <FieldError>{error}</FieldError>
            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-end">
              {role === "vet" && <p className="mr-auto text-xs text-accent-subtle">{tr("bdVetReviewNote")}</p>}
              <Button variant="secondary" onClick={() => onOpenChange(false)}>{tr("cancel")}</Button>
              <Button onClick={() => void save()} disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                {role === "vet" ? tr("bdSendForApproval") : place ? tr("bdSaveChanges") : tr("bdPublish")}
              </Button>
            </div>
          </div>
        )}
    </FormShell>
  );
}
