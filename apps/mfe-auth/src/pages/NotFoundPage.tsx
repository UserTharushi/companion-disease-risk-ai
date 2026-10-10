import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { BrandMark, BrandName } from "../components/AppShell";
import { useDocumentTitle } from "../components/AppStatus";
import { Button } from "../components/ui/button";
import { getAccessToken, getVerifiedRole } from "../lib/session";
import { t, useLanguageStore } from "../lib/language";

/**
 * Unknown addresses used to bounce silently to the welcome screen, which read
 * as "the app logged me out". Say what happened and offer the right way back.
 */
export function NotFoundPage() {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  useDocumentTitle(tr("notFoundTitle"));

  const role = getAccessToken() ? getVerifiedRole() : null;
  const home = role === "veterinarian" ? "/vet-dashboard" : role === "admin" ? "/admin-dashboard" : role ? "/pets" : "/auth";

  return (
    <div className="flex min-h-screen flex-col bg-surface-secondary">
      <header className="flex h-16 items-center gap-2.5 px-5">
        <BrandMark />
        <BrandName className="text-[19px]" />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Compass className="h-7 w-7" />
          </div>
          <p className="text-sm font-semibold text-primary">404</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-accent">{tr("notFoundTitle")}</h1>
          <p className="mt-2 text-sm text-accent-subtle">{tr("notFoundBody")}</p>
          <Button asChild className="mt-6">
            <Link to={home} replace>{role ? tr("goToDashboard") : tr("goToHome")}</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
