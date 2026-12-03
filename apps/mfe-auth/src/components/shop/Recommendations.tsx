import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Loader2, Plus, Search, ShoppingCart, Stethoscope, Trash2, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { useCart } from "../../lib/cart";
import {
  deleteRecommendation, formatLKR, listProducts, listRecommendations, productName, recommendProduct,
  type ShopProduct, type ShopRecommendation,
} from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { Skeleton } from "../ui/page";
import { textareaClass } from "../boarding/StayDialogs";
import { listAllPets } from "../../lib/pet-api";
import { confirmAction, fill } from "../ConfirmHost";
import { ProductImage, useShopTr } from "./ShopUI";

/**
 * Shop items a vet recommends for one pet. The vet adds them from the patient
 * record; the owner sees them on the pet's profile (and in the shop) and can
 * add them to the cart in one tap. This — a person's recommendation — is the
 * only link between health care and the shop; the AI result never leads here.
 */

const vetLabel = (name: string | undefined, language: string) =>
  !name ? "" : language === "en" && !/^dr\.?\s/i.test(name) ? `Dr. ${name}` : name;

/** In the vet's patient record. */
export function VetRecommendations({ petId, petName, species }: { petId: string; petName: string; species?: string }) {
  const { tr, language } = useShopTr();
  const [recs, setRecs] = useState<ShopRecommendation[] | null>(null);
  const [picking, setPicking] = useState(false);
  const load = useCallback(() => { listRecommendations(petId).then(setRecs).catch(() => setRecs([])); }, [petId]);
  useEffect(() => { load(); }, [load]);

  async function withdraw(r: ShopRecommendation) {
    const ok = await confirmAction({ tone: "danger", title: fill(tr("cfWithdrawRecTitle"), { name: productName(r.product, language) }), description: fill(tr("cfWithdrawRecDesc"), { pet: petName }), confirmLabel: tr("shWithdrawRec") });
    if (!ok) return;
    try { await deleteRecommendation(r.id); load(); } catch { toast({ title: tr("actionFailed"), variant: "error" }); }
  }

  return (
    <section className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-semibold text-accent">{tr("shRecsVetTitle")}</h4>
          <p className="text-xs text-accent-subtle">{fill(tr("shRecsVetDesc"), { pet: petName })}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setPicking(true)}><Plus />{tr("shRecommendItem")}</Button>
      </div>
      {recs === null ? (
        <Skeleton className="mt-3 h-14 w-full rounded-xl" />
      ) : recs.length === 0 ? (
        <p className="mt-3 rounded-lg bg-surface-secondary px-3 py-2.5 text-sm text-accent-subtle">{tr("shRecsNone")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {recs.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-xl bg-surface-secondary/60 p-2.5">
              <span className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface"><ProductImage src={r.product.thumbnail} category={r.product.category} alt="" className="h-full w-full" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-accent">{productName(r.product, language)}</p>
                <p className="truncate text-xs text-accent-subtle">{r.note ? `“${r.note}”` : formatLKR(r.product.price, language)}{!r.byMe && r.vetName ? ` · ${vetLabel(r.vetName, language)}` : ""}</p>
              </div>
              {r.byMe && <Button size="sm" variant="dangerGhost" aria-label={tr("shWithdrawRec")} onClick={() => void withdraw(r)}><Trash2 /></Button>}
            </li>
          ))}
        </ul>
      )}
      <ProductPicker
        open={picking}
        petName={petName}
        species={species}
        exclude={(recs ?? []).filter((r) => r.byMe).map((r) => r.productId)}
        onClose={() => setPicking(false)}
        onPick={async (productId, note) => {
          await recommendProduct(petId, productId, note);
          toast({ title: tr("shRecSaved"), description: fill(tr("shRecSavedDesc"), { pet: petName }), variant: "success" });
          setPicking(false);
          load();
        }}
      />
    </section>
  );
}

function ProductPicker({ open, petName, species, exclude, onClose, onPick }: {
  open: boolean; petName: string; species?: string; exclude: string[]; onClose: () => void; onPick: (productId: string, note: string) => Promise<void>;
}) {
  const { tr, language } = useShopTr();
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setChosen(null); setNote(""); setQuery("");
    listProducts().then(setProducts).catch(() => setProducts([]));
  }, [open]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Only items that suit this pet: its species, or for both dogs and cats.
    const kind = (species ?? "").toLowerCase();
    const fits = (p: ShopProduct) => p.species === "all" || !(kind === "dog" || kind === "cat") || p.species === kind;
    return (products ?? []).filter((p) => fits(p) && !exclude.includes(p.id) && (!q || `${p.name} ${p.nameSi ?? ""} ${p.nameTa ?? ""}`.toLowerCase().includes(q)));
  }, [products, query, exclude, species]);
  const kindLabel = (species ?? "").toLowerCase() === "cat" ? tr("shCats") : (species ?? "").toLowerCase() === "dog" ? tr("shDogs") : null;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("shRecommendItem")}</DialogTitle>
          <DialogDescription>{fill(tr("shPickerDesc"), { pet: petName })}{kindLabel ? ` ${fill(tr("shPickerSpecies"), { kind: kindLabel })}` : ""}</DialogDescription>
        </DialogHeader>
        <div className="relative mt-3">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("shSearchPh")} aria-label={tr("shSearchPh")}
            className="h-10 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-[13px] text-accent placeholder:text-accent-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
        </div>
        <ul role="radiogroup" aria-label={tr("shRecommendItem")} className="mt-3 max-h-[38vh] space-y-1.5 overflow-y-auto pr-1">
          {products === null ? <Skeleton className="h-16 w-full rounded-xl" /> : shown.length === 0 ? (
            <li className="rounded-lg bg-surface-secondary px-3 py-2.5 text-sm text-accent-subtle">{tr("noMatches")}</li>
          ) : shown.map((p) => {
            const on = chosen === p.id;
            return (
              <li key={p.id}>
                <button type="button" role="radio" aria-checked={on} onClick={() => setChosen(p.id)}
                  className={cn("flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors", on ? "border-primary bg-primary/[0.06]" : "border-border hover:border-primary/40")}>
                  <span className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-secondary"><ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-accent">{productName(p, language)}</span>
                    <span className="block text-xs text-accent-subtle">{tr(`shCat_${p.category}`)} · {formatLKR(p.price, language)}{p.stock < 1 ? ` · ${tr("shOutOfStock")}` : ""}</span>
                  </span>
                  {on && <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg"><Check className="h-3 w-3" /></span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="rec-note">{tr("shRecNote")} <span className="font-normal text-accent-faint">({tr("bdOptional")})</span></Label>
          <textarea id="rec-note" rows={2} maxLength={300} className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("shRecNotePh")} />
        </div>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={busy} onClick={onClose}>{tr("cancel")}</Button>
          <Button disabled={!chosen || busy} onClick={async () => {
            if (!chosen) return;
            setBusy(true);
            try { await onPick(chosen, note.trim()); } catch { toast({ title: tr("actionFailed"), variant: "error" }); } finally { setBusy(false); }
          }}>{busy ? <Loader2 className="animate-spin" /> : <Stethoscope />}{tr("shRecommend")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** One recommended item for the owner: tap for the product page, or add straight to the cart. */
function OwnerRecRow({ rec, onRemove, showPet }: { rec: ShopRecommendation; onRemove: () => void; showPet?: string }) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const { lines, add } = useCart();
  const p = rec.product;
  const inCart = lines.find((l) => l.productId === p.id)?.qty ?? 0;
  const out = p.stock < 1 || !p.active;
  return (
    <li className="flex items-start gap-3 rounded-xl border border-border p-3">
      <button type="button" onClick={() => navigate(`/pets/shop/product/${p.id}`)} className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-secondary" aria-label={productName(p, language)}>
        <ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full" />
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => navigate(`/pets/shop/product/${p.id}`)} className="line-clamp-2 text-left text-sm font-semibold text-accent hover:text-primary">{productName(p, language)}</button>
        <p className="text-xs font-medium text-primary">{formatLKR(p.price, language)}</p>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-accent-subtle">
          <Stethoscope className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{fill(tr("shRecBy"), { vet: vetLabel(rec.vetName, language) || tr("shYourVet") })}{showPet ? ` · ${showPet}` : ""}{rec.note ? ` · “${rec.note}”` : ""}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={inCart ? "secondary" : "default"}
            disabled={out}
            onClick={() => {
              if (inCart) { navigate("/pets/shop/checkout"); return; }
              add(p.id, 1, p.stock);
              toast({ title: tr("shAdded").replace("{name}", productName(p, language)), variant: "success", action: { label: tr("shViewCart"), onClick: () => navigate("/pets/shop/checkout") } });
            }}
          >
            <ShoppingCart />{out ? tr("shOutOfStock") : inCart ? `${tr("shInCart")} · ${inCart}` : tr("shAddToCart")}
          </Button>
          <Button size="sm" variant="ghost" aria-label={tr("shDismissRec")} onClick={onRemove}><X /></Button>
        </div>
      </div>
    </li>
  );
}

async function ownerRemove(rec: ShopRecommendation, tr: (k: string) => string, language: string, reload: () => void) {
  const ok = await confirmAction({ tone: "danger", title: fill(tr("cfDismissRecTitle"), { name: productName(rec.product, language) }), description: tr("cfDismissRecDesc"), confirmLabel: tr("shDismissRec") });
  if (!ok) return;
  try { await deleteRecommendation(rec.id); reload(); } catch { toast({ title: tr("actionFailed"), variant: "error" }); }
}

/** On the owner's pet profile. Hidden when the vet hasn't recommended anything. */
export function PetRecommendations({ petId, petName, className }: { petId: string; petName: string; className?: string }) {
  const { tr, language } = useShopTr();
  const [recs, setRecs] = useState<ShopRecommendation[] | null>(null);
  const load = useCallback(() => { listRecommendations(petId).then(setRecs).catch(() => setRecs([])); }, [petId]);
  useEffect(() => { load(); }, [load]);
  if (!recs?.length) return null;
  return (
    <section className={className}>
      <h3 className="flex items-center gap-2.5 text-[16px] font-bold text-[#13304a] dark:text-accent"><Stethoscope className="h-5 w-5 text-primary" />{tr("shRecsOwnerTitle")}</h3>
      <p className="mt-0.5 text-xs text-accent-subtle">{fill(tr("shRecsOwnerDesc"), { pet: petName })}</p>
      <ul className="mt-3 space-y-2.5">
        {recs.map((r) => <OwnerRecRow key={r.id} rec={r} onRemove={() => void ownerRemove(r, tr, language, load)} />)}
      </ul>
    </section>
  );
}

/** At the top of the shop: everything vets recommended for any of the owner's pets. */
export function ShopRecommendedStrip() {
  const { tr, language } = useShopTr();
  const [recs, setRecs] = useState<ShopRecommendation[] | null>(null);
  const [petNames, setPetNames] = useState<Map<string, string>>(new Map());
  const load = useCallback(() => { listRecommendations().then(setRecs).catch(() => setRecs([])); }, []);
  useEffect(() => {
    load();
    listAllPets().then((pets) => setPetNames(new Map(pets.map((p) => [p.id, p.name])))).catch(() => undefined);
  }, [load]);
  if (!recs?.length) return null;
  return (
    <section className="rounded-2xl border border-primary/25 bg-primary/[0.04] p-4 shadow-xs sm:p-5">
      <h2 className="flex items-center gap-2 text-base font-bold text-[#13304a] dark:text-accent"><Stethoscope className="h-5 w-5 text-primary" />{tr("shRecsShopTitle")}</h2>
      <p className="mt-0.5 text-xs text-accent-subtle">{tr("shRecsShopDesc")}</p>
      <ul className="mt-3 grid gap-2.5 md:grid-cols-2">
        {recs.map((r) => <OwnerRecRow key={r.id} rec={r} showPet={petNames.get(r.petId)} onRemove={() => void ownerRemove(r, tr, language, load)} />)}
      </ul>
    </section>
  );
}
