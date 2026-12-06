import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * Breed: typed freely (the list can't hold every breed), with the known breeds suggested as the owner types.
 * Tapping the chevron shows the whole list; whatever is typed is what gets saved.
 */
export function BreedField({ value, onChange, options, placeholder, ariaLabel, className }: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  ariaLabel?: string;
  /** Classes for the text box (height, rounding, padding, text size). */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (showAll || !q) return options;
    const starts = options.filter((o) => o.toLowerCase().startsWith(q));
    const contains = options.filter((o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q));
    return [...starts, ...contains];
  }, [value, options, showAll]);
  // Nothing to suggest when the typed text already is a listed breed and the list wasn't asked for.
  const exact = options.some((o) => o.toLowerCase() === value.trim().toLowerCase());
  const visible = open && matches.length > 0 && (showAll || !exact);

  const pick = (o: string) => { onChange(o); setOpen(false); setShowAll(false); setActive(-1); };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        maxLength={60}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setShowAll(false); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => { setOpen(false); setShowAll(false); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, matches.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && visible && active >= 0) { e.preventDefault(); pick(matches[active]); }
          else if (e.key === "Escape") { setOpen(false); setShowAll(false); }
        }}
        className={cn(
          "w-full border border-border bg-surface pr-11 text-accent outline-none placeholder:text-accent-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
          className,
        )}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={ariaLabel}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => { const next = !(visible && showAll); setShowAll(next); setOpen(next); inputRef.current?.focus(); }}
        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-accent-subtle hover:bg-surface-secondary"
      >
        <ChevronDown className={cn("h-4 w-4 transition-transform", visible && "rotate-180")} />
      </button>
      {visible && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 shadow-lg">
          {matches.map((o, i) => {
            const chosen = o.toLowerCase() === value.trim().toLowerCase();
            return (
              <li key={o} role="option" aria-selected={chosen}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o)}
                  className={cn("flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[14px] text-accent", i === active ? "bg-surface-secondary" : "hover:bg-surface-secondary", chosen && "font-semibold text-[#156b55] dark:text-primary")}
                >
                  <span className="min-w-0">{o}</span>
                  {chosen ? <Check className="h-4 w-4 shrink-0" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
