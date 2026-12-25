import type { ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui";
import { FrameShowcase, HeroBooth, HeroStrip, LookDemo } from "@/features/landing/LandingDemos";

/*
 * Public home page. Everything shown is a drawing or the product's own preview components
 * (no real customer data); the numbers in the small dashboard card are an illustration.
 */

const NAV = [
  { href: "#look", label: "Booth look" },
  { href: "#features", label: "Features" },
  { href: "#frames", label: "Frames" },
  { href: "#faq", label: "FAQ" },
];

const FACTS = [
  { value: "< 1 min", label: "to turn a booth on or off from anywhere" },
  { value: "3 min", label: "until a silent booth is flagged offline" },
  { value: "24 h", label: "a booth keeps working without internet" },
  { value: "18 + 9", label: "frame templates and booth looks to start from" },
];

const JOURNEY = [
  { title: "Tap to start", body: "Your logo, colours and words greet every guest.", icon: "M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-1.5a1.5 1.5 0 0 1 3 0V12m0-.5a1.5 1.5 0 0 1 3 0V13a6 6 0 0 1-6 6h-.5a6 6 0 0 1-4.6-2.2L4 14.5a1.5 1.5 0 0 1 2.3-1.9L8 14" },
  { title: "Pick a frame", body: "Strips or postcards, grouped by theme like Wedding or Christmas.", icon: "M4 4h16v16H4zM7 7h10v4H7zM7 13h10v4H7z" },
  { title: "Pay with QRIS", body: "A Midtrans QR code for the package. Vouchers still work too.", icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" },
  { title: "Smile!", body: "Countdown, capture, retake if needed. Problems alert you at once.", icon: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 7h3l1.5-2h5L16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" },
  { title: "Print & take home", body: "Printed in seconds, plus a soft copy by email.", icon: "M7 9V4h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v6H7z" },
];

const STEPS = [
  { n: "1", title: "Get your account", body: "MemoriAbadi sets up your business. Invite your team as Admin, Operator or Viewer." },
  { n: "2", title: "Activate each photobox", body: "Type the license key into the Photobox app once. The booth appears on your monitoring page." },
  { n: "3", title: "Make it yours", body: "Choose a booth look, upload or design your frames, and connect your Midtrans account." },
  { n: "4", title: "Watch, fix, get paid", body: "Follow every booth live, react to alerts, and see revenue, prints and favourite frames." },
];

const FAQ = [
  {
    q: "What happens when the internet drops at the venue?",
    a: "The booth keeps taking photos and printing for 24 hours with its signed offline lease. Logs, frames and the booth look are stored on the PC and catch up when the connection is back.",
  },
  {
    q: "Which hardware does it work with?",
    a: "The Photobox desktop app runs on Windows with a Canon camera (through digiCamControl) and a DNP photo printer, for 2×6 strips and 4×6 postcards, cut or not cut.",
  },
  {
    q: "How do guests pay, and where does the money go?",
    a: "Guests scan a QRIS code made by Midtrans. Each business can use its own Midtrans account, so payments go straight to you, or the central MemoriAbadi account. Every payment shows up per booth and per day.",
  },
  {
    q: "Can each booth look different?",
    a: "Yes. Set one look for the whole business and give a booth its own look when it needs one, like a wedding booth. Frames can be shown on all booths or only on chosen ones.",
  },
  {
    q: "Can I turn a booth off remotely?",
    a: "Yes. Turning a license off stops new sessions on that booth within about a minute. A guest who already paid can finish their session.",
  },
  {
    q: "Do I need a designer for frames?",
    a: "No. Start from 18 templates, change the words and colours, or design your own with text, icons, shapes and pictures right in the browser. You can also upload a finished PNG.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col bg-cream">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Wordmark />
          <nav className="flex items-center gap-1 text-sm font-medium" aria-label="Main">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hidden rounded-full px-3 py-2 text-muted hover:bg-white hover:text-ink md:inline">
                {n.label}
              </a>
            ))}
            <ButtonLink href="/login" className="ml-2">
              Sign in
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main className="flex-1 overflow-x-clip">
        {/* Hero */}
        <section className="relative">
          <div className="landing-glow pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pt-14 pb-24 lg:grid-cols-[1fr_1.08fr] lg:pt-20">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-semibold text-brand-600 shadow-[var(--shadow-card)] ring-1 ring-line">
                <LogoMark className="h-4 w-4" /> For photobox businesses
              </p>
              <h1 className="mt-6 text-[2.6rem] leading-[1.04] font-extrabold text-ink sm:text-6xl lg:text-[4.1rem]">
                Your photobox business,{" "}
                <span className="relative whitespace-nowrap text-brand">
                  on autopilot
                  <svg viewBox="0 0 300 18" className="absolute -bottom-2 left-0 h-3 w-full text-brand/35" preserveAspectRatio="none" aria-hidden>
                    <path d="M3 14C60 4 140 2 297 9" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
                  </svg>
                </span>
                .
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">
                License every booth, watch cameras and printers live, get told the moment a print fails, collect QRIS payments, and make
                every screen and frame look like your brand. All from one website.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <ButtonLink href="/login" className="px-6 py-3 text-base shadow-[0_10px_24px_rgba(228,87,46,0.35)]">
                  Sign in to your dashboard
                </ButtonLink>
                <a href="#look" className="rounded-full px-5 py-3 text-base font-semibold text-ink ring-1 ring-line hover:bg-white">
                  Try the booth look →
                </a>
              </div>
              <ul className="mt-9 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
                {["Windows booth app", "Canon + DNP", "QRIS by Midtrans", "Works offline"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mx-auto w-full max-w-xl" aria-hidden>
              <div className="landing-float-slow">
                <HeroBooth />
              </div>
              <div className="landing-float absolute -bottom-16 -left-10 hidden w-[15.5rem] rounded-2xl border border-line bg-white p-4 shadow-[var(--shadow-lift)] sm:block">
                <div className="flex items-center justify-between">
                  <p className="font-display text-sm font-semibold text-ink">Booth Mall Taman</p>
                  <span className="rounded-full bg-ok-50 px-2 py-0.5 text-[11px] font-semibold text-ok">● Online</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <MiniStat label="Revenue today" value="Rp 1,4 jt" />
                  <MiniStat label="Prints" value="128" />
                </div>
                <div className="mt-3 flex h-10 items-end gap-1">
                  {[30, 45, 38, 62, 55, 80, 72, 95, 64, 70].map((h, i) => (
                    <span key={i} className="flex-1 rounded-t-[2px] bg-accent/80" style={{ height: `${h}%` }} />
                  ))}
                </div>
              </div>
              <div className="landing-float-late absolute -top-6 -right-3 hidden w-60 items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-[var(--shadow-lift)] sm:flex">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bad-50 font-bold text-bad">!</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Print failed ×2</p>
                  <p className="truncate text-xs text-muted">Paper jam · Booth Kota Tua · now</p>
                </div>
              </div>
              <div className="absolute -right-5 bottom-6 hidden rotate-[7deg] lg:block">
                <HeroStrip id="christmas" />
              </div>
            </div>
          </div>
        </section>

        {/* Facts */}
        <section className="border-y border-line/70 bg-white">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-px bg-line/60 lg:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.label} className="bg-white px-5 py-8">
                <dt className="sr-only">{f.label}</dt>
                <dd className="font-display text-3xl font-extrabold text-ink sm:text-4xl">{f.value}</dd>
                <dd className="mt-1 text-sm text-muted">{f.label}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Booth look demo */}
        <section id="look" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
          <SectionHead eyebrow="New · Booth look" title="Every booth screen, in your brand." body="Try it right here: pick a look, type your name and words, and flip through the booth screens. Partners do exactly this on their website." />
          <div className="mt-12 rounded-[28px] border border-line bg-cream-200/50 p-5 sm:p-8">
            <LookDemo />
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-y border-line/70 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <SectionHead eyebrow="Everything in one place" title="Built for running booths, not spreadsheets." body="Everything the booth knows reaches you here: its license, its health, its problems and its money." />
            <div className="mt-12 grid gap-5 md:grid-cols-6">
              <Feature className="md:col-span-4" title="Live monitoring" body="Camera, printer, paper left, disk and app version for every booth, with a 24-hour availability strip and history.">
                <div className="mt-5 space-y-2">
                  {[
                    ["Booth Grand Mall", "Online", "ok", "212 prints left"],
                    ["Booth Campus", "Paper low", "warn", "18 prints left"],
                    ["Booth Kota Tua", "Offline", "bad", "since 14:02"],
                  ].map(([name, state, tone, note]) => (
                    <div key={name} className="flex items-center justify-between rounded-xl bg-cream px-3 py-2.5 text-sm">
                      <span className="font-medium text-ink">{name}</span>
                      <span className="flex items-center gap-3">
                        <span className="hidden text-muted sm:inline">{note}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone === "ok" ? "bg-ok-50 text-ok" : tone === "warn" ? "bg-warn-50 text-warn-700" : "bg-bad-50 text-bad"}`}>{state}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </Feature>
              <Feature className="md:col-span-2" title="Alerts that matter" body="Failed captures and prints, crashes, paper and disk. Repeats are grouped, not spammed.">
                <div className="mt-5 space-y-2 text-sm">
                  <Alert tone="bad" text="Print failed ×3" />
                  <Alert tone="warn" text="Paper low · 18 left" />
                  <Alert tone="ok" text="Printer working again" />
                </div>
              </Feature>
              <Feature className="md:col-span-2" title="License keys" body="Lifetime or until a date. Turn a booth off from anywhere, move a key to a new PC.">
                <div className="mt-5 rounded-xl bg-ink p-3 font-mono text-[13px] text-white/90">
                  S2S-TT44J-Q8V9A-···
                  <div className="mt-2 flex items-center justify-between font-sans text-xs text-white/70">
                    Lifetime
                    <span className="flex h-5 w-9 items-center rounded-full bg-ok p-0.5">
                      <span className="ml-auto h-4 w-4 rounded-full bg-white" />
                    </span>
                  </div>
                </div>
              </Feature>
              <Feature className="md:col-span-4" title="QRIS revenue" body="Every Midtrans payment per booth and per day: paid, expired and refunded, with a CSV export for your accountant.">
                <div className="mt-5 flex h-28 items-end gap-1.5 rounded-xl border border-line/70 p-3">
                  {[34, 52, 41, 66, 58, 84, 76, 98, 63, 72, 90, 61, 70, 86].map((h, i) => (
                    <span key={i} className="flex-1 rounded-t-[3px] bg-brand/80" style={{ height: `${h}%` }} />
                  ))}
                </div>
              </Feature>
              <Feature className="md:col-span-3" title="Frame designer" body="Like a simple Canva: text, icons, shapes, your pictures, filters, undo, drafts in the cloud and PNG download." />
              <Feature className="md:col-span-3" title="Team and many businesses" body="Owners, Admins, Operators and Viewers. One account can run several businesses, each with its own booths." />
            </div>
          </div>
        </section>

        {/* Frames */}
        <section id="frames" className="scroll-mt-20 bg-ink text-white">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <p className="text-sm font-semibold tracking-wide text-brand uppercase">Frames</p>
            <h2 className="mt-3 max-w-2xl text-3xl font-bold sm:text-4xl">18 templates for every occasion. Change the words, done.</h2>
            <p className="mt-4 max-w-2xl text-white/70">
              Wedding, birthday, Christmas, Lebaran, graduation, company events… Every template fits any collage, and booths download new
              frames on their own.
            </p>
            <div className="mt-10">
              <FrameShowcase />
            </div>
          </div>
        </section>

        {/* Guest journey */}
        <section className="mx-auto max-w-6xl px-5 py-24">
          <SectionHead eyebrow="For your guests" title="A booth guests love to use." body="Fast, clear and in your brand, from the first tap to the printed strip." />
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {JOURNEY.map((j, i) => (
              <li key={j.title} className="relative rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-card)]">
                <span className="text-xs font-semibold text-muted">Step {i + 1}</span>
                <span className="mt-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={j.icon} />
                  </svg>
                </span>
                <h3 className="mt-4 font-semibold text-ink">{j.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{j.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* How it works */}
        <section id="how" className="border-y border-line/70 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <SectionHead eyebrow="Getting started" title="Up and running in an afternoon." />
            <ol className="mt-12 grid gap-8 md:grid-cols-4">
              {STEPS.map((s) => (
                <li key={s.n}>
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand font-display text-lg font-bold text-white shadow-[0_8px_18px_rgba(228,87,46,0.3)]">
                    {s.n}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-ink">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-24">
          <SectionHead eyebrow="FAQ" title="Questions partners ask." center />
          <div className="mt-10 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-white">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink">
                  {f.q}
                  <span className="text-xl text-muted transition group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final call to action */}
        <section className="mx-auto max-w-6xl px-5 pb-24">
          <div className="relative overflow-hidden rounded-[32px] bg-brand px-8 py-14 text-white sm:px-14">
            <div className="pointer-events-none absolute -top-20 -right-16 h-72 w-72 rounded-full bg-white/10" aria-hidden />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-white/10" aria-hidden />
            <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
              <div>
                <h2 className="max-w-xl text-3xl font-bold sm:text-4xl">Ready when your booths are.</h2>
                <p className="mt-3 max-w-lg text-white/85">Sign in to activate your photoboxes, set up your booth look and start collecting payments.</p>
              </div>
              <a href="/login" className="rounded-full bg-white px-7 py-3.5 text-base font-semibold text-brand-600 shadow-[0_12px_28px_rgba(0,0,0,0.18)] hover:bg-cream">
                Sign in
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted">
          <Wordmark />
          <nav className="flex flex-wrap gap-4" aria-label="Footer">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hover:text-ink">
                {n.label}
              </a>
            ))}
            <a href="/login" className="hover:text-ink">
              Sign in
            </a>
          </nav>
          <p>MemoriAbadi Cloud · the control room for the Photobox app</p>
        </div>
      </footer>
    </div>
  );
}

function SectionHead({ eyebrow, title, body, center }: { eyebrow: string; title: string; body?: string; center?: boolean }) {
  return (
    <div className={center ? "text-center" : undefined}>
      <p className="text-sm font-semibold tracking-wide text-brand uppercase">{eyebrow}</p>
      <h2 className={`mt-3 text-3xl font-bold text-ink sm:text-4xl ${center ? "" : "max-w-2xl"}`}>{title}</h2>
      {body ? <p className={`mt-4 text-muted ${center ? "mx-auto max-w-xl" : "max-w-2xl"}`}>{body}</p> : null}
    </div>
  );
}

function Feature({ title, body, className, children }: { title: string; body: string; className?: string; children?: ReactNode }) {
  return (
    <div className={`rounded-[var(--radius-card)] border border-line bg-cream/60 p-6 ${className ?? ""}`}>
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
      {children}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-cream p-2">
      <p className="text-[10px] text-muted">{label}</p>
      <p className="font-display text-sm font-bold text-ink">{value}</p>
    </div>
  );
}

function Alert({ tone, text }: { tone: "ok" | "warn" | "bad"; text: string }) {
  const cls = tone === "ok" ? "bg-ok-50 text-ok" : tone === "warn" ? "bg-warn-50 text-warn-700" : "bg-bad-50 text-bad";
  return <div className={`rounded-xl px-3 py-2 font-medium ${cls}`}>{text}</div>;
}
