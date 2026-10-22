import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import * as Flags from "country-flag-icons/react/3x2";
import { AsYouType, getCountries, getCountryCallingCode, isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { cn } from "../../lib/utils";
import { t, useLanguageStore } from "../../lib/language";

export const DEFAULT_COUNTRY: CountryCode = "LK";

/**
 * Split a stored number into country + national digits. Older accounts hold a
 * Sri Lankan "0712345678"; new ones hold E.164 ("+94712345678").
 */
export function splitPhone(value: string | undefined, fallback: CountryCode = DEFAULT_COUNTRY): { country: CountryCode; national: string } {
  const raw = (value ?? "").trim();
  if (!raw) return { country: fallback, national: "" };
  const parsed = parsePhoneNumberFromString(raw, fallback);
  if (parsed?.country) return { country: parsed.country, national: parsed.nationalNumber };
  return { country: fallback, national: raw.replace(/[^\d]/g, "") };
}

/** E.164 for a country + what the user typed ("" when nothing was typed). */
export function joinPhone(country: CountryCode, national: string): string {
  const digits = national.replace(/[^\d]/g, "");
  if (!digits) return "";
  const parsed = parsePhoneNumberFromString(digits, country);
  return parsed ? parsed.number : `+${getCountryCallingCode(country)}${digits}`;
}

/** True for a number that is valid for its country (e.g. +94 71 234 5678). */
export function isValidPhone(value: string): boolean {
  return Boolean(value) && isValidPhoneNumber(value);
}

type Props = {
  /** E.164 value ("+94712345678") or "" — older plain local numbers are read too. */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

/**
 * Phone number with a country picker (flag + dial code, Sri Lanka first). The
 * number is typed in the national format and stored in international E.164
 * form, so it works for owners and vets outside Sri Lanka too.
 */
export function PhoneField({ value, onChange, id, disabled, placeholder, className, ...aria }: Props) {
  const language = useLanguageStore((s) => s.language);
  const tr = (k: string) => t(language, k);
  const initial = splitPhone(value);
  const [country, setCountry] = useState<CountryCode>(initial.country);
  const [national, setNational] = useState(initial.national);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Follow a value set from outside (profile loaded, form reset).
  useEffect(() => {
    if (value === joinPhone(country, national)) return;
    const next = splitPhone(value, country);
    setCountry(next.country);
    setNational(next.national);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const names = useMemo(() => {
    let display: Intl.DisplayNames | null = null;
    try { display = new Intl.DisplayNames([language === "si" ? "si" : language === "ta" ? "ta" : "en"], { type: "region" }); } catch { display = null; }
    return getCountries()
      .map((code) => ({ code, name: display?.of(code) ?? code, dial: `+${getCountryCallingCode(code)}` }))
      .sort((a, b) => (a.code === DEFAULT_COUNTRY ? -1 : b.code === DEFAULT_COUNTRY ? 1 : a.name.localeCompare(b.name)));
  }, [language]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\+/, "");
    return q ? names.filter((c) => c.name.toLowerCase().includes(q) || c.dial.slice(1).startsWith(q) || c.code.toLowerCase() === q) : names;
  }, [names, query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    requestAnimationFrame(() => searchRef.current?.focus());
    const onDown = (e: MouseEvent | TouchEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const Flag = (Flags as Record<string, React.ComponentType<{ className?: string; title?: string }>>)[country];
  const formatted = national ? new AsYouType(country).input(national) : "";

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <div className={cn(
        "flex h-11 w-full items-stretch overflow-hidden rounded-xl border border-border bg-surface shadow-xs transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20",
        aria["aria-invalid"] && "border-danger",
        disabled && "opacity-50",
      )}>
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={tr("phoneCountry")}
          onClick={() => setOpen((o) => !o)}
          className="flex shrink-0 items-center gap-1.5 border-r border-border px-3 text-sm font-medium text-accent hover:bg-surface-secondary"
        >
          {Flag ? <Flag className="h-4 w-6 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" /> : null}
          <span className="tabular-nums">+{getCountryCallingCode(country)}</span>
          <ChevronDown className={cn("h-3.5 w-3.5 text-accent-faint transition-transform", open && "rotate-180")} />
        </button>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          disabled={disabled}
          value={formatted}
          placeholder={placeholder ?? (country === "LK" ? "71 234 5678" : "")}
          onChange={(e) => {
            const digits = e.target.value.replace(/[^\d]/g, "").slice(0, 15);
            setNational(digits);
            onChange(joinPhone(country, digits));
          }}
          className="min-w-0 flex-1 bg-transparent px-3 text-sm text-accent outline-none placeholder:text-accent-faint"
          {...aria}
        />
      </div>

      {open && (
        <div className="absolute left-0 top-full z-[100] mt-2 w-[min(320px,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-2 shadow-lg animate-in">
          <label className="relative block">
            <span className="sr-only">{tr("phoneCountrySearch")}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-faint" aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("phoneCountrySearch")}
              className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-accent outline-none focus:border-primary"
            />
          </label>
          <ul role="listbox" aria-label={tr("phoneCountry")} className="mt-2 max-h-64 overflow-y-auto">
            {shown.map((c) => {
              const F = (Flags as Record<string, React.ComponentType<{ className?: string }>>)[c.code];
              const active = c.code === country;
              return (
                <li key={c.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setCountry(c.code);
                      setOpen(false);
                      onChange(joinPhone(c.code, national));
                    }}
                    className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-accent hover:bg-surface-secondary", active && "bg-primary/10")}
                  >
                    {F ? <F className="h-4 w-6 shrink-0 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" /> : <span className="h-4 w-6" />}
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="tabular-nums text-accent-subtle">{c.dial}</span>
                    {active ? <Check className="h-4 w-4 text-primary" /> : null}
                  </button>
                </li>
              );
            })}
            {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-accent-faint">{tr("noMatches")}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Any stored form ("0712345678", "+94 71 234 5678") → E.164, or "" when empty. */
export function normalizePhone(value: string | undefined): string {
  const { country, national } = splitPhone(value);
  return joinPhone(country, national);
}

/** For display: "+94 71 234 5678" (falls back to the stored text). */
export function formatPhone(value: string | undefined): string {
  if (!value) return "";
  const parsed = parsePhoneNumberFromString(value, DEFAULT_COUNTRY);
  return parsed ? parsed.formatInternational() : value;
}
