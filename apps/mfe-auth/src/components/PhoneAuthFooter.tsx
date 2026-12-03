import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { SolidPaw } from "./ui/solid-paw";

// Traced from the phone designs ("… MUI.png"): each wave's height, then its layers from back to front.
const WAVES = {
  welcome: { box: "0 0 873 230", height: "h-[calc(96px+env(safe-area-inset-bottom))]", layers: [["M0 30 C13 26.5 53 12.8 80 9 C107 5.2 133 5.5 160 7 C187 8.5 213 13.5 240 18 C267 22.5 293 29.3 320 34 C347 38.7 373 43.3 400 46 C427 48.7 453 50.3 480 50 C507 49.7 533 47.7 560 44 C587 40.3 613 33.3 640 28 C667 22.7 693 16.2 720 12 C747 7.8 774 3.2 800 3 C826 2.8 861 9.7 873 11 V230 H0 Z", "#c4e4d3"], ["M0 54 C13 51.0 53 38.5 80 36 C107 33.5 133 36.3 160 39 C187 41.7 213 47.7 240 52 C267 56.3 293 61.2 320 65 C347 68.8 373 73.0 400 75 C427 77.0 453 78.0 480 77 C507 76.0 533 72.8 560 69 C587 65.2 613 59.2 640 54 C667 48.8 693 42.0 720 38 C747 34.0 774 29.8 800 30 C826 30.2 861 37.5 873 39 V230 H0 Z", "#0b6a51"]] },
  role: { box: "0 0 873 203", height: "h-[calc(84px+env(safe-area-inset-bottom))]", layers: [["M0 29 C13 26.8 53 17.7 80 16 C107 14.3 133 16.0 160 19 C187 22.0 213 27.7 240 34 C267 40.3 293 50.2 320 57 C347 63.8 373 71.3 400 75 C427 78.7 453 80.0 480 79 C507 78.0 533 74.7 560 69 C587 63.3 613 53.7 640 45 C667 36.3 693 24.0 720 17 C747 10.0 774 3.8 800 3 C826 2.2 861 10.5 873 12 V203 H0 Z", "#c9ebd5"], ["M0 73 C13 73.0 53 73.0 80 73 C107 73.0 133 73.0 160 73 C187 73.0 213 70.0 240 73 C267 76.0 293 83.5 320 91 C347 98.5 373 112.8 400 118 C427 123.2 453 123.3 480 122 C507 120.7 533 116.2 560 110 C587 103.8 613 93.5 640 85 C667 76.5 693 65.2 720 59 C747 52.8 774 48.3 800 48 C826 47.7 861 55.5 873 57 V203 H0 Z", "#aedcc0"], ["M0 73 C13 69.8 53 57.0 80 54 C107 51.0 133 52.3 160 55 C187 57.7 213 63.3 240 70 C267 76.7 293 86.5 320 95 C347 103.5 373 114.2 400 121 C427 127.8 453 132.7 480 136 C507 139.3 533 139.0 560 141 C587 143.0 613 144.0 640 148 C667 152.0 693 157.7 720 165 C747 172.3 774 184.5 800 192 C826 199.5 861 207.0 873 210 V203 H0 Z", "#2d8c68"]] },
  signup: { box: "0 0 873 126", height: "h-[calc(52px+env(safe-area-inset-bottom))]", layers: [["M0 34 C13 33.2 53 29.2 80 29 C107 28.8 133 30.3 160 33 C187 35.7 213 40.3 240 45 C267 49.7 293 55.7 320 61 C347 66.3 373 72.8 400 77 C427 81.2 453 85.2 480 86 C507 86.8 533 85.5 560 82 C587 78.5 613 72.2 640 65 C667 57.8 693 47.2 720 39 C747 30.8 774 21.8 800 16 C826 10.2 861 6.0 873 4 V126 H0 Z", "#bae6cd"], ["M0 72 C13 69.7 53 60.7 80 58 C107 55.3 133 55.2 160 56 C187 56.8 213 59.5 240 63 C267 66.5 293 71.7 320 77 C347 82.3 373 89.8 400 95 C427 100.2 453 105.8 480 108 C507 110.2 533 111.2 560 108 C587 104.8 613 97.0 640 89 C667 81.0 693 68.7 720 60 C747 51.3 774 41.7 800 37 C826 32.3 861 32.8 873 32 V126 H0 Z", "#2b926b"]] },
  signin: { box: "0 0 873 240", height: "h-[calc(107px+env(safe-area-inset-bottom))]", layers: [["M0 62 L12 58 L24 54 L36 51 L48 48 L60 45 L72 43 L84 41 L96 39 L108 38 L120 37 L132 36 L144 36 L156 36 L168 37 L180 37 L192 38 L204 39 L216 41 L228 43 L240 44 L252 47 L264 49 L276 51 L288 54 L300 56 L312 59 L324 62 L336 64 L348 67 L360 70 L372 73 L384 75 L396 77 L408 80 L420 82 L432 84 L444 86 L456 87 L468 88 L480 88 L492 88 L504 88 L516 87 L528 86 L540 85 L552 84 L564 81 L576 79 L588 77 L600 74 L612 71 L624 68 L636 65 L648 62 L660 59 L672 56 L684 52 L696 50 L708 47 L720 44 L732 41 L744 39 L756 37 L768 35 L780 34 L792 33 L804 33 L816 34 L828 35 L840 37 L852 39 L864 42 L872 45 V240 H0 Z", "#c8ebd5"], ["M0 96 L12 92 L24 88 L36 84 L48 82 L60 79 L72 77 L84 75 L96 74 L108 73 L120 72 L132 72 L144 72 L156 73 L168 73 L180 74 L192 75 L204 77 L216 79 L228 81 L240 83 L252 85 L264 87 L276 90 L288 92 L300 95 L312 98 L324 101 L336 104 L348 107 L360 110 L372 113 L384 116 L396 120 L408 123 L420 125 L432 127 L444 128 L456 128 L468 129 L480 129 L492 129 L504 128 L516 126 L528 125 L540 123 L552 120 L564 117 L576 115 L588 111 L600 108 L612 104 L624 100 L636 97 L648 93 L660 89 L672 85 L684 81 L696 78 L708 75 L720 71 L732 69 L744 66 L756 64 L768 62 L780 60 L792 60 L804 59 L816 60 L828 61 L840 63 L852 65 L864 69 L872 72 V240 H0 Z", "#9fd5b7"], ["M0 97 L12 92 L24 89 L36 85 L48 82 L60 80 L72 77 L84 76 L96 74 L108 74 L120 73 L132 73 L144 73 L156 73 L168 74 L180 75 L192 76 L204 78 L216 79 L228 81 L240 83 L252 85 L264 88 L276 90 L288 93 L300 96 L312 99 L324 102 L336 105 L348 108 L360 111 L372 114 L384 117 L396 120 L408 123 L420 126 L432 129 L444 132 L456 135 L468 138 L480 141 L492 143 L504 146 L516 148 L528 151 L540 153 L552 156 L564 159 L576 161 L588 164 L600 166 L612 169 L624 172 L636 174 L648 177 L660 180 L672 183 L684 185 L696 188 L708 191 L720 193 L732 195 L744 197 L756 199 L768 200 L780 201 L792 201 L804 200 L816 198 L828 195 L840 190 L852 183 L864 173 L872 165 V240 H0 Z", "#1b7a65"]] },
};

/** Phones: the green waves that close the welcome, role, sign-up and sign-in pages, across the whole screen. */
export function PhoneAuthFooter({ kind, children }: { kind: keyof typeof WAVES; children?: ReactNode }) {
  const wave = WAVES[kind];
  const paw = "absolute bottom-[calc(1.1rem+env(safe-area-inset-bottom))] h-8 w-8";
  return (
    <div className={cn("relative left-1/2 mt-auto w-screen shrink-0 -translate-x-1/2 lg:hidden", wave.height)}>
      <svg aria-hidden="true" viewBox={wave.box} preserveAspectRatio="none" className="absolute inset-0 h-full w-full dark:[filter:brightness(0.5)_saturate(1.4)]">
        {wave.layers.map(([d, fill]) => <path key={fill} d={d} fill={fill} />)}
      </svg>
      {kind === "welcome" && <><SolidPaw className={cn(paw, "left-6 -rotate-6 text-white")} /><SolidPaw className={cn(paw, "right-6 text-white")} /></>}
      {kind === "role" && <><SolidPaw className={cn(paw, "left-7 text-[#e3f6ea]")} /><SolidPaw className={cn(paw, "right-5 text-[#5cba8b]")} /></>}
      {kind === "signin" && <SolidPaw className={cn(paw, "bottom-[calc(24px+env(safe-area-inset-bottom))] left-[31px] h-[29px] w-[29px] -rotate-12 text-[#e6f4ee]")} />}
      {kind === "signup" && <SolidPaw className={cn(paw, "bottom-[calc(0.25rem+env(safe-area-inset-bottom))] right-5 h-7 w-7 text-[#bfe8d3]")} />}
      {children}
    </div>
  );
}

/**
 * Phones: a design's own footer picture (waves, paws and the hand-written line), across the whole screen. The words
 * are part of the picture, so Sinhala / Tamil get the same picture without them (the handwriting font has no
 * Sinhala / Tamil letters); `base` is the picture's bottom colour, carried on under the home indicator.
 */
export function PhoneArtFooter({ art, plain, base, english, className }: { art: string; plain: string; base: string; english: boolean; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("relative left-1/2 mt-auto w-screen shrink-0 -translate-x-1/2 lg:hidden", className)} style={{ backgroundColor: base }}>
      <img src={english ? art : plain} alt="" className="block h-auto w-full select-none dark:[filter:brightness(0.55)_saturate(1.2)]" />
      <div style={{ height: "env(safe-area-inset-bottom)" }} />
    </div>
  );
}
