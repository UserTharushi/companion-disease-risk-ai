import { useEffect, useMemo, useState } from "react";
import { scrollPageTop } from "../../lib/scroll";
import { nameCaseOnInput } from "../../lib/name-case";
import { useNavigate, useSearchParams } from "react-router-dom";
import { goToPayhere, payhereBases, payhereEmail } from "../../lib/payhere";
import { toast } from "../../lib/use-toast";
import {
  ArrowLeft, ArrowRight, BadgeCheck, Building2, CalendarDays, Check, CheckCircle2, CircleAlert, CircleCheck, Clock, Copy, CreditCard, FileImage, Headset, Heart, HeartHandshake, Info, Landmark, Loader2, Lock,
  House, MapPin, Minus, NotebookPen, PawPrint, Pencil, Phone, Plus, ShieldCheck, ShoppingBag, ShoppingCart, Store, Tag, Trash2, Truck, UploadCloud, User, X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { MAX_PER_ITEM, useCart } from "../../lib/cart";
import { useWishlist } from "../../lib/wishlist";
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
import cartHeroArt from "../../assets/images/cart-hero-kk.webp";
import deliveryHeroArt from "../../assets/images/delivery-hero-kk.webp";
import paymentHeroArt from "../../assets/images/payment-hero-kk.webp";
import confirmHeroArt from "../../assets/images/confirm-hero-kk.webp";
import successArt from "../../assets/images/success-art-kk.webp";
import { StatusPill } from "./ShopUI";
import { PhoneArtHero } from "../ui/phone-art-hero";
import cartDeskArt from "../../assets/images/cart-desk-art.webp";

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
  const savedIds = useWishlist((s) => s.ids);
  const toggleSaved = useWishlist((s) => s.toggle);

  useEffect(() => {
    reload();
    scrollPageTop();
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
  useEffect(() => { scrollPageTop(); }, [step]);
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
      scrollPageTop();
    } catch (err) {
      if (err instanceof ShopError && err.code === "out_of_stock") { setError(tr("shErrOutOfStock")); listProducts().then(setProducts).catch(() => undefined); setStep(1); }
      else if (err instanceof ShopError && err.code === "shop_not_ready") setError(tr("shShopNotReady"));
      else if (err instanceof ShopError && err.code === "delivery_incomplete") { setError(tr("shErrDelivery")); setStep(2); }
      else if (err instanceof ShopError && err.code === "card_declined") setError(tr("shCardErr_declined"));
      else if (err instanceof ShopError && err.code === "payhere_domain") {
        // PayHere isn't approved for this address: switch the card option to the test checkout and say why.
        setError(tr("h1PayhereDomain"));
        getShopSettings().then(setSettings).catch(() => undefined);
      }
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
    // "SathSuwā Pet Checkout Screen cc.png": the hero, one card per item (In Stock badge, price, quantity, line total,
    // red delete), the Order Summary with the real delivery fee, Delivery / Secure checkout cards, then the main
    // button and Continue shopping. The cart has no stepper in this design; it starts at Delivery.
    const deliveryTerms = !settings ? "—" : settings.deliveryFee === 0 ? tr("ppFreeDelivery") : tr("ppPerOrder").replace("{fee}", formatLKR(settings.deliveryFee, language));
    const softCard = "rounded-[22px] bg-surface shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border";
    return (
      <div className="animate-in space-y-3.5">
        <CheckoutHead step={1} title={tr("kkMyCart")} sub={tr("kkCartSub")} />
        {error ? <p role="alert" className="rounded-xl bg-danger-light px-3 py-2.5 text-sm text-danger-fg">{error}</p> : null}
        {rows.length > 1 && (
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="text-[13px] font-semibold text-[#13304a] dark:text-accent">{tr("coYourCart")} <span className="font-normal text-[#3a5468] dark:text-accent-subtle">{tr("coItems").replace("{n}", String(itemCount))}</span></p>
            <button
              type="button"
              onClick={async () => { if (await confirmAction({ title: tr("coClearQ"), confirmLabel: tr("coClearAll"), tone: "danger" })) clear(); }}
              className="inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold text-[#156b55] dark:text-primary"
            >
              <Trash2 className="h-4 w-4" />{tr("coClearAll")}
            </button>
          </div>
        )}
        <ul className="space-y-3">
          {rows.map(({ line, product }) => {
            const ok = product && product.stock > 0;
            const q = product ? Math.min(line.qty, product.stock) : line.qty;
            const max = product ? Math.min(MAX_PER_ITEM, product.stock) : 1;
            return (
              <li key={line.productId} className={cn(softCard, "relative flex gap-3.5 p-3.5")}>
                <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="relative h-[96px] w-[88px] shrink-0 overflow-hidden rounded-[18px] bg-[#fdf1f1] p-2 dark:bg-surface-secondary">
                  {product ? <ProductImage src={product.thumbnail} category={product.category} alt="" className="h-full w-full object-contain" /> : null}
                </button>
                {ok && (
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#156b55] px-1.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm dark:bg-primary dark:text-primary-fg"><CircleCheck className="h-3.5 w-3.5" />{tr("ctInStock")}</span>
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start gap-2">
                    <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="line-clamp-2 min-w-0 flex-1 text-left text-[13.5px] font-semibold leading-snug text-[#13304a] dark:text-accent">
                      {product ? productName(product, language) : tr("shUnavailable")}
                    </button>
                    <button type="button" aria-label={tr("shRemove")} onClick={() => remove(line.productId)} className="-mr-0.5 -mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fde8e8] text-[#dc2626] dark:bg-danger/15 dark:text-danger-fg"><Trash2 className="h-[18px] w-[18px]" /></button>
                  </div>
                  {ok ? (
                    <>
                      <p className="mt-0.5 text-[15px] font-bold text-[#156b55] dark:text-primary">{formatLKR(product!.price, language)}</p>
                      {line.qty > product!.stock ? <p className="text-xs text-warning-fg">{tr("shOnlyLeft").replace("{n}", String(product!.stock))}</p> : null}
                      <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
                        <span className="inline-flex h-9 items-center rounded-full border border-[#dbe5e1] bg-surface dark:border-border">
                          <button type="button" aria-label={tr("shLess")} disabled={q <= 1} onClick={() => setQty(line.productId, q - 1)} className="flex h-9 w-9 items-center justify-center text-[#13304a] disabled:opacity-40 dark:text-accent"><Minus className="h-4 w-4" /></button>
                          <span className="min-w-[2.5ch] text-center text-[13.5px] font-medium tabular-nums text-[#13304a] dark:text-accent" aria-live="polite">{q}</span>
                          <button type="button" aria-label={tr("shMore")} disabled={q >= max} onClick={() => setQty(line.productId, q + 1)} className="flex h-9 w-9 items-center justify-center text-[#13304a] disabled:opacity-40 dark:text-accent"><Plus className="h-4 w-4" /></button>
                        </span>
                        <span className="pb-2 text-[13.5px] font-bold tabular-nums text-[#13304a] dark:text-accent">{formatLKR(product!.price * q, language)}</span>
                      </div>
                    </>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-danger-fg">{product ? tr("shOutOfStock") : tr("shUnavailable")}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <section className={cn(softCard, "p-4")}>
          <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-[#13304a] dark:text-accent"><NotebookPen className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("ctSummary")}</h2>
          <dl className="mt-2.5 space-y-1.5 text-[13px] text-[#3a5468] dark:text-accent-muted">
            <div className="flex justify-between gap-3"><dt>{tr("shSubtotal")} {itemCount === 1 ? tr("coItem1") : tr("coItems").replace("{n}", String(itemCount))}</dt><dd className="tabular-nums text-[#13304a] dark:text-accent">{formatLKR(subtotal, language)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="flex items-center gap-1.5">{tr("ctDeliveryFee")}<span title={deliveryTerms}><Info className="h-4 w-4 text-[#3a5468] dark:text-accent-subtle" /></span></dt><dd className="tabular-nums text-[#13304a] dark:text-accent">{deliveryFee > 0 ? formatLKR(deliveryFee, language) : tr("shFree")}</dd></div>
          </dl>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-[16px] bg-[#e6f5ee] px-4 py-3 dark:bg-surface-secondary">
            <span className="text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("shTotal")}</span>
            <span className="text-[17px] font-bold tabular-nums text-[#156b55] dark:text-primary">{formatLKR(subtotal + deliveryFee, language)}</span>
          </div>
        </section>
        <div className="grid grid-cols-2 gap-3">
          {([[Truck, tr("ppDelivery"), deliveryTerms], [ShieldCheck, tr("ppSecure"), tr("ppSecureSub")]] as const).map(([Icon, title, sub]) => (
            <div key={title} className="flex min-w-0 items-center gap-2.5 rounded-[20px] bg-[#e9f6f0] px-3 py-3 dark:bg-surface-secondary">
              <Icon className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold leading-tight text-[#156b55] dark:text-primary">{title}</span>
                <span className="block text-[11.5px] leading-tight text-[#3a5468] dark:text-accent-muted">{sub}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {/* Each label on one line in English (13px, icons only from 430px); SI/TA may wrap */}
          <button type="button" onClick={() => navigate("/pets?tab=shop")} className={cn("flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#156b55] bg-surface px-2 py-1 text-center text-[min(3.4vw,13px)] font-semibold leading-tight text-[#156b55] dark:border-primary dark:text-primary", language === "en" && "whitespace-nowrap")}>
            <ArrowLeft className="h-4 w-4 shrink-0 max-[429px]:hidden" />{tr("shContinueShopping")}
          </button>
          <button type="button" disabled={!available.length} onClick={() => goStep(2)} className={cn("flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 py-1 text-center text-[min(3.4vw,13px)] font-semibold leading-tight text-white shadow-[0_8px_18px_rgba(21,107,85,0.28)] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary dark:text-primary-fg", language === "en" && "whitespace-nowrap")}>
            <CreditCard className="h-4 w-4 shrink-0 max-[429px]:hidden" />{tr("kkProceedCheckout")}
          </button>
        </div>
      </div>
    );
  }

  if (isPhone && step === 2) {
    // "SathSuwā Pet Delivery Checkout cc.png": hero, the stepper card, Delivery details with an icon in each field,
    // then Continue to payment. The design's map + "Use my location" is left out: the shop delivers to the typed
    // address and the app has no reverse geocoding to fill it from a pin.
    const fieldBox = (invalid: boolean) => cn("flex min-h-[60px] items-center gap-3.5 rounded-[18px] border bg-[#f1f7f5] px-4 py-2 focus-within:border-[#156b55] focus-within:ring-2 focus-within:ring-[#156b55]/20 dark:bg-surface-secondary", invalid ? "border-danger" : "border-transparent dark:border-border");
    const fields: Array<{ id: string; icon: typeof User; label: string; key: "name" | "phone" | "address" | "city"; bad: boolean; props: Record<string, unknown> }> = [
      { id: "co-name", icon: User, label: tr("mnCoFullName"), key: "name", bad: touched && delivery.name.trim().length < 2, props: { autoComplete: "name", onInput: nameCaseOnInput } },
      { id: "co-phone", icon: Phone, label: tr("shPhone"), key: "phone", bad: touched && !phoneOk, props: { autoComplete: "tel", type: "tel", inputMode: "tel", placeholder: "0712345678" } },
      { id: "co-address", icon: House, label: tr("shAddress"), key: "address", bad: touched && delivery.address.trim().length < 5, props: { autoComplete: "street-address" } },
      { id: "co-city", icon: Building2, label: tr("shCity"), key: "city", bad: touched && delivery.city.trim().length < 2, props: { autoComplete: "address-level2" } },
    ];
    return (
      <div className="animate-in space-y-3.5">
        <CheckoutHead step={2} sub={tr("kkReviewConfirm")} />
        <PhoneStepper step={step} onGo={(s) => s < step && goStep(s)} />
        {error ? <p role="alert" className="rounded-xl bg-danger-light px-3 py-2.5 text-sm text-danger-fg">{error}</p> : null}
        <section className="rounded-[22px] bg-surface p-4 shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border">
          <h2 className="flex items-center gap-3 text-[min(4.3vw,18px)] font-bold text-[#13304a] dark:text-accent"><Truck className="h-7 w-7 text-[#156b55] dark:text-primary" strokeWidth={1.7} />{tr("shDeliveryDetails")}</h2>
          <div className="mt-3 space-y-3">
            {fields.map((f) => (
              <div key={f.id} className={fieldBox(f.bad)}>
                <f.icon aria-hidden="true" className="h-6 w-6 shrink-0 text-[#3a5468] dark:text-primary" strokeWidth={1.7} />
                <div className="min-w-0 flex-1">
                  <label htmlFor={f.id} className="block text-[12px] text-[#3a5468] dark:text-accent-muted">{f.label} <span className="text-danger-fg">*</span></label>
                  <input id={f.id} className="h-7 w-full min-w-0 bg-transparent text-[min(3.7vw,15px)] text-[#13304a] outline-none placeholder:text-[#8593a0] dark:text-accent" value={delivery[f.key]} onChange={(e) => setDelivery({ ...delivery, [f.key]: e.target.value })} aria-invalid={f.bad || undefined} {...f.props} />
                </div>
              </div>
            ))}
            <div>
              <label htmlFor="co-notes" className="mb-1 block text-[13px] font-medium text-[#13304a] dark:text-accent">{tr("shNotes")} <span className="text-[12px] font-normal text-[#3a5468] dark:text-accent-subtle">{tr("cdOptional")}</span></label>
              <textarea id="co-notes" rows={2} maxLength={300} className="w-full resize-none rounded-[14px] border border-[#dbe5e1] bg-surface px-3.5 py-2.5 text-[14px] text-[#13304a] outline-none placeholder:text-[#8593a0] focus:border-[#156b55] focus:ring-2 focus:ring-[#156b55]/20 dark:border-border dark:bg-surface-secondary dark:text-accent" value={delivery.notes} onChange={(e) => setDelivery({ ...delivery, notes: e.target.value })} placeholder={tr("shNotesPh")} />
            </div>
            {touched && !deliveryOk ? <p role="alert" className="text-sm text-danger-fg">{tr("shErrDelivery")}</p> : null}
            {settings ? <p className="flex items-start gap-2 rounded-[16px] bg-[#eef8f3] px-3.5 py-2.5 text-[12.5px]/[1.4] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted"><Info className="mt-px h-4 w-4 shrink-0 text-[#156b55] dark:text-primary" />{settings.deliveryFee === 0 ? tr("ppFreeDelivery") : tr("ppPerOrder").replace("{fee}", formatLKR(settings.deliveryFee, language))}</p> : null}
          </div>
        </section>
        <div className="grid grid-cols-[0.8fr_1.4fr] gap-2.5">
        <button type="button" onClick={() => goStep(1)} className="flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#156b55] bg-surface px-2 text-[min(3.6vw,15px)] font-semibold text-[#156b55] dark:border-primary dark:text-primary"><ArrowLeft className="h-[18px] w-[18px] shrink-0" />{tr("back")}</button>
        <button type="button" onClick={() => { setTouched(true); if (deliveryOk) goStep(3); }} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#156b55] px-4 text-[14px] font-semibold text-white shadow-[0_8px_18px_rgba(21,107,85,0.28)] dark:bg-primary dark:text-primary-fg">
          <span className="min-w-0 text-center leading-tight">{tr("mnCoToPayment")}</span><ArrowRight className="h-[18px] w-[18px] shrink-0" />
        </button>
        </div>
      </div>
    );
  }

  if (!isPhone && step === 1) {
    // Desktop cart ("SathSuwā Pet Shop Cart Dashboard i.png"): Back to Shop beside the floating controls, the banner
    // with the design's dog and cat, the items card (In Stock chip, quantity, line total, save / remove), "You may also
    // like" → the shop, the Order Summary with Proceed to Checkout, and a strip of the shop's real promises. The
    // design's "Fast Delivery · Island wide delivery" is replaced by the shop's actual delivery fee terms.
    const deskCard = "rounded-[24px] bg-surface shadow-[0_6px_26px_rgba(14,59,67,0.07)] dark:border dark:border-border";
    const freeNote = settings && settings.freeDeliveryOver > 0 ? tr("shAddForFree").replace("{amount}", formatLKR(Math.max(0, settings.freeDeliveryOver - subtotal), language)) : undefined;
    const deliveryTerms = !settings ? "—" : settings.deliveryFee === 0 ? tr("ppFreeDelivery") : tr("ppPerOrder").replace("{fee}", formatLKR(settings.deliveryFee, language));
    const promises: Array<{ icon: typeof Lock; title: string; body: string; onClick?: () => void }> = [
      { icon: ShieldCheck, title: tr("ppSecure"), body: tr("ppSecureSub") },
      { icon: Truck, title: tr("ppDelivery"), body: deliveryTerms },
      { icon: PawPrint, title: tr("ctSupport"), body: tr("ctSupportSub"), onClick: () => navigate("/pets?tab=shop&view=orders") },
      { icon: Heart, title: tr("ctHappy"), body: tr("ctHappySub") },
    ];
    return (
      <div className="animate-in space-y-5">
        {/* "SathSuwā Pet Shop Cart Dashboard i.png": Back to Shop sits in a tab cut out of the banner's top-left corner,
            and the banner is the design's own art (hearts, paws, hills). The design cuts the dog's head off at the top
            edge; the art (made by scratchpad `mui/comp_cart.py`) adds the rest of the head from `pets-cutout.png`, so the
            banner is clipped only at its sides and bottom and the head rises over the top edge. */}
        <section style={{ clipPath: "inset(-90px 0 0 0 round 0 0 24px 24px)" }} className="desk-banner-bg relative isolate flex min-h-[clamp(176px,12.4vw,200px)] items-center rounded-[24px] bg-gradient-to-r from-[#f1f9f5] via-[#ebf7f1] to-[#dff3ea] shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:from-surface dark:via-surface dark:to-surface-secondary lg:-mt-[44px]">
          <img src={cartDeskArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-[120.8%] w-auto max-w-[68%] select-none object-cover object-right-bottom [mask-image:linear-gradient(to_right,transparent,black_14%)] dark:opacity-55 max-xl:h-auto max-xl:w-[56%] max-xl:max-w-none" />
          <div className="absolute left-0 top-0 flex">
            <button type="button" onClick={() => navigate("/pets?tab=shop")} className="inline-flex h-[46px] items-center gap-2.5 rounded-br-[22px] pb-1 pl-1 pr-6 text-[17px] font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent bg-[#f2f9f7] dark:bg-surface-secondary">
              <ArrowLeft className="h-5 w-5" />{tr("ctBack")}
            </button>
            <span aria-hidden="true" className="h-[22px] w-[22px] [background:radial-gradient(circle_at_100%_100%,transparent_21.5px,#f2f9f7_22px)] dark:[background:radial-gradient(circle_at_100%_100%,transparent_21.5px,rgb(var(--color-surface-secondary))_22px)]" />
          </div>
          <span aria-hidden="true" className="absolute left-0 top-[46px] h-[22px] w-[22px] [background:radial-gradient(circle_at_100%_100%,transparent_21.5px,#f2f9f7_22px)] dark:[background:radial-gradient(circle_at_100%_100%,transparent_21.5px,rgb(var(--color-surface-secondary))_22px)]" />
          <div className="flex max-w-[56%] items-center gap-6 pb-5 pl-7 pr-3 pt-[58px] max-xl:max-w-[48%] max-xl:gap-4 max-xl:pl-5">
            <span aria-hidden="true" className="flex h-[80px] w-[80px] shrink-0 items-center justify-center rounded-[20px] bg-gradient-to-br from-[#25a882] to-[#156b55] text-white shadow-[0_8px_18px_rgba(17,96,74,0.28)]"><ShoppingCart className="h-10 w-10" strokeWidth={2} /></span>
            <div className="min-w-0">
              <h1 className="text-[clamp(26px,2.1vw,34px)]/[1.15] font-bold tracking-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{tr("coYourCart")}</h1>
              <p className="mt-1.5 text-[16px]/[1.4] text-[#3a5468] dark:text-accent-muted">{tr("ctSub")}</p>
            </div>
          </div>
        </section>

        {error ? <p role="alert" className="rounded-xl bg-danger-light px-4 py-3 text-sm text-danger-fg">{error}</p> : null}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(290px,0.6fr)]">
          <section className={cn(deskCard, "p-5 xl:p-6")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[22px] font-bold max-2xl:text-[20px] text-[#13304a] dark:text-accent">{tr("ctItemsIn").replace("{n}", String(itemCount))}</h2>
              <button type="button" onClick={async () => { if (await confirmAction({ title: tr("coClearQ"), confirmLabel: tr("coClearAll"), tone: "danger" })) clear(); }}
                className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[16px] font-medium text-[#dc2626] max-2xl:text-[15px] hover:bg-danger-light dark:text-danger-fg">
                <Trash2 className="h-5 w-5" />{tr("ctClear")}
              </button>
            </div>
            <ul className="mt-4 divide-y divide-[#edf2f0] rounded-[20px] border border-[#edf2f0] px-5 dark:divide-border dark:border-border">
              {rows.map(({ line, product }) => {
                const ok = product && product.stock > 0;
                const q = product ? Math.min(line.qty, product.stock) : line.qty;
                const max = product ? Math.min(MAX_PER_ITEM, product.stock) : 1;
                const isSaved = savedIds.includes(line.productId);
                return (
                  <li key={line.productId} className="flex items-center gap-5 py-4">
                    <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="h-[100px] w-[110px] shrink-0 overflow-hidden rounded-[16px] bg-[#f4f6f5] p-2 dark:bg-surface-secondary">
                      {product ? <ProductImage src={product.thumbnail} category={product.category} alt="" className="h-full w-full object-contain" /> : null}
                    </button>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-3">
                    <div className="min-w-[180px] flex-1">
                      <button type="button" disabled={!product} onClick={() => product && navigate(`/pets/shop/product/${product.id}`)} className="line-clamp-2 text-left text-[16px]/[1.35] text-[#13304a] max-2xl:text-[15px] hover:text-[#156b55] dark:text-accent">
                        {product ? productName(product, language) : tr("shUnavailable")}
                      </button>
                      {ok ? (
                        <>
                          <span className={cn("mt-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[13px]", line.qty > product!.stock || product!.stock <= 5 ? "bg-warning-light text-warning-fg" : "bg-[#eef6ea] text-[#156b55] dark:bg-success/15 dark:text-success-fg")}>
                            <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", product!.stock <= 5 ? "bg-[#e0a21b]" : "bg-[#5cb85c]")} />{product!.stock <= 5 ? tr("shOnlyLeft").replace("{n}", String(product!.stock)) : tr("ctInStock")}
                          </span>
                          <p className="mt-2 whitespace-nowrap text-[19px] font-bold tabular-nums text-[#13304a] dark:text-accent max-2xl:text-[17px]">{formatLKR(product!.price, language)}</p>
                        </>
                      ) : (
                        <p className="mt-1.5 text-[13px] font-medium text-danger-fg">{product ? tr("shOutOfStock") : tr("shUnavailable")}</p>
                      )}
                    </div>
                    <span className="ml-auto flex shrink-0 items-center gap-5">
                    {ok ? (
                      <span className="inline-flex h-11 shrink-0 items-center rounded-full border border-[#dbe5e1] bg-surface dark:border-border">
                        <button type="button" aria-label={tr("shLess")} disabled={q <= 1} onClick={() => setQty(line.productId, q - 1)} className="flex h-11 w-11 items-center justify-center text-[#13304a] disabled:opacity-40 dark:text-accent"><Minus className="h-[18px] w-[18px]" /></button>
                        <span className="min-w-[2.5ch] text-center text-[17px] font-medium tabular-nums text-[#13304a] dark:text-accent" aria-live="polite">{q}</span>
                        <button type="button" aria-label={tr("shMore")} disabled={q >= max} onClick={() => setQty(line.productId, q + 1)} className="flex h-11 w-11 items-center justify-center text-[#13304a] disabled:opacity-40 dark:text-accent"><Plus className="h-[18px] w-[18px]" /></button>
                      </span>
                    ) : null}
                    <span className="w-[120px] shrink-0 whitespace-nowrap text-right text-[19px] font-bold tabular-nums text-[#13304a] dark:text-accent max-2xl:w-[104px] max-2xl:text-[17px]">{ok ? formatLKR(product!.price * q, language) : ""}</span>
                    </span>
                    </div>
                    <span className="flex shrink-0 flex-col items-center gap-2">
                      <button type="button" aria-pressed={isSaved} aria-label={tr(isSaved ? "shUnsave" : "shSave")} onClick={() => toggleSaved(line.productId)} className="flex h-10 w-10 items-center justify-center rounded-full text-[#13304a] hover:bg-[#eef8f3] dark:text-accent"><Heart className={cn("h-[22px] w-[22px]", isSaved && "fill-[#156b55] text-[#156b55]")} /></button>
                      <button type="button" aria-label={tr("shRemove")} onClick={() => remove(line.productId)} className="flex h-10 w-10 items-center justify-center rounded-full text-[#dc2626] hover:bg-danger-light dark:text-danger-fg"><Trash2 className="h-[22px] w-[22px]" /></button>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-4 rounded-[18px] bg-[#eaf6f0] px-5 py-4 dark:bg-surface-secondary">
              <HeartHandshake aria-hidden="true" className="h-9 w-9 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.6} />
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-semibold text-[#13304a] dark:text-accent">{tr("ctMayLike")}</p>
                <p className="text-[14px] text-[#3a5468] dark:text-accent-muted">{tr("ctMayLikeSub")}</p>
              </div>
              <button type="button" onClick={() => navigate("/pets?tab=shop")} className="inline-flex h-11 items-center gap-2 rounded-full border border-[#c9ddd5] bg-surface px-5 text-[15px] font-medium text-[#13304a] hover:border-[#0f5545] dark:border-border dark:text-accent">
                {tr("ctViewSuggestions")}<ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>

          <aside className={cn(deskCard, "p-6 lg:sticky lg:top-6 max-xl:p-5")}>
            <h2 className="flex items-center gap-3 text-[22px] font-bold text-[#13304a] dark:text-accent"><Tag className="h-8 w-8 text-[#156b55] dark:text-primary" strokeWidth={1.8} />{tr("ctSummary")}</h2>
            <dl className="mt-5 space-y-4 text-[19px] max-2xl:text-[17px]">
              <div className="flex items-center justify-between gap-3"><dt className="text-[#3a5468] dark:text-accent-muted">{tr("shSubtotal")}</dt><dd className="whitespace-nowrap tabular-nums text-[#13304a] dark:text-accent">{formatLKR(subtotal, language)}</dd></div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-[#3a5468] dark:text-accent-muted">{tr("ctDeliveryFee")}{freeNote ? <span title={freeNote} aria-label={freeNote}><Info className="h-5 w-5" /></span> : null}</dt>
                <dd className="whitespace-nowrap tabular-nums text-[#13304a] dark:text-accent">{deliveryFee === 0 ? tr("shFree") : formatLKR(deliveryFee, language)}</dd>
              </div>
            </dl>
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#e3ebe8] pt-5 dark:border-border">
              <span className="text-[24px] font-bold text-[#13304a] dark:text-accent max-2xl:text-[21px]">{tr("shTotal")}</span>
              <span className="whitespace-nowrap text-[24px] font-bold tabular-nums text-[#13304a] dark:text-accent max-2xl:text-[21px]">{formatLKR(total, language)}</span>
            </div>
            <button type="button" disabled={!available.length} onClick={() => goStep(2)} className="mt-6 inline-flex min-h-[56px] w-full items-center justify-center gap-3 rounded-full bg-[#156b55] px-4 py-2 text-center text-[19px] font-semibold max-2xl:min-h-[54px] max-2xl:text-[17px] text-white shadow-[0_8px_18px_rgba(17,96,74,0.25)] transition hover:bg-[#0f5545] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary">
              <ShoppingBag className="h-6 w-6 shrink-0" />{tr("ctProceed")}<ArrowRight className="h-5 w-5 shrink-0" />
            </button>
            <button type="button" onClick={() => navigate("/pets?tab=shop")} className="mt-4 inline-flex min-h-[56px] w-full items-center justify-center gap-3 rounded-[16px] border border-[#c9ddd5] bg-surface px-4 py-2 text-center text-[18px] font-medium max-2xl:min-h-[50px] max-2xl:text-[16px] text-[#13304a] transition hover:border-[#0f5545] dark:border-border dark:text-accent">
              <Store className="h-6 w-6 text-[#156b55] dark:text-primary" />{tr("ctContinue")}
            </button>
          </aside>
        </div>

        <section className={cn(deskCard, "grid grid-cols-2 gap-y-4 px-6 py-5 lg:grid-cols-4 lg:divide-x lg:divide-[#e3ebe8] dark:lg:divide-border")}>
          {promises.map((p) => {
            const body = (
              <>
                <p.icon aria-hidden="true" className="h-9 w-9 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />
                <span className="min-w-0 text-left">
                  <span className="block text-[16px] font-medium text-[#13304a] dark:text-accent">{p.title}</span>
                  <span className="block text-[14px] text-[#3a5468] dark:text-accent-muted">{p.body}</span>
                </span>
              </>
            );
            return p.onClick
              ? <button key={p.title} type="button" onClick={p.onClick} className="flex items-center justify-center gap-4 px-4 hover:[&_span:first-child]:text-[#156b55]">{body}</button>
              : <div key={p.title} className="flex items-center justify-center gap-4 px-4">{body}</div>;
          })}
        </section>
      </div>
    );
  }

  // Card payment (PayHere note, or the test-mode card form) — used by the phone steps and the desktop Payment step.
  const cardBlock = settings ? (
    <>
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
    </>
  ) : null;

  if (isPhone && step === 3 && settings) {
    // "Pet Care Checkout Payment Screen.png": Payment Method as rows (bank transfer / card with its logos — the
    // design's "Cash on Delivery" is not offered), the secure note, then "Please pay LKR X" and the main button.
    const methodRow = (on: boolean, disabled: boolean, Icon: typeof CreditCard, title: string, body: string, onClick: () => void, extra?: React.ReactNode) => (
      <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={onClick}
        className={cn("flex w-full items-start gap-3 rounded-[20px] border-[1.5px] p-3.5 text-left disabled:opacity-50", on ? "border-[#156b55] bg-[#eef8f3] dark:border-primary dark:bg-primary/10" : "border-[#e3ece9] bg-surface dark:border-border")}>
        <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", on ? "bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg" : "bg-[#eef8f3] text-[#156b55] dark:bg-primary/15 dark:text-primary")}><Icon className="h-6 w-6" strokeWidth={1.8} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[min(3.8vw,15.5px)] font-semibold text-[#13304a] dark:text-accent">{title}</span>
          <span className="mt-0.5 block text-[12.5px]/[1.35] text-[#3a5468] dark:text-accent-muted">{body}</span>
          {extra}
        </span>
        <span aria-hidden="true" className={cn("mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", on ? "border-[#156b55] bg-[#156b55] text-white dark:border-primary dark:bg-primary" : "border-[#b9cdc6]")}>{on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}</span>
      </button>
    );
    return (
      <div className="animate-in space-y-3.5">
        <CheckoutHead step={3} sub={tr("kkPaySub")} />
        <PhoneStepper step={step} onGo={(s) => s < step && goStep(s)} />
        {error ? <p role="alert" className="rounded-xl bg-danger-light px-3 py-2.5 text-sm text-danger-fg">{error}</p> : null}
        <section className="rounded-[24px] bg-surface p-3.5 shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border">
          <h2 className="flex items-center gap-2.5 px-0.5 text-[min(4.2vw,17.5px)] font-bold text-[#13304a] dark:text-accent"><CreditCard className="h-6 w-6 text-[#156b55] dark:text-primary" strokeWidth={1.8} />{tr("kkPaymentMethod")}</h2>
          <div role="radiogroup" aria-label={tr("shPayment")} className="mt-3 space-y-2.5">
            {methodRow(method === "bank_transfer", !settings.bankReady, Landmark, tr("shBankTransfer"), settings.bankReady ? tr("shBankShort") : tr("shShopNotReady"), () => setMethod("bank_transfer"))}
            {methodRow(method === "card", !settings.cardTestMode && !settings.payhereEnabled, CreditCard, tr("shCardPayment"), settings.payhereEnabled ? tr("shPayhereShort") : tr("shCardShort"), () => setMethod("card"), <span className="mt-1.5 flex gap-1.5">{ACCEPTED_BRANDS.map((b) => <CardBrandLogo key={b} brand={b} className="h-5 w-8" />)}</span>)}
          </div>
          <p className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[#f1f7f5] px-3 py-2 text-center text-[12px] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted"><Lock className="h-4 w-4 shrink-0 text-[#13304a] dark:text-accent" />{tr("kkPaySecure")}</p>
        </section>
        <div className="space-y-4 [&>div]:rounded-[22px] [&>div]:bg-surface">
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

              {method === "card" ? cardBlock : null}
        </div>
        {/* Owner (Dec 3): no "Please pay LKR X to complete your order" box and no Back link — the total is on the
            next step and the stepper goes back. */}
        <button type="button" disabled={!paymentOk} onClick={() => goStep(4)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#156b55] px-4 text-[min(3.9vw,15px)] font-semibold text-white shadow-[0_8px_18px_rgba(21,107,85,0.28)] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary dark:text-primary-fg">
          {tr("kkContinueConfirm")}<ArrowRight className="h-[18px] w-[18px] shrink-0" />
        </button>
      </div>
    );
  }

  if (isPhone && step === 4) {
    // "SathSuwā Pet Order Confirmation.png": Delivery Address (+ Edit), Payment Method (+ Edit), Order Items with the
    // totals, the secure note, then Back | Confirm Order.
    const box = "rounded-[22px] bg-surface p-3.5 shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border";
    const edit = (to: Step) => <button type="button" onClick={() => goStep(to)} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#eef8f3] px-3 text-[12.5px] font-semibold text-[#156b55] dark:bg-primary/15 dark:text-primary"><Pencil className="h-3.5 w-3.5" />{tr("kkEdit")}</button>;
    const head = (Icon: typeof MapPin, title: string, to: Step) => (
      <div className="flex items-center justify-between gap-2"><h2 className="flex min-w-0 items-center gap-2.5 text-[min(4vw,16.5px)] font-bold text-[#13304a] dark:text-accent"><Icon className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.8} />{title}</h2>{edit(to)}</div>
    );
    return (
      <div className="animate-in space-y-3">
        <CheckoutHead step={4} title={tr("kkConfirmOrderTitle")} sub={tr("kkConfirmSub")} />
        <PhoneStepper step={step} onGo={(s) => s < step && goStep(s)} />
        {error ? <p role="alert" className="rounded-xl bg-danger-light px-3 py-2.5 text-sm text-danger-fg">{error}</p> : null}
        <section className={box}>
          {head(MapPin, tr("kkDeliveryAddress"), 2)}
          <div className="mt-2.5 flex items-start gap-3">
            <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-[#eef8f3] text-[#156b55] dark:bg-primary/15 dark:text-primary"><House className="h-7 w-7" strokeWidth={1.7} /></span>
            <div className="min-w-0 text-[13px]/[1.45] text-[#3a5468] dark:text-accent-muted">
              <p className="font-semibold text-[#13304a] dark:text-accent">{delivery.name} · {delivery.phone}</p>
              <p>{delivery.address}, {delivery.city}</p>
              {delivery.notes ? <p className="italic">“{delivery.notes}”</p> : null}
            </div>
          </div>
        </section>
        <section className={box}>
          {head(method === "card" ? CreditCard : Landmark, tr("kkPaymentMethod"), 3)}
          <div className="mt-2 text-[13px] text-[#3a5468] dark:text-accent-muted">
            {viaPayhere
              ? <p>{tr("shPayhereTitle")}</p>
              : method === "card"
              ? <p className="flex flex-wrap items-center gap-2"><CardBrandLogo brand={brand} /> {brand ? BRAND_NAMES[brand] : ""} •••• {digitsOnly(card.number).slice(-4)} <span className="text-xs text-warning-fg">({tr("shTestModeShort")})</span></p>
              : <p>{tr("shBankTransfer")} · {payLater ? tr("shReceiptLater") : tr("shReceiptAttached")}</p>}
          </div>
        </section>
        <section className={box}>
          <h2 className="flex items-center gap-2.5 text-[min(4vw,16.5px)] font-bold text-[#13304a] dark:text-accent"><ShoppingBag className="h-6 w-6 text-[#156b55] dark:text-primary" strokeWidth={1.8} />{tr("kkOrderItems").replace("{n}", String(itemCount))}</h2>
          <ul className="mt-2.5 space-y-3">
            {available.map((r) => (
              <li key={r.line.productId} className="flex items-center gap-3">
                <span className="h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-[#f6faf8] p-1 dark:bg-surface-secondary"><ProductImage src={r.product!.thumbnail} category={r.product!.category} alt="" className="h-full w-full object-contain" /></span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13.5px] font-medium text-[#13304a] dark:text-accent">{productName(r.product!, language)}</span>
                  <span className="text-[14px] font-bold text-[#156b55] dark:text-primary">{formatLKR(r.product!.price, language)}</span>
                </span>
                <span className="shrink-0 text-right text-[12.5px] text-[#3a5468] dark:text-accent-muted">{tr("kkQty").replace("{n}", String(qtyOf(r)))}<span className="block text-[13.5px] font-bold tabular-nums text-[#13304a] dark:text-accent">{formatLKR(r.product!.price * qtyOf(r), language)}</span></span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1.5 border-t border-[#e6eeeb] pt-3 text-[13px] text-[#3a5468] dark:border-border dark:text-accent-muted">
            <div className="flex justify-between gap-3"><dt>{tr("shSubtotal")}</dt><dd className="tabular-nums text-[#13304a] dark:text-accent">{formatLKR(subtotal, language)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="flex items-center gap-1.5"><Truck className="h-4 w-4" />{tr("ctDeliveryFee")}</dt><dd className="tabular-nums text-[#13304a] dark:text-accent">{deliveryFee === 0 ? tr("shFree") : formatLKR(deliveryFee, language)}</dd></div>
          </dl>
          <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[14px] bg-[#eef8f3] px-3.5 py-2.5 dark:bg-surface-secondary">
            <span className="text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("kkTotalAmount")}</span>
            <span className="text-[16px] font-bold tabular-nums text-[#13304a] dark:text-accent">{formatLKR(total, language)}</span>
          </div>
        </section>
        <p className="flex items-center gap-3 rounded-[20px] bg-[#eef8f3] px-3.5 py-2.5 text-[12.5px]/[1.35] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted">
          <ShieldCheck className="h-7 w-7 shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" />{tr("kkOrderSecure")}
        </p>
        <div className="grid grid-cols-[0.8fr_1.3fr] gap-2.5">
          <button type="button" disabled={busy} onClick={() => goStep(3)} className="flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#156b55] bg-surface px-2 text-[min(3.6vw,15px)] font-semibold text-[#156b55] dark:border-primary dark:text-primary"><ArrowLeft className="h-[18px] w-[18px] shrink-0" />{tr("back")}</button>
          <button type="button" disabled={busy || !available.length || !paymentOk || !deliveryOk} onClick={() => void submit()} className="flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-[#156b55] px-2 py-1 text-center text-[min(3.6vw,15px)] font-semibold leading-tight text-white shadow-[0_8px_18px_rgba(21,107,85,0.28)] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary dark:text-primary-fg">
            {busy ? <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin" /> : <Check className="h-[18px] w-[18px] shrink-0" />}{busy && method === "card" ? tr("shProcessing") : method === "card" && !viaPayhere ? tr("shPayNow") : tr("kkConfirmOrder")}
          </button>
        </div>
      </div>
    );
  }

  if (!isPhone && step >= 2) {
    // Desktop Delivery / Payment / Confirm ("SathSuwā Delivery Details Checkout m.png", "Pet Shop Payment Checkout m.png",
    // "Pet Store Order Confirmation Dashboard m.png"): the cart's banner art with each step's title, a white stepper card,
    // the step's card on the left and the Order Summary on the right. Confirm puts the stepper above a shorter banner
    // and Place Order in the summary. The design's address "locate" button is left out (the app can't turn a location
    // into a street address), and the security notes use the shop's own wording, not "industry-standard encryption".
    const deskCard = "rounded-[24px] bg-surface shadow-[0_6px_26px_rgba(14,59,67,0.07)] dark:border dark:border-border";
    const deliveryTerms = !settings ? "—" : settings.deliveryFee === 0 ? tr("ppFreeDelivery") : tr("ppPerOrder").replace("{fee}", formatLKR(settings.deliveryFee, language));
    const label = "mb-2 block text-[16px] font-medium text-[#13304a] max-2xl:text-[15px] dark:text-accent";
    const box = "flex h-[50px] items-center gap-3 rounded-[14px] border border-[#dbe5e1] bg-surface px-4 focus-within:border-[#156b55] focus-within:ring-2 focus-within:ring-[#156b55]/15 dark:border-border";
    const boxBad = "border-danger focus-within:border-danger focus-within:ring-danger/15";
    const inputCls = "h-full min-w-0 flex-1 bg-transparent text-[16px] text-[#13304a] outline-none placeholder:text-[#8a99a6] max-2xl:text-[15px] dark:text-accent";
    const icon = "h-5 w-5 shrink-0 text-[#3a5468] dark:text-accent-subtle";
    const primaryBtn = "inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full bg-[#156b55] px-9 py-2 text-center text-[16px] font-semibold text-white shadow-[0_8px_18px_rgba(17,96,74,0.25)] transition hover:bg-[#0f5545] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none max-2xl:text-[15px] dark:bg-primary dark:text-[#04211c]";
    const softBtn = "inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full bg-[#e3f3ec] px-8 py-2 text-[15px] font-medium text-[#13304a] transition hover:bg-[#d4ede2] disabled:opacity-50 dark:bg-surface-secondary dark:text-accent";
    const bad = (cond: boolean) => touched && cond;
    const readSlip = async (file?: File | null) => {
      if (!file) return;
      try { setSlip(await resizeImageFile(file, 1600, 0.82)); setError(null); } catch { setError(tr("vcslCertUnreadable")); }
    };
    const copyBank = async () => {
      if (!settings) return;
      const text = [settings.bankName, settings.accountName, settings.accountNumber, settings.branch].filter(Boolean).join("\n");
      try { await navigator.clipboard.writeText(text); toast({ title: tr("cdCopied"), variant: "success" }); } catch { toast({ title: tr("actionFailed"), variant: "error" }); }
    };
    const banner = (Icon: typeof Truck, title: string, sub: string, compact?: boolean) => (
      <section style={{ clipPath: "inset(-90px 0 0 0 round 24px)" }} className={cn("desk-banner-bg relative isolate flex items-center rounded-[24px] bg-gradient-to-r from-[#f1f9f5] via-[#ebf7f1] to-[#dff3ea] shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:from-surface dark:via-surface dark:to-surface-secondary", compact ? "min-h-[clamp(112px,7.8vw,130px)]" : "h-[clamp(106px,7.3vw,122px)]")}>
        <img src={cartDeskArt} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-[134%] w-auto max-w-[60%] select-none object-cover object-right-bottom [mask-image:linear-gradient(to_right,transparent,black_14%)] dark:opacity-55 max-xl:max-w-[50%]" />
        <div className="flex max-w-[56%] items-center gap-6 py-2.5 pl-8 pr-3 max-xl:max-w-[50%] max-xl:gap-4 max-xl:pl-5">
          <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center rounded-[20px] bg-[#d6efe4] text-[#156b55] dark:bg-primary/15 dark:text-primary", compact ? "h-[76px] w-[76px] rounded-full" : "h-[88px] w-[88px] rounded-[22px]")}><Icon className={compact ? "h-10 w-10" : "h-12 w-12"} strokeWidth={2} /></span>
          <div className="min-w-0">
            <h1 className="text-[clamp(25px,2vw,33px)]/[1.15] font-bold tracking-tight text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">{title}</h1>
            <p className="mt-1 text-[16px]/[1.4] text-[#3a5468] max-2xl:text-[15px] dark:text-accent-muted">{sub}</p>
          </div>
        </div>
      </section>
    );
    const backTop = (text: string, onClick: () => void) => (
      <button type="button" onClick={onClick} className="inline-flex min-h-[40px] items-center gap-2.5 py-2 pr-3 text-[16px] font-medium text-[#13304a] hover:text-[#156b55] dark:text-accent lg:-mt-[53px]">
        <ArrowLeft className="h-5 w-5" />{text}
      </button>
    );
    const stepper = <DeskStepper step={step} plain={step === 4} onGo={(s) => s < step && goStep(s)} />;
    // The three PNGs draw the summary a little differently: Delivery has no subtotal and a plain Total row with
    // "×1" under each price, Payment puts "×1" before the price, Confirm shows "Qty: 1" under the name and a tinted
    // Total with Place Order. None of them repeats the free-delivery hint (the cart shows it).
    const summary = (
      <aside className={cn(deskCard, "p-6 max-xl:p-5")}>
        <h2 className="flex items-center gap-3 text-[22px] font-bold text-[#13304a] max-2xl:text-[20px] dark:text-accent">
          {step === 4 ? <ShoppingCart className="h-7 w-7 text-[#156b55] dark:text-primary" strokeWidth={1.8} /> : <ShoppingBag className="h-8 w-8 text-[#156b55] dark:text-primary" strokeWidth={1.8} />}{tr("ctSummary")}
        </h2>
        <ul className="mt-4 divide-y divide-[#edf2f0] border-t border-[#edf2f0] dark:divide-border dark:border-border">
          {available.map((r) => (
            <li key={r.line.productId} className="flex items-start gap-3.5 py-3">
              <span className={cn("shrink-0 overflow-hidden rounded-[14px] bg-[#f4f6f5] p-1.5 dark:bg-surface-secondary", step === 4 ? "h-[68px] w-[68px]" : "h-[62px] w-[62px]")}><ProductImage src={r.product!.thumbnail} category={r.product!.category} alt="" className="h-full w-full object-contain" /></span>
              <span className="min-w-0 flex-1 pt-0.5">
                <span className={cn("line-clamp-2 text-[#13304a] dark:text-accent", step === 4 ? "text-[16.5px]/[1.35] max-2xl:text-[15px]" : "text-[14.5px]/[1.35]")}>{productName(r.product!, language)}</span>
                {step === 4 ? <span className="mt-1 block text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr("cdQty").replace("{n}", String(qtyOf(r)))}</span> : null}
              </span>
              {step === 3 ? <span className="shrink-0 pt-0.5 text-[13px] text-[#3a5468] dark:text-accent-subtle">×{qtyOf(r)}</span> : null}
              <span className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
                <span className={cn("whitespace-nowrap font-semibold tabular-nums text-[#13304a] dark:text-accent", step === 4 ? "text-[16px]" : "text-[15px]")}>{formatLKR(r.product!.price * qtyOf(r), language)}</span>
                {step === 2 ? <span className="rounded-full bg-[#f1f5f4] px-2 text-[12px] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-subtle">×{qtyOf(r)}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        <dl className={cn("space-y-2.5 border-t border-[#edf2f0] pt-4 max-2xl:text-[15px] dark:border-border", step === 3 ? "text-[17px]" : "text-[16px]")}>
          {step !== 2 && <div className="flex items-center justify-between gap-3"><dt className="text-[#3a5468] dark:text-accent-muted">{tr("shSubtotal")}</dt><dd className="whitespace-nowrap tabular-nums text-[#13304a] dark:text-accent">{formatLKR(subtotal, language)}</dd></div>}
          <div className={cn("flex items-center justify-between gap-3", step === 4 && "text-[14.5px]")}>
            <dt className="flex items-center gap-2 text-[#3a5468] dark:text-accent-muted"><Truck className="h-5 w-5" />{tr("ctDeliveryFee")}</dt>
            <dd className="whitespace-nowrap tabular-nums text-[#13304a] dark:text-accent">{deliveryFee === 0 ? tr("shFree") : formatLKR(deliveryFee, language)}</dd>
          </div>
        </dl>
        {step === 2 ? (
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-[21px] font-bold text-[#13304a] max-2xl:text-[19px] dark:text-accent">{tr("shTotal")}</span>
            <span className="whitespace-nowrap text-[23px] font-bold tabular-nums text-[#156b55] max-2xl:text-[21px] dark:text-primary">{formatLKR(total, language)}</span>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-[16px] bg-[#eaf6f0] px-4 py-3 dark:bg-surface-secondary">
            <span className="text-[21px] font-bold text-[#13304a] max-2xl:text-[19px] dark:text-accent">{tr("shTotal")}</span>
            <span className="whitespace-nowrap text-[23px] font-bold tabular-nums text-[#13304a] max-2xl:text-[21px] dark:text-primary">{formatLKR(total, language)}</span>
          </div>
        )}
        {step === 4 ? (
          <button type="button" disabled={busy || !available.length || !paymentOk || !deliveryOk} onClick={() => void submit()} className={cn(primaryBtn, "mt-4 min-h-[56px] w-full text-[19px] max-2xl:text-[17px]")}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-6 w-6" strokeWidth={2.5} />}
            {busy && method === "card" ? tr("shProcessing") : method === "card" ? tr("cdPayPlace").replace("{amount}", formatLKR(total, language)) : tr("cdPlace")}
          </button>
        ) : (
          <div className="mt-4 flex items-center gap-4 rounded-[18px] bg-[#eef8f3] px-5 py-3.5 dark:bg-surface-secondary">
            <ShieldCheck aria-hidden="true" className="h-10 w-10 shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" strokeWidth={1.6} />
            <span className="min-w-0">
              <span className="block text-[14.5px] font-semibold text-[#156b55] dark:text-primary">{tr("ppSecure")}</span>
              <span className="block text-[13.5px] text-[#3a5468] dark:text-accent-muted">{tr("ppSecureSub")}</span>
            </span>
          </div>
        )}
      </aside>
    );

    return (
      <div className="animate-in">
        {step === 4 ? (
          <div className="flex flex-col items-start [&>*:not(:first-child)]:w-full">
            {backTop(tr("cdBackPayment"), () => goStep(3))}
            <div className="-mt-1">{stepper}</div>
            <div className="mt-3">{banner(BadgeCheck, tr("cdConfTitle"), tr("cdConfSub"), true)}</div>
          </div>
        ) : (
          <div className="flex flex-col items-start [&>*:not(:first-child)]:w-full">
            {backTop(tr("ctBack"), () => navigate("/pets?tab=shop"))}
            <div className="mt-1">{banner(step === 2 ? ShoppingCart : CreditCard, tr(step === 2 ? "cdDelTitle" : "shPayment"), tr(step === 2 ? "cdDelSub" : "cdPaySub"))}</div>
            <div className="mt-1.5">{stepper}</div>
          </div>
        )}

        <div className={cn("grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.5fr)]", step === 4 ? "mt-6" : "mt-3.5")}>
          <div className="min-w-0 space-y-5">
            {error ? <p role="alert" className="rounded-xl bg-danger-light px-4 py-3 text-sm text-danger-fg">{error}</p> : null}

            {step === 2 && (
              <section className={cn(deskCard, "p-6 max-xl:p-5")}>
                <div className="flex items-center gap-4">
                  <Truck aria-hidden="true" className="h-11 w-11 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />
                  <div className="min-w-0">
                    <h2 className="text-[22px] font-bold text-[#13304a] max-2xl:text-[20px] dark:text-accent">{tr("cdDelInfo")}</h2>
                    <p className="text-[15px] text-[#3a5468] dark:text-accent-muted">{tr("cdDelInfoSub")}</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-x-6 gap-y-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="cd-name" className={label}>{tr("cdFullName")} *</label>
                    <div className={cn(box, bad(delivery.name.trim().length < 2) && boxBad)}><User aria-hidden="true" className={icon} /><input id="cd-name" className={inputCls} onInput={nameCaseOnInput} value={delivery.name} onChange={(e) => setDelivery({ ...delivery, name: e.target.value })} autoComplete="name" aria-invalid={bad(delivery.name.trim().length < 2) || undefined} /></div>
                  </div>
                  <div>
                    <label htmlFor="cd-phone" className={label}>{tr("cdPhone")} *</label>
                    <div className={cn(box, bad(!phoneOk) && boxBad)}><Phone aria-hidden="true" className={icon} /><input id="cd-phone" type="tel" inputMode="tel" className={inputCls} value={delivery.phone} onChange={(e) => setDelivery({ ...delivery, phone: e.target.value })} autoComplete="tel" placeholder="0712345678" aria-invalid={bad(!phoneOk) || undefined} /></div>
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="cd-address" className={label}>{tr("cdAddress")} *</label>
                    <div className={cn(box, bad(delivery.address.trim().length < 5) && boxBad)}><MapPin aria-hidden="true" className={icon} /><input id="cd-address" className={inputCls} value={delivery.address} onChange={(e) => setDelivery({ ...delivery, address: e.target.value })} autoComplete="street-address" aria-invalid={bad(delivery.address.trim().length < 5) || undefined} /></div>
                  </div>
                  <div>
                    <label htmlFor="cd-city" className={label}>{tr("cdCity")} *</label>
                    <div className={cn(box, bad(delivery.city.trim().length < 2) && boxBad)}><Building2 aria-hidden="true" className={icon} /><input id="cd-city" className={inputCls} value={delivery.city} onChange={(e) => setDelivery({ ...delivery, city: e.target.value })} autoComplete="address-level2" aria-invalid={bad(delivery.city.trim().length < 2) || undefined} /></div>
                  </div>
                  <div>
                    <label htmlFor="cd-notes" className={label}>{tr("cdNotes")} <span className="font-normal text-[#3a5468] dark:text-accent-subtle">{tr("cdOptional")}</span></label>
                    <div className={box}><Pencil aria-hidden="true" className={icon} /><input id="cd-notes" maxLength={300} className={inputCls} value={delivery.notes} onChange={(e) => setDelivery({ ...delivery, notes: e.target.value })} placeholder={tr("cdNotesPh")} /></div>
                  </div>
                </div>
                {touched && !deliveryOk ? <p role="alert" className="mt-4 text-sm text-danger-fg">{tr("shErrDelivery")}</p> : null}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <button type="button" onClick={() => goStep(1)} className={softBtn}><ArrowLeft className="h-5 w-5" />{tr("cdBackCart")}</button>
                  <button type="button" onClick={() => { setTouched(true); if (deliveryOk) goStep(3); }} className={primaryBtn}>{tr("cdToPayment")}<ArrowRight className="h-5 w-5" /></button>
                </div>
              </section>
            )}

            {step === 3 && settings && (
              <>
                <section className={cn(deskCard, "px-6 pb-5 pt-5 max-xl:p-5")}>
                  <h2 className="flex items-center gap-3 text-[21px] font-bold text-[#13304a] max-2xl:text-[19px] dark:text-accent"><CreditCard className="h-7 w-7 text-[#156b55] dark:text-primary" strokeWidth={1.8} />{tr("cdPayMethod")}</h2>
                  <div role="radiogroup" aria-label={tr("cdPayMethod")} className="mt-3.5 grid gap-4 xl:grid-cols-2">
                    <DeskMethod active={method === "bank_transfer"} disabled={!settings.bankReady} icon={Landmark} title={tr("shBankTransfer")} body={settings.bankReady ? tr("cdBankDesc") : tr("shShopNotReady")} onClick={() => setMethod("bank_transfer")} />
                    <DeskMethod active={method === "card"} disabled={!settings.cardTestMode && !settings.payhereEnabled} icon={CreditCard} title={tr("shCardPayment")} body={settings.payhereEnabled ? tr("shPayhereShort") : tr("shCardShort")} onClick={() => setMethod("card")} extra={<span className="mt-2.5 flex gap-2">{ACCEPTED_BRANDS.map((b) => <CardBrandLogo key={b} brand={b} className="h-6 w-10" />)}</span>} />
                  </div>

                  {method === "bank_transfer" && settings.bankReady && (
                    <div className="mt-3.5 space-y-3">
                      <div className="rounded-[18px] bg-[#eaf6f0] px-4 py-2.5 dark:bg-surface-secondary">
                        <div className="flex items-center justify-between gap-3">
                          <p className="flex items-center gap-2.5 text-[15.5px] font-semibold text-[#13304a] dark:text-accent"><Info aria-hidden="true" className="h-[22px] w-[22px] fill-[#156b55] text-white dark:fill-primary dark:text-surface" />{tr("shPayInto").replace("{amount}", formatLKR(total, language))}</p>
                          <button type="button" onClick={() => void copyBank()} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-surface px-3 text-[14px] font-medium text-[#13304a] shadow-[0_2px_6px_rgba(14,59,67,0.08)] hover:text-[#156b55] dark:text-accent"><Copy className="h-4 w-4" />{tr("cdCopy")}</button>
                        </div>
                        <dl className="mt-2 divide-y divide-[#edf2f0] overflow-hidden rounded-[10px] bg-surface text-[14px] dark:divide-border xl:mr-[112px]">
                          {([[tr("shBank"), settings.bankName], [tr("shAccountName"), settings.accountName], [tr("shAccountNumber"), settings.accountNumber], ...(settings.branch ? [[tr("shBranch"), settings.branch]] : [])] as Array<[string, string]>).map(([k, v]) => (
                            <div key={k} className="flex items-center justify-between gap-4 px-4 py-[3px]"><dt className="text-[#3a5468] dark:text-accent-muted">{k}</dt><dd className="text-right font-semibold tabular-nums text-[#13304a] dark:text-accent">{v}</dd></div>
                          ))}
                        </dl>
                        <p className="mt-2 flex items-start gap-2.5 text-[13.5px] text-[#3a5468] dark:text-accent-muted"><CircleAlert aria-hidden="true" className="h-5 w-5 shrink-0 fill-[#f0a92e] text-white dark:text-surface" />{tr("shRefBeforeOrder")}</p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        {!payLater ? <p className={cn(label, "mb-0")}>{tr("cdUpload")} *</p> : <span />}
                        <label className="flex cursor-pointer items-center gap-2 text-[13.5px] text-[#3a5468] dark:text-accent-muted">
                          <input type="checkbox" checked={payLater} onChange={(e) => setPayLater(e.target.checked)} className="h-4 w-4 accent-[#156b55]" />
                          <span>{tr("shPayLaterOption").replace("{days}", String(settings.paymentDays))}</span>
                        </label>
                      </div>
                      {!payLater && (
                        <div className="!mt-2">
                          {slip ? (
                            <div className="relative overflow-hidden rounded-[16px] border border-[#dbe5e1] dark:border-border">
                              <img src={slip} alt={tr("shSlipPhoto")} className="max-h-56 w-full bg-surface-secondary object-contain" />
                              <button type="button" aria-label={tr("removeImage")} onClick={() => setSlip(null)} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface/90 text-danger-fg shadow"><X className="h-4 w-4" /></button>
                            </div>
                          ) : (
                            <label
                              htmlFor="cd-slip"
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => { e.preventDefault(); void readSlip(e.dataTransfer.files?.[0]); }}
                              className="flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[14px] border-2 border-dashed border-[#cfe0d9] px-4 py-2.5 text-center hover:border-[#0f5545] hover:bg-[#f3fbf7] dark:border-border-strong dark:hover:bg-primary/5"
                            >
                              <span className="flex items-center gap-3 text-[13.5px] text-[#13304a] dark:text-accent"><UploadCloud aria-hidden="true" className="h-7 w-7 shrink-0 text-[#13304a] dark:text-accent" strokeWidth={1.6} />{tr("cdDrop")}</span>
                              <span className="text-[12px] text-[#3a5468] dark:text-accent-subtle">{tr("cdFormats")}</span>
                            </label>
                          )}
                          <input id="cd-slip" type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void readSlip(f); }} />
                          {slip ? (
                            <div className="mt-4 max-w-md">
                              <label htmlFor="cd-ref" className={label}>{tr("shReference")}</label>
                              <div className={box}><input id="cd-ref" className={inputCls} value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} /></div>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}

                  {method === "card" ? <div className="mt-5">{cardBlock}</div> : null}
                </section>
                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <button type="button" onClick={() => goStep(2)} className={cn(softBtn, "min-h-[46px]")}><ArrowLeft className="h-5 w-5" />{tr("cdBackDelivery")}</button>
                  <button type="button" disabled={!paymentOk} onClick={() => goStep(4)} className={cn(primaryBtn, "min-h-[46px] px-10")}>{tr("cdToConfirm")}<ArrowRight className="h-5 w-5" /></button>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <section className={cn(deskCard, "p-6 max-xl:p-5")}>
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-3.5 text-[19px] font-semibold text-[#13304a] dark:text-accent"><MapPin className="h-7 w-7 fill-[#156b55] text-white dark:fill-primary dark:text-surface" />{tr("cdDelTitle")}</h2>
                    <button type="button" onClick={() => goStep(2)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[16px] font-medium text-[#156b55] hover:bg-[#eef8f3] dark:text-primary"><Pencil className="h-4 w-4" />{tr("edit")}</button>
                  </div>
                  <ul className="mt-3 space-y-3 pl-1 text-[16.5px] text-[#13304a] max-2xl:text-[15px] dark:text-accent">
                    <li className="flex items-center gap-3.5"><User aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{delivery.name}</li>
                    <li className="flex items-center gap-3.5"><Phone aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{delivery.phone}</li>
                    <li className="flex items-start gap-3.5"><MapPin aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" /><span className="[overflow-wrap:anywhere]">{delivery.address}, {delivery.city}</span></li>
                  </ul>
                </section>

                <section className={cn(deskCard, "relative p-6 max-xl:p-5")}>
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-3.5 text-[19px] font-semibold text-[#13304a] dark:text-accent">{method === "card" ? <CreditCard className="h-7 w-7 text-[#156b55] dark:text-primary" /> : <Landmark className="h-7 w-7 text-[#156b55] dark:text-primary" />}{tr("cdPayMethod")}</h2>
                    
                  </div>
                  <div className="mt-3 flex items-center gap-4 rounded-[14px] bg-[#f1f8f5] py-3 pl-4 pr-36 dark:bg-surface-secondary">
                    <BadgeCheck aria-hidden="true" className="h-7 w-7 shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" />
                    <div className="min-w-0">
                      {viaPayhere ? (
                        <p className="text-[16px] font-semibold text-[#13304a] dark:text-accent">{tr("shPayhereTitle")}</p>
                      ) : method === "card" ? (
                        <p className="flex flex-wrap items-center gap-2 text-[16px] font-semibold text-[#13304a] dark:text-accent"><CardBrandLogo brand={brand} /> {brand ? BRAND_NAMES[brand] : ""} •••• {digitsOnly(card.number).slice(-4)} <span className="text-xs font-normal text-warning-fg">({tr("shTestModeShort")})</span></p>
                      ) : (
                        <>
                          <p className="text-[15.5px] font-semibold text-[#13304a] dark:text-accent">{tr("shBankTransfer")}</p>
                          <p className="text-[14.5px] text-[#3a5468] first-letter:uppercase dark:text-accent-muted">{payLater ? tr("shReceiptLater") : tr("shReceiptAttached")}</p>
                        </>
                      )}
                    </div>
                    <span aria-hidden="true" className="absolute right-8 top-1/2 flex h-[104px] w-[104px] -translate-y-1/2 items-center justify-center rounded-full bg-[#e6f4ee] text-[#2f6f9f] dark:bg-primary/10 dark:text-primary">
                      {method === "card" ? <CreditCard className="h-14 w-14" strokeWidth={1.5} /> : <Landmark className="h-14 w-14" strokeWidth={1.5} />}
                      <span className="absolute bottom-1 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#156b55] text-white ring-[3px] ring-white dark:ring-surface"><Check className="h-4 w-4" strokeWidth={3} /></span>
                    </span>
                  </div>
                </section>

                <section className={cn(deskCard, "p-6 max-xl:p-5")}>
                  <label htmlFor="cd-onotes" className="flex items-center gap-3.5 text-[19px] font-semibold text-[#13304a] dark:text-accent"><NotebookPen className="h-7 w-7 text-[#156b55] dark:text-primary" strokeWidth={1.8} />{tr("cdOrderNotes")} <span className="text-[16px] font-normal text-[#3a5468] dark:text-accent-subtle">{tr("cdOptional")}</span></label>
                  <div className={cn(box, "mt-3 bg-[#f6f9f8] dark:bg-surface-secondary")}><input id="cd-onotes" maxLength={300} className={inputCls} value={delivery.notes} onChange={(e) => setDelivery({ ...delivery, notes: e.target.value })} placeholder={tr("cdOrderNotesPh")} /></div>
                </section>

                <button type="button" disabled={busy} onClick={() => goStep(2)} className={cn(softBtn, "min-h-[54px] border border-[#156b55] bg-surface px-8 text-[17px] dark:border-primary")}><ArrowLeft className="h-5 w-5" />{tr("cdBackDelivery")}</button>
              </>
            )}
          </div>

          <div className="space-y-5">
            {summary}
            {step === 4 && (
              <div className="grid grid-cols-3 items-center gap-2 rounded-[18px] bg-[#eaf6f0] px-3 py-3 text-[13px] text-[#13304a] dark:bg-surface-secondary dark:text-accent-muted">
                <span className="flex items-center justify-center gap-1.5 text-center"><ShieldCheck className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("ppSecure")}</span>
                <span title={deliveryTerms} className="flex items-center justify-center gap-1.5 text-center"><Truck className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("ppDelivery")}</span>
                <button type="button" onClick={() => navigate("/pets?tab=shop&view=orders")} className="flex items-center justify-center gap-1.5 text-center hover:text-[#156b55]"><Headset className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("ctSupport")}</button>
              </div>
            )}
          </div>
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
          <h2 className="mb-4 text-lg font-bold text-[#13304a] dark:text-accent">{tr(stepTitle)}</h2>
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

              {method === "card" ? cardBlock : null}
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
          <h3 className="font-bold text-[#13304a] dark:text-accent">{tr("shOrderSummary")}</h3>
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

/** Phones: the design's top band — the cart mark, "Checkout" and the step's line beside the dog and cat, under the
 *  floating header ("SathSuwā Pet Checkout Screen cc.png"). */
function CheckoutHead({ title, sub, step = 2 }: { title?: string; sub?: string; step?: Step }) {
  const { tr } = useShopTr();
  // Each step has the design's own top picture (cart / delivery / payment / confirm); the words are set live.
  const [art, height] = ({ 1: [cartHeroArt, 37.56], 2: [deliveryHeroArt, 39.55], 3: [paymentHeroArt, 39.67], 4: [confirmHeroArt, 34.62] } as const)[step];
  return (
    <PhoneArtHero
      art={art}
      height={height}
      clear={50}
      stroke={false}
      icon={step === 1 ? <ShoppingCart className="h-[1.15em] w-[1.15em] text-[#13304a] dark:text-accent" strokeWidth={2} /> : null}
      title={title ?? tr("coTitle")}
      subtitle={sub ?? tr("coSub")}
      titleClass={step === 4 ? "text-[min(5vw,21px)]/[1.15]" : "text-[min(6vw,24px)]/[1.12]"}
      subtitleClass="!text-[12px]/[1.35]"
    />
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
            {i < steps.length - 1 && <span aria-hidden="true" className={cn("absolute left-1/2 top-[18px] h-[2px] w-full", done ? "bg-[#156b55]" : "bg-[#d6ece2] dark:bg-border")} />}
            <button type="button" disabled={!done} onClick={() => onGo(n)} aria-current={current ? "step" : undefined} aria-label={tr(key)} className="relative flex w-full min-w-0 flex-col items-center gap-1 disabled:cursor-default">
              <span className={cn(
                "relative flex h-9 w-9 items-center justify-center rounded-full",
                current ? "bg-[#156b55] text-white shadow-[0_4px_10px_rgba(27,138,107,0.3)] dark:bg-primary"
                  : done ? "bg-[#156b55] text-white dark:bg-primary"
                  : "border border-[#d6ece2] bg-[#f0f9f4] text-[#156b55] dark:border-border dark:bg-surface-secondary dark:text-primary",
              )}>
                <Icon className="h-5 w-5" strokeWidth={1.9} />
                {done && <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[#156b55] ring-1 ring-[#156b55]"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>}
              </span>
              <span className={cn("max-w-full truncate px-0.5", language === "en" ? "text-[11.5px]" : "text-xs", current ? "font-semibold text-[#13304a] dark:text-accent" : "text-[#3a5468] dark:text-accent-subtle")}>{tr(key)}</span>
              <span aria-hidden="true" className={cn("h-[3px] w-10 rounded-full", current ? "bg-[#156b55] dark:bg-primary" : "bg-transparent")} />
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

/** Desktop stepper from the checkout PNGs: solid green circles for done and current steps (done ones carry a small
 *  check), a white ringed circle for steps still to come, joined by a line that is green up to the current step.
 *  `plain` drops the white card (the Confirm design draws the stepper straight on the page). */
function DeskStepper({ step, plain, onGo }: { step: Step; plain?: boolean; onGo: (s: Step) => void }) {
  const { tr } = useShopTr();
  const steps: Array<[Step, string, typeof ShoppingCart]> = [[1, "shStepCart", ShoppingCart], [2, "shStepDelivery", Truck], [3, "shStepPayment", CreditCard], [4, "coStepConfirm", CircleCheck]];
  return (
    <ol className={cn("flex items-start px-4 pb-2.5 pt-3", !plain && "rounded-[24px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.06)] dark:border dark:border-border")}>
      {steps.map(([n, key, Icon], i) => {
        const done = n < step;
        const current = n === step;
        const reached = n <= step;
        return (
          <li key={n} className="relative flex min-w-0 flex-1 flex-col items-center">
            {i < steps.length - 1 && <span aria-hidden="true" className={cn("absolute left-1/2 top-[22px] h-[3px] w-full", n < step ? "bg-[#156b55] dark:bg-primary" : "bg-[#dcebe5] dark:bg-border")} />}
            <button type="button" disabled={!done} onClick={() => onGo(n)} aria-current={current ? "step" : undefined} className="relative flex flex-col items-center gap-2 disabled:cursor-default">
              <span className={cn(
                "relative flex h-11 w-11 items-center justify-center rounded-full",
                reached ? "bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "border-2 border-[#dcebe5] bg-surface text-[#6b7f8c] dark:border-border dark:text-accent-subtle",
                current && "shadow-[0_0_0_5px_rgba(17,96,74,0.14)]",
              )}>
                {done && n === 1 && step === 2 ? <Check className="h-5 w-5" strokeWidth={3} /> : <Icon className="h-5 w-5" strokeWidth={2} />}
                {done && !(n === 1 && step === 2) && <span className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#156b55] text-white ring-2 ring-white dark:ring-surface"><Check className="h-3 w-3" strokeWidth={3} /></span>}
              </span>
              <span className={cn("max-w-full truncate px-1 text-[16px] max-2xl:text-[15px]", current ? "font-semibold text-[#13304a] dark:text-accent" : "text-[#3a5468] dark:text-accent-subtle")}>{tr(key)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** A payment method as the Payment PNG draws it: icon tile, title, text, and a check (chosen) or an empty ring. */
function DeskMethod({ active, disabled, icon: Icon, title, body, onClick, extra }: { active: boolean; disabled?: boolean; icon: typeof CreditCard; title: string; body: string; onClick: () => void; extra?: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative flex items-start gap-4 rounded-[18px] border-2 px-4 py-3.5 pr-11 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-[#156b55] bg-[#f1f9f5] dark:border-primary dark:bg-primary/5" : "border-[#e3ece8] bg-surface hover:border-[#0f5545]/40 dark:border-border",
      )}
    >
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#dcf1e8] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Icon className="h-7 w-7" strokeWidth={1.8} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold capitalize text-[#13304a] dark:text-accent">{title}</span>
        <span className="mt-1 block text-[14px]/[1.45] text-[#3a5468] dark:text-accent-muted">{body}</span>
        {extra}
      </span>
      <span className={cn("absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full", active ? "bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "border-2 border-[#c9d6d1] dark:border-border-strong")}>{active && <Check className="h-4 w-4" strokeWidth={3} />}</span>
    </button>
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
  const isPhone = useIsPhone();
  const [paying, setPaying] = useState(false);
  const payhere = order.gateway === "payhere";
  const kind = order.status === "paid" ? "confirmed" : order.status === "payment_submitted" ? "receipt" : order.status === "awaiting_payment" ? "pay" : "other";
  async function payNow() {
    setPaying(true);
    try {
      goToPayhere(await retryPayhere(order.id, { email: await payhereEmail(), ...payhereBases() }));
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof ShopError && err.code === "payhere_domain" ? tr("h1PayhereDomain") : err instanceof Error ? err.message : undefined, variant: "error" });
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
          <h2 className="mt-4 text-2xl font-bold text-[#13304a] dark:text-accent">{tr(cancelled ? "shPayhereNotPaid" : "shPayhereWaiting")}</h2>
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
  if (isPhone) {
    // "SathSuwā Order Success Screen.png": the check with its rays, the title, the design's dog and cat, the order
    // number with its real status, the date, the items, then Back to Home / View My Orders. The design's
    // "Estimated delivery" and "email sent" lines are replaced by what the app really does (in-app notice).
    const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
    const when = new Date(order.createdAt);
    const box = "rounded-[22px] bg-surface p-3.5 shadow-[0_6px_20px_rgba(14,59,67,0.07)] dark:border dark:border-border";
    return (
      <div className="animate-in space-y-3">
        <div className="text-center">
          <span className="relative mx-auto flex h-[72px] w-[72px] items-center justify-center">
            {Array.from({ length: 8 }, (_, i) => <span key={i} aria-hidden="true" className="absolute left-1/2 top-1/2 h-2.5 w-[3px] -translate-x-1/2 rounded-full bg-[#1d9a63]/70" style={{ transform: `rotate(${i * 45}deg) translateY(-40px)` }} />)}
            <span className={cn("flex h-[60px] w-[60px] items-center justify-center rounded-full text-white shadow-[0_8px_18px_rgba(21,107,85,0.3)]", kind === "pay" ? "bg-[#d97706]" : "bg-gradient-to-b from-[#25a882] to-[#156b55]")}>
              {kind === "pay" ? <Clock className="h-8 w-8" /> : <Check className="h-9 w-9" strokeWidth={3} />}
            </span>
          </span>
          <h1 className="mt-2 text-[min(5.2vw,21px)] font-extrabold text-[#13304a] dark:text-accent">{tr(kind === "confirmed" ? "shPlacedConfirmed" : kind === "receipt" ? "shPlacedReceipt" : kind === "pay" ? "shPlacedPay" : "kkOrderPlacedTitle")}</h1>
          <p className="mt-1 text-[13.5px] font-medium text-[#3a5468] dark:text-accent">{tr("kkThanksShopping")}</p>
          <p className="mx-auto mt-0.5 max-w-[22rem] text-[12.5px]/[1.4] text-[#3a5468] dark:text-accent-muted">{tr(kind === "confirmed" ? "shPlacedConfirmedDesc" : kind === "receipt" ? "shPlacedReceiptDesc" : "shPlacedPayDesc")}</p>
        </div>
        <img src={successArt} alt="" aria-hidden="true" className="-mx-4 block w-[calc(100%+32px)] max-w-none select-none dark:hidden" />

        <section className={box}>
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#eef8f3] text-[#156b55] dark:bg-primary/15 dark:text-primary"><ShoppingBag className="h-6 w-6" strokeWidth={1.8} /></span>
            {/* The order number always shows whole; the status sits under it (beside it, a long status cut the number off) */}
            <div className="min-w-0 flex-1">
              <p className="text-[12px] text-[#3a5468] dark:text-accent-muted">{tr("kkOrderId")}</p>
              <p className="text-[min(4.4vw,18px)] font-bold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent">#{order.orderNumber}</p>
              <StatusPill status={order.status} withIcon className="mt-1 w-fit" />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 divide-x divide-[#e6eeeb] border-t border-[#e6eeeb] pt-3 dark:divide-border dark:border-border">
            <div className="flex min-w-0 items-center gap-2 pr-2">
              <CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />
              <span className="min-w-0 text-[12px]/[1.3] text-[#3a5468] dark:text-accent-muted">{tr("kkOrderDate")}<span className="block font-medium text-[#13304a] dark:text-accent">{when.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} · {when.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}</span></span>
            </div>
            <div className="flex min-w-0 items-center gap-2 pl-3">
              {order.paymentMethod === "card" ? <CreditCard aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" /> : <Landmark aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />}
              <span className="min-w-0 text-[12px]/[1.3] text-[#3a5468] dark:text-accent-muted">{tr("kkPaymentMethod")}<span className="block font-medium text-[#13304a] dark:text-accent">{order.paymentMethod === "card" ? `${BRAND_NAMES[order.cardBrand as CardBrand] ?? tr("shCardPayment")}${order.cardLast4 ? ` •••• ${order.cardLast4}` : ""}` : tr("shBankTransfer")}</span></span>
            </div>
          </div>
        </section>

        {kind === "pay" && settings?.bankReady && <section className={box}><BankDetails settings={settings} order={order} /></section>}

        <section className={box}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[min(4vw,16.5px)] font-bold text-[#13304a] dark:text-accent">{tr("kkOrderItems").replace("{n}", String(order.items.reduce((n, it) => n + it.qty, 0)))}</h2>
            <button type="button" onClick={() => navigate("/pets?tab=shop&view=orders")} className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-semibold text-[#156b55] dark:text-primary">{tr("kkViewOrderDetails")}<ArrowRight className="h-4 w-4" /></button>
          </div>
          <ul className="mt-2 space-y-2.5">
            {order.items.map((it) => (
              <li key={it.productId} className="flex items-center gap-3">
                <span className="h-14 w-14 shrink-0 overflow-hidden rounded-[12px] bg-[#f6faf8] p-1 dark:bg-surface-secondary">{it.thumbnail ? <img src={it.thumbnail} alt="" className="h-full w-full object-contain" /> : <ShoppingBag className="m-auto h-full w-6 text-accent-faint" />}</span>
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-[13px] font-medium text-[#13304a] dark:text-accent">{it.name}</span><span className="text-[12px] text-[#3a5468] dark:text-accent-muted">{tr("kkQty").replace("{n}", String(it.qty))}</span></span>
                <span className="shrink-0 text-[14px] font-bold tabular-nums text-[#156b55] dark:text-primary">{formatLKR(it.price * it.qty, language)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2.5 flex items-center justify-between border-t border-[#e6eeeb] pt-2.5 text-[14px] font-bold text-[#13304a] dark:border-border dark:text-accent"><span>{tr("kkTotalAmount")}</span><span className="tabular-nums">{formatLKR(order.total, language)}</span></div>
        </section>

        <p className="flex items-center gap-3 rounded-[20px] bg-[#eef8f3] px-3.5 py-2.5 text-[12.5px]/[1.35] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted">
          <ShieldCheck className="h-7 w-7 shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" />{tr("shNotified")}
        </p>
        <button type="button" onClick={() => navigate("/pets")} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#156b55] px-4 text-[min(3.9vw,16px)] font-semibold text-white shadow-[0_8px_18px_rgba(21,107,85,0.28)] dark:bg-primary dark:text-primary-fg"><House className="h-5 w-5" />{tr("kkBackHome")}</button>
        <button type="button" onClick={() => navigate("/pets?tab=shop&view=orders")} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[#156b55] bg-surface px-4 text-[min(3.9vw,16px)] font-semibold text-[#156b55] dark:border-primary dark:text-primary"><ShoppingBag className="h-5 w-5" />{tr("shViewOrders")}</button>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl animate-in">
      <section className="rounded-2xl border border-border bg-surface p-6 text-center shadow-xs sm:p-8">
        <span className={cn("mx-auto flex h-16 w-16 items-center justify-center rounded-full", kind === "pay" ? "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg" : "bg-[#dff4ec] text-[#156b55] dark:bg-success/15 dark:text-success-fg")}>
          {kind === "pay" ? <Clock className="h-8 w-8" /> : <CheckCircle2 className="h-9 w-9" />}
        </span>
        <h2 className="mt-4 text-2xl font-bold text-[#13304a] dark:text-accent">{tr(kind === "confirmed" ? "shPlacedConfirmed" : kind === "receipt" ? "shPlacedReceipt" : kind === "pay" ? "shPlacedPay" : "shOrderPlaced")}</h2>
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
  none: "from-[#0e4c5f] via-[#156b55] to-[#3aa892]",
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
