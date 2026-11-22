import { useState } from "react";
import { Cat, Dog } from "lucide-react";
import { cn } from "../lib/utils";

/**
 * A pet's photo, or a species icon when there is none.
 *
 * Replaces two earlier fallbacks that misled: an emoji (🐕 renders as a small
 * orange cat-like glyph on Windows) and a stock golden-retriever photo shown
 * for every pet without its own — including cats.
 */

const SIZES = {
  sm: { box: "h-9 w-9 rounded-lg", icon: "h-4 w-4" },
  md: { box: "h-11 w-11 rounded-xl", icon: "h-5 w-5" },
  lg: { box: "h-14 w-14 rounded-xl", icon: "h-6 w-6" },
  xl: { box: "h-28 w-28 rounded-full", icon: "h-12 w-12" },
  "2xl": { box: "h-36 w-36 rounded-full", icon: "h-14 w-14" },
} as const;

export function PetAvatar({
  name, species, photoUrl, size = "md", className,
}: {
  name: string;
  species?: string;
  photoUrl?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const { box, icon } = SIZES[size];
  const isCat = (species || "").toLowerCase() === "cat";
  const Icon = isCat ? Cat : Dog;

  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        onError={() => setFailed(true)}
        className={cn("shrink-0 object-cover ring-1 ring-border", box, className)}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "flex shrink-0 items-center justify-center ring-1 ring-inset",
        isCat ? "bg-[#f1edff] text-[#6c5ce7] ring-[#6c5ce7]/15 dark:bg-[#6c5ce7]/20 dark:text-[#b7a9ff]" : "bg-primary/10 text-primary ring-primary/15",
        box,
        className,
      )}
    >
      <Icon className={icon} strokeWidth={1.75} />
    </span>
  );
}
