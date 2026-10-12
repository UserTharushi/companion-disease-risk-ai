import { useState } from "react";
import { productName, formatLKR, type ShopProduct } from "../../lib/shop-api";
import {
  Bed, Bone, Cat, Check, Clock, Dog, FileImage, Loader2, Minus, Package, PawPrint, Plane, Plus, Scissors, ShoppingBag, ShoppingCart, Truck, Utensils, Wallet, X, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { resizeImageFile } from "../../lib/image";
import type { OrderStatus, ShopCategory, ShopOrder } from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";

export function useShopTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { language, locale, tr: (key: string) => t(language, key) };
}

export const CATEGORY_ICONS: Record<ShopCategory, LucideIcon> = {
  food: Utensils,
  treats: Bone,
  accessories: PawPrint,
  grooming: Scissors,
  toys: ShoppingBag,
  beds: Bed,
  travel: Plane,
};

export const STATUS_TONE: Record<OrderStatus, string> = {
  awaiting_payment: "bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg",
  payment_submitted: "bg-[#dcebfa] text-[#1d6fb0] dark:bg-info/15 dark:text-info-fg",
  paid: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg",
  packed: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  shipped: "bg-[#ece8fe] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary",
  delivered: "bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg",
  cancelled: "bg-danger-light text-danger-fg",
};

export function StatusPill({ status, className }: { status: OrderStatus; className?: string }) {
  const { tr } = useShopTr();
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", STATUS_TONE[status], className)}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{tr(`shSt_${status}`)}
    </span>
  );
}

/** Product photo, or the category's icon on a tint when there is none. */
export function ProductImage({ src, category, alt, className }: { src?: string; category: ShopCategory; alt: string; className?: string }) {
  const Icon = CATEGORY_ICONS[category] ?? ShoppingBag;
  return src
    ? <img src={src} alt={alt} className={cn("object-cover", className)} />
    : <span className={cn("flex items-center justify-center bg-primary/[0.07] text-primary/60", className)}><Icon className="h-1/3 w-1/3" strokeWidth={1.6} /></span>;
}

export function QtyStepper({ value, onChange, max, size = "md" }: { value: number; onChange: (n: number) => void; max: number; size?: "sm" | "md" }) {
  const { tr } = useShopTr();
  const btn = cn("flex items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10 disabled:opacity-40", size === "sm" ? "h-8 w-8" : "h-9 w-9");
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-surface">
      <button type="button" className={btn} aria-label={tr("shLess")} disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus className="h-4 w-4" /></button>
      <span className="min-w-[2ch] text-center text-sm font-semibold tabular-nums text-accent" aria-live="polite">{value}</span>
      <button type="button" className={btn} aria-label={tr("shMore")} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus className="h-4 w-4" /></button>
    </span>
  );
}

const STEPS: Array<{ key: string; icon: LucideIcon; reached: OrderStatus[] }> = [
  { key: "shStepOrdered", icon: ShoppingBag, reached: ["awaiting_payment", "payment_submitted", "paid", "packed", "shipped", "delivered"] },
  { key: "shStepPaid", icon: Wallet, reached: ["paid", "packed", "shipped", "delivered"] },
  { key: "shStepPacked", icon: Package, reached: ["packed", "shipped", "delivered"] },
  { key: "shStepShipped", icon: Truck, reached: ["shipped", "delivered"] },
  { key: "shStepDelivered", icon: Check, reached: ["delivered"] },
];

/** Ordered → Paid → Packed → On the way → Delivered. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const { tr } = useShopTr();
  if (status === "cancelled") return null;
  return (
    <ol className="flex items-start">
      {STEPS.map((step, i) => {
        const done = step.reached.includes(status);
        const current = done && !STEPS[i + 1]?.reached.includes(status);
        return (
          <li key={step.key} className="flex min-w-0 flex-1 flex-col items-center text-center">
            <span className="flex w-full items-center">
              <span className={cn("h-0.5 flex-1", i === 0 ? "invisible" : done ? "bg-primary" : "bg-border")} />
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", done ? "bg-primary text-primary-fg" : "bg-surface-secondary text-accent-faint", current && "ring-4 ring-primary/20")}>
                <step.icon className="h-4 w-4" />
              </span>
              <span className={cn("h-0.5 flex-1", i === STEPS.length - 1 ? "invisible" : STEPS[i + 1].reached.includes(status) ? "bg-primary" : "bg-border")} />
            </span>
            <span className={cn("mt-1.5 px-0.5 text-[11px] leading-tight", done ? "font-semibold text-accent" : "text-accent-faint")}>{tr(step.key)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Where to send the money — shown after ordering and again from an order. */
export function BankDetails({ settings, order }: {
  settings: { bankName: string; accountName: string; accountNumber: string; branch: string; paymentDays: number };
  order: Pick<ShopOrder, "orderNumber" | "total">;
}) {
  const { tr, language } = useShopTr();
  const rows: Array<[string, string]> = [
    [tr("shBank"), settings.bankName],
    [tr("shAccountName"), settings.accountName],
    [tr("shAccountNumber"), settings.accountNumber],
    ...(settings.branch ? [[tr("shBranch"), settings.branch] as [string, string]] : []),
  ];
  const amount = `LKR ${Math.round(order.total).toLocaleString(language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-LK")}`;
  return (
    <div className="space-y-3 text-sm">
      <p className="text-accent">{tr("shPayInto").replace("{amount}", amount)}</p>
      <dl className="divide-y divide-border rounded-xl border border-border bg-surface-secondary/50">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <dt className="text-accent-subtle">{label}</dt>
            <dd className="text-right font-semibold tabular-nums text-accent">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="rounded-xl bg-primary/[0.07] px-4 py-2.5 text-[13px] text-[#0e4c5f] dark:text-accent">{tr("shUseRef").replace("{order}", order.orderNumber)}</p>
      <p className="flex items-start gap-2 text-xs text-accent-subtle"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />{tr("shPayWithin").replace("{days}", String(settings.paymentDays))}</p>
    </div>
  );
}

/** Pick (or take) a photo of the deposit slip and send it. */
export function SlipDialog({ open, order, onClose, onSend }: {
  open: boolean;
  order: ShopOrder | null;
  onClose: () => void;
  onSend: (slip: string, reference: string) => Promise<void>;
}) {
  const { tr } = useShopTr();
  const [slip, setSlip] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => { if (busy) return; setSlip(null); setReference(""); setError(null); onClose(); };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tr("shUploadSlip")}</DialogTitle>
          <DialogDescription>{order ? tr("shOrderNo").replace("{order}", order.orderNumber) : null}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="shop-slip">{tr("shSlipPhoto")}</Label>
            {slip ? (
              <div className="relative overflow-hidden rounded-xl border border-border">
                <img src={slip} alt={tr("shSlipPhoto")} className="max-h-64 w-full object-contain bg-surface-secondary" />
                <button type="button" aria-label={tr("removeImage")} onClick={() => setSlip(null)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-surface/90 text-danger-fg shadow"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <label htmlFor="shop-slip" className="flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong bg-surface-secondary/50 text-sm text-accent-subtle hover:border-primary hover:text-primary">
                <FileImage className="h-6 w-6" />{tr("vcslCertAttach")}
              </label>
            )}
            <input
              id="shop-slip"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try { setSlip(await resizeImageFile(file, 1600, 0.82)); setError(null); } catch { setError(tr("vcslCertUnreadable")); }
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="shop-ref">{tr("shReference")}</Label>
            <Input id="shop-ref" value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} placeholder={order?.orderNumber} />
          </div>
          {error ? <p className="text-sm text-danger-fg">{error}</p> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={close} disabled={busy}>{tr("cancel")}</Button>
            <Button
              className="h-11 flex-1 rounded-full"
              disabled={!slip || busy}
              onClick={async () => {
                if (!slip) return;
                setBusy(true);
                try { await onSend(slip, reference.trim()); setSlip(null); setReference(""); onClose(); } catch (err) { setError(err instanceof Error ? err.message : tr("actionFailed")); } finally { setBusy(false); }
              }}
            >
              {busy && <Loader2 className="animate-spin" />}{tr("shSend")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The cart, always in reach — above the phone's tab bar. */
export function FloatingCartButton({ count, onClick }: { count: number; onClick: () => void }) {
  const { tr } = useShopTr();
  if (count < 1) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-primary pl-4 pr-5 text-sm font-semibold text-primary-fg shadow-lg shadow-primary/30 transition-transform hover:scale-[1.03] lg:bottom-8 lg:right-8"
    >
      <ShoppingCart className="h-5 w-5" />{tr("shCart")}
      <span className="flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-white/25 px-1.5 text-xs tabular-nums">{count}</span>
    </button>
  );
}

/** A product in a grid. The whole card opens the product page — adding to the cart happens there. */
export function ProductCard({ product: p, inCart, onOpen }: { product: ShopProduct; inCart: number; onOpen: () => void }) {
  const { tr, language } = useShopTr();
  const out = p.stock < 1;
  const name = productName(p, language);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-surface text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="relative block aspect-square overflow-hidden bg-surface-secondary">
          <ProductImage src={p.thumbnail} category={p.category} alt={name} className="h-full w-full transition-transform duration-300 group-hover:scale-105" />
          {p.species !== "all" && (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-semibold text-accent shadow-sm">
              {p.species === "dog" ? <Dog className="h-3 w-3" /> : <Cat className="h-3 w-3" />}{tr(p.species === "dog" ? "shDogs" : "shCats")}
            </span>
          )}
          {inCart > 0 && (
            <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-fg shadow-sm">
              <ShoppingCart className="h-3 w-3" />{inCart}
            </span>
          )}
          {out && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm font-semibold text-white">{tr("shOutOfStock")}</span>}
        </span>
        <span className="flex flex-1 flex-col p-3 sm:p-4">
          <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#0e3b43] group-hover:text-primary dark:text-accent">{name}</span>
          <span className="mt-auto pt-2 text-[15px] font-bold text-primary">{formatLKR(p.price, language)}</span>
          {!out && p.stock <= 5 ? <span className="text-xs font-medium text-[#b45309] dark:text-warning-fg">{tr("shOnlyLeft").replace("{n}", String(p.stock))}</span> : null}
        </span>
      </button>
    </li>
  );
}
