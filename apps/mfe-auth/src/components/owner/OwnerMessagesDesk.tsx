import { useEffect, useMemo, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowLeft, BadgeCheck, Info, MessageCircleMore, MoreVertical, PawPrint, Search, Send, Trash2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { SolidPaw } from "../ui/solid-paw";
import { EmptyState } from "../ui/page";
import { VetAvatar } from "../VetAvatar";
import { MintDeskBanner } from "../vet/VetDesk";
import messagesArt from "../../assets/images/vet-messages-desk-art.webp";
import type { OwnerThread } from "./OwnerMessages";

type Box = "all" | "unread" | "closed";

/**
 * Desktop Messages ("SathSuwā Veterinarian Chat Dashboard.png"): the conversation list on the left, the open
 * conversation on the right. Only what the inquiry threads hold is shown — no "Online" state, video call, file
 * or emoji buttons, and no Support / AI-assistant chats (the app has none of those).
 */
export function OwnerMessagesDesk({
  threads, active, onOpen, onBackToClinics, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, unread, tr, locale,
}: {
  threads: OwnerThread[];
  active: OwnerThread | null;
  onOpen: (id: string) => void;
  onBackToClinics: () => void;
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  ownerName: string;
  ownerPhoto?: string;
  draft: (id: string) => string;
  onDraft: (id: string, value: string) => void;
  onSend: (id: string) => void;
  sending: string | null;
  onDelete: (thread: OwnerThread) => void;
  deletingId: string | null;
  unread: (th: OwnerThread) => number;
  tr: (k: string) => string;
  locale: string;
}) {
  const [box, setBox] = useState<Box>("all");
  const [query, setQuery] = useState("");
  const lastAt = (th: OwnerThread) => th.messages[th.messages.length - 1]?.createdAt ?? th.createdAt;
  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true });
  const listWhen = (iso: string) => {
    const d = new Date(iso);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
    if (d >= today) return time(iso);
    if (d >= yesterday) return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-1, "day");
    return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  };
  const counts = { all: threads.length, unread: threads.filter((th) => unread(th) > 0).length, closed: threads.filter((th) => th.status === "closed").length };
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads
      .filter((th) => (box === "all" ? true : box === "unread" ? unread(th) > 0 : th.status === "closed"))
      .filter((th) => !q || [th.surgeonName, th.petName, th.clinicName, ...th.messages.map((m) => m.body)].some((x) => x.toLowerCase().includes(q)))
      .sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
  }, [threads, box, query, unread]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="animate-in lg:-mt-[58px]">
      {/* Back link level with the floating controls, then the same banner as the vet's Messages page */}
      <button type="button" onClick={onBackToClinics} className="mb-3 inline-flex min-h-10 items-center gap-1.5 py-2 text-[14px] font-medium text-[#156b55] hover:underline dark:text-primary"><ArrowLeft className="h-4 w-4" />{tr("navClinics")}</button>
      <MintDeskBanner art={messagesArt} icon={<MessageCircleMore className="h-[44%] w-[44%]" strokeWidth={1.8} />} title={tr("navMessages")} subtitle={tr("omSubtitle")} className="mb-5" />

      <div className="grid h-[calc(100vh-150px)] min-h-[520px] grid-cols-[minmax(300px,380px)_minmax(0,1fr)] gap-4">
        {/* ── Conversations ── */}
        <section aria-label={tr("navMessages")} className="flex min-h-0 flex-col rounded-[22px] bg-surface p-3 shadow-[0_6px_22px_rgba(14,59,67,0.07)]">
          <label className="relative block">
            <span className="sr-only">{tr("omSearchPh")}</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#3a5468] dark:text-accent-subtle" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("omSearchPh")} className="h-12 w-full rounded-full border border-[#dfe8e5] bg-surface pl-11 pr-4 text-[14px] text-accent outline-none placeholder:text-[#6b7f8e] focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-border" />
          </label>
          <div role="tablist" aria-label={tr("navMessages")} className="mt-3 flex flex-wrap gap-2">
            {(["all", "unread", "closed"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={box === k} onClick={() => setBox(k)}
                className={cn("h-10 rounded-full px-5 text-[14px] font-medium transition-colors", box === k ? "bg-[#156b55] text-white shadow-[0_4px_10px_rgba(17,115,95,0.25)] dark:bg-primary dark:text-[#04211c]" : "bg-[#eef6f3] text-[#13304a] hover:bg-[#e1f1ea] dark:bg-surface-secondary dark:text-accent-muted")}>
                {tr(`omBox_${k}`)} ({counts[k]})
              </button>
            ))}
          </div>
          <ul className="-mx-1 mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1">
            {shown.length === 0 ? (
              <li><EmptyState icon={MessageCircleMore} title={tr(query.trim() ? "omNoMatch" : `omEmpty_${box}`)} /></li>
            ) : shown.map((th) => {
              const last = th.messages[th.messages.length - 1];
              const n = unread(th);
              const selected = active?.id === th.id;
              return (
                <li key={th.id}>
                  <button type="button" onClick={() => onOpen(th.id)} aria-current={selected || undefined}
                    className={cn("relative flex w-full items-start gap-3 rounded-[16px] px-3 py-3 text-left transition-colors", selected ? "bg-[#e6f5ee] before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-[#156b55] dark:bg-primary/10 dark:before:bg-primary" : "hover:bg-[#f3faf6] dark:hover:bg-surface-secondary")}>
                    <VetAvatar name={th.surgeonName} photoUrl={vetPhotoFor(th.clinicId, th.surgeonId)} className="h-14 w-14 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-[16px] font-bold text-[#102c44] dark:text-accent"><span className="truncate">{th.surgeonName}</span><BadgeCheck aria-hidden="true" className="h-[18px] w-[18px] shrink-0 fill-[#1f9a62] text-white dark:fill-success dark:text-surface" /></span>
                        <span className="shrink-0 pt-0.5 text-[13px] text-[#5b6f7e] dark:text-accent-subtle">{last ? listWhen(last.createdAt) : ""}</span>
                      </span>
                      <span className="flex items-center gap-1 truncate text-[13px] text-[#5b6f7e] dark:text-accent-subtle">{tr("veterinarian")} · <PawPrint className="h-3 w-3 shrink-0" />{th.petName}</span>
                      <span className="mt-1 flex items-end gap-2">
                        <span className={cn("line-clamp-2 min-w-0 flex-1 text-[14px] leading-snug", n > 0 ? "font-medium text-[#13304a] dark:text-accent" : "text-[#3a5468] dark:text-accent-muted")}>
                          {last ? `${last.senderRole === "owner" ? `${tr("threadYouLabel")}: ` : ""}${last.body}` : ""}
                        </span>
                        {n > 0 ? <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#156b55] px-1.5 text-xs font-bold tabular-nums text-white dark:bg-primary dark:text-[#04211c]" aria-label={tr("omUnreadN").replace("{n}", String(n))}>{n}</span> : null}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ── The open conversation ── */}
        {active ? <DeskConversation key={active.id} thread={active} {...{ vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, tr, locale, time }} /> : <section className="rounded-[22px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.07)]" />}
      </div>
    </div>
  );
}

function DeskConversation({
  thread, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, tr, locale, time,
}: {
  thread: OwnerThread;
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  ownerName: string; ownerPhoto?: string;
  draft: (id: string) => string; onDraft: (id: string, v: string) => void; onSend: (id: string) => void; sending: string | null;
  onDelete: (th: OwnerThread) => void; deletingId: string | null;
  tr: (k: string) => string; locale: string; time: (iso: string) => string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [thread.id, thread.messages.length]);
  const vetPhoto = vetPhotoFor(thread.clinicId, thread.surgeonId);
  const value = draft(thread.id);
  const closed = thread.status === "closed";
  const dayKey = (iso: string) => new Date(iso).toDateString();
  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    const label = d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
    if (d.toDateString() !== new Date().toDateString()) return label;
    const today = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "day");
    return `${today.charAt(0).toLocaleUpperCase(locale) + today.slice(1)}, ${label}`;
  };
  const ownerInitial = ownerName.trim().charAt(0).toUpperCase() || "?";
  const you = ownerPhoto
    ? <img src={ownerPhoto} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-surface" />
    : <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#dff3e9] text-base font-bold text-[#156b55] ring-2 ring-surface dark:bg-primary/15 dark:text-primary">{ownerInitial}</span>;

  return (
    <section aria-label={thread.surgeonName} className="flex min-h-0 flex-col overflow-hidden rounded-[22px] bg-surface shadow-[0_6px_22px_rgba(14,59,67,0.07)]">
      <header className="flex items-center gap-4 border-b border-[#e7efec] px-5 py-3.5 dark:border-border">
        <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-16 w-16 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-2 text-[22px]/[1.2] font-bold text-[#102c44] dark:text-accent"><span className="truncate">{thread.surgeonName}</span><BadgeCheck aria-hidden="true" className="h-6 w-6 shrink-0 fill-[#1f9a62] text-white dark:fill-success dark:text-surface" /></p>
          <p className="mt-0.5 truncate text-[15px] text-[#3a5468] dark:text-accent-muted">{tr("veterinarian")} · {thread.clinicName} · <span className="font-medium">{thread.petName}</span></p>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger aria-label={tr("moreActions")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e3ece9] text-[#13304a] outline-none hover:bg-[#f3faf6] focus-visible:ring-2 focus-visible:ring-primary dark:border-border dark:text-accent dark:hover:bg-surface-secondary">
            <MoreVertical className="h-5 w-5" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-[200px] rounded-2xl border border-border bg-surface p-1.5 shadow-lg">
              <DropdownMenu.Item disabled={deletingId === thread.id} onSelect={() => onDelete(thread)} className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-danger-fg outline-none data-[highlighted]:bg-danger-light data-[disabled]:opacity-50">
                <Trash2 className="h-4 w-4" />{tr("omDeleteChat")}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </header>

      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto bg-[#f7fbf9] px-6 py-5 dark:bg-surface-secondary">
        {/* Faint paws behind the messages, as drawn */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden text-[#e3f1ea] dark:text-primary/[0.06]">
          {[[12, 18, 14], [46, 30, -12], [78, 12, 18], [24, 62, 10], [62, 70, -16], [88, 50, 8]].map(([x, y, r], i) => (
            <span key={i} className="absolute" style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${r}deg)` }}><SolidPaw className="h-9 w-9" /></span>
          ))}
        </div>
        <div className="relative space-y-4">
          {thread.messages.map((m, i) => {
            const mine = m.senderRole === "owner";
            const newDay = i === 0 || dayKey(m.createdAt) !== dayKey(thread.messages[i - 1].createdAt);
            return (
              <div key={i}>
                {newDay ? <p className="mb-4 mt-1 text-center text-[14px] font-medium text-[#24324a] dark:text-accent-muted">{dayLabel(m.createdAt)}</p> : null}
                <div className={cn("flex items-start gap-3", mine && "flex-row-reverse")}>
                  {mine ? you : <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-12 w-12 shrink-0 ring-2 ring-surface" />}
                  <div className={cn("min-w-0 max-w-[62%] rounded-[18px] px-4 py-3 text-[15px] leading-relaxed shadow-[0_3px_10px_rgba(14,59,67,0.06)]", mine ? "rounded-tr-md bg-[#156b55] text-white dark:bg-primary dark:text-[#04211c]" : "rounded-tl-md border border-[#e7efec] bg-surface text-[#13304a] dark:border-border dark:text-accent")}>
                    <span className="sr-only">{mine ? tr("threadYouLabel") : thread.surgeonName}: </span>
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                    <p className={cn("mt-1.5 text-[13px]", mine ? "text-right text-white/85 dark:text-[#04211c]/80" : "text-[#5b6f7e] dark:text-accent-subtle")}>{time(m.createdAt)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-[#e7efec] px-5 pb-4 pt-3.5 dark:border-border">
        {closed ? (
          <p className="rounded-2xl bg-surface-secondary px-4 py-3 text-sm text-accent-subtle">{tr("threadClosedOwner")}</p>
        ) : (
          <form className="flex items-center gap-3" onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSend(thread.id); }}>
            <textarea
              rows={1}
              aria-label={tr("followUpPlaceholder")}
              value={value}
              onChange={(e) => onDraft(thread.id, e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (value.trim()) onSend(thread.id); } }}
              placeholder={tr("omTypeMessage")}
              className="max-h-32 min-h-[56px] min-w-0 flex-1 resize-none rounded-[18px] border border-[#dfe8e5] bg-surface px-5 py-4 text-[15px] text-accent outline-none placeholder:text-[#6b7f8e] focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-border"
            />
            <button type="submit" disabled={!value.trim() || sending === thread.id} aria-label={tr("send")} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] bg-[#156b55] text-white shadow-[0_6px_14px_rgba(17,115,95,0.28)] transition-colors hover:bg-[#156b55] disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none dark:bg-primary dark:text-[#04211c]">
              <Send className="h-6 w-6" />
            </button>
          </form>
        )}
        {!closed ? <p className="mt-2 px-1 text-[13px] text-[#5b6f7e] dark:text-accent-subtle">{thread.remainingMessages} {tr("messagesRemaining")}</p> : null}
        <p className="mt-2.5 flex items-center gap-3 rounded-[14px] bg-[#eef7f3] px-4 py-3 text-[14px] text-[#13304a] dark:bg-surface-tertiary dark:text-accent-muted">
          <Info className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("omUrgentNote")}
        </p>
      </div>
    </section>
  );
}
