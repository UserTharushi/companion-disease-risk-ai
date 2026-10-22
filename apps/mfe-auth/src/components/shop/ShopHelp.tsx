import { useEffect, useState } from "react";
import { LifeBuoy, Loader2, Send } from "lucide-react";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/use-toast";
import { getAccessToken } from "../../lib/session";
import { getMyProfile, type AuthProfile } from "../../lib/auth-api";
import { SHOP_TICKET_CATEGORIES, listMyTickets, raiseTicket, type Ticket, type TicketCategory } from "../../lib/admin-api";
import type { ShopOrder } from "../../lib/shop-api";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { FieldError } from "../ui/field";
import { SelectField } from "../ui/select-field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { textareaClass } from "../boarding/StayDialogs";
import { fill } from "../ConfirmHost";
import { useShopTr } from "./ShopUI";

const NO_ORDER = "";

/** Tone of an owner's help request, by status. */
const TONE: Record<Ticket["status"], string> = {
  open: "bg-danger-light text-danger-fg",
  "in-progress": "bg-warning-light text-warning-fg",
  resolved: "bg-success-light text-success-fg",
};
const STATUS_KEY: Record<Ticket["status"], string> = { open: "supSt_open", "in-progress": "supSt_progress", resolved: "supSt_resolved" };

/**
 * "Get help" for the shop: the owner's request lands in the admin
 * Support tickets queue (#ST-001…) with their phone and email, so the shop
 * team can reply. Opened with an order, it is prefilled with that order.
 */
export function GetHelpDialog({ open, order, orders, onClose, onSent }: {
  open: boolean;
  order?: ShopOrder | null;
  orders: ShopOrder[];
  onClose: () => void;
  onSent: (t: Ticket) => void;
}) {
  const { tr, language } = useShopTr();
  const [category, setCategory] = useState<TicketCategory>("order_delivery");
  const [orderNumber, setOrderNumber] = useState(NO_ORDER);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [subjectError, setSubjectError] = useState(false);
  const [profile, setProfile] = useState<AuthProfile | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategory(order ? "order_delivery" : "general");
    setOrderNumber(order?.orderNumber ?? NO_ORDER);
    setSubject("");
    setBody("");
    setSubjectError(false);
    const token = getAccessToken();
    if (token && !profile) getMyProfile(token).then(setProfile).catch(() => undefined);
  }, [open, order, profile]);

  async function send() {
    if (subject.trim().length < 3) { setSubjectError(true); return; }
    setBusy(true);
    try {
      const placed = orders.find((o) => o.orderNumber === orderNumber);
      const t = await raiseTicket({
        category,
        subject: subject.trim(),
        body: body.trim() || undefined,
        orderNumber: orderNumber || undefined,
        raisedBy: profile?.displayName || placed?.delivery.name || undefined,
        contactPhone: profile?.phoneNumber || placed?.delivery.phone || undefined,
        contactEmail: profile?.email || undefined,
        language,
      });
      toast({ title: tr("helpSent"), description: fill(tr("helpSentDesc"), { n: `#${t.number}` }), variant: "success" });
      onSent(t);
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><LifeBuoy className="h-6 w-6" /></div>
          <DialogTitle>{tr("helpTitle")}</DialogTitle>
          <DialogDescription>{tr("helpDesc")}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="help-cat">{tr("helpCategory")}</Label>
              <SelectField id="help-cat" value={category} onValueChange={(v) => setCategory(v as TicketCategory)} options={SHOP_TICKET_CATEGORIES.map((c) => ({ value: c, label: tr(`supCat_${c}`) }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="help-order">{tr("helpOrder")}</Label>
              <SelectField
                id="help-order"
                value={orderNumber}
                onValueChange={setOrderNumber}
                options={[{ value: NO_ORDER, label: tr("helpNoOrder") }, ...orders.map((o) => ({ value: o.orderNumber, label: `#${o.orderNumber}` }))]}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="help-subject">{tr("helpSubject")}</Label>
            <Input id="help-subject" maxLength={120} value={subject} placeholder={tr("helpSubjectPh")} aria-invalid={subjectError || undefined}
              onChange={(e) => { setSubject(e.target.value); if (subjectError) setSubjectError(false); }} />
            {subjectError && <FieldError>{tr("helpSubjectReq")}</FieldError>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="help-body">{tr("helpMessage")}</Label>
            <textarea id="help-body" rows={4} maxLength={2000} value={body} placeholder={tr("helpMessagePh")} onChange={(e) => setBody(e.target.value)} className={textareaClass} />
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={busy} onClick={onClose}>{tr("cancel")}</Button>
          <Button disabled={busy} onClick={() => void send()}>{busy ? <Loader2 className="animate-spin" /> : <Send />}{tr("helpSend")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The owner's own help requests and where each one stands. */
export function HelpRequests({ tickets }: { tickets: Ticket[] | null }) {
  const { tr, locale } = useShopTr();
  if (!tickets?.length) return null;
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold text-accent"><LifeBuoy className="h-4 w-4 text-primary" />{tr("helpRequests")}</h3>
      <ul className="mt-3 divide-y divide-border">
        {tickets.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-accent">#{t.number} · {t.subject}</p>
              <p className="text-xs text-accent-subtle">
                {tr(`supCat_${t.category}`)}{t.orderNumber ? ` · #${t.orderNumber}` : ""}
                {t.createdAt ? ` · ${new Date(t.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}` : ""}
              </p>
            </div>
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", TONE[t.status])}>{tr(STATUS_KEY[t.status])}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Loads the owner's help requests; `reload` after sending a new one. */
export function useMyTickets() {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const reload = () => { listMyTickets().then(setTickets).catch(() => setTickets([])); };
  useEffect(reload, []);
  return { tickets, reload };
}
