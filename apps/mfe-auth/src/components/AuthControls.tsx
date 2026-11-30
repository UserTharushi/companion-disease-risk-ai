import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Globe, Moon, Sun } from "lucide-react";
import { t, useLanguageStore, type AppLanguage } from "../lib/language";
import { useThemeStore } from "../lib/theme";
import { cn } from "../lib/utils";

const LANGUAGES: Array<{ value: AppLanguage; label: string; short: string }> = [
  { value: "en", label: "English", short: "EN" },
  { value: "si", label: "සිංහල", short: "සිං" },
  { value: "ta", label: "தமிழ்", short: "த" },
];

/** Language picker as a single pill with a menu (welcome-screen design). */
export function LanguageMenu({ className, short }: { className?: string; /** Phones: the short code ("EN") whatever the width. */ short?: boolean }) {
  const { language, setLanguage } = useLanguageStore();
  const current = LANGUAGES.find((l) => l.value === language) ?? LANGUAGES[0];
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={t(language, "language")}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface pl-3.5 pr-3 text-sm font-medium text-accent shadow-xs outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-primary",
          className,
        )}
      >
        <Globe className="h-4 w-4 text-accent-subtle" />
        {/* Phones under 380px wide (e.g. 360px Androids) get the short code. */}
        <span className={cn("max-[379px]:hidden", short && "max-lg:hidden")}>{current.label}</span>
        <span className={cn("hidden max-[379px]:inline", short && "max-lg:inline")}>{current.short}</span>
        <ChevronDown className="h-4 w-4 text-accent-faint" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-[160px] rounded-xl border border-border bg-surface p-1 shadow-lg animate-in">
          {LANGUAGES.map((option) => (
            <DropdownMenu.Item
              key={option.value}
              onSelect={() => setLanguage(option.value)}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-accent outline-none data-[highlighted]:bg-surface-tertiary"
            >
              {option.label}
              {option.value === language && <Check className="h-4 w-4 text-primary" />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** One round button that switches between light and dark. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useThemeStore();
  const language = useLanguageStore((state) => state.language);
  const isDark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={t(language, isDark ? "light" : "dark")}
      title={t(language, isDark ? "light" : "dark")}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-accent-subtle shadow-xs transition-colors hover:border-border-strong hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        className,
      )}
    >
      {isDark ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
    </button>
  );
}
