import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Building2, ChevronLeft, ChevronRight, Clock, Info, MapPin, MessageSquare, PawPrint, Send, ShieldCheck, Trash2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { PhoneTabs } from "../ui/role-phone";
import { t, useLanguageStore } from "../../lib/language";
import { useIsPhone } from "../../lib/use-phone";
import petsCutout from "../../assets/images/pets-cutout.png";

/** When the owner last opened each thread, on this device (for the Unread tab and badges). */
const SEEN_KEY = "companion_ai_thread_seen";
function loadSeen(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") as Record<string, string>; } catch { return {}; }
}
function markSeen(id: string, iso: string) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify({ ...loadSeen(), [id]: iso })); } catch { /* storage unavailable */ }
}
import { Button } from "../ui/button";
import { EmptyState } from "../ui/page";
import { PetAvatar } from "../PetAvatar";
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
  threads, openId, onOpen, onBack, pets, clinics, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId,
}: {
  threads: OwnerThread[];
  openId: string | null;
  onOpen: (id: string) => void;
  onBack: () => void;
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
  const open = threads.find((x) => x.id === openId) ?? null;
  const isPhone = useIsPhone();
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

  // ── List (phone design) ──
  if (!open && isPhone) {
    const unread = (th: OwnerThread) => th.messages.filter((m) => m.senderRole === "vet" && (!seen[th.id] || m.createdAt > seen[th.id])).length;
    const counts = { all: threads.length, unread: threads.filter((th) => unread(th) > 0).length, closed: threads.filter((th) => th.status === "closed").length };
    const shown = threads.filter((th) => (box === "all" ? true : box === "unread" ? unread(th) > 0 : th.status === "closed"));
    const sortedThreads = [...shown].sort((a, b) => (b.messages[b.messages.length - 1]?.createdAt ?? b.createdAt).localeCompare(a.messages[a.messages.length - 1]?.createdAt ?? a.createdAt));
    return (
      <div className="space-y-3">
        <PhoneTabs
          fill
          value={box}
          onChange={setBox}
          tabs={(["all", "unread", "closed"] as const).map((k) => ({ key: k, label: tr(`omBox_${k}`), count: k === "unread" && counts[k] > 0 ? counts[k] : undefined }))}
        />
        {sortedThreads.length === 0 ? (
          <section className="rounded-2xl border border-border bg-surface shadow-xs"><EmptyState icon={MessageSquare} title={tr(`omEmpty_${box}`)} /></section>
        ) : (
          <ul className="space-y-2.5">
            {sortedThreads.map((th) => {
              const last = th.messages[th.messages.length - 1];
              const n = unread(th);
              return (
                <li key={th.id}>
                  <button type="button" onClick={() => onOpen(th.id)} className={cn("flex w-full items-start gap-3 rounded-2xl border p-3 text-left shadow-[0_2px_10px_rgba(14,59,67,0.05)] transition-colors active:scale-[0.99]", n > 0 ? "border-[#cfe6dd] bg-[#f1f9f6] dark:border-primary/30 dark:bg-primary/5" : "border-[#e3efea] bg-surface dark:border-border")}>
                    <VetAvatar name={th.surgeonName} photoUrl={vetPhotoFor(th.clinicId, th.surgeonId)} className="h-12 w-12 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate text-[14.5px] font-bold text-[#0e3b43] dark:text-accent">{th.surgeonName}</span>
                        <span className="shrink-0 pt-0.5 text-xs text-accent-subtle">{last ? shortWhen(last.createdAt) : ""}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-accent-subtle">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1b6f5e] dark:text-primary" /><span className="truncate">{tr("veterinarian")} · {th.petName}</span>
                      </span>
                      <span className="mt-1 flex items-end gap-2">
                        <span className={cn("line-clamp-2 min-w-0 flex-1 text-[12.5px] leading-snug", n > 0 ? "text-accent" : "text-accent-subtle")}>
                          {last ? `${last.senderRole === "owner" ? `${tr("threadYouLabel")}: ` : ""}${last.body}` : ""}
                        </span>
                        {n > 0 && <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#1b6f5e] px-1.5 text-xs font-bold tabular-nums text-white dark:bg-primary" aria-label={tr("omUnreadN").replace("{n}", String(n))}>{n}</span>}
                      </span>
                    </span>
                    <ChevronRight className="mt-4 h-5 w-5 shrink-0 text-accent-faint" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  // ── List ──
  if (!open) {
    return (
      <ul className="space-y-3">
        {threads.map((th) => {
          const pet = petOf(th.petId);
          const last = th.messages[th.messages.length - 1];
          const newReply = last?.senderRole === "vet";
          return (
            <li key={th.id}>
              <button type="button" onClick={() => onOpen(th.id)} className="group flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left shadow-xs transition-colors hover:border-primary/40">
                <VetAvatar name={th.surgeonName} photoUrl={vetPhotoFor(th.clinicId, th.surgeonId)} className="h-12 w-12" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold text-[#0e3b43] dark:text-accent">{th.surgeonName}</span>
                    <span className="shrink-0 text-xs text-accent-faint">{last ? shortWhen(last.createdAt) : ""}</span>
                  </span>
                  <span className="flex items-center gap-1.5 truncate text-xs text-accent-subtle">
                    <PetAvatar name={pet?.name ?? th.petName} species={pet?.species} photoUrl={pet?.photoDataUrl} size="sm" className="h-4 w-4 rounded-full" />
                    {pet?.name ?? th.petName} · {th.clinicName}
                  </span>
                  <span className="mt-1 flex items-center gap-2">
                    <span className={cn("min-w-0 flex-1 truncate text-[13px]", newReply ? "font-medium text-accent" : "text-accent-subtle")}>
                      {last ? `${last.senderRole === "owner" ? `${tr("threadYouLabel")}: ` : ""}${last.body}` : ""}
                    </span>
                    <ThreadPill status={th.status} newReply={newReply} tr={tr} />
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-accent-faint group-hover:text-primary" />
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  // ── One conversation ──
  if (isPhone) {
    return <PhoneConversation thread={open} {...{ vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, onBack, tr, locale, time }} pet={petOf(open.petId)} clinic={clinicOf(open.clinicId)} />;
  }
  return <Conversation thread={open} {...{ pets, clinics, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, onBack, tr, locale, time }} pet={petOf(open.petId)} clinic={clinicOf(open.clinicId)} />;
}

function Conversation({
  thread, pet, clinic, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, onBack, tr, locale, time,
}: {
  thread: OwnerThread; pet?: Pet; clinic?: Clinic;
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  ownerName: string; ownerPhoto?: string;
  draft: (id: string) => string; onDraft: (id: string, v: string) => void; onSend: (id: string) => void; sending: string | null;
  onDelete: (th: OwnerThread) => void; deletingId: string | null; onBack: () => void;
  tr: (k: string) => string; locale: string; time: (iso: string) => string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [thread.id, thread.messages.length]);
  const vetPhoto = vetPhotoFor(thread.clinicId, thread.surgeonId);
  const value = draft(thread.id);
  const closed = thread.status === "closed";
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const city = clinic?.address?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  const ownerInitial = ownerName.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="animate-in">
      <nav aria-label={tr("oaBreadcrumb")} className="mb-1 flex items-center gap-1.5 text-sm">
        <button type="button" onClick={onBack} className="inline-flex min-h-[40px] items-center gap-1 pr-1 font-medium text-primary hover:underline"><ChevronLeft className="h-4 w-4" />{tr("navClinics")}</button>
        <span className="text-accent-faint">/</span>
        <button type="button" onClick={onBack} className="font-medium text-primary hover:underline">{tr("navMessages")}</button>
      </nav>
      <h2 className="mb-4 text-[22px]/[1.2] font-bold tracking-tight text-[#0e3b43] dark:text-accent sm:text-[24px]/[1.2]">{tr("omTitle")}</h2>

      {/* Who and what this conversation is about */}
      <section className="grid gap-4 rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.3fr)] lg:items-center lg:gap-0">
        <div className="flex min-w-0 items-center gap-3.5 lg:pr-5">
          <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-14 w-14" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#0e3b43] dark:text-accent">{thread.surgeonName}</p>
            <p className="text-xs text-accent-subtle">{tr("veterinarian")}</p>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-3 border-border lg:border-l lg:px-5">
          <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary sm:flex"><PawPrint className="h-4 w-4" /></span>
          <PetAvatar name={pet?.name ?? thread.petName} species={pet?.species} photoUrl={pet?.photoDataUrl} size="lg" className="h-12 w-12 rounded-full" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-accent">{pet?.name ?? thread.petName}</p>
            {pet ? <p className="truncate text-xs text-accent-subtle">{[pet.breed, pet.age ? `${pet.age} ${tr("ageShort")}` : ""].filter(Boolean).join(" • ")}</p> : null}
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-3 border-border lg:border-l lg:pl-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Building2 className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-sm font-semibold leading-snug text-accent">{thread.clinicName}</p>
            {city ? <p className="flex items-center gap-1 truncate text-xs text-accent-subtle"><MapPin className="h-3 w-3" />{city}</p> : null}
          </div>
          <ThreadPill status={thread.status} newReply={thread.messages[thread.messages.length - 1]?.senderRole === "vet"} tr={tr} />
          <Button size="sm" variant="dangerGhost" aria-label={tr("clearAction")} disabled={deletingId === thread.id} onClick={() => onDelete(thread)}><Trash2 /></Button>
        </div>
      </section>

      {/* Messages */}
      <section className="mt-4 flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        <div ref={scroller} className="max-h-[56vh] min-h-[280px] space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
          {thread.messages.map((m, i) => {
            const mine = m.senderRole === "owner";
            const newDay = i === 0 || day(m.createdAt) !== day(thread.messages[i - 1].createdAt);
            return (
              <div key={i}>
                {newDay && (
                  <div className="my-2 flex items-center gap-3 text-xs text-accent-faint">
                    <span className="h-px flex-1 bg-border" />{day(m.createdAt)}<span className="h-px flex-1 bg-border" />
                  </div>
                )}
                <div className={cn("flex items-end gap-2.5", mine && "justify-end")}>
                  {!mine && <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-9 w-9 ring-1" />}
                  <div className={cn("max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs sm:max-w-[65%]", mine ? "rounded-br-md bg-primary text-primary-fg" : "rounded-bl-md border border-border bg-surface text-accent")}>
                    <span className="sr-only">{mine ? tr("threadYouLabel") : thread.surgeonName}: </span>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className={cn("mt-1 text-xs", mine ? "text-right text-primary-fg/80" : "text-accent-faint")}>{time(m.createdAt)}</p>
                  </div>
                  {mine && (ownerPhoto
                    ? <img src={ownerPhoto} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-border" />
                    : <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{ownerInitial}</span>)}
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t border-border p-3 sm:p-4">
          {closed ? (
            <p className="text-sm text-accent-subtle">{tr("threadClosedOwner")}</p>
          ) : (
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSend(thread.id); }}>
              <textarea
                rows={1}
                aria-label={tr("followUpPlaceholder")}
                value={value}
                onChange={(e) => onDraft(thread.id, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (value.trim()) onSend(thread.id); } }}
                placeholder={tr("followUpPlaceholder")}
                className="max-h-32 min-h-[48px] flex-1 resize-none rounded-full border border-border bg-surface px-5 py-3 text-sm text-accent outline-none transition placeholder:text-accent-faint focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <Button type="submit" className="h-12 w-12 shrink-0 rounded-full px-0" disabled={!value.trim() || sending === thread.id} aria-label={tr("send")}><Send /></Button>
            </form>
          )}
          {!closed && <p className="mt-2 px-2 text-xs text-accent-faint">{thread.remainingMessages} {tr("messagesRemaining")}</p>}
          <p className="mt-2 flex items-center gap-2 rounded-xl bg-[#eef6f4] px-3.5 py-2.5 text-xs text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
            <Info className="h-4 w-4 shrink-0 text-primary" />{tr("omUrgentNote")}
          </p>
        </div>
      </section>
    </div>
  );
}

/**
 * One conversation on a phone (Veterinary Chat phone design): breadcrumb, title
 * with the "Verified vet" badge, a card with the vet and the pet, the messages
 * on a soft panel (yours in mint on the right, the vet's in white on the left,
 * each with its avatar), and the message box with a round send button.
 */
function PhoneConversation({
  thread, pet, clinic, vetPhotoFor, ownerName, ownerPhoto, draft, onDraft, onSend, sending, onDelete, deletingId, onBack, tr, locale, time,
}: {
  thread: OwnerThread; pet?: Pet; clinic?: Clinic;
  vetPhotoFor: (clinicId: string, surgeonId: string) => string | undefined;
  ownerName: string; ownerPhoto?: string;
  draft: (id: string) => string; onDraft: (id: string, v: string) => void; onSend: (id: string) => void; sending: string | null;
  onDelete: (th: OwnerThread) => void; deletingId: string | null; onBack: () => void;
  tr: (k: string) => string; locale: string; time: (iso: string) => string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [thread.id, thread.messages.length]);
  const vetPhoto = vetPhotoFor(thread.clinicId, thread.surgeonId);
  const value = draft(thread.id);
  const closed = thread.status === "closed";
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const ownerInitial = ownerName.trim().charAt(0).toUpperCase() || "?";
  const facts = pet ? [pet.breed, pet.age ? `${pet.age} ${tr("ageShort")}` : "", pet.sex ? tr(pet.sex.toLowerCase()) : ""].filter(Boolean) : [];
  const last = thread.messages[thread.messages.length - 1];
  const youAvatar = ownerPhoto
    ? <img src={ownerPhoto} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-surface" />
    : <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary ring-2 ring-surface">{ownerInitial}</span>;

  return (
    <div className="animate-in space-y-3">
      <nav aria-label={tr("oaBreadcrumb")} className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[14px]">
          <button type="button" onClick={onBack} className="inline-flex min-h-[40px] items-center gap-1 pr-1 font-medium text-[#1b6f5e] dark:text-primary"><ChevronLeft className="h-4 w-4" />{tr("navClinics")}</button>
          <span className="text-accent-faint">/</span>
          <button type="button" onClick={onBack} className="min-h-[40px] truncate font-medium text-[#1b6f5e] dark:text-primary">{tr("navMessages")}</button>
        </span>
        <button type="button" onClick={() => onDelete(thread)} disabled={deletingId === thread.id} aria-label={tr("clearAction")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-danger-fg hover:bg-danger-light disabled:opacity-50"><Trash2 className="h-[18px] w-[18px]" /></button>
      </nav>

      <div className="relative isolate flex items-start gap-3 overflow-hidden rounded-2xl border border-[#d9eee6] bg-gradient-to-r from-[#f3faf7] to-[#dcefe6] py-2.5 pl-3 pr-[30%] dark:border-border dark:from-surface dark:to-surface-secondary">
        <img src={petsCutout} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-auto max-h-full w-[28%] max-w-[120px] object-contain object-right-bottom" />
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1b6f5e] text-white shadow-sm dark:bg-primary"><MessageSquare className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16.5px]/[1.25] font-bold tracking-tight text-[#0e3b43] dark:text-accent">{tr("omTitle")}</h2>
          <p className="mt-0.5 text-xs leading-snug text-accent-subtle">{tr("omSubtitle")}</p>
          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#cfe6dd] bg-surface px-2.5 py-1 text-xs font-semibold text-[#1b6f5e] dark:border-primary/30 dark:text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />{tr("omVerifiedVet")}<BadgeCheck className="h-4 w-4 fill-[#1b6f5e] text-white dark:fill-primary" />
          </span>
        </div>
      </div>

      {/* The vet and the pet */}
      <section className="rounded-2xl border border-[#e3efea] bg-surface p-3 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border">
        <div className="grid grid-cols-2 divide-x divide-border">
          <div className="flex min-w-0 items-center gap-2.5 pr-3">
            <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold leading-snug text-[#0e3b43] dark:text-accent">{thread.surgeonName}</p>
              <p className="truncate text-xs text-accent-subtle">{tr("veterinarian")}</p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2.5 pl-3">
            <PetAvatar name={pet?.name ?? thread.petName} species={pet?.species} photoUrl={pet?.photoDataUrl} size="lg" className="h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-[13px] font-bold text-[#0e3b43] dark:text-accent"><PawPrint className="h-3.5 w-3.5 shrink-0 text-accent-subtle" /><span className="truncate">{pet?.name ?? thread.petName}</span></p>
              {facts.length ? <p className="truncate text-xs text-accent-subtle">{facts.join(" • ")}</p> : null}
            </div>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-accent-subtle"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{clinic?.name ?? thread.clinicName}</span></p>
          <ThreadPill status={thread.status} newReply={last?.senderRole === "vet"} tr={tr} withIcon />
        </div>
      </section>

      {/* Messages */}
      <section className="overflow-hidden rounded-[18px] border border-[#e3efea] bg-[#f6fbf9] dark:border-border dark:bg-surface-secondary">
        <div ref={scroller} className="max-h-[52vh] min-h-[200px] space-y-3 overflow-y-auto px-2.5 py-3">
          {thread.messages.map((m, i) => {
            const mine = m.senderRole === "owner";
            const newDay = i === 0 || day(m.createdAt) !== day(thread.messages[i - 1].createdAt);
            return (
              <div key={i}>
                {newDay && (
                  <div className="mb-3 flex items-center gap-3 text-xs text-accent-subtle">
                    <span className="h-px flex-1 bg-[#d9ebe4] dark:bg-border" />
                    <span className="rounded-full bg-[#e6f1ed] px-3 py-1 font-medium dark:bg-surface-tertiary">{day(m.createdAt)}</span>
                    <span className="h-px flex-1 bg-[#d9ebe4] dark:bg-border" />
                  </div>
                )}
                <div className={cn("flex items-start gap-2", mine && "flex-row-reverse")}>
                  <span className="flex w-11 shrink-0 flex-col items-center gap-0.5 text-center">
                    {mine ? youAvatar : <VetAvatar name={thread.surgeonName} photoUrl={vetPhoto} className="h-9 w-9 ring-2 ring-surface" />}
                    <span className="line-clamp-2 text-xs leading-tight text-accent-subtle">{mine ? tr("threadYouLabel") : thread.surgeonName.split(" ").slice(0, 2).join(" ")}</span>
                  </span>
                  <div className={cn("min-w-0 max-w-[78%] rounded-2xl px-3 py-2 text-[13.5px] leading-snug shadow-xs", mine ? "rounded-tr-md bg-[#dcefe7] text-[#0e3b43] dark:bg-primary/20 dark:text-accent" : "rounded-tl-md border border-[#e3efea] bg-surface text-accent dark:border-border")}>
                    <span className="sr-only">{mine ? tr("threadYouLabel") : thread.surgeonName}: </span>
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                    <p className={cn("mt-1 text-xs text-accent-subtle", mine && "text-right")}>{time(m.createdAt)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {closed ? (
        <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-accent-subtle">{tr("threadClosedOwner")}</p>
      ) : (
        <form className="flex items-center gap-2 rounded-[22px] border border-[#e3efea] bg-surface p-2 shadow-[0_2px_10px_rgba(14,59,67,0.05)] dark:border-border" onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSend(thread.id); }}>
          <textarea
            rows={1}
            aria-label={tr("followUpPlaceholder")}
            value={value}
            onChange={(e) => onDraft(thread.id, e.target.value)}
            placeholder={tr("omTypeMessage")}
            className="max-h-28 min-h-[42px] min-w-0 flex-1 resize-none rounded-full border border-[#e3efea] bg-[#f8fbfa] px-4 py-2.5 text-[14px] text-accent outline-none placeholder:text-accent-faint focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-border dark:bg-surface-secondary"
          />
          <Button type="submit" className="h-11 w-11 shrink-0 rounded-full bg-[#1b6f5e] px-0 hover:bg-[#165d4f] dark:bg-primary" disabled={!value.trim() || sending === thread.id} aria-label={tr("send")}><Send className="h-5 w-5" /></Button>
        </form>
      )}
      {!closed && <p className="flex items-center gap-1.5 px-1 text-xs text-accent-subtle"><Clock className="h-3.5 w-3.5" />{thread.remainingMessages} {tr("messagesRemaining")}</p>}
      <p className="flex items-start gap-2 rounded-xl bg-[#eef6f4] px-3.5 py-2.5 text-xs leading-relaxed text-[#0e4c5f] dark:bg-surface-tertiary dark:text-accent-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{tr("omUrgentNote")}
      </p>
    </div>
  );
}

function ThreadPill({ status, newReply, tr, withIcon }: { status: OwnerThread["status"]; newReply: boolean; tr: (k: string) => string; withIcon?: boolean }) {
  const [cls, key] = status === "closed"
    ? ["bg-surface-secondary text-accent-subtle", "omSt_closed"]
    : status === "awaiting_vet"
      ? ["bg-[#fde9c8] text-[#b45309] dark:bg-warning/15 dark:text-warning-fg", "omSt_awaiting"]
      : newReply
        ? ["bg-[#dff4ec] text-[#17734f] dark:bg-success/15 dark:text-success-fg", "omSt_replied"]
        : ["bg-surface-secondary text-accent-subtle", "omSt_answered"];
  return <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", cls)}>{withIcon && <Clock className="h-3.5 w-3.5" />}{tr(key)}</span>;
}
