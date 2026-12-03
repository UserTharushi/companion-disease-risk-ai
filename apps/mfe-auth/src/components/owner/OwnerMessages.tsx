import { useEffect, useRef, useState } from "react";
import { BadgeCheck, CalendarDays, CheckCircle2, ChevronRight, Clock, Info, Mail, MessageSquare, PawPrint, Send, ShieldCheck, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import { useIsPhone } from "../../lib/use-phone";
import { OwnerMessagesDesk } from "./OwnerMessagesDesk";

/** When the owner last opened each thread, on this device (for the Unread tab and badges). */
const SEEN_KEY = "companion_ai_thread_seen";
function loadSeen(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") as Record<string, string>; } catch { return {}; }
}
function markSeen(id: string, iso: string) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify({ ...loadSeen(), [id]: iso })); } catch { /* storage unavailable */ }
}
import { EmptyState } from "../ui/page";
import { VetAvatar } from "../VetAvatar";

export type OwnerThread = {
  id: string; clinicId: string; clinicName: string; surgeonId: string; surgeonName: string; petId: string; petName: string;
  messages: Array<{ senderRole: "owner" | "vet"; body: string; createdAt: string }>;
  status: "awaiting_vet" | "answered" | "closed"; remainingMessages: number; createdAt: string;
};
type Pet = { id: string; name: string; species: string; breed: string; age?: string; sex?: string; photoDataUrl?: string };
type Clinic = { id: string; name: string; address: string };

/**
 * The owner's conversations with vets (SathSuwā "Conversation with veterinarian"
 * design). Without an open thread: a list of conversations. With one: the full
 * conversation — vet, pet and clinic across the top, messages grouped by day,
 * and a reply box.
 */
export function OwnerMessages({
  threads, openId, onOpen, onBack, onBackToClinics, pets, clinics, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId,
}: {
  threads: OwnerThread[];
  openId: string | null;
  onOpen: (id: string) => void;
  onBack: () => void;
  /** Desktop: the page's link back to the clinic finder. */
  onBackToClinics?: () => void;
  pets: Pet[];
  clinics: Clinic[];
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  ownerName: string;
  ownerPhoto?: string;
  draft: (id: string) => string;
  onDraft: (id: string, value: string) => void;
  onSend: (id: string) => void;
  sending: string | null;
  onDelete: (thread: OwnerThread) => void;
  deletingId: string | null;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const isPhone = useIsPhone();
  const lastAt = (th: OwnerThread) => th.messages[th.messages.length - 1]?.createdAt ?? th.createdAt;
  // Desktop shows a conversation beside the list at all times: the chosen one, else the newest.
  const open = threads.find((x) => x.id === openId) ?? (isPhone ? null : [...threads].sort((a, b) => lastAt(b).localeCompare(lastAt(a)))[0] ?? null);
  const [box, setBox] = useState<"all" | "unread" | "closed">("all");
  const [seen, setSeen] = useState<Record<string, string>>(loadSeen);
  const petOf = (id: string) => pets.find((p) => p.id === id);
  const clinicOf = (id: string) => clinics.find((c) => c.id === id);
  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true });
  const shortWhen = (iso: string) => {
    const d = new Date(iso);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return d >= today ? time(iso) : d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  };

  // Opening a thread marks the vet's replies as read on this device.
  useEffect(() => {
    if (!open) return;
    const last = open.messages[open.messages.length - 1];
    if (last) markSeen(open.id, last.createdAt);
    setSeen(loadSeen());
  }, [open?.id, open?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!threads.length) {
    return <section className="rounded-2xl border border-border bg-surface shadow-xs"><EmptyState icon={MessageSquare} title={tr("noOwnerMessages")} description={tr("noOwnerMessagesDesc")} /></section>;
  }

  const unread = (th: OwnerThread) => th.messages.filter((m) => m.senderRole === "vet" && (!seen[th.id] || m.createdAt > seen[th.id])).length;
  if (!isPhone) {
    return <OwnerMessagesDesk threads={threads} active={open} onOpen={onOpen} onBackToClinics={onBackToClinics ?? onBack} {...{ vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, unread, tr, locale }} />;
  }

  // ── List (phone design) ──
  if (!open) {
    const counts = { all: threads.length, unread: threads.filter((th) => unread(th) > 0).length, closed: threads.filter((th) => th.status === "closed").length };
    const shown = threads.filter((th) => (box === "all" ? true : box === "unread" ? unread(th) > 0 : th.status === "closed"));
    const sortedThreads = [...shown].sort((a, b) => (b.messages[b.messages.length - 1]?.createdAt ?? b.createdAt).localeCompare(a.messages[a.messages.length - 1]?.createdAt ?? a.createdAt));
    const icons = { all: PawPrint, unread: Mail, closed: CheckCircle2 } as const;
    return (
      <div className="space-y-3">
        {/* All / Unread / Closed: one white bar, the chosen part solid green, the count under each label (as drawn) */}
        <div role="tablist" className="flex gap-1 rounded-full bg-surface p-1.5 shadow-[0_4px_16px_rgba(14,59,67,0.08)] dark:border dark:border-border">
          {(["all", "unread", "closed"] as const).map((k) => {
            const on = box === k;
            const Icon = icons[k];
            return (
              <button key={k} type="button" role="tab" aria-selected={on} onClick={() => setBox(k)}
                className={cn("flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-1 text-[min(3.3vw,13px)] font-semibold leading-tight transition-colors", on ? "bg-[#156b55] text-white shadow-[0_4px_10px_rgba(21,107,85,0.28)] dark:bg-primary dark:text-primary-fg" : "text-[#13304a] dark:text-accent")}>
                <Icon className={cn("h-4 w-4 shrink-0 max-[379px]:hidden", on ? "fill-current" : "text-[#156b55] dark:text-primary", k !== "all" && on && "fill-none")} />
                <span className="min-w-0 whitespace-nowrap">{tr(`omBox_${k}`)}&nbsp;<span className={cn("font-medium", on ? "text-white/85" : "text-accent-subtle")}>({counts[k]})</span></span>
              </button>
            );
          })}
        </div>
        {sortedThreads.length === 0 ? (
          <section className="rounded-2xl border border-border bg-surface shadow-xs"><EmptyState icon={MessageSquare} title={tr(`omEmpty_${box}`)} /></section>
        ) : (
          <ul className="space-y-3">
            {sortedThreads.map((th) => {
              const last = th.messages[th.messages.length - 1];
              const n = unread(th);
              return (
                <li key={th.id}>
                  <button type="button" onClick={() => onOpen(th.id)} className={cn("flex w-full items-center gap-3 rounded-[22px] border-[1.5px] bg-surface p-3.5 text-left shadow-[0_4px_16px_rgba(14,59,67,0.07)] transition-colors active:scale-[0.99]", n > 0 ? "border-[#156b55] dark:border-primary" : "border-transparent dark:border-border")}>
                    <span className="relative shrink-0">
                      <VetAvatar name={th.surgeonName} photoUrl={vetPhotoFor(th.clinicId, th.surgeonId)} className="h-[min(15vw,60px)] w-[min(15vw,60px)] ring-2 ring-[#e3f4ec] dark:ring-border" />
                      {n > 0 ? <span aria-hidden="true" className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-[#1d9a63] ring-2 ring-white dark:ring-surface" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="min-w-0 truncate text-[min(3.9vw,16px)] font-bold text-[#13304a] dark:text-accent">{th.surgeonName}</span>
                          <BadgeCheck aria-hidden="true" className="h-[18px] w-[18px] shrink-0 fill-[#1d9a63] text-white dark:fill-primary" />
                        </span>
                        <span className="shrink-0 pt-0.5 text-[12px] text-[#3a5468] dark:text-accent-subtle">{last ? shortWhen(last.createdAt) : ""}</span>
                      </span>
                      <span className="mt-1 flex items-end gap-2">
                        <span className={cn("line-clamp-2 min-w-0 flex-1 text-[13px]/[1.35]", n > 0 ? "font-medium text-[#13304a] dark:text-accent" : "text-[#3a5468] dark:text-accent-muted")}>
                          {last ? `${last.senderRole === "owner" ? `${tr("threadYouLabel")}: ` : ""}${last.body}` : ""}
                        </span>
                        {n > 0 && <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#156b55] px-1.5 text-xs font-bold tabular-nums text-white dark:bg-primary" aria-label={tr("omUnreadN").replace("{n}", String(n))}>{n}</span>}
                      </span>
                      <span className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#eef8f3] px-2.5 py-0.5 text-[11.5px] font-medium text-[#156b55] dark:bg-primary/15 dark:text-primary">
                        <PawPrint className="h-3.5 w-3.5 shrink-0 fill-current" /><span className="truncate">{tr("veterinarian")} · {th.petName}</span>
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent-faint" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="flex items-center justify-center gap-2.5 rounded-full bg-[#eef8f3] px-4 py-2.5 text-center text-[12.5px] text-[#3a5468] dark:bg-surface-secondary dark:text-accent-muted">
          <ShieldCheck className="h-6 w-6 shrink-0 fill-[#156b55] text-white dark:fill-primary dark:text-surface" />{tr("kkChatsPrivate")}
        </p>
      </div>
    );
  }

  // ── One conversation ──
  return <PhoneConversation thread={open} {...{ vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, tr, locale, time }} pet={petOf(open.petId)} clinic={clinicOf(open.clinicId)} />;
}

/**
 * One conversation on a phone ("Mint Green Pet Health Chat i.png"): the page is one mint panel under the floating
 * header (its back arrow returns to the list) — the vet's card (photo, name, "Veterinarian", the pet and clinic,
 * and the thread's real status where the design shows "Online"), the messages (yours in mint on the right, the
 * vet's in white on the left, each beside its photo, the time inside the bubble), a "Good to know" card in the
 * design's "Pro Tip" place, and the message box with a round send button. The app tracks no online state, read
 * receipts or attachments, so the design's "Online" pill, ticks and paperclip are not drawn.
 */
function PhoneConversation({
  thread, pet, clinic, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, tr, locale, time,
}: {
  thread: OwnerThread; pet?: Pet; clinic?: Clinic;
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  ownerName: string; ownerPhoto?: string;
  draft: (id: string) => string; onDraft: (id: string, v: string) => void; onSend: (id: string) => void; sending: string | null;
  onDelete: (th: OwnerThread) => void; deletingId: string | null;
  tr: (k: string) => string; locale: string; time: (iso: string) => string;
}) {
  const end = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  // Open at the latest message, as a messaging app does.
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [thread.id, thread.messages.length]);
  const vetPhoto = vetPhotoFor(thread.clinicId, thread.surgeonId);
  const value = draft(thread.id);
  const closed = thread.status === "closed";
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const ownerInitial = ownerName.trim().charAt(0).toUpperCase() || "?";
  const last = thread.messages[thread.messages.length - 1];
  const multiDay = thread.messages.some((m) => day(m.createdAt) !== day(thread.messages[0].createdAt));
  const youAvatar = ownerPhoto
    ? <img src={ownerPhoto} alt="" className="h-8 w-8 rounded-full object-cover ring-2 ring-white dark:ring-surface" />
    : <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#156b55] text-[13px] font-bold text-white ring-2 ring-white dark:bg-primary dark:ring-surface">{ownerInitial}</span>;
  const [statusCls, statusKey] = closed
    ? ["bg-[#e7ecef] text-[#3a5468] dark:bg-surface-tertiary dark:text-accent-subtle", "omSt_closed"]
    : thread.status === "awaiting_vet"
      ? ["bg-[#fdebc8] text-[#a5520b] dark:bg-warning/15 dark:text-warning-fg", "omSt_awaiting"]
      : last?.senderRole === "vet"
        ? ["bg-[#cdebdc] text-[#156b55] dark:bg-success/15 dark:text-success-fg", "omSt_replied"]
        : ["bg-[#cdebdc] text-[#156b55] dark:bg-success/15 dark:text-success-fg", "omSt_answered"];

  return (
    <div className="animate-in relative -mx-4 -mt-20 min-h-full bg-gradient-to-b from-[#e8f6ef] via-[#f1f9f5] to-[#f5faf8] px-4 pb-4 pt-[76px] dark:from-surface dark:via-surface dark:to-surface">
      {/* The vet */}
      <section className="flex items-center gap-3 rounded-[22px] bg-gradient-to-r from-[#e4f5ec] to-[#d7f0e3] py-3 pl-3 pr-3 shadow-[0_4px_16px_rgba(14,59,67,0.07)] dark:from-surface-secondary dark:to-surface-secondary">
        <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-[54px] w-[54px] shrink-0 ring-[3px] ring-white dark:ring-surface" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold leading-snug text-[#13304a] dark:text-accent">{thread.surgeonName}</p>
          <p className="flex items-center gap-1 truncate text-[12px] text-[#3a5468] dark:text-accent-subtle"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" />{tr("veterinarian")}</p>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11.5px] text-[#3a5468] dark:text-accent-muted">
            <span className="truncate">{pet?.name ?? thread.petName} · {clinic?.name ?? thread.clinicName}</span>
            <PawPrint aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-current text-[#156b55] dark:text-primary" />
          </p>
        </div>
        <span aria-hidden="true" className="h-10 w-px shrink-0 bg-[#bfdccf] dark:bg-border" />
        <span className={cn("inline-flex max-w-[40%] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px]/[1.25] font-semibold", statusCls)}>
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current" /><span className="min-w-0">{tr(statusKey)}</span>
        </span>
      </section>

      {/* Messages */}
      <div className="mt-4 space-y-3.5">
        {thread.messages.map((m, i) => {
          const mine = m.senderRole === "owner";
          const newDay = multiDay && (i === 0 || day(m.createdAt) !== day(thread.messages[i - 1].createdAt));
          return (
            <div key={i}>
              {newDay && <p className="mb-3 text-center text-[11px] font-medium text-[#6b7f8c] dark:text-accent-subtle">{day(m.createdAt)}</p>}
              <div className={cn("flex items-start gap-2", mine && "flex-row-reverse")}>
                <span className="shrink-0 pt-0.5">{mine ? youAvatar : <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-8 w-8 ring-2 ring-white dark:ring-surface" />}</span>
                <div className={cn("min-w-0 max-w-[76%] rounded-[18px] px-3.5 pb-1.5 pt-2.5 text-[13px]/[1.42] shadow-[0_3px_12px_rgba(14,59,67,0.07)]",
                  mine ? "bg-[#d6efe1] text-[#13304a] dark:bg-primary/20 dark:text-accent" : "bg-white text-[#13304a] dark:bg-surface-secondary dark:text-accent")}>
                  <span className="sr-only">{mine ? tr("threadYouLabel") : thread.surgeonName}: </span>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                  <p className="mt-0.5 text-right text-[10.5px] text-[#3a5468] dark:text-accent-subtle">{time(m.createdAt)}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Next Appointment (optional): book a visit at this clinic */}
      <section className="mt-5 flex items-center gap-3 rounded-[20px] bg-[#e7f5ee] px-3.5 py-3 dark:bg-surface-secondary">
        <CalendarDays aria-hidden="true" className="h-8 w-8 shrink-0 text-[#156b55] dark:text-primary" strokeWidth={1.7} />
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-bold text-[#13304a] dark:text-accent">{tr("kkNextAppt")}</p>
          <p className="text-[11.5px]/[1.35] text-[#3a5468] dark:text-accent-muted">{tr("kkNextApptSub")}</p>
        </div>
        <button type="button" onClick={() => navigate(`/pets/clinic/${thread.clinicId}`)} className="inline-flex h-9 shrink-0 items-center rounded-full border-[1.5px] border-[#156b55] bg-surface px-3.5 text-[12.5px] font-semibold text-[#156b55] dark:border-primary dark:text-primary">{tr("pbmBookNow")}</button>
      </section>

      {closed ? (
        <p className="mt-3 rounded-[18px] bg-white px-4 py-3 text-[12.5px] text-[#3a5468] shadow-[0_3px_12px_rgba(14,59,67,0.06)] dark:bg-surface-secondary dark:text-accent-subtle">{tr("threadClosedOwner")}</p>
      ) : (
        <form className="mt-3 flex items-center gap-2 rounded-full bg-white py-1.5 pl-4 pr-1.5 shadow-[0_4px_16px_rgba(14,59,67,0.08)] dark:bg-surface-secondary" onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSend(thread.id); }}>
          <textarea
            rows={1}
            aria-label={tr("followUpPlaceholder")}
            value={value}
            onChange={(e) => onDraft(thread.id, e.target.value)}
            placeholder={tr("omTypeMessage")}
            className="max-h-28 min-h-[36px] min-w-0 flex-1 resize-none bg-transparent py-2 text-[13.5px] text-accent outline-none placeholder:text-[#8696a0]"
          />
          <button type="submit" disabled={!value.trim() || sending === thread.id} aria-label={tr("send")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white shadow-[0_4px_10px_rgba(17,96,74,0.3)] active:scale-95 disabled:opacity-80 disabled:shadow-none dark:bg-primary">
            <Send className="-ml-0.5 h-[18px] w-[18px]" />
          </button>
        </form>
      )}
      <p className="mt-2.5 flex items-start gap-1.5 px-1 text-[11.5px]/[1.4] text-[#3a5468] dark:text-accent-subtle"><Info className="mt-px h-3.5 w-3.5 shrink-0" /><span>{tr("omUrgentNote")}{!closed ? <> · <span className="inline-flex items-center gap-1 font-medium text-[#156b55] dark:text-primary"><Clock className="h-3 w-3" />{thread.remainingMessages} {tr("messagesRemaining")}</span></> : null}</span></p>
      <div ref={end} className="flex justify-center pt-2">
        <button type="button" onClick={() => onDelete(thread)} disabled={deletingId === thread.id} className="inline-flex min-h-[40px] items-center gap-1.5 px-3 text-[12px] font-medium text-danger-fg disabled:opacity-50">
          <Trash2 className="h-3.5 w-3.5" />{tr("chDelete")}
        </button>
      </div>
    </div>
  );
}
