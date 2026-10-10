import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * Inline validation message under a form field.
 *
 * One pattern for every form: an icon plus readable text in the danger
 * colour, announced to screen readers. It replaces tiny raw red text
 * (a raw 12px "red-600" class) that had no icon, no token colour and no dark-mode
 * variant. Pair it with aria-invalid on the input, which turns the field's
 * border red (see Input).
 */
export function FieldError({ children, className }: { children?: ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className={cn("flex items-start gap-1.5 text-[13px] font-medium text-danger-fg", className)}>
      <AlertCircle className="mt-px h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Neutral helper text under a field (format hints, requirements). */
export function FieldHint({ children, className }: { children?: ReactNode; className?: string }) {
  if (!children) return null;
  return <p className={cn("text-[13px] text-accent-subtle", className)}>{children}</p>;
}
