import { useState, type ReactNode } from "react";
import { ArrowRight, Building2, Calendar, CalendarClock, CalendarDays, CheckCircle2, CircleX, Clock, History, Info, MapPin, Mars, PawPrint, Star, Venus, XCircle } from "lucide-react";
import { cn } from "../../lib/utils";
import { PetAvatar } from "../PetAvatar";
import { EmptyState } from "../ui/page";
import { SolidPaw } from "../ui/solid-paw";
import art from "../../assets/images/appts-desk-art.webp";
import artPlain from "../../assets/images/appts-desk-art-plain.webp";
import type { OwnerAppt } from "./OwnerAppointments";

/**
 * Desktop My Appointments ("Mint Pet Care Appointments Dashboard.png"): banner, Upcoming / Past / Cancelled pills with
 * Book an Appointment, one wide card per visit and the help strip. Artwork is cut from the PNG; everything else is live.
 */

type Tr = (k: string) => string;
type Group = "upcoming" | "past" | "cancelled";
type Pet = { name: string; species: string; breed: string; sex?: string; photoDataUrl?: string };
type Clinic = { name: string; address: string };

const NAVY = "text-[#0f2a4d] dark:text-accent";
const BODY = "text-[#3f5a92] dark:text-accent-muted";
const GREEN = "text-[#0f7a66] dark:text-primary";
const CTA = "bg-gradient-to-br from-[#0c8a74] to-[#087865] text-white dark:from-primary dark:to-primary";

function Banner({ tr, latin }: { tr: Tr; latin: boolean }) {
  // Both pictures are 1353x166 at 1x: the 154px card plus 12px for the dog's head. From 1600px it is the design's own
  // shape, notched under the header controls; below that a plain card sits under the controls, its right end cropped.
  const base = "pointer-events-none absolute bottom-0 h-[166px] max-w-none select-none dark:opacity-40";
  const wide = cn(base, "right-0 hidden w-full min-w-[1353px] object-fill min-[1600px]:block");
  const narrow = cn(base, "-right-[200px] w-[1353px] min-[1400px]:-right-[100px] min-[1600px]:hidden");
  const head = "[mask-image:linear-gradient(to_bottom,#000_7.3%,transparent_7.5%)]";
  return (
    <section className="relative isolate min-[1600px]:-mt-[30px]">
      <div className="relative isolate h-[154px] overflow-hidden rounded-[25px] max-[1599px]:bg-[#e2f4ec] max-[1599px]:shadow-[0_6px_22px_rgba(14,59,67,0.05)] dark:max-[1599px]:bg-surface min-[1600px]:rounded-r-none">
        <img src={art} alt="" aria-hidden="true" className={cn(wide, "-z-10")} />
        <img src={artPlain} alt="" aria-hidden="true" className={cn(narrow, "-z-10")} />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 hidden w-[55%] bg-gradient-to-r from-surface via-surface/85 to-transparent dark:block" />
        <div className="flex h-full items-center gap-7 px-6 max-[1599px]:gap-5">
          <span className="hidden h-[clamp(76px,6.1vw,101px)] w-[clamp(76px,6.1vw,101px)] shrink-0 items-center justify-center rounded-[24px] bg-gradient-to-br from-[#c3eadb] to-[#d3f1e6] text-[#0b6f5f] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)] dark:from-primary/20 dark:to-primary/10 dark:text-primary xl:flex">
            <CalendarDays className="h-[60%] w-[60%]" strokeWidth={2} />
          </span>
          <div className={cn("min-w-0", latin ? "max-w-[230px] xl:max-w-[330px] min-[1400px]:max-w-[420px] min-[1600px]:max-w-none" : "max-w-[230px] xl:max-w-[300px] min-[1400px]:max-w-[400px] min-[1600px]:max-w-[480px]")}>
            <h2 className={cn("font-bold tracking-[-0.005em]", latin ? "text-[clamp(22px,1.86vw,32px)]/[1.2]" : "text-[clamp(19px,1.5vw,25px)]/[1.35]", NAVY)}>{tr("dkMyAppts")}</h2>
            <p className={cn("mt-2", latin ? "text-[clamp(14px,1.02vw,17.5px)]/[1.4]" : "text-[14px]/[1.45]", "text-[#1d3f63] dark:text-accent-muted")}>{tr("dkMyApptsSub")}</p>
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-3 bottom-0 overflow-hidden">
        <img src={art} alt="" className={cn(wide, head)} />
        <img src={artPlain} alt="" className={cn(narrow, head)} />
      </div>
    </section>
  );
}

const TAB_ICON = { upcoming: CalendarDays, past: History, cancelled: CircleX } as const;

/** Visits still to come read "Upcoming" once confirmed; a request the clinic has not answered yet says so. */
function pill(a: OwnerAppt, group: Group) {
  if (group === "cancelled") return { key: "oaSt_cancelled", icon: XCircle, cls: "bg-[#fde8e8] text-[#b42318] dark:bg-danger-light dark:text-danger-fg", ico: "" };
  if (group === "past") return { key: a.status === "completed" ? "oaSt_completed" : "phSt_past", icon: CheckCircle2, cls: "bg-[#eaeef0] text-[#1b365d] dark:bg-surface-tertiary dark:text-accent-muted", ico: "text-[#9aa8b8]" };
  if (a.status === "pending") return { key: "oaSt_pending", icon: Clock, cls: "bg-[#fdf0dc] text-[#a8540a] dark:bg-warning/15 dark:text-warning-fg", ico: "" };
  return { key: "oaF_upcoming", icon: Clock, cls: "bg-[#dff5ee] text-[#0f7a66] dark:bg-success/15 dark:text-success-fg", ico: "" };
}

export function OwnerAppointmentsDesk({ tr, locale, appointments, groupOf, sorted, petOf, clinicOf, when, menu, onOpen, onRate, onBook, dialogs }: {
  tr: Tr;
  locale: string;
  appointments: OwnerAppt[];
  groupOf: (a: OwnerAppt) => Group;
  sorted: OwnerAppt[];
  petOf: (a: OwnerAppt) => Pet | undefined;
  clinicOf: (a: OwnerAppt) => Clinic | undefined;
  when: (a: OwnerAppt) => string;
  /** The ⋮ menu of one visit. */
  menu: (a: OwnerAppt) => ReactNode;
  onOpen: (a: OwnerAppt) => void;
  onRate: (a: OwnerAppt) => void;
  onBook: () => void;
  dialogs: ReactNode;
}) {
  const latin = locale.startsWith("en");
  const [tab, setTab] = useState<Group>("upcoming");
  const [help, setHelp] = useState(false);
  const count = (g: Group) => appointments.filter((a) => groupOf(a) === g).length;
  const shown = sorted.filter((a) => groupOf(a) === tab);

  return (
    <div>
      <Banner tr={tr} latin={latin} />

      <div className="mt-6 flex flex-wrap items-center gap-x-1.5 gap-y-3">
        {(["upcoming", "past", "cancelled"] as const).map((g) => {
          const on = tab === g;
          const Icon = TAB_ICON[g];
          return (
            <button key={g} type="button" aria-pressed={on} onClick={() => setTab(g)}
              className={cn("inline-flex min-h-[54px] items-center gap-3.5 rounded-full py-1.5 font-medium transition max-[1399px]:gap-2.5 max-[1399px]:px-5 max-[1399px]:text-[15px]", latin ? "pl-7 pr-6 text-[16.5px]" : "gap-2 px-4 text-[14px]", on ? cn(CTA, "shadow-[0_4px_12px_rgba(8,120,101,0.18)]") : cn("bg-white shadow-[0_3px_10px_rgba(14,59,67,0.07)] hover:bg-[#f6fcfa] dark:bg-surface dark:hover:bg-surface-tertiary", NAVY))}>
              <Icon className={cn("h-6 w-6 shrink-0", !on && "text-[#14546a] dark:text-primary")} strokeWidth={1.9} />
              {tr(`oaF_${g}`)}
              <span className={cn("min-w-[30px] rounded-full px-2 py-0.5 text-center text-[16px] tabular-nums", on ? "bg-white/30" : "bg-[#e6f4f1] dark:bg-surface-tertiary")}>{count(g)}</span>
            </button>
          );
        })}
        <button type="button" onClick={onBook} className={cn("ml-auto inline-flex min-h-[54px] items-center gap-3 rounded-full px-6 py-1.5 font-semibold shadow-[0_4px_12px_rgba(8,120,101,0.18)] transition hover:brightness-110 max-[1399px]:px-5 max-[1399px]:text-[15px]", latin ? "text-[16px]" : "gap-2 px-4 text-[14px]", CTA)}>
          <CalendarClock className="h-6 w-6 shrink-0" strokeWidth={1.9} />{tr("dkBookAn")}<ArrowRight className="h-[18px] w-[18px] shrink-0" />
        </button>
      </div>

      {shown.length === 0 ? (
        <section className="mt-6 rounded-[24px] bg-white shadow-[0_5px_18px_rgba(14,59,67,0.06)] dark:bg-surface">
          <EmptyState icon={Calendar} title={tr(appointments.length ? `oaEmpty_${tab}` : "noOwnerAppointments")} />
        </section>
      ) : (
        <ul className="mt-6 space-y-[17px]">
          {shown.map((a) => {
            const pet = petOf(a);
            const clinic = clinicOf(a);
            const p = pill(a, tab);
            const name = pet?.name ?? a.petName;
            return (
              <li key={a.id} className="grid min-h-[145px] items-center gap-x-5 rounded-[24px] bg-white px-6 py-3.5 shadow-[0_5px_18px_rgba(14,59,67,0.06)] dark:bg-surface lg:grid-cols-[236px_minmax(0,1fr)_auto] xl:grid-cols-[300px_minmax(0,1fr)_auto] min-[1400px]:grid-cols-[318px_minmax(0,1fr)_auto] min-[1600px]:gap-x-8 min-[1600px]:grid-cols-[413px_minmax(0,1fr)_auto]">
                <div className="flex min-w-0 items-start gap-6 max-[1399px]:gap-4">
                  <PetAvatar name={name} species={pet?.species} photoUrl={pet?.photoDataUrl} size="lg" className="h-[118px] w-[141px] rounded-[22px] ring-0 [&_svg]:h-12 [&_svg]:w-12 max-[1399px]:h-[92px] max-[1399px]:w-[104px]" />
                  <div className="min-w-0 pt-[18px]">
                    <p className={cn("flex items-center gap-3 text-[21px]/[1.3] font-semibold [overflow-wrap:anywhere] max-[1399px]:text-[18px]/[1.3]", NAVY)}>
                      {name}
                      {pet?.sex === "female" ? <Venus aria-label={tr("female")} className="h-6 w-6 shrink-0 text-[#f0349c]" strokeWidth={2.2} /> : pet?.sex === "male" ? <Mars aria-label={tr("male")} className="h-6 w-6 shrink-0 text-[#3d8fe0]" strokeWidth={2.2} /> : null}
                    </p>
                    <p className={cn("mt-1 flex items-start gap-2 text-[16.5px]/[1.35] max-[1399px]:text-[14.5px]/[1.35]", BODY)}>
                      <PawPrint className={cn("mt-0.5 h-[18px] w-[18px] shrink-0", GREEN)} />
                      <span>{tr((pet?.species ?? "").toLowerCase() === "cat" ? "cat" : "dog")}{pet?.breed ? ` • ${pet.breed}` : ""}</span>
                    </p>
                  </div>
                </div>

                <dl className="min-w-0 border-l-[1.5px] border-[#dfe8ee] py-2 pl-8 dark:border-border max-[1599px]:pl-5">
                  <div className="flex items-start gap-5 max-[1399px]:gap-3"><dt className="sr-only">{tr("oaClinic")}</dt><Building2 className={cn("mt-px h-[22px] w-[22px] shrink-0", GREEN)} /><dd className="text-[16.5px]/[1.4] font-medium text-[#0f3a8a] dark:text-accent max-[1399px]:text-[15px]">{a.clinicName}</dd></div>
                  {clinic?.address ? <div className="mt-2 flex items-start gap-5 max-[1399px]:gap-3"><dt className="sr-only">{tr("oaAddress")}</dt><MapPin className={cn("mt-px h-[22px] w-[22px] shrink-0", GREEN)} /><dd className={cn("text-[16.5px]/[1.4] max-[1399px]:text-[14.5px]", BODY)}>{clinic.address}</dd></div> : null}
                  <div className="mt-3.5 flex items-start gap-5 max-[1399px]:gap-3"><dt className="sr-only">{tr("oaWhen")}</dt><Calendar className={cn("mt-0.5 h-[22px] w-[22px] shrink-0", GREEN)} /><dd className={cn("text-[18.5px]/[1.35] font-medium max-[1399px]:text-[16px]", NAVY)}>{when(a).replace(/\b(am|pm)\b/g, (m) => m.toUpperCase())}</dd></div>
                </dl>

                <div className="flex items-center gap-4 max-[1399px]:gap-2">
                  <div className={cn("flex flex-col items-end gap-2.5", latin && "min-[1500px]:flex-row min-[1500px]:items-center min-[1500px]:gap-[22px]")}>
                    <span className={cn("flex flex-col items-center gap-1.5", latin && "min-[1500px]:-mt-[22px] min-[1500px]:min-w-[134px] min-[1500px]:self-start")}>
                      <span className={cn("inline-flex min-h-[42px] items-center gap-3 rounded-full px-[14px] py-1 text-[16px]/[1.25] font-medium max-[1399px]:min-h-9 max-[1399px]:gap-2 max-[1399px]:text-[14px]", latin ? "whitespace-nowrap" : "max-w-[250px] !text-[13.5px]", p.cls)}><p.icon className={cn("h-[22px] w-[22px] shrink-0 max-[1399px]:h-[18px] max-[1399px]:w-[18px]", p.ico)} strokeWidth={1.9} />{tr(p.key)}</span>
                      {/* Not in the design: rating a visit that happened. */}
                      {a.canReview ? <button type="button" onClick={() => onRate(a)} className={cn("inline-flex min-h-8 items-center gap-1.5 text-[14px] font-semibold hover:underline", GREEN)}><Star className="h-4 w-4 fill-star text-star" />{tr("crRateVisit")}</button>
                        : a.reviewId ? <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-success-fg"><Star className="h-4 w-4 fill-star text-star" />{tr("crReviewed")}</span> : null}
                    </span>
                    <button type="button" onClick={() => onOpen(a)} className={cn("inline-flex min-h-[54px] items-center gap-2.5 rounded-full border-[1.5px] border-[#3c9a86] bg-white px-[30px] py-1 text-[16.5px] font-medium shadow-[0_2px_6px_rgba(14,59,67,0.05)] transition hover:bg-[#effaf6] dark:border-primary/60 dark:bg-transparent dark:hover:bg-surface-tertiary max-[1399px]:min-h-11 max-[1399px]:px-4 max-[1399px]:text-[14.5px]", NAVY)}>{tr("dkViewDetails")}<ArrowRight className={cn("h-5 w-5 shrink-0", GREEN)} /></button>
                  </div>
                  {menu(a)}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <section className="relative isolate mt-[26px] overflow-hidden rounded-[24px] bg-gradient-to-r from-[#e3f5f2] to-[#d9f2ec] py-3 pl-7 pr-[140px] dark:from-surface-tertiary dark:to-surface-tertiary">
        <span aria-hidden="true" className="absolute -bottom-12 right-[-26px] -z-10 h-24 w-32 rounded-full bg-[#c7ecdf] dark:bg-primary/10" />
        <SolidPaw className="absolute bottom-1 right-[64px] -z-10 h-[46px] w-[46px] -rotate-6 text-[#a5dfcb] dark:text-primary/25" />
        <SolidPaw className="absolute right-[24px] top-2 -z-10 h-8 w-8 rotate-12 text-[#a5dfcb] dark:text-primary/25" />
        <div className="flex min-h-[45px] flex-wrap items-center gap-x-4 gap-y-1">
          <Info className={cn("h-7 w-7 shrink-0", GREEN)} strokeWidth={2} />
          <p className="min-w-0 flex-1 text-[16px]/[1.45] text-[#1d3f63] dark:text-accent-muted">{tr("dkApptHelp")}</p>
          <button type="button" aria-expanded={help} onClick={() => setHelp((v) => !v)} className={cn("inline-flex min-h-10 items-center gap-2.5 text-[16px] font-medium hover:underline", GREEN)}>{tr("dkLearnMore")}<ArrowRight className={cn("h-[18px] w-[18px] transition-transform", help && "rotate-90")} /></button>
        </div>
        {help && <p className="mb-1 ml-11 text-[15px]/[1.5] text-[#1d3f63] dark:text-accent-muted">{tr("oaHelpNote")}</p>}
      </section>
      {dialogs}
    </div>
  );
}
