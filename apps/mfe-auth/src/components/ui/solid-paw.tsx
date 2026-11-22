import { cn } from "../../lib/utils";

/** A filled paw (four toes over a pad), as drawn in the role / sign-up designs; lucide's PawPrint is an outline. */
export function SolidPaw({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={cn("h-5 w-5", className)}>
      <ellipse cx="5.2" cy="10.2" rx="2.1" ry="2.7" transform="rotate(-22 5.2 10.2)" />
      <ellipse cx="9.2" cy="5.6" rx="2.2" ry="2.9" transform="rotate(-6 9.2 5.6)" />
      <ellipse cx="14.8" cy="5.6" rx="2.2" ry="2.9" transform="rotate(6 14.8 5.6)" />
      <ellipse cx="18.8" cy="10.2" rx="2.1" ry="2.7" transform="rotate(22 18.8 10.2)" />
      <path d="M12 11.4c-2.7 0-5.8 3.5-5.8 6 0 1.7 1.3 2.8 3 2.8 1.2 0 1.9-.6 2.8-.6s1.6.6 2.8.6c1.7 0 3-1.1 3-2.8 0-2.5-3.1-6-5.8-6z" />
    </svg>
  );
}
