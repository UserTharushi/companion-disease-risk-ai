import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";

export type SortOption<K extends string> = { key: K; icon: LucideIcon; label: string; hint?: string };

/**
 * "Sort by: [Recommended ⌄]" as in the design PNGs: a plain label and a small
 * bordered box. It opens a menu with an icon, the option name and a one-line
 * explanation, the current choice ticked. Labels arrive already translated.
 */
export function SortMenu<K extends string>({
  label, menuLabel, value, options, onChange, className, triggerIcon: TriggerIcon,
}: {
  label: string;
  menuLabel?: string;
  value: K;
  options: Array<SortOption<K>>;
  onChange: (key: K) => void;
  className?: string;
  /** Optional icon in front of the current choice (e.g. a funnel on phones). */
  triggerIcon?: LucideIcon;
}) {
  const current = options.find((o) => o.key === value) ?? options[0];
  return (
    <div className={cn("flex items-center gap-2 whitespace-nowrap text-[13px] text-accent-subtle", className)}>
      <span>{label}:</span>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger className="group inline-flex h-9 min-w-[9.5rem] items-center justify-between gap-2 rounded-lg border border-border bg-surface pl-3 pr-2.5 text-[13px] font-medium text-accent shadow-xs outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-primary/20">
          {TriggerIcon && <TriggerIcon className="h-4 w-4 shrink-0" aria-hidden="true" />}
          <span className="min-w-0 truncate">{current.label}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-accent-faint transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
            {menuLabel && <DropdownMenu.Label className="px-2.5 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-wide text-accent-faint">{menuLabel}</DropdownMenu.Label>}
            <DropdownMenu.RadioGroup value={value} onValueChange={(v) => onChange(v as K)}>
              {options.map((option) => (
                <DropdownMenu.RadioItem
                  key={option.key}
                  value={option.key}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none data-[highlighted]:bg-surface-secondary data-[state=checked]:bg-primary/[0.07]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><option.icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-accent">{option.label}</span>
                    {option.hint && <span className="block text-xs text-accent-subtle">{option.hint}</span>}
                  </span>
                  <DropdownMenu.ItemIndicator><Check className="h-4 w-4 text-primary" /></DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
