import * as React from "react";
import { cn } from "../../lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        "flex h-11 w-full rounded-xl border border-border-strong bg-surface px-3.5 text-sm text-accent shadow-xs transition-colors",
        "placeholder:text-accent-faint",
        "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20",
        // aria-invalid marks a field that failed validation (see FieldError).
        "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/15",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export { Input };
