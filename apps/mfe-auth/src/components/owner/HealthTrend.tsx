import { useEffect, useRef, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Repeat, TrendingUp } from "lucide-react";
import type { AppLanguage } from "../../lib/language";
import type { PredictionHistoryItem } from "../../lib/prediction-api";
import { symptomLabel, vitalFieldLabel, vitalValueLabel } from "../../lib/clinical-labels";
import { cn } from "../../lib/utils";

/**
 * "Health trend" on the pet profile: the risk score across the pet's health
 * checks, and plain-language notes on what changed between them, so a slow
 * change (thirst creeping up over weeks) shows even when no single check
 * looks alarming. Everything comes from the stored checks — the owner's own
 * answers and the model's score — and it is never phrased as a diagnosis.
 */

type Tri = [en: string, si: string, ta: string];
const pick = (lang: AppLanguage, [en, si, ta]: Tri) => (lang === "si" ? si : lang === "ta" ? ta : en);

// How far each answer is from normal. Water and urination can move either way,
// so both directions count as one step away from normal.
const FIELDS: Array<{ key: keyof NonNullable<PredictionHistoryItem["payload"]>; label: string; rank: Record<string, number>; normal: string }> = [
  { key: "water_intake", label: "water_intake", rank: { normal: 0, increased: 1, reduced: 1 }, normal: "normal" },
  { key: "urine_frequency", label: "urination", rank: { normal: 0, increased: 1, reduced: 1 }, normal: "normal" },
  { key: "appetite_level", label: "appetite", rank: { normal: 0, reduced: 1, none: 2 }, normal: "normal" },
  { key: "activity_level", label: "activity", rank: { normal: 0, mild: 1, lethargic: 2 }, normal: "normal" },
  { key: "vomiting_frequency", label: "vomiting", rank: { none: 0, once: 1, multiple: 2, persistent: 3 }, normal: "none" },
  { key: "diarrhea_level", label: "diarrhea", rank: { none: 0, mild: 1, moderate: 2, severe: 3 }, normal: "none" },
];

export type TrendSignal = { kind: "worse" | "better" | "steady"; text: string };

/** Notes on what changed across the checks (oldest first). Pure, so it can be tested. */
export function trendSignals(checks: PredictionHistoryItem[], lang: AppLanguage, fmtDate: (iso: string) => string): TrendSignal[] {
  const out: TrendSignal[] = [];
  if (checks.length < 2) return out;
  const first = checks[0];
  const last = checks[checks.length - 1];
  const n = checks.length;
  const since = fmtDate(first.created_at);

  const s0 = Math.round(first.risk_score * 100);
  const s1 = Math.round(last.risk_score * 100);
  if (s1 - s0 >= 10) out.push({ kind: "worse", text: pick(lang, [`Risk score rose from ${s0} to ${s1} since ${since}.`, `${since} සිට අවදානම් ලකුණු ${s0} සිට ${s1} දක්වා ඉහළ ගියේය.`, `${since} முதல் அபாய மதிப்பு ${s0}-இலிருந்து ${s1}-ஆக உயர்ந்தது.`]) });
  else if (s0 - s1 >= 10) out.push({ kind: "better", text: pick(lang, [`Risk score fell from ${s0} to ${s1} since ${since}.`, `${since} සිට අවදානම් ලකුණු ${s0} සිට ${s1} දක්වා අඩු විය.`, `${since} முதல் அபாய மதிப்பு ${s0}-இலிருந்து ${s1}-ஆகக் குறைந்தது.`]) });

  for (const field of FIELDS) {
    const values = checks.map((c) => (c.payload?.[field.key] as string | undefined) ?? field.normal);
    const ranks = values.map((v) => field.rank[v] ?? 0);
    const name = vitalFieldLabel(field.label, lang);
    const from = vitalValueLabel(values[0], lang);
    const to = vitalValueLabel(values[n - 1], lang);
    const rising = ranks.every((r, i) => i === 0 || r >= ranks[i - 1]) && ranks[n - 1] > ranks[0];
    if (rising) {
      out.push({ kind: "worse", text: pick(lang, [`${name}: ${from} → ${to} across ${n} checks since ${since}.`, `${name}: ${since} සිට පරීක්ෂා ${n}ක් තුළ ${from} → ${to}.`, `${name}: ${since} முதல் ${n} சோதனைகளில் ${from} → ${to}.`]) });
      continue;
    }
    if (ranks[0] > 0 && ranks[n - 1] === 0) {
      out.push({ kind: "better", text: pick(lang, [`${name} is back to normal (was ${from}).`, `${name} නැවත සාමාන්‍ය තත්ත්වයට පැමිණ ඇත (පෙර ${from}).`, `${name} மீண்டும் இயல்பு நிலைக்கு வந்துள்ளது (முன்பு ${from}).`]) });
      continue;
    }
    // The same abnormal answer in the last three checks or more.
    let run = 0;
    for (let i = n - 1; i >= 0 && values[i] === values[n - 1] && ranks[i] > 0; i--) run++;
    if (run >= 3) out.push({ kind: "steady", text: pick(lang, [`${name} has stayed ${to.toLowerCase()} in the last ${run} checks.`, `පසුගිය පරීක්ෂා ${run} තුළ ${name} ${to} ලෙස පැවතුණි.`, `கடைசி ${run} சோதனைகளிலும் ${name} ${to} ஆகவே இருந்தது.`]) });
  }

  // A symptom reported in each of the last three checks or more.
  const latest = last.payload?.symptoms ?? [];
  for (const symptom of latest) {
    let run = 0;
    for (let i = n - 1; i >= 0 && (checks[i].payload?.symptoms ?? []).includes(symptom); i--) run++;
    if (run >= 3) out.push({ kind: "steady", text: pick(lang, [`${symptomLabel(symptom, lang)} reported in each of the last ${run} checks.`, `පසුගිය පරීක්ෂා ${run}හිම ${symptomLabel(symptom, lang)} වාර්තා විය.`, `கடைசி ${run} சோதனைகளிலும் ${symptomLabel(symptom, lang)} தெரிவிக்கப்பட்டது.`]) });
  }
  return out;
}

const RISK_DOT = { low: "text-success", medium: "text-warning", high: "text-danger" } as const;
const RISK_WORD: Record<"low" | "medium" | "high", Tri> = {
  low: ["Low risk", "අඩු අවදානම", "குறைந்த அபாயம்"],
  medium: ["Moderate risk", "මධ්‍යම අවදානම", "நடுத்தர அபாயம்"],
  high: ["High risk", "ඉහළ අවදානම", "அதிக அபாயம்"],
};

export function HealthTrend({ history, language, locale, petName, onOpen, onCheck, cardClass }: {
  /** Newest first, as the profile loads it. */
  history: PredictionHistoryItem[];
  language: AppLanguage;
  locale: string;
  petName: string;
  onOpen: (checkId: string) => void;
  onCheck: () => void;
  cardClass: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the card's real width so the axis text stays at its real size on
  // phones (a fixed viewBox scaled down to a phone shrank it below 12px).
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(260, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const L = (t: Tri) => pick(language, t);
  const asUtc = (iso: string) => (/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  const fmtDate = (iso: string) => new Date(asUtc(iso)).toLocaleDateString(locale, { day: "numeric", month: "short" });

  // The last eight checks, oldest first.
  const checks = [...history].slice(0, 8).reverse();
  const signals = trendSignals(checks, language, fmtDate);

  const header = (
    <div className="flex items-start gap-3">
      <TrendingUp className="mt-0.5 h-6 w-6 text-[#156b55] dark:text-primary" strokeWidth={1.8} />
      <div>
        <h3 className="text-lg font-semibold text-[#0e3b43] dark:text-accent">{L(["Health trend", "සෞඛ්‍ය ප්‍රවණතාව", "சுகாதாரப் போக்கு"])}</h3>
        <p className="mt-0.5 text-[13px] text-accent-subtle">{L(["How the risk score and your answers changed across health checks", "සෞඛ්‍ය පරීක්ෂා අතර අවදානම් ලකුණු සහ ඔබේ පිළිතුරු වෙනස් වූ ආකාරය", "சுகாதாரச் சோதனைகளுக்கு இடையே அபாய மதிப்பும் உங்கள் பதில்களும் மாறிய விதம்"])}</p>
      </div>
    </div>
  );

  if (checks.length < 2) {
    return (
      <section className={cardClass}>
        {header}
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border p-4 max-sm:mt-3 max-sm:flex-col max-sm:items-stretch max-sm:p-3">
          <p className="min-w-0 flex-1 text-sm text-accent-subtle max-sm:text-[13px]">
            {checks.length === 0
              ? L([`No health checks for ${petName} yet. After two checks, changes over time show here.`, `${petName} සඳහා තවම සෞඛ්‍ය පරීක්ෂා නැත. පරීක්ෂා දෙකකට පසු කාලයත් සමඟ වෙනස්කම් මෙහි පෙන්වයි.`, `${petName}-க்கு இன்னும் சுகாதாரச் சோதனைகள் இல்லை. இரண்டு சோதனைகளுக்குப் பிறகு காலப்போக்கில் ஏற்படும் மாற்றங்கள் இங்கே காட்டப்படும்.`])
              : L([`One health check so far. Run another in a few days, or whenever something changes, to see a trend.`, `මෙතෙක් සෞඛ්‍ය පරීක්ෂා එකකි. ප්‍රවණතාවක් බැලීමට දින කිහිපයකින් හෝ යමක් වෙනස් වූ විට තවත් එකක් කරන්න.`, `இதுவரை ஒரு சுகாதாரச் சோதனை. போக்கைக் காண சில நாட்களில் அல்லது ஏதேனும் மாறும்போது மற்றொன்றைச் செய்யுங்கள்.`])}
          </p>
          <button type="button" onClick={onCheck} className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-primary/10 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary/15"><Activity className="h-4 w-4" />{L(["Run a health check", "සෞඛ්‍ය පරීක්ෂාවක් කරන්න", "சுகாதாரச் சோதனை செய்"])}</button>
        </div>
      </section>
    );
  }

  // Chart geometry (viewBox units; the svg scales to the card width).
  const H = W < 480 ? 132 : 200, padL = 30, padR = 26, padT = 12, padB = 28;
  const x = (i: number) => padL + (checks.length === 1 ? 0 : (i * (W - padL - padR)) / (checks.length - 1));
  const y = (score: number) => padT + (1 - score / 100) * (H - padT - padB);
  const scores = checks.map((c) => Math.round(c.risk_score * 100));
  const path = scores.map((s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s).toFixed(1)}`).join(" ");
  // Narrow charts label fewer dates; two checks on the same day also show the time.
  const dayKey = (iso: string) => new Date(asUtc(iso)).toDateString();
  const sameDay = new Set(checks.map((c) => dayKey(c.created_at))).size < checks.length;
  const maxLabels = Math.max(2, Math.floor((W - padL - padR) / (sameDay ? 110 : 70)));
  const step = Math.ceil(checks.length / maxLabels);
  const showLabel = (i: number) => i === checks.length - 1 || (i % step === 0 && checks.length - 1 - i >= step);
  const pointLabel = (iso: string) => (sameDay ? new Date(asUtc(iso)).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : fmtDate(iso));
  const tip = hover !== null ? checks[hover] : null;

  return (
    <section className={cardClass}>
      {header}
      <div ref={boxRef} className="relative mt-4">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={L([`Risk score across ${checks.length} health checks, from ${scores[0]} to ${scores[scores.length - 1]} out of 100`, `සෞඛ්‍ය පරීක්ෂා ${checks.length}ක් පුරා අවදානම් ලකුණු, 100න් ${scores[0]} සිට ${scores[scores.length - 1]} දක්වා`, `${checks.length} சுகாதாரச் சோதனைகளில் அபாய மதிப்பு, 100-இல் ${scores[0]} முதல் ${scores[scores.length - 1]} வரை`])}>
          {[0, 50, 100].map((g) => (
            <g key={g}>
              <line x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} className="stroke-border" strokeWidth={1} strokeDasharray={g === 0 ? undefined : "3 4"} />
              <text x={padL - 8} y={y(g) + 4} textAnchor="end" className="fill-accent-faint text-xs">{g}</text>
            </g>
          ))}
          <path d={path} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {checks.map((c, i) => (
            <g key={c.id} className={cn("cursor-pointer", RISK_DOT[c.risk_level])} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => onOpen(c.id)}>
              <circle cx={x(i)} cy={y(scores[i])} r={14} fill="transparent" />
              <circle cx={x(i)} cy={y(scores[i])} r={hover === i ? 7 : 5.5} fill="currentColor" className="stroke-surface" strokeWidth={2} />
              {showLabel(i) ? <text x={x(i)} y={H - 10} textAnchor={i === 0 && checks.length > 1 ? "start" : i === checks.length - 1 ? "end" : "middle"} className="fill-accent-subtle text-xs">{pointLabel(c.created_at)}</text> : null}
            </g>
          ))}
          <text x={x(checks.length - 1) + 10} y={y(scores[scores.length - 1]) - 8} className="fill-accent text-[12px] font-semibold">{scores[scores.length - 1]}</text>
        </svg>
        {tip && hover !== null ? (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-md"
            style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(scores[hover]) / H) * 100}%`, marginTop: -12 }}
          >
            <p className="font-semibold text-accent">{pointLabel(tip.created_at)} · {scores[hover]}/100</p>
            <p className="text-accent-muted">{L(RISK_WORD[tip.risk_level])}{tip.predicted_diseases?.[0] ? ` · ${tip.predicted_diseases[0].disease_localized || tip.predicted_diseases[0].disease}` : ""}</p>
          </div>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-accent-faint">{L(["Risk score out of 100. Dot colour is the risk level; tap a dot to open that report.", "අවදානම් ලකුණු 100න්. තිතේ වර්ණය අවදානම් මට්ටමයි; එම වාර්තාව විවෘත කිරීමට තිතක් තට්ටු කරන්න.", "அபாய மதிப்பு 100-இல். புள்ளியின் நிறம் அபாய நிலை; அந்த அறிக்கையைத் திறக்க ஒரு புள்ளியைத் தட்டவும்."])}</p>

      <div className="mt-4 border-t border-[#e3efea] pt-4 dark:border-border">
        <p className="text-sm font-semibold text-[#0e3b43] dark:text-accent">{L(["What changed", "වෙනස් වූ දේ", "என்ன மாறியது"])}</p>
        {signals.length ? (
          <ul className="mt-2 space-y-2">
            {signals.map((s) => {
              const Icon = s.kind === "worse" ? ArrowUpRight : s.kind === "better" ? ArrowDownRight : Repeat;
              return (
                <li key={s.text} className="flex items-start gap-2.5 text-[13px] text-accent-muted sm:text-sm">
                  <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full", s.kind === "worse" ? "bg-warning-light text-warning-fg" : s.kind === "better" ? "bg-success-light text-success-fg" : "bg-surface-tertiary text-accent-muted")}><Icon className="h-3.5 w-3.5" /></span>
                  <span>{s.text}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-1 text-[13px] text-accent-subtle sm:text-sm">{L(["No steady change in the answers between these checks.", "මෙම පරීක්ෂා අතර පිළිතුරුවල ස්ථාවර වෙනසක් නැත.", "இந்தச் சோதனைகளுக்கு இடையே பதில்களில் நிலையான மாற்றம் இல்லை."])}</p>
        )}
        <p className="mt-3 text-xs text-accent-faint">{L(["Based only on your answers in each check. A change that keeps going is worth mentioning to your vet. This is not a diagnosis.", "එක් එක් පරීක්ෂාවේ ඔබේ පිළිතුරු මත පමණක් පදනම් වේ. දිගටම පවතින වෙනසක් ඔබේ පශු වෛද්‍යවරයාට පැවසීම වටී. මෙය රෝග විනිශ්චයක් නොවේ.", "ஒவ்வொரு சோதனையிலும் உங்கள் பதில்களை மட்டுமே அடிப்படையாகக் கொண்டது. தொடரும் மாற்றத்தை உங்கள் கால்நடை மருத்துவரிடம் கூறுவது நல்லது. இது நோயறிதல் அல்ல."])}</p>
      </div>
    </section>
  );
}
