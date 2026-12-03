import { useEffect, useRef, useState } from "react";
import { scrollPageTop } from "../../lib/scroll";
import {
  ArrowRight, ChevronRight, Clock, HeartPulse, History, Home, MapPin, MapPinned, MessageCircleMore, MessageSquareDashed, PawPrint, Phone,
  Plus, Send, ShieldCheck, HousePlus, MessageCircleQuestion, Info, Sparkles, Stethoscope, Syringe, Heart, CircleHelp, TriangleAlert, Trash2, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { sendChatMessage } from "../../lib/agent-api";
import { BrandMark } from "../AppShell";
import { Button } from "../ui/button";
import greetingPets from "../../assets/images/greeting-pets.png";
import { MobileHero } from "../ui/page";
import { confirmAction } from "../ConfirmHost";
import { useIsPhone } from "../../lib/use-phone";
import { AiChatAside, AiChatBanner, ChatQuestionBox, ChatRecent, ChatSectionTitle, ChatTopicCards, timeAgo } from "./AiChatDesk";
import aiHeroArt from "../../assets/images/ai-hero-mui.webp";
import { SolidPaw } from "../ui/solid-paw";
import aiRobot from "../../assets/images/ai-robot.webp";

type Sender = "owner" | "assistant";
type Message = { id: string; sender: Sender; text: string };
type Topic = "symptoms" | "care" | "vaccines" | "general";
type Conversation = { id: string; topic: Topic; title: string; preview: string; updatedAt: string; messages: Message[] };

const MAX_CHARS = 500;
const MAX_SAVED = 20;

const TOPICS: Array<{ key: Topic; icon: LucideIcon; title: string; example: string; starter: string }> = [
  { key: "symptoms", icon: Stethoscope, title: "chatTopicSymptoms", example: "chatTopicSymptomsEg", starter: "chatTopicSymptomsStarter" },
  { key: "care", icon: Home, title: "chatTopicCare", example: "chatTopicCareEg", starter: "chatTopicCareStarter" },
  { key: "vaccines", icon: Syringe, title: "chatTopicVaccines", example: "chatTopicVaccinesEg", starter: "chatTopicVaccinesStarter" },
  { key: "general", icon: CircleHelp, title: "chatTopicGeneral", example: "chatTopicGeneralEg", starter: "chatTopicGeneralStarter" },
];
const topicIcon = (t: Topic) => TOPICS.find((x) => x.key === t)?.icon ?? MessageCircleMore;

function storageKey(ownerId: string) { return `companion_ai_chats_${ownerId}`; }
function loadConversations(ownerId: string): Conversation[] {
  try { return JSON.parse(localStorage.getItem(storageKey(ownerId)) ?? "[]") as Conversation[]; } catch { return []; }
}
function saveConversations(ownerId: string, list: Conversation[]) {
  try { localStorage.setItem(storageKey(ownerId), JSON.stringify(list.slice(0, MAX_SAVED))); } catch { /* storage full or blocked */ }
}

/**
 * AI Chat page (SathSuwā Pet Care AI Dashboard design): banner, "Start a new
 * chat" topics and the question box, the current conversation, recent
 * conversations (kept on this device), and guidelines / urgent help on the right.
 */
export function AiChat({ tr, locale, ownerId, firstName, onFindClinic, onOpenVaccinations }: {
  tr: (k: string) => string; locale: string; ownerId: string; onFindClinic: () => void;
  /** Phones: the greeting in the assistant's speech bubble. */
  firstName?: string;
  /** Phones: the "About my pet's vaccinations" card (AI Pet Health Chat design). */
  onOpenVaccinations?: () => void;
}) {
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations(ownerId));
  const [current, setCurrent] = useState<Conversation | null>(null);
  const [topic, setTopic] = useState<Topic>("general");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [current?.messages.length, loading]);

  function persist(conv: Conversation) {
    setConversations((prev) => {
      const next = [conv, ...prev.filter((c) => c.id !== conv.id)];
      saveConversations(ownerId, next);
      return next;
    });
  }

  function pickTopic(t: (typeof TOPICS)[number]) {
    setTopic(t.key);
    setInput(tr(t.starter));
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });
  }

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    const now = new Date().toISOString();
    const base: Conversation = current ?? { id: `chat-${Date.now()}`, topic, title: text.slice(0, 60), preview: "", updatedAt: now, messages: [] };
    const history = base.messages.map((m) => ({ role: m.sender, text: m.text }));
    const withQuestion: Conversation = { ...base, updatedAt: now, messages: [...base.messages, { id: `m-${Date.now()}`, sender: "owner", text }] };
    setCurrent(withQuestion);
    setInput("");
    setLoading(true);
    let reply: string;
    try {
      reply = (await sendChatMessage(text, history)).reply;
    } catch {
      reply = tr("assistantError");
    }
    const done: Conversation = {
      ...withQuestion,
      preview: reply.slice(0, 120),
      updatedAt: new Date().toISOString(),
      messages: [...withQuestion.messages, { id: `m-${Date.now() + 1}`, sender: "assistant", text: reply }],
    };
    setCurrent(done);
    persist(done);
    setLoading(false);
  }

  function newChat() { setCurrent(null); setInput(""); setTopic("general"); }
  async function removeConversation(id: string) {
    if (!(await confirmAction({ tone: "danger", title: tr("cfDeleteChatTitle"), description: tr("cfDeleteChatDesc"), confirmLabel: tr("delete") }))) return;
    setConversations((prev) => { const next = prev.filter((c) => c.id !== id); saveConversations(ownerId, next); return next; });
    if (current?.id === id) newChat();
  }

  const when = (iso: string) => {
    const d = new Date(iso);
    const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86400000);
    const time = d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, " ");
    if (days === 0) return `${tr("today")}, ${time}`;
    if (days === 1) return `${tr("yesterdayWord")}, ${time}`;
    return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  };

  const shown = showAll ? conversations : conversations.slice(0, 3);
  const card = "rounded-2xl border border-border bg-surface shadow-xs";
  const isPhone = useIsPhone();

  // The open conversation's messages (phones and desktop).
  const thread = current ? (
    <>
      {current.messages.map((m) => (
        <div key={m.id} className={cn("flex items-end gap-2.5", m.sender === "owner" && "justify-end")}>
          {m.sender === "assistant" && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10"><BrandMark className="h-6 w-6" /></span>}
          <div className={cn(
            "max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs",
            m.sender === "owner" ? "rounded-br-md bg-primary text-primary-fg" : "rounded-bl-md border border-border bg-surface text-accent",
          )}>{m.text}</div>
        </div>
      ))}
      {loading && (
        <div className="flex items-end gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10"><BrandMark className="h-6 w-6" /></span>
          <div className="flex gap-1 rounded-2xl rounded-bl-md border border-border bg-surface px-4 py-3" aria-label={tr("assistantThinking")}>
            {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-primary/60" style={{ animationDelay: `${i * 150}ms` }} />)}
          </div>
        </div>
      )}
      <div ref={endRef} />
    </>
  ) : null;

  if (isPhone && !current) {
    // Phones, before a chat starts: "SathSuwā AI Pet Health Chat Interface MUI1.png" — the design's robot and
    // empty speech bubble (the greeting is set live in it), "Try asking about…" 2 × 2, Recent Conversations,
    // the question box and the guidance strip. The design's paperclip is left out: the chat takes no files.
    // The urgent-help row is not in the design and stays on purpose. The open conversation keeps the layout below.
    const recent = showAll ? conversations : conversations.slice(0, 1);
    const latin = locale.startsWith("en");
    const subs: Record<Topic, string> = { symptoms: "aiAskSymptomsSub", care: "aiAskCareSub", vaccines: "aiAskVaccinesSub", general: "aiAskGeneralSub" };
    const titles: Record<Topic, string> = { symptoms: "aiAskSymptoms", care: "aiAskCare", vaccines: "aiAskVaccines", general: "aiAskGeneral" };
    const icons: Record<Topic, LucideIcon> = { symptoms: Stethoscope, care: HousePlus, vaccines: Syringe, general: MessageCircleQuestion };
    return (
      <div className="space-y-4 pb-1">
        <section className="relative isolate -mx-4 -mt-20 min-h-[57vw]">
          <img src={aiHeroArt} alt="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[4vw] -z-10 w-full select-none dark:hidden" />
          <img src={aiRobot} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-1 left-3 -z-10 hidden w-[30%] max-w-[130px] select-none dark:block" />
          {/* The bubble's text, placed inside the bubble drawn in the art (dark mode draws its own bubble). */}
          <div className="absolute left-[36.5%] right-[9.5%] top-[28.4vw] flex h-[21vw] flex-col justify-center px-[3.2%] dark:rounded-[22px] dark:bg-surface-tertiary">
            <p className={cn("truncate font-extrabold text-[#13304a] dark:text-accent", latin ? "text-[clamp(15px,4.4vw,20px)]/[1.15]" : "text-[13px]/[1.25]")}>{tr("aiHello").replace("{name}", firstName || "")}</p>
            {/* As drawn: "I'm your AI pet health assistant." on the first line, the question under it. */}
            <p className={cn("mt-1 font-medium text-[#3a5468] dark:text-accent-muted", latin ? "text-[min(3.15vw,14px)]/[1.4]" : "line-clamp-3 text-[11.5px]/[1.35]")}>
              {latin ? tr("aiIntro").split(/(?<=\.)\s+/).map((line, i, all) => <span key={i} className="block whitespace-nowrap">{line}{i === all.length - 1 ? <>{" "}<SolidPaw aria-hidden="true" className="mb-0.5 inline h-[1.1em] w-[1.1em] text-[#156b55] dark:text-primary" /></> : null}</span>) : <>{tr("aiIntro").split(/(?<=\.)\s+/)[0]} <SolidPaw aria-hidden="true" className="mb-0.5 inline h-[1.1em] w-[1.1em] text-[#156b55] dark:text-primary" /></>}
            </p>
          </div>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-[15px]/[1.2] font-bold text-[#13304a] dark:text-accent">
            <Sparkles aria-hidden="true" className="h-5 w-5 shrink-0 fill-[#1d9a6c] text-[#156b55] dark:fill-primary dark:text-primary" />{tr("aiTryAsking")}
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {TOPICS.map((t) => {
              const Icon = icons[t.key];
              return (
                <button key={t.key} type="button" onClick={() => pickTopic(t)} title={tr(t.example)}
                  className={cn("flex min-h-[64px] items-center gap-1.5 rounded-[16px] border bg-[#f1f8f5] py-2 pl-2 pr-1 text-left active:scale-[0.99] dark:bg-surface", topic === t.key && input ? "border-[#156b55]/60" : "border-[#e0ece7] dark:border-border")}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e0f1e9] text-[#156b55] max-[379px]:h-7 max-[379px]:w-7 dark:bg-primary/15 dark:text-primary"><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block font-bold leading-tight text-[#13304a] dark:text-accent", latin ? "text-[min(3.2vw,12.5px)] [overflow-wrap:break-word]" : "text-[12px] [overflow-wrap:break-word]")}>{tr(titles[t.key])}</span>
                    <span className="mt-0.5 line-clamp-2 text-[11px] leading-[1.3] text-[#3a5468] dark:text-accent-subtle">{tr(subs[t.key])}</span>
                  </span>
                  {latin ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#13304a] max-[399px]:hidden dark:text-accent" strokeWidth={2.4} /> : null}
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex min-w-0 items-center gap-2 text-[15px]/[1.2] font-bold text-[#13304a] dark:text-accent"><History aria-hidden="true" className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("pdRecentConvs")}</h2>
            {conversations.length > 1 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="inline-flex shrink-0 items-center gap-1.5 py-2 text-[12.5px] font-bold text-[#156b55] dark:text-primary">
                {showAll ? tr("pdShowFewer") : tr("aiSeeAll")}<ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
          {conversations.length === 0 ? (
            <p className="mt-2 flex items-center gap-3 rounded-[18px] bg-white px-3.5 py-3.5 text-[13px] text-accent-subtle shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:bg-surface">
              <MessageSquareDashed className="h-5 w-5 shrink-0 text-[#156b55] dark:text-primary" />{tr("noConversationsYet")}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {recent.map((c) => (
                <li key={c.id} className="flex items-center gap-1 rounded-[16px] bg-white py-2.5 pl-3 pr-1 shadow-[0_4px_16px_rgba(14,59,67,0.06)] dark:border dark:border-border dark:bg-surface">
                  <button type="button" onClick={() => { setCurrent(c); setTopic(c.topic); scrollPageTop(); }} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e0f1e9] text-[#156b55] dark:bg-primary/15 dark:text-primary"><MessageCircleMore className="h-[18px] w-[18px]" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold text-[#13304a] dark:text-accent">{c.title}</span>
                      <span className="mt-0.5 block text-[11.5px] text-[#3a5468] dark:text-accent-subtle">{timeAgo(c.updatedAt, locale)}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#13304a] dark:text-accent" />
                  </button>
                  <button type="button" onClick={() => void removeConversation(c.id)} aria-label={tr("delete")} className="flex h-10 w-9 shrink-0 items-center justify-center text-danger-fg"><Trash2 className="h-[18px] w-[18px]" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-2.5">
          <form className="flex items-center gap-2 rounded-full border-[1.5px] border-[#cfe5dc] bg-white py-1.5 pl-4 pr-1.5 shadow-[0_4px_14px_rgba(14,59,67,0.06)] focus-within:border-[#156b55] dark:border-border dark:bg-surface" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={MAX_CHARS}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
              placeholder={tr("typeQuestionHere")}
              aria-label={tr("typeQuestionHere")}
              disabled={loading}
              className={cn("max-h-24 min-h-[24px] min-w-0 flex-1 resize-none bg-transparent py-1 text-[13.5px] leading-6 text-accent outline-none placeholder:text-[#6b7785]", !input && "h-8 overflow-hidden")}
            />
            <button type="submit" disabled={loading || !input.trim()} aria-label={tr("send")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#156b55] text-white shadow-[0_4px_10px_rgba(17,115,101,0.3)] disabled:cursor-not-allowed disabled:opacity-90 dark:bg-primary">
              <Send className="h-5 w-5" />
            </button>
          </form>
          <p className="flex items-center justify-center gap-1.5 rounded-full bg-[#e4f3eb] px-3 py-2 text-center text-[11px]/[1.35] text-[#3a5468] dark:bg-primary/10 dark:text-accent-muted">
            <Info aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#156b55] dark:text-primary" />
            <span>{tr("aiGuidanceOnly")}</span>
            {input.length > MAX_CHARS - 100 ? <span className="tabular-nums text-accent-subtle">{input.length}/{MAX_CHARS}</span> : null}
          </p>
        </section>

        {/* Not in the design, kept on purpose: a one-line pointer for emergencies. */}
        <button type="button" onClick={onFindClinic} className="flex w-full items-center gap-2.5 rounded-[18px] border border-danger/20 bg-danger-light/50 px-3 py-2.5 text-left">
          <TriangleAlert className="h-5 w-5 shrink-0 text-danger-fg" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-[#13304a] dark:text-accent">{tr("needUrgentHelp")}</span>
            <span className="block text-xs leading-snug text-accent-subtle">{tr("chatUrgentShort")}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-danger-fg" />
        </button>
      </div>
    );
  }

  if (!isPhone) {
    // Desktop: "SathSuwā AI Pet Health Dashboard DB.png". An open conversation takes the place of the topic cards.
    const list = showAll ? conversations : conversations.slice(0, 2);
    return (
      <div className="relative isolate grid grid-cols-1 gap-x-6 gap-y-6 xl:grid-cols-[minmax(0,1fr)_350px] 2xl:grid-cols-[minmax(0,1fr)_386px]">
        <div className="min-w-0">
          <AiChatBanner tr={tr} latin={locale.startsWith("en")} />
          <div className="mt-4 space-y-5">
            <section>
              <ChatSectionTitle
                icon={current ? MessageCircleMore : Sparkles}
                action={current ? <Button variant="secondary" size="sm" onClick={newChat} className="rounded-full"><Plus />{tr("newChat")}</Button> : null}
              >{current ? tr("currentConversation") : tr("dkStartConv")}</ChatSectionTitle>
              {current ? (
                <div className="mt-4 max-h-[420px] space-y-3.5 overflow-y-auto rounded-[22px] border border-[#dcefe9] bg-white/90 p-5 dark:border-border dark:bg-surface">{thread}</div>
              ) : (
                <ChatTopicCards
                  topics={TOPICS.map((t) => ({ key: t.key, title: tr(t.title), example: tr(t.key === "care" ? "dkCareEg" : t.example) }))}
                  latin={locale.startsWith("en")}
                  active={input ? topic : null}
                  onPick={(key) => { const t = TOPICS.find((x) => x.key === key); if (t) pickTopic(t); }}
                />
              )}
            </section>
            <ChatQuestionBox
              tr={tr}
              canSend={!loading && !!input.trim()}
              onSubmit={() => void send()}
              count={`${input.length}/${MAX_CHARS}`}
              field={(
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  maxLength={MAX_CHARS}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                  placeholder={tr("typeQuestionHere")}
                  aria-label={tr("typeQuestionHere")}
                  disabled={loading}
                  // Grows with the question, up to four lines.
                  className="max-h-[112px] min-h-[28px] min-w-0 flex-1 resize-none bg-transparent py-0.5 text-[17px]/[1.45] text-[#0f2a4d] outline-none [field-sizing:content] placeholder:text-[#3a5468] dark:text-accent"
                />
              )}
            />
            <ChatRecent
              tr={tr}
              locale={locale}
              total={conversations.length}
              items={list.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt, icon: topicIcon(c.topic), text: `${c.title} ${c.messages.filter((m) => m.sender === "owner").map((m) => m.text).join(" ")}` }))}
              showAll={showAll}
              onToggleAll={() => setShowAll((v) => !v)}
              onOpen={(id) => { const c = conversations.find((x) => x.id === id); if (c) { setCurrent(c); setTopic(c.topic); } }}
              onDelete={(id) => void removeConversation(id)}
            />
          </div>
        </div>
        <AiChatAside tr={tr} onFindClinic={onFindClinic} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 max-sm:gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5 max-sm:space-y-3">
        {/* Banner */}
        <MobileHero icon={MessageCircleMore} title={tr("navAiChat")} subtitle={tr("aiChatTagline")} body={tr("aiChatBannerBody")} />
        <section className="relative isolate overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-[#f2faf7] via-[#e9f6f1] to-[#dcefe7] p-5 shadow-xs max-lg:hidden dark:from-surface dark:via-surface dark:to-surface-secondary sm:p-6 lg:min-h-[150px]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[40%] min-[1440px]:block">
            <span className="absolute -bottom-10 right-[-8%] h-[150%] w-[80%] rounded-full bg-[#cfe8dd]/70 dark:bg-primary/10" />
          </div>
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#25a882] to-[#156b55] text-white shadow-md sm:h-16 sm:w-16">
              <MessageCircleMore className="h-8 w-8" />
            </span>
            <div className="min-w-0 min-[1440px]:max-w-[calc(100%-400px)]">
              <h2 className="text-[22px]/[1.2] font-bold tracking-tight text-[#13304a] dark:text-accent sm:text-[26px]/[1.2]">{tr("navAiChat")}</h2>
              <p className="mt-1 text-[15px] text-[#0e4c5f] dark:text-accent-muted">{tr("aiChatTagline")}</p>
              <p className="mt-2 text-[13px] leading-relaxed text-accent-subtle">{tr("aiChatBannerBody")}</p>
            </div>
          </div>
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-28 -z-10 hidden h-[136px] w-[230px] overflow-hidden min-[1440px]:block">
            <img src={greetingPets} alt="" className="h-full w-full object-cover object-[52%_100%] [mask-image:linear-gradient(to_right,transparent,#000_14%,#000_86%,transparent)] dark:opacity-80" />
          </span>
          <p aria-hidden="true" className="pointer-events-none absolute right-5 top-5 -z-10 hidden w-40 whitespace-pre-line text-right font-brand text-lg font-medium italic leading-snug text-[#0e4c5f] -rotate-6 dark:text-accent 2xl:block">{tr("healthyPetsHappier")}</p>
        </section>

        {/* Start a new chat / current conversation */}
        <section className={cn(card, "p-5", !current && "max-sm:border-0 max-sm:!bg-transparent max-sm:p-0 max-sm:shadow-none")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className={cn("text-[16px] font-bold text-[#13304a] dark:text-accent", !current && "max-sm:text-[15px]")}>{current ? tr("currentConversation") : tr("startNewChat")}</h3>
              {!current && <p className="text-xs text-accent-subtle sm:hidden">{tr("chatChooseTopic")}</p>}
            </div>
            {current && <Button variant="outline" size="sm" onClick={newChat} className="rounded-full border-primary/50 text-primary hover:bg-primary/5"><Plus />{tr("newChat")}</Button>}
          </div>

          {!current ? (
            <div className="mt-4 grid gap-3 max-sm:mt-2 max-sm:grid-cols-2 max-sm:gap-2 sm:grid-cols-2 2xl:grid-cols-4">
              {TOPICS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => pickTopic(t)}
                  title={tr(t.example)}
                  className={cn("group flex items-center gap-3 rounded-xl border bg-surface p-3.5 text-left transition-all hover:border-primary/40 hover:shadow-sm max-sm:min-h-12 max-sm:gap-2 max-sm:rounded-xl max-sm:px-2.5 max-sm:py-2 max-sm:active:scale-[0.99]", topic === t.key && input ? "border-primary/50 bg-primary/[0.04]" : "border-border")}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary max-sm:h-8 max-sm:w-8"><t.icon className="h-5 w-5 max-sm:h-4 max-sm:w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold leading-tight text-[#13304a] [overflow-wrap:break-word] dark:text-accent">{tr(t.title)}</span>
                    <span className="block text-xs leading-snug text-accent-subtle max-sm:hidden">{tr(t.example)}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint group-hover:text-primary max-sm:hidden" />
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-4 max-h-[420px] space-y-3.5 overflow-y-auto rounded-xl bg-surface-secondary/60 p-4">
              {thread}
            </div>
          )}

          {/* Question box */}
          <form className="mt-4 rounded-2xl border max-sm:mt-2.5 border-border bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <div className="flex items-start gap-3 p-3 max-sm:items-end max-sm:gap-2 max-sm:p-2 max-sm:pl-3.5">
              <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary max-sm:hidden"><Sparkles className="h-4 w-4" /></span>
              <textarea
                ref={inputRef}
                rows={2}
                value={input}
                maxLength={MAX_CHARS}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder={tr("typeQuestionHere")}
                aria-label={tr("typeQuestionHere")}
                disabled={loading}
                className="min-h-[52px] flex-1 resize-none bg-transparent py-2 text-[13px] text-accent outline-none placeholder:text-accent-faint max-sm:min-h-[40px]"
              />
              <button type="submit" disabled={loading || !input.trim()} aria-label={tr("send")} className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg shadow-sm transition-opacity hover:bg-primary-hover disabled:opacity-40 max-sm:h-9 max-sm:w-9">
                <Send className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2 text-xs text-accent-subtle max-sm:px-3.5 max-sm:py-1.5">
              <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{tr("usesLast6")}</span>
              <span className="tabular-nums">{input.length}/{MAX_CHARS}</span>
            </div>
          </form>
        </section>

        {onOpenVaccinations && !current && (
          <button type="button" onClick={onOpenVaccinations} className="flex w-full items-center gap-2.5 rounded-2xl border border-border bg-surface px-3 py-2.5 text-left shadow-xs active:scale-[0.99] sm:hidden">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Syringe className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold text-[#13304a] dark:text-accent">{tr("chatVaxTitle")}</span>
              <span className="block truncate text-xs text-accent-subtle">{tr("chatVaxDesc")}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
          </button>
        )}

        {/* Recent conversations */}
        <section className={cn(card, "p-5 max-sm:p-3.5")}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[16px] font-bold text-[#13304a] dark:text-accent max-sm:text-[15px]">{tr("recentConversations")}</h3>
            {conversations.length > 3 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
                {showAll ? tr("showFewer") : tr("viewAll")}<ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {conversations.length === 0 ? (
            <>
              <p className="mt-3 flex items-center gap-3 rounded-xl bg-surface-secondary px-4 py-3 text-[13px] text-accent-subtle max-sm:hidden">
                <MessageSquareDashed className="h-5 w-5 shrink-0 text-primary" />{tr("noConversationsYet")}
              </p>
              <p className="mt-1 flex items-center gap-2 text-xs text-accent-subtle sm:hidden"><MessageSquareDashed className="h-4 w-4 shrink-0 text-primary" />{tr("noConversationsYet")}</p>
            </>
          ) : (
            <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
              {shown.map((c) => {
                const Icon = topicIcon(c.topic);
                return (
                  <li key={c.id} className="group flex items-center gap-3 px-3 py-3 sm:px-4">
                    <button type="button" onClick={() => { setCurrent(c); setTopic(c.topic); scrollPageTop(); }} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary max-sm:h-9 max-sm:w-9"><Icon className="h-5 w-5 max-sm:h-4 max-sm:w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-[13px] font-semibold text-[#13304a] dark:text-accent">{c.title}</span>
                          <span className="shrink-0 text-xs text-accent-faint">{when(c.updatedAt)}</span>
                        </span>
                        <span className="block truncate text-xs text-accent-subtle">{c.preview}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint" />
                    </button>
                    <button type="button" onClick={() => void removeConversation(c.id)} aria-label={tr("delete")} className="rounded-full p-1.5 text-danger-fg opacity-60 transition hover:bg-danger-light hover:opacity-100"><Trash2 className="h-4 w-4" /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Right column */}
      <aside className="space-y-5 max-sm:space-y-3">
        <section className={cn(card, "p-5 max-sm:hidden")}>
          <h3 className="flex items-center gap-2.5 text-[16px] font-bold text-[#13304a] dark:text-accent"><ShieldCheck className="h-5 w-5 text-primary" />{tr("chatGuidelines")}</h3>
          <ul className="mt-3 divide-y divide-border rounded-xl bg-surface-secondary/60">
            {([
              [PawPrint, "chatGuide1", "chatGuide1Desc"],
              [Stethoscope, "chatGuide2", "chatGuide2Desc"],
              [HeartPulse, "chatGuide3", "chatGuide3Desc"],
              [MapPinned, "chatGuide4", "chatGuide4Desc"],
            ] as const).map(([Icon, title, desc]) => (
              <li key={title} className="flex gap-3 p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-primary shadow-xs"><Icon className="h-5 w-5" /></span>
                <span>
                  <span className="block text-[13px] font-semibold text-[#13304a] dark:text-accent">{tr(title)}</span>
                  <span className="block text-xs leading-snug text-accent-subtle">{tr(desc)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl bg-primary/[0.09] p-5 max-sm:hidden">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg"><TriangleAlert className="h-5 w-5" /></span>
            <div>
              <h3 className="text-[15px] font-bold text-[#13304a] dark:text-accent">{tr("needUrgentHelp")}</h3>
              <p className="mt-1 text-xs leading-relaxed text-accent-muted">{tr("needUrgentHelpDesc")}</p>
            </div>
          </div>
          <Button variant="outline" onClick={onFindClinic} className="mt-4 h-10 w-full rounded-full border-primary bg-surface text-primary hover:bg-primary/5"><Phone />{tr("findNearbyClinic")}</Button>
        </section>
        {/* Phones: one row — the urgent note and a small clinic button */}
        <section className="flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-2xl border border-danger/25 bg-danger-light/60 px-3 py-2.5 sm:hidden">
          <TriangleAlert className="h-5 w-5 shrink-0 text-danger-fg" />
          <span className="min-w-[55%] flex-1">
            <span className="block text-[13.5px] font-semibold text-[#13304a] dark:text-accent">{tr("needUrgentHelp")}</span>
            <span className="block text-xs leading-snug text-accent-subtle [overflow-wrap:anywhere]">{tr("chatUrgentShort")}</span>
          </span>
          <Button variant="dangerOutline" onClick={onFindClinic} className="h-auto min-h-9 shrink-0 whitespace-normal rounded-full px-3 py-1.5 text-[12.5px] leading-tight max-[360px]:[&>svg]:hidden"><MapPin />{tr("phFindClinic")}</Button>
        </section>

        <section className="relative isolate overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-surface to-[#eef8f4] p-5 shadow-xs dark:to-surface-secondary max-sm:hidden">
          <PawPrint aria-hidden="true" className="absolute -bottom-2 right-3 -z-10 h-14 w-14 -rotate-12 fill-current text-primary/10" />
          <PawPrint aria-hidden="true" className="absolute right-14 top-3 -z-10 h-7 w-7 rotate-12 fill-current text-primary/10" />
          <div className="flex gap-3">
            <PawPrint className="mt-0.5 h-6 w-6 shrink-0 fill-current text-primary" />
            <div>
              <h3 className="text-[14px] font-bold text-[#13304a] dark:text-accent">{tr("healthyPetsHappierLine")}</h3>
              <p className="mt-1 text-xs leading-relaxed text-accent-subtle">{tr("hereToHelpCare")} <Heart className="inline h-3.5 w-3.5 align-[-2px] text-primary" /></p>
            </div>
          </div>
        </section>
      </aside>
    </div>
  );
}
