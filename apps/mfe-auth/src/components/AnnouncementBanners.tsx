import { useEffect, useState } from "react";
import { Megaphone, X } from "lucide-react";
import { listAnnouncements, type Announcement } from "../lib/admin-api";
import { t, useLanguageStore } from "../lib/language";
import { cn } from "../lib/utils";

const DISMISSED_KEY = "companion_ai_dismissed_announcements";

function loadDismissed(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

/**
 * Administrator announcements for the signed-in user (the service returns only
 * those addressed to the caller's role), as dismissible notices.
 *
 * Shared by the owner and vet dashboards. Vets previously never saw any: the
 * admin could address an announcement to veterinarians, but only the owner
 * dashboard loaded them.
 */
export function AnnouncementBanners({ className }: { className?: string }) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const [items, setItems] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(loadDismissed);

  useEffect(() => {
    let active = true;
    listAnnouncements()
      .then((rows) => { if (active) setItems(rows); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  function dismiss(id: string) {
    const next = [...dismissed, id];
    setDismissed(next);
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  const visible = items.filter((a) => !dismissed.includes(a.id));
  if (visible.length === 0) return null;

  return (
    <div className={cn("space-y-3", className)}>
      {visible.map((a) => {
        const warning = a.severity === "warning";
        // Admins write in one language; a Sinhala / Tamil reader sees the machine translation when there is one.
        const tx = language === "si" || language === "ta" ? a.translations?.[language] : undefined;
        const body = tx?.body || a.body;
        // An untitled announcement comes back titled "Announcement"; then the label is the title.
        const hasTitle = Boolean(a.title && a.title !== "Announcement");
        const title = (tx?.body && tx.title) || a.title;
        const repeats = hasTitle && title.trim().toLowerCase().replace(/[.!]+$/, "") === body.trim().toLowerCase().replace(/[.!]+$/, "");
        // Laid out like the Overview's "Attention required" card: one tinted card, the icon (or the announcement's
        // photo) on the left, the coloured label + bold title, the message under it, and the close button on the right.
        return (
          <div
            key={a.id}
            role="status"
            className={cn(
              "flex items-center gap-3 rounded-2xl border p-4 sm:p-5 max-sm:gap-3 max-sm:rounded-[18px] max-sm:py-3 max-sm:pl-[14px] max-sm:pr-2",
              warning ? "border-[#f5d9a8] bg-[#fff6e6] dark:border-warning/30 dark:bg-warning-light" : "border-[#cfe2f6] bg-[#eef5fd] dark:border-info/25 dark:bg-info-light",
            )}
          >
            {a.photo ? (
              <img src={a.photo} alt="" className="h-12 w-12 shrink-0 self-start rounded-xl object-cover lg:h-14 lg:w-14 lg:rounded-2xl" />
            ) : (
              <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full lg:h-14 lg:w-14 lg:rounded-2xl", warning ? "bg-[#ffe7bf] text-[#b86e00] dark:bg-warning/15 dark:text-warning-fg" : "bg-[#d9e9fb] text-[#2563a8] dark:bg-info/15 dark:text-info-fg")}>
                <Megaphone className="h-5 w-5 lg:h-6 lg:w-6" strokeWidth={2.1} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className={cn("text-[12px] font-bold uppercase tracking-[0.04em] lg:text-[12.5px]", warning ? "text-[#b86e00] dark:text-warning-fg" : "text-[#2563a8] dark:text-info-fg")}>{tr("announcementLabel")}</p>
              {hasTitle ? <p className="mt-0.5 text-[14px]/[1.3] font-bold text-[#13304a] [overflow-wrap:anywhere] dark:text-accent lg:text-[16px]">{title}</p> : null}
              {repeats ? null : (
                <p className="mt-0.5 line-clamp-3 text-[12.5px]/[1.4] text-[#3a5468] [overflow-wrap:anywhere] dark:text-accent-muted lg:line-clamp-none lg:text-[14px]">{body}</p>
              )}
              {tx?.body ? <p className="mt-1 text-[11px] text-[#3a5468]/80 dark:text-accent-subtle lg:text-[12px]">{tr("annAutoTranslated")}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(a.id)}
              className="flex h-9 w-9 shrink-0 items-center justify-center self-start rounded-full text-[#3a5468] transition hover:bg-white/70 hover:text-[#13304a] dark:text-accent-subtle dark:hover:bg-surface/60"
              aria-label={tr("dismissLabel")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
