import { useCallback, useEffect, useState } from "react";
import { Check, Eye, ImagePlus, Loader2, MapPin, Package, Pencil, Phone, Plus, Save, ShoppingBag, Trash2, Truck, Wallet, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { makeThumbnail, resizeImageFile } from "../../lib/image";
import {
  SHOP_CATEGORIES, cancelOrder, createProduct, deleteProduct, formatLKR, getOrderSlip, getProduct, getShopSettings, listOrders, listProducts,
  saveShopSettings, setOrderStatus, updateProduct,
  type OrderStatus, type ProductInput, type ShopOrder, type ShopProduct, type ShopSettings,
} from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, FilterChips, SectionHeader, SegmentedTabs, Skeleton } from "../ui/page";
import { SelectField } from "../ui/select-field";
import { textareaClass } from "../boarding/StayDialogs";
import { confirmAction, fill } from "../ConfirmHost";
import { ProductImage, StatusPill, useShopTr } from "./ShopUI";
import { CardBrandLogo } from "./CardBrandLogo";

type View = "orders" | "products" | "settings";
type OrderFilter = "attention" | OrderStatus | "all";

/** Badge count for the admin nav: deposit slips waiting to be checked. */
export async function shopAttentionCount(): Promise<number> {
  return listOrders("payment_submitted").then((o) => o.length).catch(() => 0);
}

export function AdminShopSection({ onAttentionChange }: { onAttentionChange?: (n: number) => void }) {
  const { tr } = useShopTr();
  const [view, setView] = useState<View>("orders");
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [settings, setSettings] = useState<ShopSettings | null>(null);

  const loadOrders = useCallback(() => { listOrders().then(setOrders).catch(() => setOrders([])); }, []);
  const loadProducts = useCallback(() => { listProducts({ all: true }).then(setProducts).catch(() => setProducts([])); }, []);
  useEffect(() => {
    loadOrders(); loadProducts();
    getShopSettings().then(setSettings).catch(() => setSettings(null));
  }, [loadOrders, loadProducts]);

  const toCheck = (orders ?? []).filter((o) => o.status === "payment_submitted").length;
  useEffect(() => { if (orders) onAttentionChange?.(toCheck); }, [orders, toCheck, onAttentionChange]);

  return (
    <div className="animate-in">
      <SectionHeader icon={ShoppingBag} title={tr("shTitle")} subtitle={tr("shAdminSubtitle")} />
      {settings && !settings.bankReady && (
        <p className="mb-4 rounded-xl bg-warning-light px-4 py-3 text-sm text-warning-fg">{tr("shSetupFirst")}</p>
      )}
      <SegmentedTabs<View>
        className="mb-5"
        value={view}
        onChange={setView}
        options={[
          { value: "orders", label: tr("shTabOrdersAdmin"), count: toCheck || undefined },
          { value: "products", label: tr("shTabProducts") },
          { value: "settings", label: tr("shTabSettings") },
        ]}
      />
      {view === "orders" && <AdminOrders orders={orders} onChanged={() => { loadOrders(); loadProducts(); }} />}
      {view === "products" && <AdminProducts products={products} onChanged={loadProducts} />}
      {view === "settings" && <AdminSettings settings={settings} onSaved={setSettings} />}
    </div>
  );
}

// ── Orders ────────────────────────────────────────────────────────────────
function AdminOrders({ orders, onChanged }: { orders: ShopOrder[] | null; onChanged: () => void }) {
  const { tr, language, locale } = useShopTr();
  const [filter, setFilter] = useState<OrderFilter>("attention");
  const [checking, setChecking] = useState<ShopOrder | null>(null);
  const [noteFor, setNoteFor] = useState<{ order: ShopOrder; kind: "reject" | "cancel" } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const count = (f: OrderFilter) => (orders ?? []).filter((o) => match(o, f)).length;
  const shown = (orders ?? []).filter((o) => match(o, filter));

  async function advance(o: ShopOrder, to: OrderStatus) {
    const confirmPay = to === "paid";
    const ok = await confirmAction(confirmPay
      ? { tone: "success", title: fill(tr("cfConfirmPaymentTitle"), { order: o.orderNumber }), description: fill(tr("cfConfirmPaymentDesc"), { amount: formatLKR(o.total, language) }), confirmLabel: tr("shConfirmPayment") }
      : { tone: "primary", title: fill(tr("cfAdvanceTitle"), { order: o.orderNumber, status: tr(`shSt_${to}`) }), description: tr("cfAdvanceDesc"), confirmLabel: tr(to === "packed" ? "shMarkPacked" : to === "shipped" ? "shMarkShipped" : "shMarkDelivered") });
    if (!ok) return false;
    setBusy(o.id);
    try {
      await setOrderStatus(o.id, to);
      toast({ title: tr(`shSt_${to}`), description: o.orderNumber, variant: "success" });
      onChanged();
      return true;
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
      return false;
    } finally { setBusy(null); }
  }

  if (orders === null) return <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>;

  return (
    <>
      <div className="mb-4">
        <FilterChips<OrderFilter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "attention", label: tr("shNeedsAction"), count: count("attention") },
            { value: "payment_submitted", label: tr("shSt_payment_submitted"), count: count("payment_submitted") },
            { value: "awaiting_payment", label: tr("shSt_awaiting_payment"), count: count("awaiting_payment") },
            { value: "paid", label: tr("shToPack"), count: count("paid") },
            { value: "packed", label: tr("shToShip"), count: count("packed") },
            { value: "shipped", label: tr("shSt_shipped"), count: count("shipped") },
            { value: "delivered", label: tr("shSt_delivered"), count: count("delivered") },
            { value: "cancelled", label: tr("shSt_cancelled"), count: count("cancelled") },
            { value: "all", label: tr("filterAll"), count: count("all") },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface shadow-xs">
          <EmptyState icon={Package} title={orders.length ? tr("shNothingToDo") : tr("shNoOrdersAdmin")} description={orders.length ? tr("shNothingToDoDesc") : tr("shNoOrdersAdminDesc")} />
        </section>
      ) : (
        <ul className="space-y-3">
          {shown.map((o) => (
            <li key={o.id} className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-accent">{o.orderNumber} <span className="font-normal text-accent-subtle">· {o.ownerName || o.delivery.name}</span></p>
                  <p className="text-xs text-accent-subtle">{new Date(o.createdAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tabular-nums text-accent">{formatLKR(o.total, language)}</span>
                  <StatusPill status={o.status} />
                </div>
              </div>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-accent-muted">
                <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{o.delivery.address}, {o.delivery.city}</span>
                <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{o.delivery.phone}</span>
                {o.delivery.notes ? <span className="italic">“{o.delivery.notes}”</span> : null}
                <span className="flex items-center gap-1.5 font-medium text-accent">
                  {o.paymentMethod === "card" ? <><CardBrandLogo brand={o.cardBrand} className="h-4 w-7" /> •••• {o.cardLast4} ({tr("shTestModeShort")})</> : tr("shBankTransfer")}
                </span>
              </p>
              <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                {["awaiting_payment", "payment_submitted", "paid", "packed"].includes(o.status) && (
                  <Button size="sm" variant="dangerOutline" disabled={busy === o.id} onClick={() => setNoteFor({ order: o, kind: "cancel" })}><X />{tr("shCancelOrder")}</Button>
                )}
                {o.status === "payment_submitted" && <Button size="sm" variant="success" disabled={busy === o.id} onClick={() => setChecking(o)}><Eye />{tr("shCheckPayment")}</Button>}
                {o.status === "awaiting_payment" && <Button size="sm" variant="secondary" disabled={busy === o.id} onClick={() => void advance(o, "paid")}><Wallet />{tr("shMarkPaid")}</Button>}
                {o.status === "paid" && <Button size="sm" disabled={busy === o.id} onClick={() => void advance(o, "packed")}><Package />{tr("shMarkPacked")}</Button>}
                {o.status === "packed" && <Button size="sm" disabled={busy === o.id} onClick={() => void advance(o, "shipped")}><Truck />{tr("shMarkShipped")}</Button>}
                {o.status === "shipped" && <Button size="sm" variant="success" disabled={busy === o.id} onClick={() => void advance(o, "delivered")}><Check />{tr("shMarkDelivered")}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}

      <CheckPaymentDialog
        order={checking}
        onClose={() => setChecking(null)}
        onConfirm={async () => { if (checking && await advance(checking, "paid")) setChecking(null); }}
        onReject={() => { if (checking) { setNoteFor({ order: checking, kind: "reject" }); setChecking(null); } }}
      />
      <NoteDialog
        target={noteFor}
        onClose={() => setNoteFor(null)}
        onSubmit={async (note) => {
          if (!noteFor) return;
          if (noteFor.kind === "reject") await setOrderStatus(noteFor.order.id, "awaiting_payment", note);
          else await cancelOrder(noteFor.order.id, note);
          toast({ title: tr(noteFor.kind === "reject" ? "shSlipReturned" : "shOrderCancelled"), description: noteFor.order.orderNumber, variant: "success" });
          setNoteFor(null);
          onChanged();
        }}
      />
    </>
  );
}

function match(o: ShopOrder, f: OrderFilter) {
  if (f === "all") return true;
  if (f === "attention") return ["payment_submitted", "paid", "packed"].includes(o.status);
  return o.status === f;
}

function CheckPaymentDialog({ order, onClose, onConfirm, onReject }: { order: ShopOrder | null; onClose: () => void; onConfirm: () => void; onReject: () => void }) {
  const { tr, language, locale } = useShopTr();
  const [slip, setSlip] = useState<string | null>(null);
  useEffect(() => {
    setSlip(null);
    if (order?.hasPaymentSlip) getOrderSlip(order.id).then(setSlip).catch(() => setSlip(""));
  }, [order]);
  return (
    <Dialog open={Boolean(order)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl">
        {order && (
          <>
            <DialogHeader>
              <DialogTitle>{tr("shCheckPayment")} · {order.orderNumber}</DialogTitle>
              <DialogDescription>{tr("shCheckPaymentDesc")}</DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="min-h-48 overflow-hidden rounded-xl border border-border bg-surface-secondary">
                {slip === null ? <Skeleton className="h-64 w-full" /> : slip ? <img src={slip} alt={tr("shSlipPhoto")} className="max-h-[60vh] w-full object-contain" /> : <p className="p-4 text-sm text-accent-subtle">{tr("vcslCertLoadFailed")}</p>}
              </div>
              <dl className="space-y-3 text-sm">
                <div><dt className="text-xs text-accent-subtle">{tr("shAmountDue")}</dt><dd className="text-xl font-bold text-accent">{formatLKR(order.total, language)}</dd></div>
                <div><dt className="text-xs text-accent-subtle">{tr("shPaymentRef")}</dt><dd className="font-medium text-accent">{order.paymentReference || "—"}</dd></div>
                <div><dt className="text-xs text-accent-subtle">{tr("shSlipSentOn")}</dt><dd className="text-accent">{order.paymentSubmittedAt ? new Date(order.paymentSubmittedAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"}</dd></div>
                <div><dt className="text-xs text-accent-subtle">{tr("owner")}</dt><dd className="text-accent">{order.ownerName || order.delivery.name}</dd></div>
                <p className="rounded-lg bg-primary/[0.07] px-3 py-2 text-xs text-[#0e4c5f] dark:text-accent">{tr("shCheckBankFirst")}</p>
              </dl>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="dangerOutline" className="h-11 flex-1 rounded-full" onClick={onReject}><X />{tr("shRejectSlip")}</Button>
              <Button variant="success" className="h-11 flex-1 rounded-full" onClick={onConfirm}><Check />{tr("shConfirmPayment")}</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Reason to the owner: required when a slip is not accepted, optional on cancel. */
function NoteDialog({ target, onClose, onSubmit }: { target: { order: ShopOrder; kind: "reject" | "cancel" } | null; onClose: () => void; onSubmit: (note: string) => Promise<void> }) {
  const { tr } = useShopTr();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setNote(""); }, [target]);
  const reject = target?.kind === "reject";
  const paid = target && ["paid", "packed"].includes(target.order.status);
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md">
        {target && (
          <>
            <DialogHeader>
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-danger-light text-danger-fg"><X className="h-6 w-6" /></div>
              <DialogTitle>{reject ? tr("shRejectTitle") : fill(tr("cfCancelOrderTitle"), { order: target.order.orderNumber })}</DialogTitle>
              <DialogDescription>{reject ? tr("shRejectDesc") : paid ? tr("shAdminCancelPaidDesc") : tr("shAdminCancelDesc")}</DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="shop-note">{tr("messageToOwner")}{reject ? "" : ` (${tr("bdOptional")})`}</Label>
              <textarea id="shop-note" rows={3} maxLength={300} className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reject ? tr("shRejectNotePh") : undefined} />
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="secondary" className="h-11 flex-1 rounded-full" disabled={busy} onClick={onClose}>{tr("goBack")}</Button>
              <Button
                variant="danger"
                className="h-11 flex-1 rounded-full"
                disabled={busy || (reject && note.trim().length < 5)}
                onClick={async () => {
                  setBusy(true);
                  try { await onSubmit(note.trim()); } catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); } finally { setBusy(false); }
                }}
              >
                {busy && <Loader2 className="animate-spin" />}{reject ? tr("shRejectSlip") : tr("shCancelOrder")}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Products ──────────────────────────────────────────────────────────────
function AdminProducts({ products, onChanged }: { products: ShopProduct[] | null; onChanged: () => void }) {
  const { tr, language } = useShopTr();
  const [editing, setEditing] = useState<ShopProduct | "new" | null>(null);

  async function remove(p: ShopProduct) {
    const ok = await confirmAction({ tone: "danger", title: fill(tr("cfDeleteProductTitle"), { name: p.name }), description: tr("cfDeleteProductDesc"), confirmLabel: tr("delete") });
    if (!ok) return;
    try { await deleteProduct(p.id); toast({ title: tr("shProductDeleted"), variant: "success" }); onChanged(); } catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
  }

  return (
    <>
      <div className="mb-4 flex justify-end"><Button onClick={() => setEditing("new")}><Plus />{tr("shAddProduct")}</Button></div>
      {products === null ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
      ) : products.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface shadow-xs">
          <EmptyState icon={ShoppingBag} title={tr("shNoProductsAdmin")} description={tr("shNoProductsAdminDesc")} action={<Button onClick={() => setEditing("new")}><Plus />{tr("shAddProduct")}</Button>} />
        </section>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {products.map((p) => (
            <li key={p.id} className={cn("flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-xs", !p.active && "opacity-70")}>
              <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-secondary"><ProductImage src={p.thumbnail} category={p.category} alt="" className="h-full w-full" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-accent">{p.name}</p>
                <p className="text-xs text-accent-subtle">{tr(`shCat_${p.category}`)} · {tr(p.species === "dog" ? "shDogs" : p.species === "cat" ? "shCats" : "shAllPets")}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-primary">{formatLKR(p.price, language)}</span>
                  <span className={cn("rounded-full px-2 py-0.5 font-semibold", p.stock < 1 ? "bg-danger-light text-danger-fg" : p.stock <= 5 ? "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" : "bg-surface-secondary text-accent-muted")}>{tr("shStockN").replace("{n}", String(p.stock))}</span>
                  {!p.active && <span className="rounded-full bg-surface-secondary px-2 py-0.5 font-semibold text-accent-subtle">{tr("shHidden")}</span>}
                </p>
              </div>
              <Button size="sm" variant="ghost" aria-label={tr("edit")} onClick={() => setEditing(p)}><Pencil /></Button>
              <Button size="sm" variant="dangerGhost" aria-label={tr("delete")} onClick={() => void remove(p)}><Trash2 /></Button>
            </li>
          ))}
        </ul>
      )}
      <ProductForm target={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }} />
    </>
  );
}

const EMPTY: ProductInput = { name: "", nameSi: "", nameTa: "", description: "", category: "food", species: "all", price: 0, stock: 0, active: true, photos: [] };

function ProductForm({ target, onClose, onSaved }: { target: ShopProduct | "new" | null; onClose: () => void; onSaved: () => void }) {
  const { tr } = useShopTr();
  const [form, setForm] = useState<ProductInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setError(null);
    if (target === "new") setForm(EMPTY);
    else if (target) {
      setForm({ ...EMPTY, ...target, photos: [] });
      getProduct(target.id).then((p) => setForm((f) => ({ ...f, photos: p.photos ?? [] }))).catch(() => undefined);
    }
  }, [target]);
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const photos = form.photos ?? [];
  const valid = form.name.trim().length >= 2 && form.price >= 1 && form.stock >= 0;

  async function save() {
    setBusy(true); setError(null);
    try {
      const thumbnail = photos[0] ? await makeThumbnail(photos[0]) : undefined;
      const body: ProductInput = { ...form, name: form.name.trim(), thumbnail };
      if (target === "new") await createProduct(body); else if (target) await updateProduct(target.id, body);
      toast({ title: tr("shProductSaved"), variant: "success" });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("actionFailed"));
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{target === "new" ? tr("shAddProduct") : tr("shEditProduct")}</DialogTitle>
          <DialogDescription>{tr("shProductFormDesc")}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          <div className="space-y-1.5"><Label htmlFor="pf-name">{tr("shProductName")} *</Label><Input id="pf-name" value={form.name} maxLength={120} onChange={(e) => set("name", e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="pf-si">{tr("shNameSi")}</Label><Input id="pf-si" value={form.nameSi ?? ""} maxLength={120} onChange={(e) => set("nameSi", e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="pf-ta">{tr("shNameTa")}</Label><Input id="pf-ta" value={form.nameTa ?? ""} maxLength={120} onChange={(e) => set("nameTa", e.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="pf-desc">{tr("shDescription")}</Label><textarea id="pf-desc" rows={3} maxLength={1500} className={textareaClass} value={form.description} onChange={(e) => set("description", e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pf-cat">{tr("shCategory")}</Label>
              <SelectField id="pf-cat" value={form.category} onValueChange={(v) => set("category", v as ProductInput["category"])} options={SHOP_CATEGORIES.map((c) => ({ value: c, label: tr(`shCat_${c}`) }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-species">{tr("shFor")}</Label>
              <SelectField id="pf-species" value={form.species} onValueChange={(v) => set("species", v as ProductInput["species"])} options={[{ value: "all", label: tr("shAllPets") }, { value: "dog", label: tr("shDogs") }, { value: "cat", label: tr("shCats") }]} />
            </div>
            <div className="space-y-1.5"><Label htmlFor="pf-price">{tr("shPrice")} *</Label><Input id="pf-price" type="number" min={1} inputMode="numeric" value={form.price || ""} onChange={(e) => set("price", Math.max(0, Math.round(Number(e.target.value) || 0)))} /></div>
            <div className="space-y-1.5"><Label htmlFor="pf-stock">{tr("shStock")} *</Label><Input id="pf-stock" type="number" min={0} inputMode="numeric" value={Number.isFinite(form.stock) ? form.stock : ""} onChange={(e) => set("stock", Math.max(0, Math.round(Number(e.target.value) || 0)))} /></div>
          </div>
          <div className="space-y-1.5">
            <Label>{tr("shPhotos")}</Label>
            <div className="flex flex-wrap gap-2">
              {photos.map((src, i) => (
                <span key={i} className="relative h-20 w-20 overflow-hidden rounded-xl border border-border">
                  <img src={src} alt="" className="h-full w-full object-cover" />
                  {i === 0 && <span className="absolute bottom-0 inset-x-0 bg-black/50 text-center text-[10px] font-semibold text-white">{tr("shCover")}</span>}
                  <button type="button" aria-label={tr("removeImage")} onClick={() => set("photos", photos.filter((_, j) => j !== i))} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-danger-fg shadow"><X className="h-3.5 w-3.5" /></button>
                </span>
              ))}
              {photos.length < 4 && (
                <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border-strong text-[11px] text-accent-subtle hover:border-primary hover:text-primary">
                  <ImagePlus className="h-5 w-5" />{tr("addPhoto")}
                  <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                    const file = e.target.files?.[0]; e.target.value = "";
                    if (!file) return;
                    try { const img = await resizeImageFile(file, 1200, 0.82); set("photos", [...photos, img].slice(0, 4)); } catch { setError(tr("vcslCertUnreadable")); }
                  }} />
                </label>
              )}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-accent">
            <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4 accent-[rgb(var(--color-primary))]" />
            {tr("shOnSale")}
          </label>
          {error ? <p role="alert" className="rounded-lg bg-danger-light px-3 py-2 text-sm text-danger-fg">{error}</p> : null}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={busy} onClick={onClose}>{tr("cancel")}</Button>
          <Button disabled={!valid || busy} onClick={() => void save()}>{busy ? <Loader2 className="animate-spin" /> : <Save />}{tr("save")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Settings ──────────────────────────────────────────────────────────────
function AdminSettings({ settings, onSaved }: { settings: ShopSettings | null; onSaved: (s: ShopSettings) => void }) {
  const { tr } = useShopTr();
  const [form, setForm] = useState<Omit<ShopSettings, "bankReady">>({ bankName: "", accountName: "", accountNumber: "", branch: "", deliveryFee: 350, freeDeliveryOver: 0, paymentDays: 3 });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (settings) { const { bankReady: _ignored, ...rest } = settings; setForm(rest); } }, [settings]);
  if (!settings) return <Skeleton className="h-72 rounded-2xl" />;
  const num = (k: "deliveryFee" | "freeDeliveryOver" | "paymentDays") => ({
    type: "number" as const, min: 0, inputMode: "numeric" as const, value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: Math.max(0, Math.round(Number(e.target.value) || 0)) }),
  });
  return (
    <section className="max-w-2xl space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-xs">
      <div>
        <h3 className="font-semibold text-accent">{tr("shBankDetails")}</h3>
        <p className="text-xs text-accent-subtle">{tr("shBankDetailsDesc")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="ss-bank">{tr("shBank")}</Label><Input id="ss-bank" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="ss-branch">{tr("shBranch")}</Label><Input id="ss-branch" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="ss-name">{tr("shAccountName")}</Label><Input id="ss-name" value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="ss-number">{tr("shAccountNumber")}</Label><Input id="ss-number" inputMode="numeric" value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5"><Label htmlFor="ss-fee">{tr("shDeliveryFee")}</Label><Input id="ss-fee" {...num("deliveryFee")} /></div>
        <div className="space-y-1.5"><Label htmlFor="ss-free">{tr("shFreeDeliveryOver")}</Label><Input id="ss-free" {...num("freeDeliveryOver")} /></div>
        <div className="space-y-1.5"><Label htmlFor="ss-days">{tr("shPaymentDays")}</Label><Input id="ss-days" {...num("paymentDays")} max={14} /></div>
      </div>
      <div className="flex justify-end">
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try { onSaved(await saveShopSettings(form)); toast({ title: tr("shSettingsSaved"), variant: "success" }); }
            catch (err) { toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" }); }
            finally { setBusy(false); }
          }}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Save />}{tr("save")}
        </Button>
      </div>
    </section>
  );
}
