import { Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Info } from "lucide-react";
import { startSession } from "../lib/session";
import { Button } from "../components/ui/button";
import { AuthLayout } from "../components/AuthLayout";
import { useDocumentTitle } from "../components/AppStatus";
import { t, useLanguageStore, type AppLanguage } from "../lib/language";

/**
 * "Welcome to SathSuwā", with the name set like the logo: everything in the
 * heading's navy except "Suwā", which is the logo green. The brand sits in a
 * different place in each language, so the translated sentence is split on it.
 */
function WelcomeHeading({ text }: { text: string }) {
  const at = text.indexOf("SathSuwā");
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}Sath<span className="text-brand">Suwā</span>{text.slice(at + "SathSuwā".length)}
    </>
  );
}

/** The two document names inside the terms sentence, per language (shown in teal, as in the design). */
const TERMS_PHRASES: Record<AppLanguage, string[]> = {
  en: ["Terms of Service", "Privacy Policy"],
  si: ["සේවා කොන්දේසි", "රහස්‍යතා ප්‍රතිපත්තිය"],
  ta: ["சேவை விதிமுறைகள்", "தனியுரிமைக் கொள்கை"],
};

function TermsNote({ text, phrases }: { text: string; phrases: string[] }) {
  const parts = text.split(new RegExp(`(${phrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`));
  return (
    <>
      {parts.map((part, i) => (phrases.includes(part)
        ? <span key={i} className="font-medium text-primary">{part}</span>
        : <Fragment key={i}>{part}</Fragment>))}
    </>
  );
}

/**
 * First screen, following the SathSuwā welcome-screen design (layout,
 * colours, type) at standard app sizes: a ~34px heading and 48px buttons, as
 * on common sign-in pages, rather than the design image's larger drawing scale.
 */
export function SplashPage() {
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  useDocumentTitle(undefined);

  return (
    <AuthLayout heroOnMobile>
      <h1 className="text-[24px]/[1.2] font-bold text-[#0e4c5f] dark:text-accent lg:text-[clamp(30px,2.3vw,36px)]/[1.2]">
        <WelcomeHeading text={tr("welcomeTitle")} />
      </h1>
      <p className="mt-1.5 text-sm text-[#5a7389] dark:text-accent-subtle lg:text-[15px]">
        {tr("welcomeSubtitle")}
      </p>

      <div className="mt-8 space-y-3">
        <Button
          className="h-11 w-full rounded-xl bg-gradient-to-b from-[#1a8076] to-[#117365] text-[15px] font-semibold shadow-sm hover:from-[#16766c] hover:to-[#0c5a4f]"
          onClick={() => { startSession(); navigate("/auth/role"); }}
        >
          {tr("createAccount")}
          <ArrowRight />
        </Button>
        <Button
          variant="outline"
          className="h-11 w-full rounded-xl border-[1.5px] border-[#8ccae6] bg-[#eaf5fb] text-[15px] font-semibold text-[#0e4c5f] hover:border-[#5fb3d9] hover:bg-[#dff0f9] dark:border-info/40 dark:bg-info-light dark:text-info-fg"
          onClick={() => navigate("/auth/login")}
        >
          {tr("signInExisting")}
        </Button>
      </div>

      <p className="mt-6 flex items-start gap-3 rounded-2xl bg-[#ecf6f4] px-4 py-3.5 text-sm leading-relaxed text-[#2a6466] dark:bg-surface-tertiary dark:text-accent-muted">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        {tr("decisionSupportNote")}
      </p>
      <p className="mt-6 text-center text-[13px] leading-relaxed text-[#6b7f8f] dark:text-accent-faint">
        <TermsNote text={tr("termsNote")} phrases={TERMS_PHRASES[language] ?? TERMS_PHRASES.en} />
      </p>
    </AuthLayout>
  );
}
