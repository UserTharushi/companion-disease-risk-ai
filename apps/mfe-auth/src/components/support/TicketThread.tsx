import { useState } from "react";
import { Headphones, Loader2, MessageSquareText, Send } from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import type { Ticket } from "../../lib/admin-api";

/** Same cap as admin-service MAX_TICKET_MESSAGES: a help request is a bounded conversation. */
export const MAX_TICKET_MESSAGES = 20;

/**
 * A help request as a conversation: the owner's first message, then the replies. The viewer's own messages sit on the
 * right in brand green, the other side's on the left in white (the vet conversation's layout). A reply box follows
 * unless the conversation is full.
 */
export function TicketThread({ ticket, viewer, onReply, className }: {
  ticket: Ticket;
  viewer: "admin" | "owner";
  onReply: (text: string) => Promise<boolean>;
  className?: string;
}) {
  const language = useLanguageStore((s) => s.language);
  const tr = (key: string) => t(language, key);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const messages = [
    ...(ticket.body ? [{ by: "owner" as const, text: ticket.body, at: ticket.createdAt ?? "" }] : []),
    ...(ticket.replies ?? []),
  ];
  const full = (ticket.replies?.length ?? 0) + 1 >= MAX_TICKET_MESSAGES;
  const stamp = (iso: string) => (iso ? new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

  async function send() {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    const ok = await onReply(value);
    setBusy(false);
    if (ok) setText("");
  }

  return (
    <section className={cn("rounded-2xl border border-[#e3efea] bg-surface p-3.5 dark:border-border", className)}>
      <p className="flex items-center gap-2 text-[14px] font-bold text-[#13304a] dark:text-accent">
        <MessageSquareText className="h-[18px] w-[18px] text-[#156b55] dark:text-primary" />{tr("k2Conversation")}
      </p>
      {messages.length === 0 ? (
        <p className="mt-2 text-[13px] text-[#3a5468] dark:text-accent-muted">{tr("k2NoMessages")}</p>
      ) : (
        <ol className="mt-3 space-y-2.5">
          {messages.map((m, i) => {
            const mine = m.by === viewer;
            return (
              <li key={i} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2.5", mine ? "rounded-br-md bg-[#156b55] text-white dark:bg-primary dark:text-primary-fg" : "rounded-bl-md bg-[#f1f6f4] text-[#13304a] dark:bg-surface-secondary dark:text-accent")}>
                  <p className={cn("flex items-center gap-1.5 text-[11.5px] font-semibold", mine ? "text-white/85" : "text-[#156b55] dark:text-primary")}>
                    {m.by === "admin" ? <Headphones className="h-3.5 w-3.5 shrink-0" /> : null}
                    {m.by === "admin" ? tr("k2ShopTeam") : viewer === "owner" ? tr("k2You") : ticket.raisedBy}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[13.5px]/[1.5] [overflow-wrap:anywhere]">{m.text}</p>
                  <p className={cn("mt-1 text-right text-[11px]", mine ? "text-white/75" : "text-[#3a5468] dark:text-accent-subtle")}>{stamp(m.at)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {full ? (
        <p className="mt-3 rounded-xl bg-[#fff6e8] px-3 py-2 text-[12.5px] text-[#9a5b06] dark:bg-warning/15 dark:text-warning-fg">{tr(viewer === "owner" ? "k2FullOwner" : "k2FullAdmin")}</p>
      ) : (
        <div className="mt-3 flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">{tr("k2ReplyPh")}</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1000}
              rows={2}
              placeholder={tr(viewer === "owner" ? "k2ReplyPhOwner" : "k2ReplyPh")}
              className="block w-full resize-none rounded-2xl border border-[#dfece7] bg-surface px-3.5 py-2.5 text-[13.5px] text-[#13304a] outline-none placeholder:text-[#3a5468]/70 focus:border-primary dark:border-border dark:text-accent"
            />
          </label>
          <button type="button" onClick={() => void send()} disabled={!text.trim() || busy} aria-label={tr("k2Send")} title={tr("k2Send")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white hover:bg-[#0f5545] disabled:bg-[#c9d6d1] dark:bg-primary dark:text-primary-fg">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </button>
        </div>
      )}
    </section>
  );
}
