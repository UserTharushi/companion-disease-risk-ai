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
        return (
          <div
            key={a.id}
            role="status"
            className={cn("flex items-start gap-3 rounded-2xl border p-4 max-sm:gap-2.5 max-sm:rounded-[20px] max-sm:p-3", warning ? "border-warning/30 bg-warning-light" : "border-info/25 bg-info-light")}
          >
            {a.photo ? (
              <img src={a.photo} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover sm:h-20 sm:w-20" />
            ) : (
              <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl max-sm:h-9 max-sm:w-9", warning ? "bg-warning/15 text-warning-fg" : "bg-info/15 text-info-fg")}>
                <Megaphone className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {/* The service defaults an untitled announcement to "Announcement";
                  showing that under an "Announcement" label read twice. */}
              {a.title && a.title !== "Announcement" ? (
                <>
                  <p className={cn("text-xs font-semibold", warning ? "text-warning-fg" : "text-info-fg")}>{tr("announcementLabel")}</p>
                  <p className="font-semibold text-accent max-sm:text-[14px]/[1.3]">{a.title}</p>
                </>
              ) : (
                <p className={cn("font-semibold", warning ? "text-warning-fg" : "text-info-fg")}>{tr("announcementLabel")}</p>
              )}
              {/* A message that only repeats the title is not shown twice. */}
              {a.title && a.title.trim().toLowerCase().replace(/[.!]+$/, "") === a.body.trim().toLowerCase().replace(/[.!]+$/, "") ? null : (
                <p className="mt-0.5 break-words text-sm text-accent-muted max-sm:line-clamp-2 max-sm:text-[12.5px]/[1.3]">{a.body}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(a.id)}
              className="-mr-1 -mt-1 shrink-0 rounded-lg p-2 text-accent-subtle transition hover:bg-surface/60 hover:text-accent"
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
