import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, Bone, Brain, Bug, Check, ChevronLeft, ChevronRight, ChevronRight as Chevron, ClipboardCheck, Ear, FileText, Footprints, HeartPulse, History,
  Pencil, Plus, Search, ShieldCheck, Sparkles, Stethoscope, Target, ThumbsUp, Trash2, type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";
import type { AuditEntry } from "../../lib/admin-api";
import type { FeedbackSummary } from "../../lib/prediction-api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { EmptyState, FeatureBanner, Skeleton } from "../ui/page";
import { fill } from "../ConfirmHost";
import { DateRangeFilter, FilterSelect, InfoBar, SortHeader, inDateRange, type SortDir } from "./AdminUI";

type ClassReport = { precision: number; recall: number; "f1-score": number; support: number };
export type ModelInfo = {
  condition_model_loaded: boolean;
  risk_model_loaded: boolean;
  condition_metrics?: {
    model?: string; dataset?: string; n_train?: number; n_test?: number; accuracy?: number; macro_f1?: number; labels?: string[];
    classification_report?: Record<string, ClassReport | number>;
  } | null;
  risk_metrics?: { model?: string; dataset?: string; n_train?: number; n_test?: number; roc_auc?: number; pr_auc?: number; positive_rate?: number } | null;
};

/** The five classes learned from the real Kaggle dataset; the other six are knowledge-grounded synthetic rows. */
const REAL_CLASSES = ["Skin Irritations", "Parasites", "Ear Infections", "Digestive Issues", "Mobility Problems"];
const SYNTH_CLASSES = ["Chronic Kidney Disease", "Diabetes Mellitus", "Heart Disease", "Liver Disease", "Pancreatitis", "Cancer"];

/** Display names (mirror of the Python services' names_i18n.py for these classes). */
const CONDITION_NAMES: Record<string, { en: string; si: string; ta: string; icon: LucideIcon }> = {
  "Skin Irritations": { en: "Skin irritations", si: "සමේ කෝපවීම්", ta: "தோல் எரிச்சல்கள்", icon: Sparkles },
  "Parasites": { en: "Parasites", si: "පරපෝෂිතයන්", ta: "ஒட்டுண்ணிகள்", icon: Bug },
  "Ear Infections": { en: "Ear infections", si: "කන් ආසාදන", ta: "காது தொற்றுகள்", icon: Ear },
  "Digestive Issues": { en: "Digestive issues", si: "ජීරණ ගැටලු", ta: "செரிமான பிரச்சனைகள்", icon: Stethoscope },
  "Mobility Problems": { en: "Mobility problems", si: "චලන ගැටලු", ta: "இயக்கச் சிக்கல்கள்", icon: Footprints },
  "Chronic Kidney Disease": { en: "Chronic kidney disease", si: "නිදන්ගත වකුගඩු රෝගය", ta: "நாள்பட்ட சிறுநீரக நோய்", icon: Bone },
  "Diabetes Mellitus": { en: "Diabetes mellitus", si: "දියවැඩියාව", ta: "நீரிழிவு நோய்", icon: HeartPulse },
  "Heart Disease": { en: "Heart disease", si: "හෘද රෝගය", ta: "இதய நோய்", icon: HeartPulse },
  "Liver Disease": { en: "Liver disease", si: "අක්මා රෝගය", ta: "கல்லீரல் நோய்", icon: Stethoscope },
  "Pancreatitis": { en: "Pancreatitis", si: "අග්න්‍යාශ ප්‍රදාහය", ta: "கணைய அழற்சி", icon: Stethoscope },
  "Cancer": { en: "Cancer", si: "පිළිකා", ta: "புற்றுநோய்", icon: Target },
};

/** One colour per table row, as in the design (bar + icon tint). */
const ROW_TONES = [
  { icon: "bg-[#e3f5ec] text-[#1f9254]", bar: "bg-[#3fb27a]" },
  { icon: "bg-[#fdf3dd] text-[#c98a06]", bar: "bg-[#f2b62b]" },
  { icon: "bg-[#eeeafd] text-[#6c4fd6]", bar: "bg-[#7c5ce0]" },
  { icon: "bg-[#e3eefc] text-[#2f62b8]", bar: "bg-[#2f73c9]" },
  { icon: "bg-[#fde8ec] text-[#d93f55]", bar: "bg-[#e85d75]" },
  { icon: "bg-[#e0f4f4] text-[#127c7c]", bar: "bg-[#22a6a6]" },
];

type ActionType = "create" | "update" | "remove" | "approve" | "other";
function actionType(action: string): ActionType {
  const v = action.toLowerCase();
  if (/delete|remove|reject|deactivat|withdr|hide|cancel/.test(v)) return "remove";
  if (/approve|activat|restore|resolve|confirm/.test(v)) return "approve";
  if (/add|create|publish|send|new|broadcast/.test(v)) return "create";
  if (/edit|update|change|mark|save/.test(v)) return "update";
  return "other";
}
const TYPE_LOOK: Record<ActionType, { icon: LucideIcon; cls: string }> = {
  create: { icon: Plus, cls: "bg-[#e3eefc] text-[#2f62b8] dark:bg-info/15 dark:text-info-fg" },
  update: { icon: Pencil, cls: "bg-[#eeeafd] text-[#6c4fd6] dark:bg-primary/15 dark:text-primary" },
  remove: { icon: Trash2, cls: "bg-[#fdeee3] text-[#e0661b] dark:bg-warning/15 dark:text-warning-fg" },
  approve: { icon: Check, cls: "bg-[#e3f5ec] text-[#1f9254] dark:bg-success/15 dark:text-success-fg" },
  other: { icon: History, cls: "bg-[#e6f4ee] text-[#1b6f5e] dark:bg-primary/15 dark:text-primary" },
};

type Tab = "perf" | "actions" | "log";
const PAGE_SIZE = 10;
const card = "rounded-[20px] border border-[#e3efea] bg-surface shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border";

function useTr() {
  const language = useLanguageStore((s) => s.language);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  return { language, locale, tr: (key: string) => t(language, key) };
}

/** "27 Sep 2026 • 09:24 AM" */
function useWhen() {
  const { language, locale } = useTr();
  return (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} • ${d.toLocaleTimeString(language === "en" ? "en-US" : locale, { hour: "2-digit", minute: "2-digit", hour12: true })}`;
  };
}

function Ring({ value, color }: { value: number; color: string }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <span className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 88 88" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="44" cy="44" r={r} fill="none" strokeWidth="7" className="stroke-surface-tertiary" />
        <circle cx="44" cy="44" r={r} fill="none" strokeWidth="7" strokeLinecap="round" stroke={color} strokeDasharray={`${c * Math.min(1, value)} ${c}`} />
      </svg>
      <span className="text-[15px] font-bold tabular-nums text-[#0e3b43] dark:text-accent">{(value * 100).toFixed(1)}%</span>
    </span>
  );
}

export function AdminAiAudit({ modelInfo, feedback, audit }: { modelInfo: ModelInfo | null; feedback: FeedbackSummary | null; audit: AuditEntry[] | null }) {
  const { tr } = useTr();
  const [tab, setTab] = useState<Tab>("perf");
  const tabs: Array<{ value: Tab; label: string; icon: LucideIcon }> = [
    { value: "perf", label: tr("aiTabPerf"), icon: Brain },
    { value: "actions", label: tr("aiTabActions"), icon: History },
    { value: "log", label: tr("aiTabLog"), icon: FileText },
  ];
  return (
    <div className="animate-in space-y-5">
      <FeatureBanner icon={Brain} title={tr("aiTitle")} subtitle={tr("aiSubtitle")} />
      <div role="tablist" aria-label={tr("aiTitle")} className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-[#e3efea] bg-surface p-1.5 shadow-[0_2px_10px_rgba(14,59,67,0.04)] dark:border-border sm:inline-flex sm:w-auto">
        {tabs.map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
            className={cn("flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-[14px] font-medium transition-colors sm:flex-none sm:px-5",
              tab === value ? "bg-[#1b6f5e] text-white shadow-sm dark:bg-primary" : "text-[#0e3b43] hover:bg-surface-secondary dark:text-accent")}>
            <Icon className="h-5 w-5" strokeWidth={1.75} />{label}
          </button>
        ))}
      </div>
      {tab === "perf" && <Performance modelInfo={modelInfo} feedback={feedback} audit={audit} onOpenLog={() => setTab("log")} />}
      {tab === "actions" && <ActionsList audit={audit} />}
      {tab === "log" && <AuditLogTable audit={audit} />}
    </div>
  );
}

// ── AI performance ─────────────────────────────────────────────────────────

function Performance({ modelInfo, feedback, audit, onOpenLog }: { modelInfo: ModelInfo | null; feedback: FeedbackSummary | null; audit: AuditEntry[] | null; onOpenLog: () => void }) {
  const { tr, language } = useTr();
  const when = useWhen();
  const [details, setDetails] = useState<"cond" | "risk" | "overall" | null>(null);
  const [set, setSet] = useState<"real" | "synthetic">("real");
  const cm = modelInfo?.condition_metrics ?? null;
  const rm = modelInfo?.risk_metrics ?? null;
  const report = (cm?.classification_report ?? {}) as Record<string, ClassReport>;
  const nClasses = cm?.labels?.length ?? 11;
  // The unrounded macro average from the report (metrics.json rounds macro_f1 to 4 places).
  const macroF1 = (cm?.classification_report?.["macro avg"] as ClassReport | undefined)?.["f1-score"] ?? cm?.macro_f1;

  const cards = [
    { key: "cond" as const, title: tr("aiCondTitle"), metric: tr("aiAccuracy"), value: cm?.accuracy, icon: Target, tile: "bg-[#e3f5ec] text-[#1b6f5e]", ring: "#1b6f5e", bar: "from-[#1b6f5e] to-[#7fd1b0]", wrap: "" },
    { key: "risk" as const, title: tr("aiRiskTitle"), metric: tr("aiRocAuc"), value: rm?.roc_auc, icon: ShieldCheck, tile: "bg-[#e3eefc] text-[#2f62b8]", ring: "#2f73c9", bar: "from-[#2f73c9] to-[#9cc4f0]", wrap: "" },
    { key: "overall" as const, title: tr("aiOverallTitle"), metric: tr("aiAvgF1"), value: macroF1, icon: Brain, tile: "bg-[#eeeafd] text-[#6c4fd6]", ring: "#7c5ce0", bar: "from-[#7c5ce0] to-[#c9b8f5]", wrap: "bg-gradient-to-br from-surface to-[#f6f2ff] dark:to-surface-secondary" },
  ];
  const rows = (set === "real" ? REAL_CLASSES : SYNTH_CLASSES).filter((c) => report[c]);
  const name = (c: string) => { const n = CONDITION_NAMES[c]; return n ? n[language as "en" | "si" | "ta"] ?? n.en : c; };
  const recent = (audit ?? []).slice(0, 4);

  return (
    <>
      {modelInfo === null ? (
        <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-[20px]" />)}</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {cards.map((c) => (
            <section key={c.key} className={cn(card, "flex flex-col p-5", c.wrap)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl dark:bg-primary/15 dark:text-primary", c.tile)}><c.icon className="h-7 w-7" strokeWidth={1.7} /></span>
                    <p className="font-semibold text-[#0e3b43] dark:text-accent">{c.title}</p>
                  </div>
                  <p className="mt-3 text-xs text-accent-subtle">{c.metric}</p>
                  <p className="text-[28px] font-semibold leading-tight tabular-nums text-[#0e3b43] dark:text-accent">{c.value != null ? c.value.toFixed(3) : "—"}</p>
                </div>
                {c.value != null ? <Ring value={c.value} color={c.ring} /> : null}
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-tertiary">
                <div className={cn("h-full rounded-full bg-gradient-to-r", c.bar)} style={{ width: `${Math.round((c.value ?? 0) * 100)}%` }} />
              </div>
              <button type="button" onClick={() => setDetails(c.key)} className="mt-3 inline-flex min-h-[40px] w-fit items-center gap-1.5 text-[13px] font-medium text-[#1b6f5e] hover:underline dark:text-primary">
                {tr("aiViewDetails")}<ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>
          ))}
        </div>
      )}
      {modelInfo && !cm && !rm ? <InfoBar>{tr("aiNoModel")}</InfoBar> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* Per-class table */}
        <section className={cn(card, "p-4 sm:p-5")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[17px] font-semibold text-[#0e3b43] dark:text-accent">{tr("aiByClass")}</h3>
            <div className="inline-flex rounded-full border border-[#e3efea] p-1 dark:border-border" role="tablist">
              {(["real", "synthetic"] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={set === k} onClick={() => setSet(k)}
                  className={cn("rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors", set === k ? "bg-[#1b6f5e] text-white dark:bg-primary" : "text-[#0e3b43] hover:bg-surface-secondary dark:text-accent")}>
                  {fill(tr(k === "real" ? "aiReal" : "aiSynthetic"), { n: String(k === "real" ? REAL_CLASSES.length : SYNTH_CLASSES.length) })}
                </button>
              ))}
            </div>
          </div>
          {modelInfo === null ? (
            <div className="mt-4 space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
          ) : rows.length === 0 ? (
            <EmptyState icon={Brain} title={tr("aiNoModel")} />
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr className="bg-[#f3f9f7] text-left text-xs font-medium text-[#4b6475] dark:bg-surface-secondary dark:text-accent-muted">
                    <th className="rounded-l-lg px-3 py-2.5 font-medium">{tr("aiColCondition")}</th>
                    <th className="px-3 py-2.5 font-medium">{tr("aiColF1")}</th>
                    <th className="px-3 py-2.5 font-medium">{tr("aiColPrecision")}</th>
                    <th className="rounded-r-lg px-3 py-2.5 font-medium">{tr("aiColRecall")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c, i) => {
                    const r = report[c];
                    const tone = ROW_TONES[i % ROW_TONES.length];
                    const Icon = CONDITION_NAMES[c]?.icon ?? Stethoscope;
                    const cell = (v: number) => (
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-2.5">
                          <span className="w-9 tabular-nums text-[#0e3b43] dark:text-accent">{v.toFixed(2)}</span>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-tertiary"><span className={cn("block h-full rounded-full", tone.bar)} style={{ width: `${Math.round(v * 100)}%` }} /></span>
                        </span>
                      </td>
                    );
                    return (
                      <tr key={c} className="border-b border-[#eef4f1] last:border-0 dark:border-border">
                        <td className="px-3 py-3">
                          <span className="flex items-center gap-2.5 text-[#0e3b43] dark:text-accent">
                            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full dark:bg-primary/15 dark:text-primary", tone.icon)}><Icon className="h-4 w-4" /></span>
                            {name(c)}
                          </span>
                        </td>
                        {cell(r["f1-score"])}{cell(r.precision)}{cell(r.recall)}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {set === "synthetic" ? <p className="mt-3 rounded-xl bg-warning-light px-3.5 py-2.5 text-xs text-warning-fg">{tr("aiSynthNote")}</p> : null}
            </div>
          )}
        </section>

        {/* Recent admin actions */}
        <section className={cn(card, "p-4 sm:p-5")}>
          <h3 className="text-[17px] font-semibold text-[#0e3b43] dark:text-accent">{tr("aiRecentActions")}</h3>
          {audit === null ? (
            <div className="mt-4 space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
          ) : recent.length === 0 ? (
            <EmptyState icon={History} title={tr("aiNoActions")} />
          ) : (
            <ul className="mt-3 divide-y divide-[#eef4f1] dark:divide-border">
              {recent.map((e) => {
                const look = TYPE_LOOK[actionType(e.action)];
                return (
                  <li key={e.id}>
                    <button type="button" onClick={onOpenLog} className="flex w-full items-center gap-3.5 rounded-xl px-1 py-3 text-left transition-colors hover:bg-surface-secondary">
                      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", look.cls)}><look.icon className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{e.action}</span>
                        <span className="block truncate text-[13px] text-accent-muted">{e.target}</span>
                        <span className="block text-xs text-accent-subtle">{when(e.at)}</span>
                      </span>
                      <Chevron className="h-4 w-4 shrink-0 text-accent-faint" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Owners' "helpful?" answers and vet-confirmed diagnoses (the learning loop). */}
      {feedback && feedback.feedback_count + feedback.diagnosed_count > 0 ? (
        <section className={cn(card, "p-4 sm:p-5")}>
          <h3 className="text-[17px] font-semibold text-[#0e3b43] dark:text-accent">{tr("aiFeedbackTitle")}</h3>
          <p className="text-[13px] text-accent-subtle">{tr("feedbackAnalyticsDetail")}</p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              { icon: ThumbsUp, tone: "bg-[#e3f5ec] text-[#1f9254]", label: tr("ownerHelpfulRate"), value: feedback.helpful_rate != null ? `${Math.round(feedback.helpful_rate * 100)}%` : "—", hint: tr("responsesCount").replace("{n}", String(feedback.feedback_count)) },
              { icon: ClipboardCheck, tone: "bg-[#e3eefc] text-[#2f62b8]", label: tr("diagnosesConfirmed"), value: String(feedback.diagnosed_count), hint: `/ ${feedback.total_predictions}` },
              { icon: Brain, tone: "bg-[#eeeafd] text-[#6c4fd6]", label: tr("aiVetAgreement"), value: feedback.ai_vs_vet_agreement_rate != null ? `${Math.round(feedback.ai_vs_vet_agreement_rate * 100)}%` : "—", hint: `${feedback.ai_vs_vet_agreement}/${feedback.diagnosed_count}` },
            ].map((k) => (
              <div key={k.label} className="flex items-center gap-3 rounded-2xl border border-[#e3efea] p-4 dark:border-border">
                <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl dark:bg-primary/15 dark:text-primary", k.tone)}><k.icon className="h-5 w-5" /></span>
                <span className="min-w-0">
                  <span className="block text-2xl font-bold tabular-nums text-[#0e3b43] dark:text-accent">{k.value}</span>
                  <span className="block text-[13px] text-accent-subtle">{k.label} · {k.hint}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <ModelDetailsDialog which={details} modelInfo={modelInfo} nClasses={nClasses} onClose={() => setDetails(null)} />
    </>
  );
}

function ModelDetailsDialog({ which, modelInfo, nClasses, onClose }: { which: "cond" | "risk" | "overall" | null; modelInfo: ModelInfo | null; nClasses: number; onClose: () => void }) {
  const { tr } = useTr();
  const cm = modelInfo?.condition_metrics;
  const rm = modelInfo?.risk_metrics;
  const isRisk = which === "risk";
  const m = isRisk ? rm : cm;
  const loaded = isRisk ? modelInfo?.risk_model_loaded : modelInfo?.condition_model_loaded;
  const title = tr(which === "risk" ? "aiRiskTitle" : which === "overall" ? "aiOverallTitle" : "aiCondTitle");
  const note = which === "risk" ? tr("aiRiskNote") : which === "overall" ? fill(tr("aiOverallNote"), { n: String(nClasses) }) : tr("aiCondNote");
  const rows: Array<[string, string]> = [
    [tr("aiDetStatus"), tr(loaded ? "modelLoaded" : "modelNotLoaded")],
    ...(which === "risk"
      ? [[tr("aiRocAuc"), rm?.roc_auc?.toFixed(3) ?? "—"], ["PR AUC", rm?.pr_auc?.toFixed(3) ?? "—"]] as Array<[string, string]>
      : [[tr("aiAccuracy"), cm?.accuracy?.toFixed(3) ?? "—"], [tr("aiAvgF1"), ((cm?.classification_report?.["macro avg"] as ClassReport | undefined)?.["f1-score"] ?? cm?.macro_f1)?.toFixed(3) ?? "—"]] as Array<[string, string]>),
    [tr("aiDetModel"), m?.model ?? "—"],
    [tr("aiDetDataset"), m?.dataset ?? "—"],
    [tr("aiDetTrain"), m?.n_train != null ? String(m.n_train) : "—"],
    [tr("aiDetTest"), m?.n_test != null ? String(m.n_test) : "—"],
  ];
  return (
    <Dialog open={which !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{note}</DialogDescription>
        </DialogHeader>
        <dl className="mt-4 divide-y divide-border rounded-xl border border-border text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-start justify-between gap-4 px-4 py-2.5">
              <dt className="shrink-0 text-accent-subtle">{k}</dt>
              <dd className="break-words text-right font-medium text-accent">{v}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

// ── Admin actions (cards) ──────────────────────────────────────────────────

function useAuditFilters(audit: AuditEntry[] | null) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | ActionType>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (audit ?? [])
      .filter((e) => type === "all" || actionType(e.action) === type)
      .filter((e) => inDateRange(e.at, from, to))
      .filter((e) => !q || `${e.action} ${e.target}`.toLowerCase().includes(q));
  }, [audit, query, type, from, to]);
  return { query, setQuery, type, setType, from, to, setRange: (f: string, t2: string) => { setFrom(f); setTo(t2); }, filtered, active: query.trim() !== "" || type !== "all" || from !== "" || to !== "" };
}

function Filters({ f }: { f: ReturnType<typeof useAuditFilters> }) {
  const { tr, locale } = useTr();
  return (
    <div className="flex flex-wrap gap-2.5">
      <label className="relative min-w-[240px] flex-[2]">
        <span className="sr-only">{tr("aiSearchActions")}</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" aria-hidden="true" />
        <input value={f.query} onChange={(e) => f.setQuery(e.target.value)} placeholder={tr("aiSearchActions")}
          className="h-11 w-full rounded-xl border border-[#dfece7] bg-surface pl-11 pr-4 text-[14px] text-accent outline-none placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-border" />
      </label>
      <FilterSelect<"all" | ActionType> label={tr("aiAllTypes")} value={f.type} onChange={f.setType} className="min-w-[170px] rounded-xl" options={[
        { value: "all", label: tr("aiAllTypes") },
        ...(["create", "update", "remove", "approve", "other"] as const).map((k) => ({ value: k, label: tr(`aiType_${k}`) })),
      ]} />
      <DateRangeFilter className="min-w-[220px] flex-1" from={f.from} to={f.to} onChange={f.setRange} locale={locale}
        labels={{ placeholder: tr("selectDateRange"), from: tr("dateFrom"), to: tr("dateTo"), clear: tr("clearDates") }} />
    </div>
  );
}

function Pager({ page, pages, total, shown, onPage }: { page: number; pages: number; total: number; shown: number; onPage: (n: number) => void }) {
  const { tr } = useTr();
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
      <p className="text-[13px] text-accent-subtle">{fill(tr("aiShowing"), { from: String(total ? (page - 1) * PAGE_SIZE + 1 : 0), to: String((page - 1) * PAGE_SIZE + shown), n: String(total) })}</p>
      {pages > 1 && (
        <nav className="flex items-center gap-1.5" aria-label={tr("aiTabLog")}>
          <button type="button" aria-label={tr("shPrevPage")} disabled={page === 1} onClick={() => onPage(page - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
          <span className="px-2 text-sm tabular-nums text-accent">{page} / {pages}</span>
          <button type="button" aria-label={tr("shNextPage")} disabled={page === pages} onClick={() => onPage(page + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-accent disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
        </nav>
      )}
    </div>
  );
}

function ActionsList({ audit }: { audit: AuditEntry[] | null }) {
  const { tr } = useTr();
  const when = useWhen();
  const f = useAuditFilters(audit);
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [f.query, f.type, f.from, f.to]);
  const pages = Math.max(1, Math.ceil(f.filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = f.filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  return (
    <section className={cn(card, "p-3 sm:p-4")}>
      <Filters f={f} />
      {audit === null ? (
        <div className="mt-4 space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon={History} title={f.active ? tr("aiNoMatch") : tr("aiNoActions")} />
      ) : (
        <>
          <ul className="mt-4 grid gap-2.5 md:grid-cols-2">
            {rows.map((e) => {
              const kind = actionType(e.action);
              const look = TYPE_LOOK[kind];
              return (
                <li key={e.id} className="flex items-center gap-3.5 rounded-xl border border-[#e3efea] px-4 py-3 dark:border-border">
                  <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", look.cls)}><look.icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-[#0e3b43] dark:text-accent">{e.action}</span>
                    <span className="block truncate text-[13px] text-accent-muted">{e.target}</span>
                    <span className="block text-xs text-accent-subtle">{when(e.at)}</span>
                  </span>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", look.cls)}>{tr(`aiType_${kind}`)}</span>
                </li>
              );
            })}
          </ul>
          <Pager page={current} pages={pages} total={f.filtered.length} shown={rows.length} onPage={setPage} />
        </>
      )}
    </section>
  );
}

// ── Audit log (table) ──────────────────────────────────────────────────────

function AuditLogTable({ audit }: { audit: AuditEntry[] | null }) {
  const { tr } = useTr();
  const when = useWhen();
  const f = useAuditFilters(audit);
  const [sort, setSort] = useState<{ key: "when" | "action"; dir: SortDir }>({ key: "when", dir: "desc" });
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [f.query, f.type, f.from, f.to, sort]);
  const sorted = useMemo(() => {
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...f.filtered].sort((a, b) => (sort.key === "when" ? a.at.localeCompare(b.at) : a.action.localeCompare(b.action)) * dir);
  }, [f.filtered, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = sorted.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const onSort = (key: "when" | "action") => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "when" ? "desc" : "asc" }));
  const role = (r?: string) => (r === "admin" ? tr("pfDes_administrator") : r ? r : "—");
  return (
    <section className={cn(card, "p-3 sm:p-4")}>
      <Filters f={f} />
      {audit === null ? (
        <div className="mt-4 space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-xl" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon={FileText} title={f.active ? tr("aiNoMatch") : tr("aiNoActions")} />
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead>
                <tr className="bg-[#f3f9f7] text-left text-xs font-semibold text-[#0e3b43] dark:bg-surface-secondary dark:text-accent-muted">
                  <th className="rounded-l-lg px-3 py-2.5"><SortHeader column="when" label={tr("aiColWhen")} sort={sort} onSort={onSort} ariaLabel={fill(tr("sortByCol"), { col: tr("aiColWhen") })} /></th>
                  <th className="px-3 py-2.5"><SortHeader column="action" label={tr("aiColAction")} sort={sort} onSort={onSort} ariaLabel={fill(tr("sortByCol"), { col: tr("aiColAction") })} /></th>
                  <th className="px-3 py-2.5">{tr("aiColTarget")}</th>
                  <th className="px-3 py-2.5">{tr("aiColType")}</th>
                  <th className="rounded-r-lg px-3 py-2.5">{tr("aiColBy")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => {
                  const kind = actionType(e.action);
                  return (
                    <tr key={e.id} className="border-b border-[#eef4f1] last:border-0 dark:border-border">
                      <td className="whitespace-nowrap px-3 py-3 text-accent-muted">{when(e.at)}</td>
                      <td className="px-3 py-3 font-medium text-[#0e3b43] dark:text-accent">{e.action}</td>
                      <td className="max-w-[320px] truncate px-3 py-3 text-accent-muted" title={e.target}>{e.target}</td>
                      <td className="px-3 py-3"><span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", TYPE_LOOK[kind].cls)}>{tr(`aiType_${kind}`)}</span></td>
                      <td className="px-3 py-3 text-accent-muted">{role(e.actorRole)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={current} pages={pages} total={sorted.length} shown={rows.length} onPage={setPage} />
        </>
      )}
      <div className="mt-3"><InfoBar>{tr("aiAppendOnly")}</InfoBar></div>
    </section>
  );
}
