import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/Logo";

const POINTS = [
  "License keys, lifetime or with an end date",
  "Camera, printer and paper status per booth",
  "An alert when a capture or a print fails",
  "QRIS revenue per booth, through Midtrans",
];

/** Frames on the contact sheet. The marked one is the frame a technician circled for printing. */
const FRAMES = ["07", "08", "09", "10", "11", "12", "13", "14", "15"];
/** Slightly different densities, like frames from one roll. */
const TONES = ["#24211d", "#2b2723", "#201d1a", "#27231f", "#2f2b26", "#221f1b", "#29251f", "#1f1c19", "#2a2622"];
const MARKED = "11";

/** Two-part sheet for sign-in, onboarding and invitations: the form on paper, a contact sheet beside it. */
export function AuthShell({
  title,
  subtitle,
  eyebrow = "MemoriAbadi Cloud · Operator access",
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-cream lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <main className="flex flex-1 flex-col bg-paper lg:border-r lg:border-ink">
        <div className="film-edge lg:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-10 lg:px-14">
          <Wordmark />
          <span className="label hidden sm:inline">Form MA-01</span>
        </div>

        <div className="flex flex-1 items-start px-5 py-10 sm:px-10 sm:py-14 lg:items-center lg:px-14">
          <div className="w-full max-w-[26rem]">
            <p className="label">{eyebrow}</p>
            <h1 className="mt-3 text-[2rem] leading-[1.1] text-ink sm:text-[2.375rem]">{title}</h1>
            {subtitle ? <p className="mt-3 text-sm leading-relaxed text-muted">{subtitle}</p> : null}
            <div className="mt-7 border-t border-ink pt-7">{children}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line px-5 py-3 sm:px-10 lg:px-14">
          <span className="label">Works with the Photobox desktop app</span>
          <span className="label hidden sm:inline">Times in WIB</span>
        </div>
      </main>

      <aside className="hidden flex-col bg-ink text-paper lg:flex" aria-label="What MemoriAbadi Cloud covers">
        <div className="film-edge" aria-hidden />
        <div className="flex flex-1 flex-col justify-between gap-8 px-12 py-10">
          <div className="flex items-baseline justify-between font-mono text-[0.6875rem] tracking-[0.08em] text-paper/60 uppercase">
            <span>Contact sheet</span>
            <span>Roll 024 · 9 frames</span>
          </div>

          <div className="grid grid-cols-3 gap-x-3 gap-y-4" aria-hidden>
            {FRAMES.map((n, i) => (
              <div key={n}>
                <div
                  style={{ backgroundColor: TONES[i] }}
                  className={
                    n === MARKED
                      ? "aspect-[3/2] border border-paper/30 outline-2 outline-offset-4 outline-brand"
                      : "aspect-[3/2] border border-paper/15"
                  }
                />
                <div className="mt-1.5 flex justify-between font-mono text-[0.625rem] tracking-[0.08em] text-paper/50">
                  <span className={n === MARKED ? "text-brand" : undefined}>{n}A</span>
                  {n === MARKED ? <span className="text-brand">Print ×2</span> : null}
                </div>
              </div>
            ))}
          </div>

          <div>
            <h2 className="text-[1.375rem] leading-snug text-paper">One counter for every Photobox you run.</h2>
            <ol className="mt-5 border-t border-paper/25">
              {POINTS.map((p, i) => (
                <li key={p} className="flex gap-4 border-b border-paper/15 py-2.5 text-sm text-paper/85">
                  <span className="font-mono text-xs leading-5 text-paper/45">{String(i + 1).padStart(2, "0")}</span>
                  {p}
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="film-edge" aria-hidden />
      </aside>
    </div>
  );
}
