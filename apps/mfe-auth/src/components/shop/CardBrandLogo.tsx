import { cn } from "../../lib/utils";
import type { CardBrand } from "../../lib/test-card";

/** Card schemes the shop accepts, in the order checkouts usually show them. */
export const ACCEPTED_BRANDS: CardBrand[] = ["visa", "mastercard", "amex"];

export const BRAND_NAMES: Record<CardBrand, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
};

/**
 * Card-scheme marks for "we accept" rows, the card field and order summaries.
 * Drawn inline (no network fetch, crisp at any size) on a white tile, the way
 * payment pages show them, so they stay legible in dark mode too.
 */
export function CardBrandLogo({ brand, className, plain, decorative }: { brand: CardBrand | string | null | undefined; className?: string; plain?: boolean; /** Next to a visible name: hide from screen readers. */ decorative?: boolean }) {
  const label = (name: string) => (decorative ? { "aria-hidden": true as const } : { role: "img", "aria-label": name });
  const tile = cn("inline-flex h-6 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[5px]", !plain && "border border-black/10 bg-white", className);
  if (brand === "visa") {
    return (
      <span className={tile} {...label("Visa")}>
        <svg viewBox="0 0 48 16" className="h-[55%] w-[78%]" aria-hidden="true">
          <text x="24" y="13.5" textAnchor="middle" fontFamily="Arial Black, Arial, Helvetica, sans-serif" fontWeight="900" fontStyle="italic" fontSize="16" letterSpacing="-0.5" fill="#1A1F71">VISA</text>
        </svg>
      </span>
    );
  }
  if (brand === "mastercard") {
    return (
      <span className={tile} {...label("Mastercard")}>
        <svg viewBox="0 0 40 24" className="h-[78%] w-[78%]" aria-hidden="true">
          <circle cx="15" cy="12" r="9" fill="#EB001B" />
          <circle cx="25" cy="12" r="9" fill="#F79E1B" />
          <path d="M20 4.5a9 9 0 0 1 0 15 9 9 0 0 1 0-15z" fill="#FF5F00" />
        </svg>
      </span>
    );
  }
  if (brand === "amex") {
    return (
      <span className={cn(tile, !plain && "border-[#1F72CD] bg-[#1F72CD]")} {...label("American Express")}>
        <svg viewBox="0 0 48 20" className="h-[70%] w-[86%]" aria-hidden="true">
          <text x="24" y="14.5" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" fontSize="13" letterSpacing="0.5" fill="#FFFFFF">AMEX</text>
        </svg>
      </span>
    );
  }
  return (
    <span className={tile} aria-hidden="true">
      <svg viewBox="0 0 40 24" className="h-[70%] w-[70%]"><rect x="4" y="4" width="32" height="16" rx="3" fill="none" stroke="#94a3b8" strokeWidth="2" /><rect x="4" y="8" width="32" height="3" fill="#94a3b8" /></svg>
    </span>
  );
}
