import { useEffect, useMemo, useState } from "react";
import { nameCaseOnInput } from "../../lib/name-case";
import { useNavigate, useSearchParams } from "react-router-dom";
import { goToPayhere, payhereBases, payhereEmail } from "../../lib/payhere";
import { toast } from "../../lib/use-toast";
import { PushPrompt } from "../PushControls";
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, CircleCheck, Clock, CreditCard, FileImage, Landmark, Loader2, Lock, MapPin, Minus, Pencil, Plus, ShoppingBag, ShoppingCart, Tag, Trash2, Truck, X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { MAX_PER_ITEM, useCart } from "../../lib/cart";
import { resizeImageFile } from "../../lib/image";
import {
  ShopError, formatLKR, getShopSettings, listOrders, listProducts, placeOrder, productName, retryPayhere,
  type Delivery, type ShopOrder, type ShopProduct, type ShopSettings,
} from "../../lib/shop-api";
import { TEST_CARDS, cardBrand, type CardBrand, chargeTestCard, cvcValid, digitsOnly, expiryValid, formatCardNumber, formatExpiry, luhnValid } from "../../lib/test-card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { EmptyState, Skeleton } from "../ui/page";
import { textareaClass } from "../boarding/StayDialogs";
import { BankDetails, ProductImage, QtyStepper, useShopTr } from "./ShopUI";
import { ACCEPTED_BRANDS, BRAND_NAMES, CardBrandLogo } from "./CardBrandLogo";
import { useIsPhone } from "../../lib/use-phone";
import { confirmAction } from "../ConfirmHost";
import checkoutHeroArt from "../../assets/images/checkout-hero-design.webp";
import shopBagIcon from "../../assets/images/shop-bag-icon.webp";

type Step = 1 | 2 | 3 | 4;
type Method = "bank_transfer" | "card";

/**
 * Checkout: Cart → Delivery → Payment → Review. Bank deposit (attach the
 * receipt now or later) or a card through the test-mode gateway (lib/test-card).
 * After placing, ?placed=<orderId> shows the confirmation, which survives a reload.
 */
export function CheckoutPage({ ownerName, ownerPhone, ownerAddress }: { ownerName: string; ownerPhone?: string; ownerAddress?: string }) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const placedId = params.get("placed");
  const { lines, setQty, remove, clear, reload } = useCart();

  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [delivery, setDelivery] = useState<Delivery>({ name: ownerName, phone: ownerPhone ?? "", address: ownerAddress ?? "", city: "", notes: "" });
  const [touched, setTouched] = useState(false);
  const [method, setMethod] = useState<Method>("bank_transfer");
  const [slip, setSlip] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [payLater, setPayLater] = useState(false);
  const [card, setCard] = useState({ number: "", name: "", expiry: "", cvc: "" });
  const [cardType, setCardType] = useState<CardBrand | null>(null);
  const [cvcFocus, setCvcFocus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<ShopOrder | null>(null);
  const isPhone = useIsPhone();

  useEffect(() => {
    reload();
    window.scrollTo({ top: 0 });
    listProducts().then(setProducts).catch(() => setProducts([]));
    getShopSettings().then(setSettings).catch(() => setSettings(null));
  }, [reload]);
  useEffect(() => { setDelivery((d) => ({ ...d, name: d.name || ownerName, phone: d.phone || ownerPhone || "", address: d.address || ownerAddress || "" })); }, [ownerName, ownerPhone, ownerAddress]);
  useEffect(() => {
    if (!placedId) { setPlaced(null); return; }
    listOrders().then((orders) => setPlaced(orders.find((o) => o.id === placedId) ?? null)).catch(() => setPlaced(null));
  }, [placedId]);
  // Back from PayHere: its notify call usually lands within seconds, so check
  // a few times before showing "not completed".
  const waitingForPayhere = Boolean(placed && placed.gateway === "payhere" && placed.status === "awaiting_payment" && params.get("cancelled") !== "1");
  useEffect(() => {
    if (!waitingForPayhere || !placedId) return;
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      listOrders().then((orders) => {
        const fresh = orders.find((o) => o.id === placedId);
        if (fresh && fresh.status !== "awaiting_payment") setPlaced(fresh);
      }).catch(() => undefined);
      if (tries >= 10) window.clearInterval(id);
    }, 3000);
    return () => window.clearInterval(id);
  }, [waitingForPayhere, placedId]);
  // Moving between steps scrolls up; a message shown by a failed payment stays
  // (it explains why the owner was sent back), others are cleared by goStep.
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [step]);
  const goStep = (s: Step) => { setError(null); setStep(s); };
  // Bank deposit isn't possible until the shop has a bank account; default to card then.
  useEffect(() => { if (settings && !settings.bankReady && settings.cardTestMode) setMethod("card"); }, [settings]);

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);
  const rows = lines.map((line) => ({ line, product: byId.get(line.productId) }));
  const available = rows.filter((r) => r.product && r.product.stock > 0);
  const qtyOf = (r: (typeof rows)[number]) => Math.min(r.line.qty, r.product?.stock ?? 0);
  const subtotal = available.reduce((sum, r) => sum + r.product!.price * qtyOf(r), 0);
  const deliveryFee = !settings ? 0 : settings.freeDeliveryOver > 0 && subtotal >= settings.freeDeliveryOver ? 0 : settings.deliveryFee;
  const total = subtotal + deliveryFee;
  const itemCount = available.reduce((n, r) => n + qtyOf(r), 0);

  const phoneOk = /^\+?\d{9,12}$/.test(delivery.phone.replace(/[\s-]/g, ""));
  const deliveryOk = delivery.name.trim().length >= 2 && phoneOk && delivery.address.trim().length >= 5 && delivery.city.trim().length >= 2;
  const brand = cardBrand(card.number);
  const numberDigits = digitsOnly(card.number).length;
  // What's wrong with the number, if anything — the same checks a real payment page makes.
  const numberProblem: string | null =
    numberDigits >= 6 && !brand ? tr("shBrandUnsupported")
    : brand && cardType && brand !== cardType ? tr("shBrandMismatch").replaceAll("{brand}", BRAND_NAMES[brand]).replaceAll("{type}", BRAND_NAMES[cardType])
    : numberDigits >= (brand === "amex" ? 15 : 16) && !luhnValid(card.number) ? tr("shCardErr_invalid")
    : null;
  const cardOk = Boolean(cardType) && brand === cardType && luhnValid(card.number) && card.name.trim().length >= 2 && expiryValid(card.expiry) && cvcValid(card.cvc, brand);
  const viaPayhere = method === "card" && Boolean(settings?.payhereEnabled);
  const paymentOk = method === "card" ? viaPayhere || (Boolean(settings?.cardTestMode) && cardOk) : Boolean(settings?.bankReady) && (payLater || Boolean(slip));

  async function submit() {
    setBusy(true); setError(null);
    try {
      let payment: Parameters<typeof placeOrder>[2];
      if (viaPayhere) {
        // Card or wallet on PayHere's own page; the order is held until PayHere confirms.
        const order = await placeOrder(
          available.map((r) => ({ productId: r.line.productId, qty: qtyOf(r) })),
          { ...delivery, phone: delivery.phone.replace(/[\s-]/g, "") },
          { method: "payhere", email: await payhereEmail(), ...payhereBases() },
        );
        clear();
        if (order.payhere) { goToPayhere(order.payhere); return; }
        setPlaced(order);
        setParams({ placed: order.id }, { replace: true });
        return;
      }
      if (method === "card") {
        const result = await chargeTestCard(card.number);
        if (!result.ok) {
          setError(tr(`shCardErr_${result.reason}`));
          if (result.reason === "not_test_card" || result.reason === "invalid") setStep(3);
          return;
        }
        payment = { method: "card", token: result.token, brand: result.brand, last4: result.last4 };
      } else {
        payment = { method: "bank_transfer", ...(slip && !payLater ? { slip, reference: reference.trim() || undefined } : {}) };
      }
      const order = await placeOrder(
        available.map((r) => ({ productId: r.line.productId, qty: qtyOf(r) })),
        { ...delivery, phone: delivery.phone.replace(/[\s-]/g, "") },
        payment,
      );
      clear();
      setCard({ number: "", name: "", expiry: "", cvc: "" });
      setCardType(null);
      setPlaced(order);
      setParams({ placed: order.id }, { replace: true });
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err instanceof ShopError && err.code === "out_of_stock") { setError(tr("shErrOutOfStock")); listProducts().then(setProducts).catch(() => undefined); setStep(1); }
      else if (err instanceof ShopError && err.code === "shop_not_ready") setError(tr("shShopNotReady"));
      else if (err instanceof ShopError && err.code === "delivery_incomplete") { setError(tr("shErrDelivery")); setStep(2); }
      else if (err instanceof ShopError && err.code === "card_declined") setError(tr("shCardErr_declined"));
      else setError(tr("actionFailed"));
    } finally {
      setBusy(false);
    }
  }

  // ── Confirmation ──
  if (placedId) {
    if (!placed) return <div className="mx-auto max-w-2xl space-y-4"><Skeleton className="h-64 rounded-2xl" /></div>;
    return <OrderPlaced order={placed} settings={settings} cancelled={params.get("cancelled") === "1"} />;
  }

  if (products === null) return <div className="space-y-4"><Skeleton className="h-12 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>;

  if (!lines.length) {
    return (
      <div className="animate-in">
        <BackLink onClick={() => navigate("/pets?tab=shop")} label={tr("shContinueShopping")} />
        <section className="rounded-2xl border border-border bg-surface shadow-xs">
          <EmptyState icon={ShoppingCart} title={tr("shCartEmpty")} description={tr("shCartEmptyDesc")} action={<Button onClick={() => navigate("/pets?tab=shop")}><ShoppingBag />{tr("shContinueShopping")}</Button>} />
        </section>
      </div>
    );
  }

  const field = "h-11 rounded-xl";
  const stepTitle = { 1: "shStepCart", 2: "shDeliveryDetails", 3: "shPayment", 4: "shReviewOrder" }[step];

  if (isPhone && step === 1) {
    return (
      <div className="animate-in space-y-3">
        <CheckoutHead />
        <PhoneStepper step={step} onGo={(s) => s < step && goStep(s)} />
        {error ? <p role="alert" className="rounded-xl bg-danger-light px-3 py-2.5 text-sm text-danger-fg">{error}</p> : null}
        {/* "Pet Health Checkout Screen.png": Your Cart (n items) / Clear All, item rows, the total, then the two buttons. */}
        <section className="rounded-[22px] border border-[#e8f0ed] bg-surface p-3.5 shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:border-border">
          <div className="flex items-center gap-2.5">
            <img src={shopBagIcon} alt="" aria-hidden="true" className="h-8 w-8 shrink-0 select-none object-contain" />
            <h2 className="min-w-0 flex-1 text-[15.5px] font-semibold text-[#0d2a4a] dark:text-accent">
              {tr("coYourCart")} <span className="font-normal text-[#5a6678] dark:text-accent-subtle">{itemCount === 1 ? tr("coItem1") : tr("coItems").replace("{n}", String(itemCount))}</span>
            </h2>
            <button
              type="button"
              onClick={async () => { if (await confirmAction({ title: tr("coClearQ"), confirmLabel: tr("coClearAll"), tone: "danger" })) clear(); }}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 text-[13.5px] font-medium text-[#1b6f5e] dark:text-primary"
            >
              <Trash2 className="h-[18px] w-[18px]" /><span className={cn(language !== "en" && "sr-only")}>{tr("coClearAll")}</span>
            </button>
          </div>
          <ul className="mt-1 divide-y divide-[#e6ecea] dark:divide-border">
            {rows.map(({ line, product }) => {
              const ok = product && product.stock > 0;
              const q = product ? Math.min(line.qty, product.stock) : line.qty;
              const max = product ? Math.min(MAX_PER_ITEM, product.stock) : 1;
              return (
                <li key={line.productId} className="flex gap-3 py-3">
                  <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="h-[78px] w-[82px] shrink-0 overflow-hidden rounded-[16px] bg-[#e6f5ee] p-1.5 dark:bg-surface-secondary">
                    {product ? <ProductImage src={product.thumbnail} category={product.category} alt="" className="h-full w-full object-contain" /> : null}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="line-clamp-2 text-left text-[13.5px] leading-snug text-[#1f2f45] dark:text-accent">
                      {product ? productName(product, language) : tr("shUnavailable")}
                    </button>
                    {ok ? (
                      <>
                        <p className="mt-0.5 text-[14px] font-semibold text-[#17806a] dark:text-primary">{formatLKR(product!.price, language)}{line.qty > product!.stock ? <span className="ml-1 text-xs font-normal text-warning-fg">· {tr("shOnlyLeft").replace("{n}", String(product!.stock))}</span> : null}</p>
                        <span className="mt-1.5 inline-flex h-9 items-center rounded-full border border-[#dbe5e1] bg-surface dark:border-border">
                          <button type="button" aria-label={tr("shLess")} disabled={q <= 1} onClick={() => setQty(line.productId, q - 1)} className="flex h-9 w-9 items-center justify-center text-[#1f2f45] disabled:opacity-40 dark:text-accent"><Minus className="h-4 w-4" /></button>
                          <span className="min-w-[2.5ch] text-center text-[14px] font-medium tabular-nums text-[#1f2f45] dark:text-accent" aria-live="polite">{q}</span>
                          <button type="button" aria-label={tr("shMore")} disabled={q >= max} onClick={() => setQty(line.productId, q + 1)} className="flex h-9 w-9 items-center justify-center text-[#1f2f45] disabled:opacity-40 dark:text-accent"><Plus className="h-4 w-4" /></button>
                        </span>
                      </>
                    ) : (
                      <p className="mt-0.5 text-xs font-medium text-danger-fg">{product ? tr("shOutOfStock") : tr("shUnavailable")}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end justify-between">
                    <button type="button" aria-label={tr("shRemove")} onClick={() => remove(line.productId)} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fde8e8] text-[#dc2626] dark:bg-danger/15 dark:text-danger-fg"><Trash2 className="h-[18px] w-[18px]" /></button>
                    {ok ? <span className="text-[14.5px] font-bold tabular-nums text-[#0d2a4a] dark:text-accent">{formatLKR(product!.price * q, language)}</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 rounded-[18px] bg-[#e6f5ee] px-3.5 py-3 dark:bg-surface-secondary">
            <div className="flex items-center gap-2.5">
              <Tag className="h-6 w-6 shrink-0 text-[#1b7a5c] dark:text-primary" strokeWidth={2.2} />
              <span className="min-w-0 flex-1 text-[15px] text-[#0d2a4a] dark:text-accent">{tr("coTotal")} <span className="text-[#5a6678] dark:text-accent-subtle">{itemCount === 1 ? tr("coItem1") : tr("coItems").replace("{n}", String(itemCount))}</span></span>
              <span className="shrink-0 text-[18px] font-bold tabular-nums text-[#0d2a4a] dark:text-accent">{formatLKR(subtotal, language)}</span>
            </div>
            {deliveryFee > 0 && <p className="mt-1 pl-[34px] text-xs text-[#4a5568] dark:text-accent-subtle">{tr("coPlusDelivery").replace("{fee}", formatLKR(deliveryFee, language))}</p>}
          </div>
        </section>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => navigate("/pets?tab=shop")} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#1b6f5e] bg-surface px-2 text-center text-[13px] font-semibold leading-tight text-[#1b6f5e] dark:border-primary dark:text-primary">
            <ArrowLeft className="h-4 w-4 shrink-0 max-[379px]:hidden" />{tr("shContinueShopping")}
          </button>
          <button type="button" disabled={!available.length} onClick={() => goStep(2)} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#1b6f5e] bg-[#1b6f5e] px-2 text-center text-[13px] font-semibold leading-tight text-white disabled:border-transparent disabled:bg-surface-tertiary disabled:text-accent-faint dark:border-primary dark:bg-primary">
            {tr("shToDelivery")}<ArrowRight className="h-4 w-4 shrink-0 max-[379px]:hidden" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-in">
      {isPhone ? (
        <div className="mb-3 space-y-3"><CheckoutHead /><PhoneStepper step={step} onGo={(s) => s < step && goStep(s)} /></div>
      ) : (
        <>
          <BackLink onClick={() => (step === 1 ? navigate("/pets?tab=shop") : goStep((step - 1) as Step))} label={step === 1 ? tr("shContinueShopping") : tr("goBack")} />
          <Stepper step={step} onGo={(s) => s < step && goStep(s)} />
        </>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-6">
          <h2 className="mb-4 text-lg font-bold text-[#0e3b43] dark:text-accent">{tr(stepTitle)}</h2>
          {error ? <p role="alert" className="mb-4 rounded-lg bg-danger-light px-3 py-2.5 text-sm text-danger-fg">{error}</p> : null}

          {step === 1 && (
            <ul className="divide-y divide-border">
              {rows.map(({ line, product }) => {
                const ok = product && product.stock > 0;
                const q = product ? Math.min(line.qty, product.stock) : line.qty;
                return (
                  <li key={line.productId} className="flex gap-3 py-4 first:pt-0">
                    <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-secondary">
                      {product ? <ProductImage src={product.thumbnail} category={product.category} alt="" className="h-full w-full" /> : null}
                    </button>
                    <div className="min-w-0 flex-1">
                      <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="line-clamp-2 text-left text-sm font-semibold text-accent hover:text-primary">
                        {product ? productName(product, language) : tr("shUnavailable")}
                      </button>
                      {ok ? (
                        <>
                          <p className="text-xs text-accent-subtle">{formatLKR(product!.price, language)}{line.qty > product!.stock ? ` · ${tr("shOnlyLeft").replace("{n}", String(product!.stock))}` : ""}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            <QtyStepper size="sm" value={q} onChange={(n) => setQty(line.productId, n)} max={Math.min(MAX_PER_ITEM, product!.stock)} />
                            <span className="text-sm font-bold tabular-nums text-accent">{formatLKR(product!.price * q, language)}</span>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs font-medium text-danger-fg">{product ? tr("shOutOfStock") : tr("shUnavailable")}</p>
                      )}
                    </div>
                    <Button size="sm" variant="dangerGhost" aria-label={tr("shRemove")} onClick={() => remove(line.productId)}><Trash2 /></Button>
                  </li>
                );
              })}
            </ul>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="co-name">{tr("shName")} *</Label><Input id="co-name" onInput={nameCaseOnInput} className={field} value={delivery.name} onChange={(e) => setDelivery({ ...delivery, name: e.target.value })} autoComplete="name" aria-invalid={touched && delivery.name.trim().length < 2 ? true : undefined} /></div>
                <div className="space-y-1.5">
                  <Label htmlFor="co-phone">{tr("shPhone")} *</Label>
                  <Input id="co-phone" className={field} type="tel" inputMode="tel" value={delivery.phone} onChange={(e) => setDelivery({ ...delivery, phone: e.target.value })} autoComplete="tel" placeholder="0712345678" aria-invalid={touched && !phoneOk ? true : undefined} />
                </div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="co-address">{tr("shAddress")} *</Label><Input id="co-address" className={field} value={delivery.address} onChange={(e) => setDelivery({ ...delivery, address: e.target.value })} autoComplete="street-address" aria-invalid={touched && delivery.address.trim().length < 5 ? true : undefined} /></div>
              <div className="space-y-1.5"><Label htmlFor="co-city">{tr("shCity")} *</Label><Input id="co-city" className={field} value={delivery.city} onChange={(e) => setDelivery({ ...delivery, city: e.target.value })} autoComplete="address-level2" aria-invalid={touched && delivery.city.trim().length < 2 ? true : undefined} /></div>
              <div className="space-y-1.5"><Label htmlFor="co-notes">{tr("shNotes")}</Label><textarea id="co-notes" rows={2} maxLength={300} className={textareaClass} value={delivery.notes} onChange={(e) => setDelivery({ ...delivery, notes: e.target.value })} placeholder={tr("shNotesPh")} /></div>
              {touched && !deliveryOk ? <p role="alert" className="text-sm text-danger-fg">{tr("shErrDelivery")}</p> : null}
            </div>
          )}

          {step === 3 && settings && (
            <div className="space-y-4">
              <div role="radiogroup" aria-label={tr("shPayment")} className="grid gap-3 sm:grid-cols-2">
                <MethodCard active={method === "bank_transfer"} disabled={!settings.bankReady} icon={Landmark} title={tr("shBankTransfer")} body={settings.bankReady ? tr("shBankShort") : tr("shShopNotReady")} onClick={() => setMethod("bank_transfer")} />
                <MethodCard active={method === "card"} disabled={!settings.cardTestMode && !settings.payhereEnabled} icon={CreditCard} title={tr("shCardPayment")} body={settings.payhereEnabled ? tr("shPayhereShort") : tr("shCardShort")} onClick={() => setMethod("card")} extra={<span className="mt-2 flex gap-1.5">{ACCEPTED_BRANDS.map((b) => <CardBrandLogo key={b} brand={b} className="h-5 w-8" />)}</span>} />
              </div>

              {method === "bank_transfer" && settings.bankReady && (
                <div className="space-y-4 rounded-2xl border border-border p-4">
                  <BankRows settings={settings} amount={formatLKR(total, language)} />
                  <p className="rounded-xl bg-primary/[0.07] px-4 py-2.5 text-[13px] text-[#0e4c5f] dark:text-accent">{tr("shRefBeforeOrder")}</p>
                  {!payLater && (
                    <div className="space-y-1.5">
                      <Label htmlFor="co-slip">{tr("shAttachReceipt")} *</Label>
                      {slip ? (
                        <div className="relative overflow-hidden rounded-xl border border-border">
                          <img src={slip} alt={tr("shSlipPhoto")} className="max-h-56 w-full bg-surface-secondary object-contain" />
                          <button type="button" aria-label={tr("removeImage")} onClick={() => setSlip(null)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-surface/90 text-danger-fg shadow"><X className="h-4 w-4" /></button>
                        </div>
                      ) : (
                        <label htmlFor="co-slip" className="flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong bg-surface-secondary/50 text-sm text-accent-subtle hover:border-primary hover:text-primary">
                          <FileImage className="h-6 w-6" />{tr("shAttachReceiptCta")}
                        </label>
                      )}
                      <input id="co-slip" type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                        const file = e.target.files?.[0]; e.target.value = "";
                        if (!file) return;
                        try { setSlip(await resizeImageFile(file, 1600, 0.82)); setError(null); } catch { setError(tr("vcslCertUnreadable")); }
                      }} />
                      <div className="space-y-1.5 pt-2"><Label htmlFor="co-ref">{tr("shReference")}</Label><Input id="co-ref" value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} /></div>
                    </div>
                  )}
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-accent">
                    <input type="checkbox" checked={payLater} onChange={(e) => setPayLater(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[rgb(var(--color-primary))]" />
                    <span>{tr("shPayLaterOption").replace("{days}", String(settings.paymentDays))}</span>
                  </label>
                </div>
              )}

              {method === "card" && settings.payhereEnabled && (
                <div className="flex items-start gap-3 rounded-2xl border border-border p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Lock className="h-5 w-5" /></span>
                  <div className="text-sm">
                    <p className="font-semibold text-accent">{tr("shPayhereTitle")}</p>
                    <p className="mt-0.5 text-accent-muted">{tr("shPayhereInfo")}</p>
                    {settings.payhereSandbox ? <p className="mt-2 text-xs text-warning-fg">{tr("shPayhereSandbox")}</p> : null}
                  </div>
                </div>
              )}

              {method === "card" && !settings.payhereEnabled && settings.cardTestMode && (
                <div className="space-y-4 rounded-2xl border border-border p-4">
                  <div className="rounded-xl border border-warning-fg/30 bg-warning-light px-4 py-3 text-[13px] text-warning-fg">
                    <p className="font-semibold">{tr("shTestModeTitle")}</p>
                    <p className="mt-0.5">{tr("shTestModeBody")}</p>
                    <ul className="mt-2 space-y-1 font-mono text-xs">
                      {TEST_CARDS.map((c) => (
                        <li key={c.number} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <CardBrandLogo brand={c.brand} className="h-5 w-8" decorative />
                          <button type="button" className="whitespace-nowrap underline-offset-2 hover:underline" onClick={() => { setCard({ ...card, number: formatCardNumber(c.number) }); setCardType(c.brand); }}>{formatCardNumber(c.number)}</button>
                          <span className="whitespace-nowrap">· {tr(`shTestOutcome_${c.outcome}`)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Card type, as payment pages show it: the accepted schemes as logos. */}
                  <div className="space-y-1.5">
                    <p id="co-type-label" className="text-sm font-medium text-accent">{tr("shCardType")}</p>
                    <div role="radiogroup" aria-labelledby="co-type-label" className="grid grid-cols-3 gap-2">
                      {ACCEPTED_BRANDS.map((b) => {
                        const on = cardType === b;
                        return (
                          <button
                            key={b}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => setCardType(b)}
                            className={cn("relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 transition-colors", on ? "border-primary bg-primary/[0.06] ring-2 ring-primary/25" : "border-border hover:border-primary/40")}
                          >
                            <CardBrandLogo brand={b} className="h-7 w-12" decorative />
                            <span className="text-center text-xs font-medium leading-tight text-accent-muted">{BRAND_NAMES[b]}</span>
                            {on && <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-fg"><Check className="h-3 w-3" /></span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <CardPreview brand={cardType ?? brand} number={card.number} name={card.name} expiry={card.expiry} cvc={card.cvc} back={cvcFocus && (cardType ?? brand) !== "amex"} />

                  <div className="space-y-1.5">
                    <Label htmlFor="co-card">{tr("shCardNumber")}</Label>
                    <div className="relative">
                      <Input
                        id="co-card"
                        className={cn(field, "pr-16 font-mono tracking-wide")}
                        inputMode="numeric"
                        autoComplete="off"
                        value={card.number}
                        onChange={(e) => {
                          const number = formatCardNumber(e.target.value);
                          setCard({ ...card, number });
                          // Like real checkouts: the number decides the scheme.
                          const detected = cardBrand(number);
                          if (detected && ACCEPTED_BRANDS.includes(detected)) setCardType(detected);
                        }}
                        placeholder={cardType === "amex" ? "3782 822463 10005" : cardType === "mastercard" ? "5555 5555 5555 4444" : "4242 4242 4242 4242"}
                        aria-invalid={numberProblem ? true : undefined}
                        aria-describedby="co-card-help"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"><CardBrandLogo brand={brand} className="h-6 w-10" /></span>
                    </div>
                    <p id="co-card-help" className={cn("text-xs", numberProblem ? "text-danger-fg" : "text-accent-subtle")}>
                      {numberProblem ?? tr("shWeAccept")}
                    </p>
                  </div>
                  <div className="space-y-1.5"><Label htmlFor="co-cname">{tr("shNameOnCard")}</Label><Input id="co-cname" onInput={nameCaseOnInput} className={field} autoComplete="off" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} placeholder={tr("shNameOnCardPh")} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label htmlFor="co-exp">{tr("shExpiry")}</Label><Input id="co-exp" className={cn(field, "font-mono")} inputMode="numeric" autoComplete="off" placeholder="MM/YY" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: formatExpiry(e.target.value) })} aria-invalid={card.expiry.length === 5 && !expiryValid(card.expiry) ? true : undefined} /></div>
                    <div className="space-y-1.5">
                      <Label htmlFor="co-cvc">{tr("shCvc")}</Label>
                      <Input id="co-cvc" className={cn(field, "font-mono")} inputMode="numeric" autoComplete="off" maxLength={cardType === "amex" ? 4 : 3} placeholder={cardType === "amex" ? "1234" : "123"} value={card.cvc} onFocus={() => setCvcFocus(true)} onBlur={() => setCvcFocus(false)} onChange={(e) => setCard({ ...card, cvc: digitsOnly(e.target.value).slice(0, cardType === "amex" ? 4 : 3) })} />
                    </div>
                  </div>
                  <p className="text-xs text-accent-subtle">{tr(cardType === "amex" ? "shCvcHintAmex" : "shCvcHint")}</p>
                  <p className="flex items-start gap-2 text-xs text-accent-subtle"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />{tr("shCardPrivacy")}</p>
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <ReviewBlock icon={MapPin} title={tr("shDeliverTo")} onEdit={() => goStep(2)}>
                <p className="font-medium text-accent">{delivery.name} · {delivery.phone}</p>
                <p>{delivery.address}, {delivery.city}</p>
                {delivery.notes ? <p className="italic">“{delivery.notes}”</p> : null}
              </ReviewBlock>
              <ReviewBlock icon={method === "card" ? CreditCard : Landmark} title={tr("shPayment")} onEdit={() => goStep(3)}>
                {viaPayhere
                  ? <p className="font-medium text-accent">{tr("shPayhereTitle")}</p>
                  : method === "card"
                  ? <p className="flex flex-wrap items-center gap-2 font-medium text-accent"><CardBrandLogo brand={brand} /> {brand ? BRAND_NAMES[brand] : ""} •••• {digitsOnly(card.number).slice(-4)} · {card.name.trim()} <span className="text-xs font-normal text-warning-fg">({tr("shTestModeShort")})</span></p>
                  : <p className="font-medium text-accent">{tr("shBankTransfer")} · {payLater ? tr("shReceiptLater") : tr("shReceiptAttached")}</p>}
              </ReviewBlock>
              <ReviewBlock icon={ShoppingBag} title={tr("shItems").replace("{n}", String(itemCount))} onEdit={() => goStep(1)}>
                <ul className="space-y-1.5">
                  {available.map((r) => (
                    <li key={r.line.productId} className="flex justify-between gap-3"><span className="min-w-0 truncate">{qtyOf(r)} × {productName(r.product!, language)}</span><span className="shrink-0 tabular-nums">{formatLKR(r.product!.price * qtyOf(r), language)}</span></li>
                  ))}
                </ul>
              </ReviewBlock>
              <p className="text-xs text-accent-subtle">{tr("shReviewNote")}</p>
            </div>
          )}

          {/* Step actions */}
          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
            {step === 1
              ? <Button variant="secondary" className="h-11 rounded-full" onClick={() => navigate("/pets?tab=shop")}><ArrowLeft />{tr("shContinueShopping")}</Button>
              : <Button variant="secondary" className="h-11 rounded-full" disabled={busy} onClick={() => goStep((step - 1) as Step)}><ArrowLeft />{tr("goBack")}</Button>}
            {step === 1 && <Button className="h-11 rounded-full" disabled={!available.length} onClick={() => goStep(2)}>{tr("shToDelivery")}<ArrowRight /></Button>}
            {step === 2 && <Button className="h-11 rounded-full" onClick={() => { setTouched(true); if (deliveryOk) goStep(3); }}>{tr("shToPayment")}<ArrowRight /></Button>}
            {step === 3 && <Button className="h-11 rounded-full" disabled={!paymentOk} onClick={() => goStep(4)}>{tr("shToReview")}<ArrowRight /></Button>}
            {step === 4 && (
              <Button variant="success" className="h-12 rounded-full px-6 text-[15px]" disabled={busy || !available.length || !paymentOk || !deliveryOk} onClick={() => void submit()}>
                {busy ? <Loader2 className="animate-spin" /> : <Check />}
                {busy && method === "card" ? tr("shProcessing") : method === "card" ? `${tr("shPayNow")} · ${formatLKR(total, language)}` : `${tr("shConfirmOrder")} · ${formatLKR(total, language)}`}
              </Button>
            )}
          </div>
        </section>

        {/* Order summary */}
        <aside className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5 lg:sticky lg:top-24">
          <h3 className="font-bold text-[#0e3b43] dark:text-accent">{tr("shOrderSummary")}</h3>
          <ul className="mt-3 space-y-2.5">
            {available.map((r) => (
              <li key={r.line.productId} className="flex items-center gap-2.5">
                <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-secondary">
                  <ProductImage src={r.product!.thumbnail} category={r.product!.category} alt="" className="h-full w-full" />
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-fg">{qtyOf(r)}</span>
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-accent">{productName(r.product!, language)}</span>
                <span className="shrink-0 text-[13px] tabular-nums text-accent-muted">{formatLKR(r.product!.price * qtyOf(r), language)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
            <div className="flex justify-between text-accent-subtle"><span>{tr("shSubtotal")}</span><span className="tabular-nums">{formatLKR(subtotal, language)}</span></div>
            <div className="flex justify-between text-accent-subtle"><span className="flex items-center gap-1.5"><Truck className="h-4 w-4" />{tr("shDelivery")}</span><span className="tabular-nums">{deliveryFee === 0 ? tr("shFree") : formatLKR(deliveryFee, language)}</span></div>
            {settings && settings.freeDeliveryOver > 0 && deliveryFee > 0 && (
              <p className="text-xs text-primary">{tr("shAddForFree").replace("{amount}", formatLKR(settings.freeDeliveryOver - subtotal, language))}</p>
            )}
            <div className="flex justify-between pt-1 text-base font-bold text-accent"><span>{tr("shTotal")}</span><span className="tabular-nums">{formatLKR(total, language)}</span></div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Phones: the design's top band — "Checkout" and its subtitle beside the dog and cat, under the floating header. */
function CheckoutHead() {
  const { tr, language } = useShopTr();
  return (
    <section className="relative -mx-4 -mt-20">
      <img src={checkoutHeroArt} alt="" aria-hidden="true" className="w-full select-none dark:hidden" />
      <div className="absolute bottom-[5%] left-4 max-w-[58%] dark:static dark:max-w-none dark:px-4 dark:pt-20">
        <h1 className={cn("font-bold tracking-tight text-[#0d2a4a] dark:text-accent", language === "en" ? "text-[28px]/[1.1] max-[359px]:text-[24px]" : "text-[22px]/[1.2]")} >{tr("coTitle")}</h1>
        <p className="mt-1 text-[13.5px] text-[#3a4a63] max-[359px]:whitespace-nowrap max-[359px]:text-xs dark:text-accent-muted">{tr("coSub")}</p>
      </div>
    </section>
  );
}

/** Phones: Cart / Delivery / Payment / Confirm as icon circles joined by a line, the current one solid with an underline. */
function PhoneStepper({ step, onGo }: { step: Step; onGo: (s: Step) => void }) {
  const { tr, language } = useShopTr();
  const steps: Array<[Step, string, typeof ShoppingCart]> = [[1, "shStepCart", ShoppingCart], [2, "shStepDelivery", Truck], [3, "shStepPayment", CreditCard], [4, "coStepConfirm", CircleCheck]];
  return (
    <ol className="flex items-start rounded-[22px] bg-surface px-1.5 pb-2 pt-3 shadow-[0_4px_18px_rgba(14,59,67,0.07)]">
      {steps.map(([n, key, Icon], i) => {
        const done = n < step;
        const current = n === step;
        return (
          <li key={n} className="relative flex min-w-0 flex-1 flex-col items-center">
            {i < steps.length - 1 && <span aria-hidden="true" className={cn("absolute left-1/2 top-[20px] h-[2px] w-full", done ? "bg-[#1b8a6b]" : "bg-[#d6ece2] dark:bg-border")} />}
            <button type="button" disabled={!done} onClick={() => onGo(n)} aria-current={current ? "step" : undefined} aria-label={tr(key)} className="relative flex w-full min-w-0 flex-col items-center gap-1 disabled:cursor-default">
              <span className={cn(
                "relative flex h-10 w-10 items-center justify-center rounded-full",
                current ? "bg-[#1b8a6b] text-white shadow-[0_4px_10px_rgba(27,138,107,0.3)] dark:bg-primary"
                  : done ? "bg-[#1b8a6b] text-white dark:bg-primary"
                  : "border border-[#d6ece2] bg-[#f0f9f4] text-[#1b6f5e] dark:border-border dark:bg-surface-secondary dark:text-primary",
              )}>
                <Icon className="h-5 w-5" strokeWidth={1.9} />
                {done && <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[#1b8a6b] ring-1 ring-[#1b8a6b]"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>}
              </span>
              <span className={cn("max-w-full truncate px-0.5", language === "en" ? "text-[12.5px]" : "text-xs", current ? "font-semibold text-[#0d3b2e] dark:text-accent" : "text-[#5a6678] dark:text-accent-subtle")}>{tr(key)}</span>
              <span aria-hidden="true" className={cn("h-[3px] w-10 rounded-full", current ? "bg-[#1b6f5e] dark:bg-primary" : "bg-transparent")} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function BackLink({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className="mb-3 inline-flex min-h-[40px] items-center gap-1.5 py-2 pr-3 text-sm font-medium text-accent-subtle hover:text-accent">
      <ArrowLeft className="h-4 w-4" />{label}
    </button>
  );
}

/** Cart → Delivery → Payment → Confirm, as icons joined by a line that fills as steps are done. */
function Stepper({ step, onGo }: { step: Step; onGo: (s: Step) => void }) {
  const { tr } = useShopTr();
  const steps: Array<[Step, string, typeof ShoppingCart]> = [[1, "shStepCart", ShoppingCart], [2, "shStepDelivery", Truck], [3, "shStepPayment", CreditCard], [4, "shStepReview", CheckCircle2]];
  return (
    <ol className="flex items-start rounded-2xl border border-border bg-surface px-3 pb-3 pt-4 shadow-xs sm:px-6">
      {steps.map(([n, key, Icon], i) => {
        const done = n < step;
        const current = n === step;
        return (
          <li key={n} className="relative flex flex-1 flex-col items-center">
            {/* Line to the next step, behind the circles */}
            {i < steps.length - 1 && (
              <span aria-hidden="true" className={cn("absolute left-1/2 top-5 h-0.5 w-full", n < step ? "bg-primary" : "bg-border")} />
            )}
            <button type="button" disabled={!done} onClick={() => onGo(n)} aria-current={current ? "step" : undefined} aria-label={tr(key)} className="relative flex flex-col items-center gap-1.5 disabled:cursor-default">
              <span className={cn(
                "relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors",
                done ? "border-primary bg-primary text-primary-fg" : current ? "border-primary bg-surface text-primary shadow-[0_0_0_4px_rgb(var(--color-primary)/0.12)]" : "border-border bg-surface text-accent-faint",
              )}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                {done && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-success text-white ring-2 ring-surface"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>
                )}
              </span>
              <span className={cn("text-xs sm:text-sm", current ? "font-semibold text-accent" : done ? "text-accent-muted" : "text-accent-faint")}>{tr(key)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function MethodCard({ active, disabled, icon: Icon, title, body, onClick, extra }: { active: boolean; disabled?: boolean; icon: typeof CreditCard; title: string; body: string; onClick: () => void; extra?: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-primary bg-primary/[0.06] ring-2 ring-primary/20" : "border-border hover:border-primary/40",
      )}
    >
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", active ? "bg-primary text-primary-fg" : "bg-surface-secondary text-primary")}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-accent">{title}</span>
        <span className="block text-xs leading-relaxed text-accent-subtle">{body}</span>
        {extra}
      </span>
      <span className={cn("mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", active ? "border-primary bg-primary text-primary-fg" : "border-border-strong")}>{active && <Check className="h-3 w-3" />}</span>
    </button>
  );
}

function BankRows({ settings, amount }: { settings: ShopSettings; amount: string }) {
  const { tr } = useShopTr();
  const rows: Array<[string, string]> = [[tr("shBank"), settings.bankName], [tr("shAccountName"), settings.accountName], [tr("shAccountNumber"), settings.accountNumber], ...(settings.branch ? [[tr("shBranch"), settings.branch] as [string, string]] : [])];
  return (
    <div className="space-y-2 text-sm">
      <p className="text-accent">{tr("shPayInto").replace("{amount}", amount)}</p>
      <dl className="divide-y divide-border rounded-xl border border-border bg-surface-secondary/50">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 px-4 py-2.5"><dt className="text-accent-subtle">{label}</dt><dd className="text-right font-semibold tabular-nums text-accent">{value}</dd></div>
        ))}
      </dl>
    </div>
  );
}

function ReviewBlock({ icon: Icon, title, onEdit, children }: { icon: typeof MapPin; title: string; onEdit: () => void; children: React.ReactNode }) {
  const { tr } = useShopTr();
  return (
    <div className="rounded-2xl border border-border p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-accent"><Icon className="h-4 w-4 text-primary" />{title}</p>
        <Button size="sm" variant="tertiary" onClick={onEdit}><Pencil />{tr("edit")}</Button>
      </div>
      <div className="space-y-0.5 text-sm text-accent-muted">{children}</div>
    </div>
  );
}

function OrderPlaced({ order, settings, cancelled }: { order: ShopOrder; settings: ShopSettings | null; cancelled?: boolean }) {
  const { tr, language } = useShopTr();
  const navigate = useNavigate();
  const [paying, setPaying] = useState(false);
  const payhere = order.gateway === "payhere";
  const kind = order.status === "paid" ? "confirmed" : order.status === "payment_submitted" ? "receipt" : order.status === "awaiting_payment" ? "pay" : "other";
  async function payNow() {
    setPaying(true);
    try {
      goToPayhere(await retryPayhere(order.id, { email: await payhereEmail(), ...payhereBases() }));
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
      setPaying(false);
    }
  }
  if (payhere && kind === "pay") {
    return (
      <div className="mx-auto max-w-2xl animate-in">
        <section className="rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg">
            {cancelled ? <CreditCard className="h-8 w-8" /> : <Loader2 className="h-8 w-8 animate-spin" />}
          </span>
          <h2 className="mt-4 text-2xl font-bold text-[#0e3b43] dark:text-accent">{tr(cancelled ? "shPayhereNotPaid" : "shPayhereWaiting")}</h2>
          <p className="mt-1 text-sm text-accent-subtle">{tr("shOrderNo").replace("{order}", order.orderNumber)} · {formatLKR(order.total, language)}</p>
          <p className="mx-auto mt-3 max-w-md text-sm text-accent-muted">{tr(cancelled ? "shPayhereNotPaidDesc" : "shPayhereWaitingDesc")}</p>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button variant="secondary" className="h-11 rounded-full" onClick={() => navigate("/pets?tab=shop&view=orders")}>{tr("shViewOrders")}</Button>
            <Button className="h-11 rounded-full" disabled={paying} onClick={() => void payNow()}>{paying ? <Loader2 className="animate-spin" /> : <CreditCard />}{tr("shPayNow")}</Button>
          </div>
        </section>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl animate-in">
      <section className="rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8">
        <span className={cn("mx-auto flex h-16 w-16 items-center justify-center rounded-full", kind === "pay" ? "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" : "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg")}>
          {kind === "pay" ? <Clock className="h-8 w-8" /> : <CheckCircle2 className="h-9 w-9" />}
        </span>
        <h2 className="mt-4 text-2xl font-bold text-[#0e3b43] dark:text-accent">{tr(kind === "confirmed" ? "shPlacedConfirmed" : kind === "receipt" ? "shPlacedReceipt" : kind === "pay" ? "shPlacedPay" : "shOrderPlaced")}</h2>
        <p className="mt-1 text-sm text-accent-subtle">{tr("shOrderNo").replace("{order}", order.orderNumber)} · {formatLKR(order.total, language)}</p>
        <p className="mx-auto mt-3 max-w-md text-sm text-accent-muted">{tr(kind === "confirmed" ? "shPlacedConfirmedDesc" : kind === "receipt" ? "shPlacedReceiptDesc" : "shPlacedPayDesc")}</p>
        {order.paymentMethod === "card" && order.cardLast4 ? (
          <p className="mt-2 flex items-center justify-center gap-2 text-xs text-accent-subtle"><CardBrandLogo brand={order.cardBrand} /> {BRAND_NAMES[order.cardBrand as CardBrand] ?? order.cardBrand?.toUpperCase() ?? ""} •••• {order.cardLast4}{order.gateway === "payhere" ? " · PayHere" : ` · ${tr("shTestModeShort")}`}</p>
        ) : null}
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary/[0.07] px-3 py-1.5 text-xs text-[#0e4c5f] dark:text-accent"><Check className="h-3.5 w-3.5" />{tr("shNotified")}</p>
      </section>

      {kind === "pay" && settings?.bankReady && (
        <section className="mt-4 rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <BankDetails settings={settings} order={order} />
        </section>
      )}

      <PushPrompt kind="order" className="mt-4" />

      <section className="mt-4 rounded-2xl border border-border bg-surface p-5 shadow-xs">
        <p className="mb-2 text-sm font-semibold text-accent">{tr("shDeliverTo")}</p>
        <p className="text-sm text-accent-muted">{order.delivery.name} · {order.delivery.phone}<br />{order.delivery.address}, {order.delivery.city}</p>
      </section>

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
        <Button variant="secondary" className="h-11 rounded-full" onClick={() => navigate("/pets?tab=shop")}><ShoppingBag />{tr("shContinueShopping")}</Button>
        <Button className="h-11 rounded-full" onClick={() => navigate("/pets?tab=shop&view=orders")}>{tr("shViewOrders")}<ArrowRight /></Button>
      </div>
    </div>
  );
}

const CARD_FACE: Record<string, string> = {
  visa: "from-[#1a1f71] via-[#23308f] to-[#3b5bdb]",
  mastercard: "from-[#1c1c1c] via-[#2d2d2d] to-[#5b3a1a]",
  amex: "from-[#0e5a8a] via-[#1f72cd] to-[#5aa9e6]",
  none: "from-[#0e4c5f] via-[#117365] to-[#3aa892]",
};

/** A live picture of the card being typed, front (number, name, expiry) or back (CVC). */
function CardPreview({ brand, number, name, expiry, cvc, back }: { brand: CardBrand | null; number: string; name: string; expiry: string; cvc: string; back: boolean }) {
  const { tr } = useShopTr();
  const digits = digitsOnly(number);
  const amex = brand === "amex";
  const groups = amex ? [4, 6, 5] : [4, 4, 4, 4];
  let i = 0;
  const shown = groups.map((len) => {
    const part = Array.from({ length: len }, () => (i < digits.length ? digits[i++] : "•")).join("");
    return part;
  }).join(" ");
  return (
    <div aria-hidden="true" className={cn("relative mx-auto aspect-[1.586] w-full max-w-[340px] overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white shadow-lg", CARD_FACE[brand ?? "none"])}>
      <span className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
      <span className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-white/[0.07]" />
      {back ? (
        <>
          <div className="absolute inset-x-0 top-6 h-10 bg-black/70" />
          <div className="absolute inset-x-5 top-[5.5rem] flex items-center gap-2">
            <div className="h-9 flex-1 rounded bg-white/85" />
            <div className="flex h-9 w-14 items-center justify-center rounded bg-white font-mono text-sm italic text-slate-800">{cvc || "•••"}</div>
          </div>
          <p className="absolute bottom-4 left-5 text-xs uppercase tracking-widest text-white/70">{tr("shCvc")}</p>
          <span className="absolute bottom-3 right-4"><CardBrandLogo brand={brand} className="h-7 w-11" /></span>
        </>
      ) : (
        <>
          <div className="flex items-start justify-between">
            <span className="mt-1 block h-8 w-11 rounded-md bg-gradient-to-br from-[#f7e7a1] to-[#c9a84a] shadow-inner" />
            <CardBrandLogo brand={brand} className="h-8 w-12" />
          </div>
          <p className="mt-5 font-mono text-[clamp(15px,4.6vw,20px)] tracking-[0.12em] [text-shadow:0_1px_2px_rgba(0,0,0,0.4)]">{shown}</p>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-widest text-white/70">{tr("shCardholder")}</p>
              <p className="truncate text-sm font-semibold uppercase tracking-wide">{name.trim() || tr("shNameOnCardPh")}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs uppercase tracking-widest text-white/70">{tr("shValidThru")}</p>
              <p className="font-mono text-sm font-semibold">{expiry || "MM/YY"}</p>
            </div>
          </div>
          {amex && <p className="absolute right-5 top-[45%] font-mono text-xs text-white/80">{cvc || "••••"}</p>}
        </>
      )}
    </div>
  );
}
