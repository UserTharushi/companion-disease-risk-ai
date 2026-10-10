import { Check } from "lucide-react";
import { cn } from "../lib/utils";

/**
 * "STEP 1 OF 2" label and the two-dot progress line from the sign-up designs.
 * Step 1: first dot filled, line half filled. Step 2: first dot ticked, line full.
 */
export function SignupSteps({ step, label, uppercase }: { step: 1 | 2; label: string; uppercase?: boolean }) {
  return (
    <div className="mb-5">
      <p className={cn("text-[13px] font-medium text-primary", uppercase && "uppercase tracking-wide")}>{label}</p>
      <div className="mt-2 flex items-center gap-2" aria-hidden="true">
        <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white", step === 2 ? "bg-[#2f9e6e]" : "bg-primary")}>
          {step === 2 ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : 1}
        </span>
        <span className="relative h-[3px] w-28 overflow-hidden rounded-full bg-border">
          <span className={cn("absolute inset-y-0 left-0 rounded-full bg-primary", step === 2 ? "w-full" : "w-1/2")} />
        </span>
        <span className={cn(
          "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
          step === 2 ? "bg-primary text-white" : "border border-border-strong bg-surface text-accent-subtle",
        )}>2</span>
      </div>
    </div>
  );
}
