import type { ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui";
import { FrameShowcase, HeroBooth, HeroStrip, LookDemo } from "./LandingDemos";
import { LANDING_TEXT, LANG_PATH, type Lang } from "./content";
import { SetPageLang } from "./SetPageLang";

/*
 * Public home page. Everything shown is a drawing or the product's own preview components
 * (no real customer data); the numbers in the small dashboard card are an illustration.
 */

const JOURNEY_ICONS = [
  "M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-1.5a1.5 1.5 0 0 1 3 0V12m0-.5a1.5 1.5 0 0 1 3 0V13a6 6 0 0 1-6 6h-.5a6 6 0 0 1-4.6-2.2L4 14.5a1.5 1.5 0 0 1 2.3-1.9L8 14",
  "M4 4h16v16H4zM7 7h10v4H7zM7 13h10v4H7z",
  "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2",
  "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 7h3l1.5-2h5L16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z",
  "M7 9V4h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v6H7z",
];

export function LandingPage({ lang }: { lang: Lang }) {
  const T = LANDING_TEXT[lang];
  const NAV = [
    { href: "#look", label: T.nav.look },
    { href: "#features", label: T.nav.features },
    { href: "#frames", label: T.nav.frames },
    { href: "#faq", label: T.nav.faq },
  ];
  return (
    <div className="flex flex-1 flex-col bg-cream">
      <SetPageLang lang={lang} />
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Wordmark />
          <nav className="flex items-center gap-1 text-sm font-medium" aria-label="Main">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hidden rounded-full px-3 py-2 text-muted hover:bg-white hover:text-ink md:inline">
                {n.label}
              </a>
            ))}
            <LanguageSwitch lang={lang} label={T.nav.language} />
            <ButtonLink href="/login" className="ml-1">
              {T.nav.signIn}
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
                <LogoMark className="h-4 w-4" /> {T.hero.badge}
              </p>
              <h1 className="mt-6 text-[2.6rem] leading-[1.04] font-extrabold text-ink sm:text-6xl lg:text-[4.1rem]">
                {T.hero.title}{" "}
                <span className="relative whitespace-nowrap text-brand">
                  {T.hero.highlight}
                  <svg viewBox="0 0 300 18" className="absolute -bottom-2 left-0 h-3 w-full text-brand/35" preserveAspectRatio="none" aria-hidden>
                    <path d="M3 14C60 4 140 2 297 9" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
                  </svg>
                </span>
                .
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">
                {T.hero.body}
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <ButtonLink href="/login" className="px-6 py-3 text-base shadow-[0_10px_24px_rgba(228,87,46,0.35)]">
                  {T.hero.ctaPrimary}
                </ButtonLink>
                <a href="#look" className="rounded-full px-5 py-3 text-base font-semibold text-ink ring-1 ring-line hover:bg-white">
                  {T.hero.ctaSecondary}
                </a>
              </div>
              <ul className="mt-9 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
                {T.hero.trust.map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden /> {t}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mx-auto w-full max-w-xl" aria-hidden>
              <div className="landing-float-slow">
                <HeroBooth t={T.demo} />
              </div>
              <div className="landing-float absolute -bottom-16 -left-10 hidden w-[15.5rem] rounded-2xl border border-line bg-white p-4 shadow-[var(--shadow-lift)] sm:block">
                <div className="flex items-center justify-between">
                  <p className="font-display text-sm font-semibold text-ink">Booth Mall Taman</p>
                  <span className="rounded-full bg-ok-50 px-2 py-0.5 text-[11px] font-semibold text-ok">{T.hero.online}</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <MiniStat label={T.hero.revenueToday} value="Rp 1,4 jt" />
                  <MiniStat label={T.hero.prints} value="128" />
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
                  <p className="text-sm font-semibold text-ink">{T.hero.alertTitle}</p>
                  <p className="truncate text-xs text-muted">{T.hero.alertBody}</p>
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
            {T.facts.map((f) => (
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
          <SectionHead eyebrow={T.look.eyebrow} title={T.look.title} body={T.look.body} />
          <div className="mt-12 rounded-[28px] border border-line bg-cream-200/50 p-5 sm:p-8">
            <LookDemo key={lang} t={T.demo} />
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-y border-line/70 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <SectionHead eyebrow={T.features.eyebrow} title={T.features.title} body={T.features.body} />
            <div className="mt-12 grid gap-5 md:grid-cols-6">
              <Feature className="md:col-span-4" title={T.features.monitoring.title} body={T.features.monitoring.body}>
                <div className="mt-5 space-y-2">
                  {T.features.monitoring.rows.map(([name, state, tone, note]) => (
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
              <Feature className="md:col-span-2" title={T.features.alerts.title} body={T.features.alerts.body}>
                <div className="mt-5 space-y-2 text-sm">
                  {T.features.alerts.rows.map(([tone, text]) => (
                    <Alert key={text} tone={tone} text={text} />
                  ))}
                </div>
              </Feature>
              <Feature className="md:col-span-2" title={T.features.licenses.title} body={T.features.licenses.body}>
                <div className="mt-5 rounded-xl bg-ink p-3 font-mono text-[13px] text-white/90">
                  S2S-TT44J-Q8V9A-···
                  <div className="mt-2 flex items-center justify-between font-sans text-xs text-white/70">
                    {T.features.licenses.lifetime}
                    <span className="flex h-5 w-9 items-center rounded-full bg-ok p-0.5">
                      <span className="ml-auto h-4 w-4 rounded-full bg-white" />
                    </span>
                  </div>
                </div>
              </Feature>
              <Feature className="md:col-span-4" title={T.features.revenue.title} body={T.features.revenue.body}>
                <div className="mt-5 flex h-28 items-end gap-1.5 rounded-xl border border-line/70 p-3">
                  {[34, 52, 41, 66, 58, 84, 76, 98, 63, 72, 90, 61, 70, 86].map((h, i) => (
                    <span key={i} className="flex-1 rounded-t-[3px] bg-brand/80" style={{ height: `${h}%` }} />
                  ))}
                </div>
              </Feature>
              <Feature className="md:col-span-3" title={T.features.designer.title} body={T.features.designer.body} />
              <Feature className="md:col-span-3" title={T.features.teams.title} body={T.features.teams.body} />
            </div>
          </div>
        </section>

        {/* Frames */}
        <section id="frames" className="scroll-mt-20 bg-ink text-white">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <p className="text-sm font-semibold tracking-wide text-brand uppercase">{T.frames.eyebrow}</p>
            <h2 className="mt-3 max-w-2xl text-3xl font-bold sm:text-4xl">{T.frames.title}</h2>
            <p className="mt-4 max-w-2xl text-white/70">{T.frames.body}</p>
            <div className="mt-10">
              <FrameShowcase t={T.demo} />
            </div>
          </div>
        </section>

        {/* Guest journey */}
        <section className="mx-auto max-w-6xl px-5 py-24">
          <SectionHead eyebrow={T.journey.eyebrow} title={T.journey.title} body={T.journey.body} />
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {T.journey.steps.map((j, i) => (
              <li key={j.title} className="relative rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-card)]">
                <span className="text-xs font-semibold text-muted">{T.journey.step} {i + 1}</span>
                <span className="mt-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand">
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={JOURNEY_ICONS[i]} />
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
            <SectionHead eyebrow={T.how.eyebrow} title={T.how.title} />
            <ol className="mt-12 grid gap-8 md:grid-cols-4">
              {T.how.steps.map((s, i) => (
                <li key={s.title}>
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand font-display text-lg font-bold text-white shadow-[0_8px_18px_rgba(228,87,46,0.3)]">
                    {i + 1}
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
          <SectionHead eyebrow={T.faq.eyebrow} title={T.faq.title} center />
          <div className="mt-10 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-white">
            {T.faq.items.map((f) => (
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
                <h2 className="max-w-xl text-3xl font-bold sm:text-4xl">{T.cta.title}</h2>
                <p className="mt-3 max-w-lg text-white/85">{T.cta.body}</p>
              </div>
              <a href="/login" className="rounded-full bg-white px-7 py-3.5 text-base font-semibold text-brand-600 shadow-[0_12px_28px_rgba(0,0,0,0.18)] hover:bg-cream">
                {T.cta.button}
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
              {T.nav.signIn}
            </a>
            <LanguageSwitch lang={lang} label={T.nav.language} />
          </nav>
          <p>{T.footer}</p>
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

/** EN | ID: plain links, so each language has its own address and works without JavaScript. */
function LanguageSwitch({ lang, label }: { lang: Lang; label: string }) {
  return (
    <span className="flex items-center rounded-full bg-white p-0.5 text-xs font-semibold ring-1 ring-line" role="group" aria-label={label}>
      {(["en", "id"] as const).map((l) => (
        <a
          key={l}
          href={LANG_PATH[l]}
          hrefLang={l}
          lang={l}
          aria-current={l === lang ? "page" : undefined}
          data-testid={`lang-${l}`}
          className={`rounded-full px-2.5 py-1.5 ${l === lang ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
        >
          {l.toUpperCase()}
        </a>
      ))}
    </span>
  );
}
