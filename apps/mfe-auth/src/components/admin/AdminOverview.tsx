import { useIsPhone } from "../../lib/use-phone";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarDays, ChartLine, ChevronRight, type LucideIcon, ChartColumnIncreasing } from "lucide-react";
import chartEmpty from "../../assets/images/chart-empty.webp";
import type { Appointment } from "@companion-ai/shared-types";
import { listInquiries } from "../../lib/clinic-api";
import { listOrders } from "../../lib/shop-api";
import { t, useLanguageStore } from "../../lib/language";
import { cn } from "../../lib/utils";
import { SortMenu } from "../ui/sort-menu";
import { Skeleton } from "../ui/page";

/**
 * Admin overview pieces from the SathSuwā admin design: tinted stat cards,
 * the platform activity chart and the quick-action row.
 */

export type CardTint = "mint" | "blue" | "lavender" | "peach" | "sun" | "rose";

const TINT: Record<CardTint, { card: string; icon: string }> = {
  mint: { card: "bg-[#f1faf6] border-[#d6ebe4]", icon: "bg-[#d5efe4] text-[#17826a]" },
  blue: { card: "bg-[#f1f7fe] border-[#d9e8f8]", icon: "bg-[#dcebfa] text-[#1d6fb0]" },
  lavender: { card: "bg-[#f6f3ff] border-[#e4dcfb]", icon: "bg-[#ece8fe] text-[#6c4fd6]" },
  peach: { card: "bg-[#fff7ef] border-[#f7e3cf]", icon: "bg-[#fde9d6] text-[#c46f1c]" },
  sun: { card: "bg-[#fffaee] border-[#f6e7c2]", icon: "bg-[#fdefc8] text-[#b8860b]" },
  rose: { card: "bg-[#fff4f4] border-[#f6dcdc]", icon: "bg-[#fde2e2] text-[#c8414f]" },
};
// Dark mode: one calm surface for every card; the icon keeps a soft tint.
const DARK_CARD = "dark:border-border dark:bg-surface";
const DARK_ICON = "dark:bg-primary/15 dark:text-primary";

/** A headline number on a tinted card, opening its section. */
export function AdminStatCard({ tint, icon: Icon, value, label, hint, onClick, labelFirst }: {
  tint: CardTint;
  /** Label above the number (Veterinarians design) instead of below it. */
  labelFirst?: boolean;
  icon: LucideIcon;
  value: ReactNode;
  label: string;
  hint?: ReactNode;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl max-sm:h-9 max-sm:w-9 max-sm:rounded-xl sm:h-14 sm:w-14", TINT[tint].icon, DARK_ICON)}>
        <Icon className="h-6 w-6 max-sm:h-[18px] max-sm:w-[18px] sm:h-7 sm:w-7" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        {labelFirst ? <span className="block text-[13px] font-semibold leading-snug text-[#0e3b43] dark:text-accent-muted max-sm:hidden">{label}</span> : null}
        <span className="block text-2xl font-bold leading-tight tabular-nums text-[#0e3b43] dark:text-accent max-sm:text-[18px]">{value}</span>
        <span className={cn("block text-[13px] font-medium leading-snug text-[#0e3b43] dark:text-accent-muted max-sm:text-xs max-sm:leading-tight max-sm:text-accent-subtle", labelFirst && "sm:hidden")}>{label}</span>
        {hint ? <span className="mt-0.5 block text-xs text-accent-subtle max-sm:hidden">{hint}</span> : null}
      </span>
      {onClick ? <ChevronRight className="h-5 w-5 shrink-0 self-start text-accent-faint transition-transform group-hover:translate-x-0.5 max-sm:hidden" /> : null}
    </>
  );
  const base = cn("flex h-full w-full items-center gap-3.5 rounded-2xl border p-4 text-left shadow-xs max-sm:gap-2.5 max-sm:p-2.5 sm:p-5", TINT[tint].card, DARK_CARD);
  return onClick
    ? <button type="button" onClick={onClick} className={cn(base, "group transition-shadow hover:shadow-md")}>{body}</button>
    : <div className={base}>{body}</div>;
}

/** One quick action: tinted icon, title, a short line and a chevron. */
export function QuickAction({ tint, icon: Icon, title, desc, onClick }: {
  tint: CardTint;
  icon: LucideIcon;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={cn("group flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left shadow-xs transition-shadow hover:shadow-md", TINT[tint].card, DARK_CARD)}>
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", TINT[tint].icon, DARK_ICON)}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold text-[#0e3b43] dark:text-accent">{title}</span>
        <span className="block truncate text-xs text-accent-subtle">{desc}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-accent-faint transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

// Validated categorical palette (dataviz validate_palette.js: light and dark both pass
// CVD and normal-vision separation). Series keep these colours whatever is shown.
const SERIES = [
  { key: "appointments", label: "seriesAppointments", light: "#1d8a6a", dark: "#35a77e" },
  { key: "messages", label: "seriesMessages", light: "#3b6fd6", dark: "#5b8ee6" },
  { key: "orders", label: "seriesShopOrders", light: "#c46f1c", dark: "#c97a28" },
] as const;
type SeriesKey = (typeof SERIES)[number]["key"];
type Range = "7" | "30";

/**
 * A smooth line through the points (monotone cubic, Fritsch-Carlson), as in the
 * design's curved chart. Monotone so a curve never dips below zero or overshoots
 * a day's real count between two points.
 */
function smoothPath(pts: Array<[number, number]>): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n < 3) return pts.map(([px, py], i) => `${i ? "L" : "M"}${px},${py}`).join(" ");
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const slope = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / dx[i]);
  const m = pts.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / slope[i];
    const b = m[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * slope[i]; m[i + 1] = t * b * slope[i]; }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + m[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - m[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * New appointments, messages and shop orders per day. All three come from
 * real timestamps: appointment createdAt, each inquiry message's createdAt
 * (both owner and vet turns) and order createdAt.
 */
export function PlatformActivityChart({ appointments }: { appointments: Appointment[] }) {
  const language = useLanguageStore((s) => s.language);
  const tr = (key: string) => t(language, key);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [range, setRange] = useState<Range>("7");
  const [messageTimes, setMessageTimes] = useState<string[] | null>(null);
  const [orderTimes, setOrderTimes] = useState<string[] | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const isPhone = useIsPhone();

  useEffect(() => {
    listInquiries()
      .then((rows) => setMessageTimes(rows.flatMap((r) => (r.messages?.length ? r.messages.map((m) => m.createdAt) : [r.createdAt]))))
      .catch(() => setMessageTimes([]));
    listOrders()
      .then((rows) => setOrderTimes(rows.map((o) => o.createdAt)))
      .catch(() => setOrderTimes([]));
  }, []);

  const days = useMemo(() => {
    const n = Number(range);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: n }, (_, i) => new Date(today.getTime() - (n - 1 - i) * 86_400_000));
  }, [range]);

  const data = useMemo(() => {
    const count = (times: string[]) => {
      const byDay = new Map<string, number>();
      for (const iso of times) {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) continue;
        byDay.set(dayKey(d), (byDay.get(dayKey(d)) ?? 0) + 1);
      }
      return days.map((d) => byDay.get(dayKey(d)) ?? 0);
    };
    return {
      appointments: count(appointments.map((a) => a.createdAt)),
      messages: count(messageTimes ?? []),
      orders: count(orderTimes ?? []),
    } as Record<SeriesKey, number[]>;
  }, [appointments, messageTimes, orderTimes, days]);

  const loading = messageTimes === null || orderTimes === null;
  const max = Math.max(...SERIES.flatMap((s) => data[s.key]));
  const total = SERIES.reduce((n, s) => n + data[s.key].reduce((a, b) => a + b, 0), 0);
  // A round top for the axis: 4 steps of a "nice" size.
  const step = Math.max(1, Math.ceil(Math.max(max, 4) / 4 / (max > 20 ? 5 : 1)) * (max > 20 ? 5 : 1));
  const top = step * 4;

  // Plot geometry (viewBox units; the SVG scales to the panel width). Phones
  // draw at about their real width so the 12px axis text stays readable.
  const W = isPhone ? 330 : 640, H = isPhone ? 190 : 196, L = isPhone ? 26 : 34, R = isPhone ? 14 : 12, T = 10, B = 26;
  const x = (i: number) => L + (days.length === 1 ? 0 : (i / (days.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const labelEvery = days.length > 10 ? Math.ceil(days.length / (isPhone ? 5 : 7)) : 1;
  const fmt = (d: Date) => d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  // Seven days on a phone: weekday names ("Mon") fit under the points; dates do not.
  const axisLabel = (d: Date) => (isPhone && days.length <= 7 ? d.toLocaleDateString(locale, { weekday: "short" }) : fmt(d));

  return (
    <section className="flex h-full flex-col rounded-[20px] border border-border bg-surface p-5 shadow-xs max-sm:rounded-[18px] max-sm:border-[#e8f0ed] max-sm:p-3.5 max-sm:shadow-[0_4px_14px_rgba(14,59,67,0.05)] max-sm:dark:border-border [--series-appointments:#1d8a6a] [--series-messages:#3b6fd6] [--series-orders:#c46f1c] dark:[--series-appointments:#35a77e] dark:[--series-messages:#5b8ee6] dark:[--series-orders:#c97a28]">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {isPhone
            ? <ChartColumnIncreasing className="mt-0.5 h-6 w-6 shrink-0 text-[#1b8a6b] dark:text-primary" strokeWidth={2.6} />
            : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ChartLine className="h-5 w-5" /></span>}
          <div>
            <h3 className="text-[16px] font-bold text-[#0e3b43] dark:text-accent">{tr("platformOverview")}</h3>
            <p className="text-[13px] text-accent-subtle">{tr("platformOverviewDesc")}</p>
          </div>
        </div>
        <SortMenu<Range>
          label={tr("platformOverview")}
          className={cn("[&>span]:sr-only", isPhone && "[&_button]:h-9 [&_button]:min-w-0 [&_button]:rounded-full [&_button]:border-[#e3ece9] [&_button]:px-3 [&_button]:text-[12.5px] dark:[&_button]:border-border")}
          triggerIcon={isPhone ? CalendarDays : undefined}
          value={range}
          onChange={(r) => { setRange(r); setHover(null); }}
          options={[
            { key: "7", icon: CalendarDays, label: tr("last7Days") },
            { key: "30", icon: CalendarDays, label: tr("last30Days") },
          ]}
        />
      </header>

      {/* Legend: colour plus name, and the period total so identity never rests on colour alone. */}
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-accent-muted max-sm:mt-3 max-sm:gap-x-3.5 max-sm:text-xs">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: `var(--series-${s.key})` }} />
            {tr(s.label)}
            <span className="font-semibold tabular-nums text-accent">{data[s.key].reduce((a, b) => a + b, 0)}</span>
          </li>
        ))}
      </ul>

      {loading ? (
        <Skeleton className="mt-4 h-[196px] w-full rounded-xl" />
      ) : (
        <div
          className="relative mt-3"
          onMouseLeave={() => setHover(null)}
        >
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={`${tr("platformOverview")}: ${SERIES.map((s) => `${tr(s.label)} ${data[s.key].reduce((a, b) => a + b, 0)}`).join(", ")}`}>
            {/* Recessive grid and axis labels */}
            {[0, 1, 2, 3, 4].map((g) => (
              <g key={g}>
                <line x1={L} x2={W - R} y1={y(g * step)} y2={y(g * step)} className="stroke-border" strokeWidth={1} strokeDasharray={g === 0 ? undefined : "3 4"} />
                <text x={L - 8} y={y(g * step) + 4} textAnchor="end" className="fill-accent-faint text-xs">{g * step}</text>
              </g>
            ))}
            {days.map((d, i) => (i % labelEvery === 0 || i === days.length - 1) && (
              <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="fill-accent-faint text-xs">{axisLabel(d)}</text>
            ))}
            {/* Soft area under the first series, as in the design */}
            <path
              d={`${smoothPath(data.appointments.map((v, i) => [x(i), y(v)]))} L${x(days.length - 1)},${y(0)} L${x(0)},${y(0)} Z`}
              style={{ fill: "var(--series-appointments)" }}
              opacity={0.08}
            />
            {SERIES.map((s) => (
              <g key={s.key} style={{ color: `var(--series-${s.key})` }}>
                <path d={smoothPath(data[s.key].map((v, i) => [x(i), y(v)]))} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {days.length <= 10 && data[s.key].map((v, i) => (
                  <circle key={i} cx={x(i)} cy={y(v)} r={4} fill="currentColor" className="stroke-surface" strokeWidth={2} />
                ))}
              </g>
            ))}
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} className="stroke-accent-faint" strokeWidth={1} />
                {SERIES.map((s) => (
                  <circle key={s.key} cx={x(hover)} cy={y(data[s.key][hover])} r={5} style={{ fill: `var(--series-${s.key})` }} className="stroke-surface" strokeWidth={2} />
                ))}
              </g>
            )}
            {/* Hit areas: one column per day, wider than the marks */}
            {days.map((_, i) => (
              <rect
                key={i}
                x={x(i) - (W - L - R) / Math.max(1, days.length - 1) / 2}
                y={T}
                width={(W - L - R) / Math.max(1, days.length - 1)}
                height={H - T - B}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              />
            ))}
          </svg>

          {hover !== null && (
            <div
              className="pointer-events-none absolute top-2 z-10 min-w-[150px] rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg"
              style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > days.length / 2 ? "calc(-100% - 12px)" : "12px"})` }}
            >
              <p className="mb-1 font-semibold text-accent">{fmt(days[hover])}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="flex items-center gap-2 text-accent-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: `var(--series-${s.key})` }} />
                  {tr(s.label)}
                  <span className="ml-auto font-semibold tabular-nums text-accent">{data[s.key][hover]}</span>
                </p>
              ))}
            </div>
          )}
          {total === 0 && (
            isPhone ? (
              <div className="pointer-events-none absolute inset-x-0 top-[8%] flex flex-col items-center">
                <img src={chartEmpty} alt="" aria-hidden="true" className="w-[44%] max-w-[170px] select-none mix-blend-multiply dark:opacity-70 dark:mix-blend-normal" />
                <p className="mt-1 text-center text-[13px] text-[#2d3b55] dark:text-accent-subtle">{tr("chartNoActivity")}</p>
              </div>
            ) : (
              <p className="absolute inset-x-0 top-1/3 text-center text-sm text-accent-subtle">{tr("chartNoActivity")}</p>
            )
          )}

          {/* Table view for screen readers */}
          <table className="sr-only">
            <thead><tr><th>{tr("chartDate")}</th>{SERIES.map((s) => <th key={s.key}>{tr(s.label)}</th>)}</tr></thead>
            <tbody>{days.map((d, i) => <tr key={i}><td>{fmt(d)}</td>{SERIES.map((s) => <td key={s.key}>{data[s.key][i]}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
