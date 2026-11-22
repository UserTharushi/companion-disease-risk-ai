import { Check } from "lucide-react";
import { cn } from "../lib/utils";
import { t, useLanguageStore } from "../lib/language";

/**
 * The sign-up stepper (desktop): two numbered circles joined by a line, each with its name under it
 * ("SathSuwā Pet Care Role Selection.png"), and "Step 1 of 2" for screen readers. Step 1: first circle
 * filled, line half filled. Step 2: first circle ticked, line full. Only two steps: the design's third
 * "Get started" step doesn't exist in the flow, so it isn't drawn.
 */
export function SignupSteps({ step, label }: { step: 1 | 2; label: string }) {
  const language = useLanguageStore((state) => state.language);
  const names = [t(language, "mwStepRole"), t(language, "mwStepDetails")];
  return (
    <div className="mb-4">
      <p className="sr-only">{label}</p>
      <ol className="mx-auto grid max-w-[440px] grid-cols-2" aria-hidden="true">
        {names.map((name, i) => {
          const n = i + 1;
          const done = n < step;
          const current = n === step;
          return (
            <li key={name} className="relative flex flex-col items-center text-center">
              {/* the line from this circle's centre to the next one's */}
              {n === 1 ? (
                <span className="absolute left-1/2 top-[15px] h-[3px] w-full -translate-y-1/2 overflow-hidden rounded-full bg-border">
                  <span className={cn("absolute inset-y-0 left-0 rounded-full bg-primary", step === 2 ? "w-full" : "w-1/2")} />
                </span>
              ) : null}
              <span className={cn(
                "relative flex h-[30px] w-[30px] items-center justify-center rounded-full text-[13px] font-semibold",
                done ? "bg-[#2f9e6e] text-white" : current ? "bg-primary text-white ring-4 ring-primary/15" : "border-2 border-border-strong bg-surface text-accent-subtle",
              )}>
                {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
              </span>
              <span className={cn("mt-1.5 text-[13px]", current ? "font-semibold text-primary" : "text-accent-subtle")}>{name}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
