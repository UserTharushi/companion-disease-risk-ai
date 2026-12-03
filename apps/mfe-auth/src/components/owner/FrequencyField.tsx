import { useState } from "react";
import { SelectField } from "../ui/select-field";
import { cn } from "../../lib/utils";
import { frequencyValue, parseFrequency, type FrequencyUnit } from "../../lib/vaccine-schedule";

const PRESETS = ["Annual", "Every 6 months"];

/**
 * Vaccine frequency: Annual / Every 6 months / Custom. Custom opens "Every [n] [weeks|months|years]",
 * stored as that plain string (e.g. "Every 3 months") so the next-due date can follow it.
 */
export function FrequencyField({ value, onChange, tr, triggerClassName, inputClassName }: {
  value: string;
  onChange: (value: string) => void;
  tr: (key: string) => string;
  triggerClassName?: string;
  inputClassName?: string;
}) {
  const custom = !PRESETS.includes(value);
  const parsed = parseFrequency(value);
  const n = custom && parsed ? parsed.n : 3;
  const unit: FrequencyUnit = custom && parsed ? parsed.unit : "months";
  // What's typed, so the box can be cleared while editing without saving an empty frequency.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <SelectField
        aria-label={tr("frequency")}
        value={custom ? "Custom" : value}
        onValueChange={(v) => {
          if (v !== "Custom") onChange(v);
          else if (!custom) onChange(frequencyValue(3, "months"));
        }}
        options={[{ value: "Annual", label: tr("annual") }, { value: "Every 6 months", label: tr("everySixMonths") }, { value: "Custom", label: tr("custom") }]}
        triggerClassName={triggerClassName}
      />
      {custom && (
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-[13px] font-medium text-[#3a5468] dark:text-accent-muted">{tr("freqEvery")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={unit === "weeks" ? 104 : unit === "months" ? 60 : 10}
            value={draft ?? String(n)}
            aria-label={tr("freqCustomCount")}
            onChange={(e) => {
              setDraft(e.target.value);
              const k = Math.round(Number(e.target.value));
              if (Number.isFinite(k) && k >= 1 && k <= 999) onChange(frequencyValue(k, unit));
            }}
            onBlur={() => setDraft(null)}
            className={cn("h-10 w-16 shrink-0 rounded-full border border-[#d5dde3] bg-white px-3 text-center text-[14px] font-semibold tabular-nums text-[#13304a] outline-none focus:border-primary dark:border-border dark:bg-surface dark:text-accent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none", inputClassName)}
          />
          <SelectField
            className="min-w-0 flex-1"
            aria-label={tr("frequency")}
            value={unit}
            onValueChange={(u) => onChange(frequencyValue(n, u as FrequencyUnit))}
            options={(["weeks", "months", "years"] as const).map((u) => ({ value: u, label: tr(`freqUnit_${u}`) }))}
            triggerClassName={triggerClassName}
          />
        </div>
      )}
    </div>
  );
}
