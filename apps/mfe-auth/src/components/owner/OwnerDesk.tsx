import type { ReactNode } from "react";
import { ArrowRight, Heart } from "lucide-react";
import { SkyIcon } from "../ui/sky-icon";
import { cn } from "../../lib/utils";
import { SolidPaw } from "../ui/solid-paw";
import greetingArt from "../../assets/images/owner-greeting-art.webp";
// The same picture with the design card's white top edge removed and the leaves fading in softly (dog's head kept),
// so a banner taller than the Overview's never shows a line inside the card.
import leafArt from "../../assets/images/owner-greeting-art-leaf.webp";
import sidePets from "../../assets/images/owner-side-pets.webp";
import helpCat from "../../assets/images/owner-help-cat.webp";

/**
 * Desktop pieces of the owner dashboard designs ("SathSuwā Pet Health Dashboard desktop.png" and its
 * My Pets / pet profile siblings): the greeting banner, the sidebar's "Healthy pets" card and the pet
 * profile's "Need help?" card. The artwork is cut from those PNGs; every word on them is live text.
 */

/**
 * Overview greeting (desktop PNG): a 136px mint card — sun, "Good morning, Name!", one line — with the
 * design's photo on the right; the dog's head rises over the card's top edge (a second, unclipped copy of the
 * picture shows only the strip above the card, transparent there except for the head). The card starts just
 * under the floating language / theme / bell / account controls, which sit on the page, not on the card.
 */
export function OwnerGreetingBanner({ greeting, name, subtitle }: { greeting: string; name: string; subtitle: ReactNode }) {
  // Art is 1373x207 at 1x, the card part 136 high: the picture is 152% of the card's height.
  const art = "pointer-events-none absolute bottom-0 right-0 h-[152.2%] w-full select-none object-cover object-right-bottom";
  return (
    <section className="relative isolate mt-2">
      <div className="relative isolate overflow-hidden rounded-[20px] bg-gradient-to-r from-[#fbfefc] via-[#eff9f5] to-[#e3f5ec] shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:from-surface dark:via-surface dark:to-surface-secondary">
        <img src={greetingArt} alt="" aria-hidden="true" className={cn(art, "-z-10 dark:opacity-60")} />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 hidden w-[60%] bg-gradient-to-r from-surface via-surface/85 to-transparent dark:block" />
        <div className="flex min-h-[136px] max-w-[46%] items-center 2xl:max-w-[52%] gap-5 py-5 pl-6 pr-4 2xl:min-h-[148px]">
          <SkyIcon className="h-[72px] w-[72px] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[clamp(24px,1.95vw,32px)]/[1.2] font-bold tracking-tight text-[#11344a] [overflow-wrap:anywhere] dark:text-accent">{greeting}, {name}!</h2>
            <p className="mt-1.5 text-[clamp(14px,1vw,16px)]/[1.45] text-[#13304a] dark:text-accent-muted">{subtitle}</p>
          </div>
        </div>
      </div>
      <img src={greetingArt} alt="" aria-hidden="true" className={cn(art, "[mask-image:linear-gradient(to_bottom,#000_34.2%,transparent_34.4%)] dark:opacity-60")} />
    </section>
  );
}

/**
 * The Overview greeting's own picture (leaves, blurred greenery, dog and cat — the dog's head over the card's top
 * edge) for other owner pages, with the page's icon disc, title and line on the left (Shop, Pet Boarding).
 */
/**
 * `fit` (AI Chat, Clinics, whose banner sits in a narrower column): exactly the Overview's banner — same picture,
 * same size, the dog's head popping over the card's top edge — but the picture is slid right so the empty leaves on
 * its far right go past the edge, leaving room on the left for the words. The card keeps the design's height, so
 * the picture never moves against the card's edge.
 */
function FitLeafBanner({ icon, title, subtitle, titleClass }: { icon: ReactNode; title: ReactNode; subtitle?: ReactNode; titleClass?: string }) {
  // Picture 2746 x 414 drawn 152.2% of the card's height (207px / 225px from 2xl); the cat ends 447px (natural)
  // from its right edge, of which all but ~40px is slid off: right = -0.983 x height. The words stop before the dog.
  const art = "pointer-events-none absolute bottom-0 -right-[203px] h-[207px] w-auto max-w-none select-none 2xl:-right-[221px] 2xl:h-[225px]";
  return (
    <section className="relative isolate mt-2">
      <div className="relative isolate h-[136px] overflow-hidden rounded-[20px] bg-gradient-to-r from-[#fbfefc] via-[#eff9f5] to-[#e3f5ec] shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:from-surface dark:via-surface dark:to-surface-secondary 2xl:h-[148px]">
        <img src={leafArt} alt="" aria-hidden="true" className={cn(art, "-z-10 dark:opacity-60")} />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 hidden w-[60%] bg-gradient-to-r from-surface via-surface/85 to-transparent dark:block" />
        <div className="flex h-full items-center gap-4 pl-6 pr-[417px] 2xl:pr-[448px]">
          <span aria-hidden="true" className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full bg-white/85 text-[#156b55] shadow-[0_6px_18px_rgba(21,107,85,0.14)] dark:bg-primary/15 dark:text-primary">{icon}</span>
          <div className="min-w-0">
            <h2 className={cn("text-[clamp(22px,1.8vw,30px)]/[1.15] font-bold tracking-tight text-[#11344a] [overflow-wrap:break-word] dark:text-accent", titleClass)}>{title}</h2>
            {subtitle ? <p className="mt-1 line-clamp-3 text-[14px]/[1.4] text-[#13304a] dark:text-accent-muted 2xl:text-[15px]">{subtitle}</p> : null}
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-24 bottom-0 overflow-hidden rounded-b-[20px]">
        <img src={leafArt} alt="" className={cn(art, "[mask-image:linear-gradient(to_bottom,#000_34.8%,transparent_34.8%)] dark:opacity-60")} />
      </div>
    </section>
  );
}

export function LeafBanner({ icon, title, subtitle, titleClass, fit, as: H = "h2", titleAttr, children, className }: { icon: ReactNode; title: ReactNode; subtitle?: ReactNode; titleClass?: string; fit?: boolean; as?: "h1" | "h2"; titleAttr?: string; children?: ReactNode; className?: string }) {
  if (fit) return <FitLeafBanner icon={icon} title={title} subtitle={subtitle} titleClass={titleClass} />;
  // The picture keeps the Overview's size (207px, 225px from 2xl) even when a long title makes the card taller, so
  // the dog never moves left into the words and the picture's top edge never shows inside the card; the words stop
  // a fixed distance before the dog.
  const art = "pointer-events-none absolute bottom-0 right-0 h-[207px] w-full select-none object-cover object-right-bottom 2xl:h-[225px]";
  return (
    <section className={cn("relative isolate mt-2", className)}>
      <div className="relative isolate overflow-hidden rounded-[20px] bg-gradient-to-r from-[#fbfefc] via-[#eff9f5] to-[#e3f5ec] shadow-[0_4px_18px_rgba(14,59,67,0.06)] dark:from-surface dark:via-surface dark:to-surface-secondary">
        <img src={leafArt} alt="" aria-hidden="true" className={cn(art, "-z-10 dark:opacity-60")} />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 hidden w-[60%] bg-gradient-to-r from-surface via-surface/85 to-transparent dark:block" />
        <div className="flex min-h-[136px] items-center gap-5 py-5 pl-6 pr-[580px] 2xl:min-h-[148px] 2xl:pr-[630px]">
          <span aria-hidden="true" className="hidden h-[76px] w-[76px] shrink-0 items-center xl:flex justify-center rounded-full bg-white/85 text-[#156b55] shadow-[0_6px_18px_rgba(21,107,85,0.14)] dark:bg-primary/15 dark:text-primary">{icon}</span>
          <div className="min-w-0">
            <H title={titleAttr} className={cn("text-[clamp(24px,1.95vw,32px)]/[1.2] font-bold tracking-tight text-[#11344a] [overflow-wrap:anywhere] dark:text-accent", titleClass)}>{title}</H>
            {subtitle ? <div className="mt-1.5 text-[clamp(14px,1vw,16px)]/[1.45] text-[#13304a] dark:text-accent-muted">{subtitle}</div> : null}
            {children}
          </div>
        </div>
      </div>
      <img src={leafArt} alt="" aria-hidden="true" className={cn(art, "[mask-image:linear-gradient(to_bottom,#000_34.8%,transparent_34.8%)] dark:opacity-60")} />
    </section>
  );
}

/** My Pets: the Overview's leafy banner, like the other owner desktop pages. */
export function MyPetsBanner({ title, subtitle }: { title: string; subtitle: string }) {
  return <LeafBanner icon={<SolidPaw className="h-9 w-9" />} title={title} subtitle={subtitle} />;
}

/** Sidebar foot (owner): "Healthy pets, happier lives" over the line-drawn dog and cat. */
export function OwnerSidebarCard({ text }: { text: string }) {
  return (
    <div aria-hidden="true" className="relative overflow-hidden rounded-[20px] bg-gradient-to-b from-[#eefaf4] to-[#e4f6ec] text-center dark:from-surface-tertiary dark:to-surface-tertiary">
      <SolidPaw className="absolute left-4 top-3 h-7 w-7 -rotate-12 text-[#156b55]/15 dark:text-primary/20" />
      <p className="relative px-4 pt-9 text-[15px]/[1.35] font-semibold text-[#13304a] [text-wrap:balance] dark:text-accent">
        {text} <Heart className="mb-0.5 inline h-4 w-4 fill-[#156b55] text-[#156b55] dark:fill-primary dark:text-primary" />
      </p>
      <img src={sidePets} alt="" className="mt-2 block w-full select-none dark:opacity-80" />
    </div>
  );
}

/** Pet profile right column: "Need help?" — quick advice from the AI assistant, the design's cat on the right. */
export function NeedHelpCard({ title, body, action, onAction }: { title: string; body: string; action: string; onAction: () => void }) {
  return (
    <section className="relative isolate overflow-hidden rounded-[22px] bg-gradient-to-br from-[#eefaf4] via-[#e2f5eb] to-[#d3efe1] p-5 shadow-[0_6px_22px_rgba(14,59,67,0.07)] dark:border dark:border-border dark:from-surface-tertiary dark:to-surface-tertiary">
      <img src={helpCat} alt="" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 -z-10 h-[158px] w-auto select-none dark:opacity-80" />
      <div className="max-w-[62%]">
        <h3 className="flex items-center gap-2.5 text-[20px] font-extrabold text-[#156b55] dark:text-primary">
          <SolidPaw className="h-7 w-7 shrink-0 text-[#156b55] dark:text-primary" />{title}
        </h3>
        <p className="mt-1.5 text-[14.5px]/[1.45] text-[#13304a] dark:text-accent-muted">{body}</p>
        <button
          type="button"
          onClick={onAction}
          className={cn("mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#156b55] px-6 py-2 text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(27,111,94,0.25)] transition-colors hover:bg-[#0f5545] dark:bg-primary")}
        >
          {action}<ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
