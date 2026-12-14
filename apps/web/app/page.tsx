import Link from "next/link";
import { LogoMark, Wordmark } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui";

const FEATURES = [
  {
    title: "License keys",
    body: "Generate a key for each Photobox. Lifetime, or with an end date you can extend any time.",
    icon: "key",
  },
  {
    title: "On / off switch",
    body: "Turn a license off and that booth stops taking new sessions within a minute. Turn it back on just as fast.",
    icon: "power",
  },
  {
    title: "Live health",
    body: "Camera, printer, paper left, disk and app version for every booth, with a 24-hour uptime strip.",
    icon: "pulse",
  },
  {
    title: "Logs and alerts",
    body: "The app sends its logs. Errors and crashes become notifications; repeats are grouped, not spammed.",
    icon: "bell",
  },
  {
    title: "Failed capture or print",
    body: "A capture that fails or a print that jams raises an alert straight away, with the booth and the reason.",
    icon: "alert",
  },
  {
    title: "QRIS revenue",
    body: "Guests pay by QRIS through Midtrans. See paid, expired and refunded payments per booth and per day.",
    icon: "wallet",
  },
] as const;

const STEPS = [
  { n: "1", title: "Create your business", body: "Sign up and add your photobox business. Invite your team as admins, operators or viewers." },
  { n: "2", title: "Activate each Photobox", body: "Type the license key into the Photobox app once. The booth appears on your monitoring page." },
  { n: "3", title: "Watch, fix, get paid", body: "Follow every booth live, react to alerts, and check revenue, prints and favourite frames." },
] as const;

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col bg-cream">
      <header className="sticky top-0 z-20 border-b border-line/70 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <Wordmark />
          <nav className="flex items-center gap-1 text-sm font-medium sm:gap-2">
            <a href="#features" className="hidden rounded-full px-3 py-2 text-muted hover:text-ink sm:inline">
              Features
            </a>
            <a href="#how" className="hidden rounded-full px-3 py-2 text-muted hover:text-ink sm:inline">
              How it works
            </a>
            <Link href="/login" className="rounded-full px-3 py-2 text-ink hover:bg-cream-200">
              Sign in
            </Link>
            <ButtonLink href="/register">Get started</ButtonLink>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-14 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-600">
              <LogoMark className="h-4 w-4" /> For photobox businesses
            </p>
            <h1 className="mt-5 text-4xl leading-[1.08] font-extrabold text-ink sm:text-5xl lg:text-[3.4rem]">
              Every Photobox you run, <span className="text-brand">in one place.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              Issue license keys, watch cameras and printers live, get alerted the moment a capture or print fails, and see your QRIS
              revenue for each booth.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/register" className="px-6 py-3 text-base">
                Create your account
              </ButtonLink>
              <ButtonLink href="/login" variant="secondary" className="px-6 py-3 text-base">
                Sign in
              </ButtonLink>
            </div>
            <p className="mt-4 text-sm text-muted">Works with the Photobox desktop app on Windows.</p>
          </div>
          <HeroPreview />
        </section>

        <section id="features" className="border-y border-line/70 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="text-3xl font-bold text-ink">Built for running booths, not spreadsheets</h2>
            <p className="mt-3 max-w-2xl text-muted">
              Everything the desktop app knows reaches you here: its license, its health, its problems and its money.
            </p>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="rounded-[var(--radius-card)] border border-line bg-cream/60 p-6">
                  <FeatureIcon name={f.icon} />
                  <h3 className="mt-4 text-lg font-semibold text-ink">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-col gap-4 rounded-[var(--radius-card)] bg-ink p-6 text-white sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-semibold">One business, many booths</h3>
                <p className="mt-1 text-sm text-white/70">
                  Open any Photobox to see its monitoring, dashboard, revenue, number of prints and the frames guests pick most.
                </p>
              </div>
              <div className="flex shrink-0 gap-2 text-xs font-semibold">
                {["Monitoring", "Revenue", "Prints", "Top frames"].map((t) => (
                  <span key={t} className="rounded-full bg-white/10 px-3 py-1.5">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-3xl font-bold text-ink">Up and running in three steps</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-[var(--radius-card)] border border-line bg-white p-6 shadow-[var(--shadow-card)]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand font-display text-lg font-bold text-white">
                  {s.n}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-ink">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] bg-brand px-8 py-10 text-white sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">Ready when your booths are.</h2>
              <p className="mt-2 text-white/85">Create an account, add your business, then activate your first Photobox.</p>
            </div>
            <Link href="/register" className="rounded-full bg-white px-6 py-3 text-base font-semibold text-brand-600 hover:bg-cream">
              Get started
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted">
          <Wordmark />
          <p>Snap2Snap Cloud · the control room for the Photobox app</p>
        </div>
      </footer>
    </div>
  );
}

/** A drawn preview of the product (decorative; the numbers are an illustration). */
function HeroPreview() {
  return (
    <div className="relative mx-auto w-full max-w-lg" aria-hidden>
      <div className="absolute -top-6 -right-4 h-40 w-40 rounded-full bg-brand/15 blur-2xl" />
      <div className="absolute -bottom-8 -left-6 h-44 w-44 rounded-full bg-accent/15 blur-2xl" />
      <div className="relative rounded-[24px] border border-line bg-white p-5 shadow-[var(--shadow-lift)]">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted">Photobox</p>
            <p className="font-display text-base font-semibold text-ink">Booth Mall Taman</p>
          </div>
          <span className="rounded-full bg-ok-50 px-2.5 py-0.5 text-xs font-semibold text-ok">● Online</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[
            ["Revenue today", "Rp 1,4 jt"],
            ["Prints", "128"],
            ["Paper left", "212"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-cream p-3">
              <p className="text-[11px] text-muted">{k}</p>
              <p className="mt-0.5 font-display text-lg font-bold text-ink">{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex h-24 items-end gap-1.5 rounded-xl border border-line/70 p-3">
          {[30, 45, 38, 62, 55, 80, 72, 95, 64, 70, 88, 58].map((h, i) => (
            <span key={i} className="flex-1 rounded-t-[3px] bg-accent" style={{ height: `${h}%` }} />
          ))}
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-3 rounded-xl bg-bad-50 px-3 py-2 text-sm">
            <span className="font-semibold text-bad">✕ Print failed ×2</span>
            <span className="text-muted">Paper jam · 2 min ago</span>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-cream px-3 py-2 text-sm">
            <span className="font-semibold text-ink">Top frame</span>
            <span className="text-muted">Collect Memories · 41%</span>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-6 -left-4 hidden rotate-[-8deg] sm:block">
        <PhotoStrip />
      </div>
    </div>
  );
}

function PhotoStrip() {
  return (
    <div className="w-16 rounded-md border border-line bg-white p-1.5 shadow-[var(--shadow-lift)]">
      {["bg-brand-50", "bg-accent-50", "bg-cream-200"].map((c) => (
        <div key={c} className={`mb-1.5 h-12 rounded-sm ${c}`} />
      ))}
      <div className="h-2 rounded-sm bg-brand/70" />
    </div>
  );
}

function FeatureIcon({ name }: { name: (typeof FEATURES)[number]["icon"] }) {
  const paths: Record<typeof name, string> = {
    key: "M15 7a4 4 0 1 1-3.9 4.9L4 19v-3h3v-3h3l1.1-1.1A4 4 0 0 1 15 7zm1.5 2.5h.01",
    power: "M12 3v8m6.4-4.4a8 8 0 1 1-12.8 0",
    pulse: "M3 12h4l2-6 4 12 2-6h6",
    bell: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zm4 4a2 2 0 0 0 4 0",
    alert: "M12 4l9 16H3L12 4zm0 6v4m0 3h.01",
    wallet: "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4V7zm0 0V5h12v2m0 6h4",
  };
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={paths[name]} />
      </svg>
    </span>
  );
}
