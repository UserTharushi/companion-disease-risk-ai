import type { ReactNode } from "react";
import {
  ArrowRight, ChevronRight, CircleHelp, Clock, HeartPulse, Heart, MessageCircleMore, MessageSquareDashed, Phone,
  ShieldCheck, Sparkles, Stethoscope, Syringe, Trash2, TriangleAlert, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { SolidPaw } from "../ui/solid-paw";
import bannerArt from "../../assets/images/ai-banner-art.webp";
import helpScript from "../../assets/images/ai-help-script.webp";
import chatCat from "../../assets/images/chat-cat.webp";
import chatDog from "../../assets/images/chat-dog.webp";

/**
 * Desktop pieces of the AI Chat page ("SathSuwā AI Pet Health Dashboard DB.png"): the photo banner, the four topic
 * cards, the question pill, recent conversations and the right column. Artwork is cut from the PNG; text is live.
 */

type Tr = (k: string) => string;
const NAVY = "text-[#0f2a4d] dark:text-accent";
const BODY = "text-[#3d5573] dark:text-accent-muted";
const CARD = "rounded-[22px] border border-[#dcefe9] bg-white/90 shadow-[0_6px_20px_rgba(14,59,67,0.05)] dark:border-border dark:bg-surface";

/** The care topic's icon: a house with a plus, as drawn in the design. */
function HousePlus({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 11 12 3l9 8" /><path d="M5 9.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5" /><path d="M12 11.5v5M9.5 14h5" />
    </svg>
  );
}

/** Full-bleed photo with the design's wave along the bottom; from xl it starts at the top of the page. */
export function AiChatBanner({ tr, latin }: { tr: Tr; latin: boolean }) {
  return (
    <section className="relative isolate aspect-[961/332] min-h-[220px] overflow-hidden max-xl:rounded-[22px] xl:-ml-8 xl:-mt-[76px]">
      <img src={bannerArt} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover object-right dark:brightness-[0.5]" />
      <div className="absolute bottom-[12%] left-[4.9%] top-[30%] flex w-[45%] flex-col justify-center">
        <div className="flex items-center gap-[clamp(14px,1.8vw,30px)]">
          <span className="flex h-[clamp(58px,5.5vw,92px)] w-[clamp(58px,5.5vw,92px)] shrink-0 items-center justify-center rounded-[26%] bg-gradient-to-br from-[#0b5560] via-[#0c5f5f] to-[#156b55] text-white shadow-[0_8px_20px_rgba(11,85,96,0.28)]">
            <MessageCircleMore className="h-[58%] w-[58%]" strokeWidth={1.7} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[clamp(26px,2.75vw,46px)]/[1.1] font-extrabold tracking-tight text-[#0c2447] [overflow-wrap:anywhere] dark:text-white">{tr("navAiChat")}</h2>
            <p className={cn("mt-1.5 font-medium text-[#16315a] dark:text-white/90", latin ? "max-w-[13.4em] text-[clamp(14px,1.24vw,21px)]/[1.34]" : "text-[clamp(13px,1vw,17px)]/[1.45]")}>{tr("aiChatTagline")}</p>
          </div>
        </div>
        {latin && <img src={helpScript} alt="" aria-hidden="true" className="ml-[30%] mt-[1.5%] w-[clamp(120px,15vw,252px)] select-none dark:brightness-[2.4]" />}
      </div>
    </section>
  );
}

export function ChatSectionTitle({ icon: Icon, children, action }: { icon: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className={cn("flex items-center gap-3.5 text-[20px]/[1.25] font-bold", NAVY)}><Icon aria-hidden="true" className="h-6 w-6 shrink-0 text-[#156b55] dark:text-primary" />{children}</h3>
      {action}
    </div>
  );
}

const TOPIC_LOOK: Record<string, { icon: typeof HousePlus | LucideIcon; tone: string }> = {
  symptoms: { icon: Stethoscope, tone: "bg-[#dbf5e9] text-[#156b55]" },
  care: { icon: HousePlus, tone: "bg-[#dbf5e9] text-[#156b55]" },
  vaccines: { icon: Syringe, tone: "bg-[#d3ebfb] text-[#1283c4]" },
  general: { icon: CircleHelp, tone: "bg-[#dbf5e9] text-[#156b55]" },
};

export function ChatTopicCards({ topics, active, onPick, latin }: { latin: boolean; topics: Array<{ key: string; title: string; example: string }>; active: string | null; onPick: (key: string) => void }) {
  return (
    <div className={cn("mt-4 grid grid-cols-2 gap-4", latin ? "min-[1400px]:grid-cols-4" : "min-[1600px]:grid-cols-4")}>
      {topics.map((t) => {
        const look = TOPIC_LOOK[t.key];
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onPick(t.key)}
            className={cn(CARD, "group relative flex min-h-[150px] flex-col items-start rounded-[26px] px-4 pb-4 pt-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_26px_rgba(14,59,67,0.09)] 2xl:min-h-[188px]", active === t.key && "!border-[#156b55]/60 ring-2 ring-[#156b55]/15")}
          >
            <span className={cn("flex h-[60px] w-[60px] items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", look.tone)}><look.icon className="h-[30px] w-[30px]" /></span>
            <span className={cn("mt-3 block w-full pr-7 font-bold [overflow-wrap:break-word]", latin ? "text-[17px]/[1.3] min-[1400px]:pr-[30%]" : "text-[16px]/[1.35]", NAVY)}>{t.title}</span>
            <span className={cn("mt-1 block w-full pr-5 text-[14px]/[1.42] [text-wrap:balance]", latin && "min-[1400px]:pr-[28%]", BODY)}>{t.example}</span>
            <ChevronRight aria-hidden="true" className={cn("absolute right-4 top-[88px] h-5 w-5 transition-transform group-hover:translate-x-0.5", NAVY)} strokeWidth={2.4} />
          </button>
        );
      })}
    </div>
  );
}

/** The question pill: sparkle, one growing line, round send button; the note and the counter sit under it. */
export function ChatQuestionBox({ tr, field, canSend, onSubmit, count }: { tr: Tr; field: ReactNode; canSend: boolean; onSubmit: () => void; count: string }) {
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="flex items-center gap-3 rounded-[35px] border border-[#d8ece6] bg-white py-[7px] pl-4 pr-2 shadow-[0_4px_16px_rgba(14,59,67,0.06)] transition focus-within:border-[#156b55] focus-within:ring-2 focus-within:ring-[#156b55]/15 dark:border-border dark:bg-surface">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f1f6fb] text-[#156b55] dark:bg-primary/15 dark:text-primary"><Sparkles className="h-5 w-5" /></span>
        {field}
        <button type="submit" disabled={!canSend} aria-label={tr("send")} className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#12806a] to-[#0f5545] text-white shadow-[0_6px_14px_rgba(11,93,80,0.28)] transition hover:brightness-110 disabled:cursor-not-allowed dark:from-primary dark:to-primary">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[26px] w-[26px]"><path fill="currentColor" d="M21.6 2.7a.8.8 0 0 0-.85-.17L2.9 9.5a.8.8 0 0 0 .03 1.5l6.1 2.1 8.2-7-6.6 8 2 6.3a.8.8 0 0 0 1.5.06l7.67-16.9a.8.8 0 0 0-.2-.86z" /><path fill="currentColor" d="m9 14.6 1.2 4.6-2.9 2c-.5.3-1-.1-.9-.6z" opacity=".8" /></svg>
        </button>
      </form>
      <div className={cn("mt-2.5 flex items-center justify-between gap-3 px-5 text-[14px]", NAVY)}>
        <span className="inline-flex items-center gap-2"><Clock aria-hidden="true" className="h-[17px] w-[17px] shrink-0" />{tr("usesLast6")}</span>
        <span className="tabular-nums">{count}</span>
      </div>
    </div>
  );
}

/** Which pet a chat is about, read from its own words only (no pet is stored with a chat); null = a topic icon. */
function speciesIn(text: string): "cat" | "dog" | null {
  const cat = /\b(cat|kitten|kitty)s?\b|පූස|බළල|பூனை/i.test(text);
  const dog = /\b(dog|puppy|puppies|pup)s?\b|බල්ල|බලු|நாய்/i.test(text);
  return cat === dog ? null : cat ? "cat" : "dog";
}

/** "2 hours ago", in the reader's language. */
export function timeAgo(iso: string, locale: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: mins < 1 ? "auto" : "always" });
  if (mins < 1) return rtf.format(0, "second");
  if (mins < 60) return rtf.format(-mins, "minute");
  if (mins < 1440) return rtf.format(-Math.floor(mins / 60), "hour");
  if (mins < 1440 * 30) return rtf.format(-Math.floor(mins / 1440), "day");
  return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

export function ChatRecent({ tr, locale, items, total, showAll, onToggleAll, onOpen, onDelete }: {
  tr: Tr; locale: string; total: number; showAll: boolean; onToggleAll: () => void; onOpen: (id: string) => void; onDelete: (id: string) => void;
  items: Array<{ id: string; title: string; text: string; updatedAt: string; icon: LucideIcon }>;
}) {
  return (
    <section className={cn(CARD, "px-5 pb-5 pt-4")}>
      <ChatSectionTitle
        icon={Clock}
        action={total > 2 ? (
          <button type="button" onClick={onToggleAll} className="inline-flex items-center gap-2 py-1 text-[15px] font-bold text-[#0f5545] hover:underline dark:text-primary">{showAll ? tr("showFewer") : tr("viewAll")}<ArrowRight className="h-4 w-4" /></button>
        ) : null}
      >{tr("recentConversations")}</ChatSectionTitle>
      {items.length === 0 ? (
        <p className={cn("mt-3 flex items-center gap-3 rounded-full border border-[#e0eeea] px-5 py-3.5 text-[14px] dark:border-border", BODY)}><MessageSquareDashed className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("noConversationsYet")}</p>
      ) : (
        <ul className="mt-3 grid gap-4 2xl:grid-cols-2">
          {items.map((c) => {
            const pet = speciesIn(c.text);
            return (
              <li key={c.id} className="group relative rounded-full border border-[#e0eeea] bg-white transition hover:border-[#156b55]/40 hover:shadow-[0_4px_14px_rgba(14,59,67,0.07)] dark:border-border dark:bg-surface">
                <button type="button" onClick={() => onOpen(c.id)} className="flex w-full items-center gap-3 rounded-full py-2 pl-3 pr-4 text-left">
                  {pet ? <img src={pet === "cat" ? chatCat : chatDog} alt="" className="h-[58px] w-[58px] shrink-0 rounded-full object-cover" /> : (
                    <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-[#dbf5e9] text-[#156b55] dark:bg-primary/15 dark:text-primary"><c.icon className="h-7 w-7" /></span>
                  )}
                  <span className="min-w-0 flex-1 group-focus-within:pr-8 group-hover:pr-8">
                    <span className={cn("block truncate text-[14px] font-medium", NAVY)}>{c.title}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-[#64788f] dark:text-accent-subtle">{timeAgo(c.updatedAt, locale)}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className={cn("h-5 w-5 shrink-0", NAVY)} strokeWidth={2.4} />
                </button>
                <button type="button" onClick={() => onDelete(c.id)} aria-label={tr("delete")} className="absolute right-11 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-danger-fg opacity-0 transition hover:bg-danger-light focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100"><Trash2 className="h-4 w-4" /></button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Chat Guidelines, Need Urgent Help? and Healthy pets, in the design's order. */
export function AiChatAside({ tr, onFindClinic }: { tr: Tr; onFindClinic: () => void }) {
  const rows: Array<[LucideIcon | typeof SolidPaw, string, string]> = [
    [SolidPaw, "chatGuide1", "chatGuide1Desc"], [Stethoscope, "chatGuide2", "chatGuide2Desc"],
    [HeartPulse, "chatGuide3", "chatGuide3Desc"], [MessageCircleMore, "chatGuide4", "chatGuide4Desc"],
  ];
  return (
    <aside className="relative space-y-6 xl:pt-3.5">
      <section className={cn(CARD, "px-5 pb-2 pt-5")}>
        <h3 className={cn("flex items-center gap-3.5 text-[19px] font-bold", NAVY)}><ShieldCheck className="h-7 w-7 shrink-0 text-[#156b55] dark:text-primary" />{tr("dkChatGuidelines")}</h3>
        <ul className="mt-2">
          {rows.map(([Icon, title, desc]) => (
            <li key={title} className="flex items-stretch gap-5">
              <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center self-center rounded-[18px] bg-[#e2f6ed] text-[#156b55] shadow-[0_4px_10px_rgba(14,59,67,0.05)] dark:bg-primary/15 dark:text-primary"><Icon className="h-[26px] w-[26px]" /></span>
              <span className="min-w-0 flex-1 border-t border-[#dcefe9] py-4 dark:border-border">
                <span className={cn("block text-[15px]/[1.35] font-bold", NAVY)}>{tr(title)}</span>
                <span className={cn("mt-0.5 block text-[14px]/[1.45]", BODY)}>{tr(desc)}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="relative isolate overflow-hidden rounded-[22px] border border-[#fbd0d0] bg-gradient-to-b from-[#fdeaea] to-[#fbd5d5] px-5 pb-5 pt-4 shadow-[0_6px_20px_rgba(160,40,40,0.07)] dark:border-danger/30 dark:from-danger/15 dark:to-danger/10">
        <SolidPaw className="absolute right-4 top-3.5 -z-10 h-14 w-14 text-[#f4a3a3] dark:text-danger/30" />
        <div className="flex gap-4">
          <span className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#fbd0d0] dark:bg-danger/20"><TriangleAlert className="h-9 w-9 fill-[#e51d2a] text-[#fdeaea]" strokeWidth={1.8} /></span>
          <div className="min-w-0">
            <h3 className={cn("pr-16 pt-2.5 text-[18px]/[1.25] font-bold", NAVY)}>{tr("dkNeedUrgent")}</h3>
            <p className="mt-2.5 text-[14.5px]/[1.5] text-[#4a4560] dark:text-accent-muted">{tr("dkUrgentBody")}</p>
          </div>
        </div>
        <button type="button" onClick={onFindClinic} className="mx-auto mt-3 flex min-h-[50px] w-[84%] items-center justify-center gap-3 rounded-full border-[1.5px] border-[#e5313b] bg-[#feefef] px-4 py-2 text-[15px] font-semibold text-[#d81f2b] transition hover:bg-white dark:bg-transparent dark:text-danger-fg dark:hover:bg-danger/10"><Phone className="h-[22px] w-[22px] shrink-0" />{tr("findNearbyClinic")}<ArrowRight className="h-4 w-4 shrink-0" /></button>
      </section>

      <section className="relative isolate overflow-hidden rounded-[22px] border border-[#c9ebdd] bg-gradient-to-br from-[#e4f8f0] to-[#c8ecdd] px-5 py-5 shadow-[0_6px_20px_rgba(14,59,67,0.05)] dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
        <SolidPaw className="absolute bottom-3 right-5 -z-10 h-14 w-14 rotate-12 text-[#57cfa0] dark:text-primary/30" />
        <div className="flex gap-4">
          <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-[#bfe9d8] dark:bg-primary/15"><Heart className="h-9 w-9 fill-[#156b55] text-[#156b55] dark:fill-primary dark:text-primary" /></span>
          <div className="min-w-0 pr-14">
            <h3 className="text-[16px]/[1.35] font-bold text-[#0c3f4a] dark:text-accent">{tr("healthyPetsHappierLine")}</h3>
            <p className="mt-1 text-[14px]/[1.5] text-[#2f5566] dark:text-accent-muted">{tr("hereToHelpCare")}</p>
          </div>
        </div>
      </section>
      {/* The design's mint hill in the page's bottom-right corner. */}
      <svg aria-hidden="true" viewBox="0 0 400 60" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-8 -right-8 -z-10 hidden h-14 w-[400px] text-[#d9f3e8] dark:hidden xl:block xl:dark:hidden"><path fill="currentColor" d="M0 60C70 20 130 10 190 22s110 30 160 8c25-11 38-20 50-30v60z" /></svg>
    </aside>
  );
}
