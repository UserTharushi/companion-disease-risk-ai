import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";

export type SelectOption = { value: string; label: string; hint?: string; icon?: LucideIcon };

// Radix Select reserves "" for "nothing chosen", so an option whose value is
// "" (e.g. "All pets") is stored under this key and mapped back on change.
const EMPTY = "__empty__";

/**
 * The app's dropdown, in place of the browser's native <select>: a rounded
 * field with a chevron that opens a card-style list (icon, label, optional
 * hint, a tick on the current choice). Keyboard and screen readers work as
 * with a native select.
 */
export function SelectField({
  value, onValueChange, options, placeholder, id, disabled, className, triggerClassName, size = "md", bare, "aria-label": ariaLabel, "aria-invalid": ariaInvalid,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  /** Extra classes for the trigger (the visible field). */
  triggerClassName?: string;
  size?: "sm" | "md" | "lg";
  /** No border/background: for fields inside an already-styled box (search bars). */
  bare?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}) {
  const current = options.find((o) => o.value === value);
  // "" means "nothing chosen" (show the placeholder) unless an option really is "".
  const hasEmptyOption = options.some((o) => o.value === "");
  const rootValue = value === "" ? (hasEmptyOption ? EMPTY : "") : value;
  const height = size === "sm" ? "h-9 text-[13px]" : size === "lg" ? "h-11 text-sm" : "h-10 text-sm";
  return (
    <div className={className}>
      <Select.Root value={rootValue} onValueChange={(v) => onValueChange(v === EMPTY ? "" : v)} disabled={disabled}>
        <Select.Trigger
          id={id}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          className={cn(
            "group flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 text-left text-accent shadow-xs outline-none transition-colors",
            "hover:border-primary/40 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-primary/20",
            "disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger",
            height, bare && "h-auto rounded-none border-0 bg-transparent px-0 font-medium shadow-none focus-visible:ring-0 data-[state=open]:ring-0", triggerClassName,
          )}
        >
          <span className={cn("flex min-w-0 items-center gap-2 truncate", !current && "text-accent-faint")}>
            {current?.icon && <current.icon className="h-4 w-4 shrink-0 text-primary" />}
            <Select.Value placeholder={placeholder}>{current?.label}</Select.Value>
          </span>
          <Select.Icon asChild>
            <ChevronDown className="h-4 w-4 shrink-0 text-accent-faint transition-transform group-data-[state=open]:rotate-180" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            position="popper"
            sideOffset={6}
            className="z-[100] max-h-[min(320px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-border bg-surface p-1.5 shadow-lg animate-in"
          >
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item
                  key={option.value || EMPTY}
                  value={option.value === "" ? EMPTY : option.value}
                  className="relative flex min-h-[38px] cursor-pointer select-none items-center gap-2.5 rounded-lg py-2 pl-2.5 pr-8 text-[13px] text-accent outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-surface-secondary data-[state=checked]:bg-primary/[0.07] data-[state=checked]:font-semibold data-[disabled]:opacity-50"
                >
                  {option.icon && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><option.icon className="h-3.5 w-3.5" /></span>}
                  <span className="min-w-0">
                    <Select.ItemText>{option.label}</Select.ItemText>
                    {option.hint && <span className="block text-xs font-normal text-accent-subtle">{option.hint}</span>}
                  </span>
                  <Select.ItemIndicator className="absolute right-2.5">
                    <Check className="h-4 w-4 text-primary" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

/** Times every `step` minutes as dropdown options ("08:00" → "8:00 am"). */
export function timeOptions(locale: string, step = 15, extra?: string): SelectOption[] {
  const fmt = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return new Date(2024, 0, 1, h, m).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, " ");
  };
  const list: string[] = [];
  for (let t = 0; t < 24 * 60; t += step) list.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`);
  if (extra && /^\d\d:\d\d$/.test(extra) && !list.includes(extra)) list.push(extra);
  return list.sort().map((v) => ({ value: v, label: fmt(v) }));
}
