import { useCallback, useEffect, useState } from "react";
import { EyeOff, Flag, RotateCcw, Star, X } from "lucide-react";
import { listReportedClinicReviews, moderateClinicReview, type ClinicReview } from "../../lib/clinic-api";
import { t, useLanguageStore } from "../../lib/language";
import { toast } from "../../lib/use-toast";
import { Button } from "../ui/button";
import { Panel } from "../ui/page";
import { Stars } from "../boarding/BoardingUI";
import { confirmAction } from "../ConfirmHost";

/**
 * Admin queue of clinic reviews someone reported (and ones already hidden).
 * Shown on the Clinics section only when there is something to look at.
 * Every decision asks first: it changes what owners see and a clinic's rating.
 */
export function ClinicReviewModeration() {
  const language = useLanguageStore((s) => s.language);
  const tr = (key: string) => t(language, key);
  const locale = language === "si" ? "si-LK" : language === "ta" ? "ta-LK" : "en-GB";
  const [rows, setRows] = useState<ClinicReview[]>([]);

  const load = useCallback(() => {
    listReportedClinicReviews().then(setRows).catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(review: ClinicReview, action: "hide" | "restore" | "dismiss") {
    const copy = {
      hide: { title: tr("crHideQ"), description: tr("crHideDesc"), confirmLabel: tr("crHide"), tone: "danger" as const },
      restore: { title: tr("crRestoreQ"), description: tr("crRestoreDesc"), confirmLabel: tr("crRestore"), tone: "success" as const },
      dismiss: { title: tr("crDismissQ"), description: tr("crDismissDesc"), confirmLabel: tr("crDismiss"), tone: "primary" as const },
    }[action];
    if (!(await confirmAction(copy))) return;
    try {
      await moderateClinicReview(review.id, action);
      toast({ title: copy.confirmLabel, description: review.clinicName, variant: "success" });
      load();
    } catch (err) {
      toast({ title: tr("actionFailed"), description: err instanceof Error ? err.message : undefined, variant: "error" });
    }
  }

  if (!rows.length) return null;
  return (
    <Panel title={<span className="flex items-center gap-2"><Flag className="h-4 w-4 text-danger-fg" />{tr("crReportedReviews")}</span>} description={tr("crReportedReviewsDesc")} bodyClassName="p-0">
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.id} className="space-y-2 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-accent">
                {r.clinicName} <span className="font-normal text-accent-subtle">· {r.authorName} · {new Date(r.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</span>
              </p>
              <span className="flex items-center gap-2">
                {r.status === "hidden" && <span className="rounded-full bg-surface-tertiary px-2.5 py-0.5 text-xs font-semibold text-accent-muted">{tr("crHidden")}</span>}
                <Stars value={r.overall} />
              </span>
            </div>
            {r.text ? <p className="whitespace-pre-line text-sm text-accent-muted">{r.text}</p> : <p className="text-sm text-accent-faint"><Star className="mr-1 inline h-3.5 w-3.5" />{r.overall}/5</p>}
            {r.reports?.length ? (
              <ul className="space-y-1 rounded-lg bg-danger-light/60 px-3 py-2 text-xs text-danger-fg">
                <li className="font-semibold">{tr("crReportsN").replace("{n}", String(r.reports.length))}</li>
                {r.reports.map((rep, i) => <li key={i}>• {rep.reason}</li>)}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {r.status === "hidden"
                ? <Button size="sm" variant="success" onClick={() => void act(r, "restore")}><RotateCcw />{tr("crRestore")}</Button>
                : <Button size="sm" variant="dangerOutline" onClick={() => void act(r, "hide")}><EyeOff />{tr("crHide")}</Button>}
              {r.status !== "hidden" && r.reports?.length ? <Button size="sm" variant="secondary" onClick={() => void act(r, "dismiss")}><X />{tr("crDismiss")}</Button> : null}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
