import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/Logo";

const POINTS = [
  "License keys with lifetime or an end date",
  "Live camera, printer and paper status",
  "Alerts when a capture or print fails",
  "QRIS revenue per booth, through Midtrans",
];

/** Two-panel layout for sign-in, sign-up and onboarding. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-brand p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <Wordmark invert className="[&_span_span]:text-ink" />
        <div className="relative z-10 max-w-md">
          <h2 className="text-3xl leading-tight font-bold">The control room for every Photobox you run.</h2>
          <ul className="mt-6 space-y-3 text-white/90">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3">
                <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs">✓</span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative z-10 text-sm text-white/70">MemoriAbadi Cloud · works with the Photobox desktop app</p>
        <div aria-hidden className="absolute -right-10 bottom-16 flex rotate-[-8deg] gap-3 opacity-90">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-20 rounded-md bg-white p-1.5 shadow-lg" style={{ transform: `translateY(${i * 18}px)` }}>
              {[0, 1, 2].map((j) => (
                <div key={j} className={`mb-1.5 h-14 rounded-sm ${["bg-brand-50", "bg-accent-50", "bg-cream-200"][(i + j) % 3]}`} />
              ))}
              <div className="h-2 rounded-sm bg-brand/60" />
            </div>
          ))}
        </div>
      </aside>
      <main className="flex items-center justify-center bg-cream px-5 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Wordmark />
          </div>
          <h1 className="text-3xl font-bold text-ink">{title}</h1>
          {subtitle ? <p className="mt-2 text-muted">{subtitle}</p> : null}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
