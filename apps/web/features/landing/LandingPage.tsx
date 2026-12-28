import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/Logo";
import { ButtonLink, Card, CardTitle, cx } from "@/components/ui";
import { BoothThumb, FrameShowcase, HeroBooth, LookDemo, Print, StripPrint } from "./LandingDemos";
import { LANDING_TEXT, LANG_PATH, type Lang, type LandingText } from "./content";
import { SetPageLang } from "./SetPageLang";

/*
 * Public home page, laid out like the counter of a photo lab: numbered sheets, ruled tables,
 * prints with frame numbers. Everything shown is a drawing or the product's own preview
 * components (no real customer data); the example numbers are labelled as examples.
 */

/** The second row of the hero contact sheet: other looks, other screens. */
const SHEET_THUMBS = [
  ["midnight", "frame"],
  ["blush", "countdown"],
  ["coffee", "done"],
] as const;

const TONE_DOT = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad" } as const;
const TONE_TEXT = { ok: "text-ok", warn: "text-warn-700", bad: "text-bad" } as const;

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
      <header className="sticky top-0 z-30 border-b border-ink bg-cream">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-2.5">
          <Wordmark />
          <nav className="flex items-center gap-1 text-sm sm:gap-2" aria-label="Main">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hidden px-2 py-2 text-muted underline-offset-4 hover:text-ink hover:underline md:inline">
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
        <Hero T={T} />

        {/* Facts, as a ruled spec line */}
        <section className="mx-auto max-w-6xl px-5" aria-label={T.facts.title}>
          <div className="border-y border-ink">
            <p className="label border-b border-line py-2">{T.facts.title}</p>
            <dl className="grid grid-cols-2 lg:grid-cols-4">
              {T.facts.rows.map((f, i) => (
                <div key={f.label} className={cx("flex flex-col-reverse py-5 pr-4", i % 2 === 1 && "border-l border-line pl-4", i >= 2 && "border-t border-line lg:border-t-0", i === 2 && "lg:border-l lg:pl-4")}>
                  <dt className="mt-1.5 text-sm leading-snug text-muted">{f.label}</dt>
                  <dd className="num text-[1.75rem] leading-none font-medium text-ink sm:text-[2.1rem]">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Booth look demo */}
        <Section id="look" head={T.look}>
          <LookDemo key={lang} t={T.demo} />
        </Section>

        {/* What it does */}
        <Section id="features" head={T.features}>
          <Features f={T.features} />
        </Section>

        {/* Frames */}
        <Section id="frames" head={T.frames}>
          <FrameShowcase t={T.demo} />
        </Section>

        {/* Guest journey */}
        <Section head={T.journey}>
          <ol className="grid border-t border-line sm:grid-cols-2 lg:grid-cols-5">
            {T.journey.steps.map((j, i) => (
              <li key={j.title} className={cx("border-b border-line py-5 sm:pr-5 lg:border-b-0", i > 0 && "lg:border-l lg:pl-5", i % 2 === 1 && "sm:border-l sm:pl-5 lg:pl-5")}>
                <span className="num text-sm text-muted">
                  <span className="text-ink">{String(i + 1).padStart(2, "0")}</span> / 05
                </span>
                <h3 className="mt-3 text-xl leading-tight text-ink">{j.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{j.body}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* How to start: an order form */}
        <Section id="how" head={T.how}>
          <Card className="max-w-4xl">
            <CardTitle action={<span className="label hidden sm:inline">{T.how.formNote}</span>}>{T.how.formTitle}</CardTitle>
            <ol className="divide-y divide-line">
              {T.how.steps.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[1.25rem_2rem_minmax(0,1fr)] gap-x-3 gap-y-1 py-4 first:pt-1 last:pb-1 md:grid-cols-[1.25rem_2rem_12rem_minmax(0,1fr)]">
                  <span className="mt-1 h-4 w-4 border border-ink" aria-hidden />
                  <span className="num pt-0.5 text-sm text-muted">{i + 1}.</span>
                  <h3 className="text-lg leading-snug text-ink">{s.title}</h3>
                  <p className="col-start-3 text-sm leading-relaxed text-muted md:col-start-4 md:row-start-1 md:pt-1">{s.body}</p>
                </li>
              ))}
            </ol>
          </Card>
        </Section>

        {/* FAQ */}
        <Section id="faq" head={T.faq}>
          <div className="max-w-3xl border-t border-ink">
            {T.faq.items.map((f, i) => (
              <details key={f.q} className="group border-b border-line [&_summary::-webkit-details-marker]:hidden">
                <summary className="grid cursor-pointer list-none grid-cols-[2.5rem_minmax(0,1fr)_1rem] items-baseline gap-2 py-4 text-ink hover:bg-cream-200/50">
                  <span className="num text-sm text-muted">Q{i + 1}</span>
                  <span className="font-medium">{f.q}</span>
                  <span className="num text-muted group-open:hidden" aria-hidden>
                    +
                  </span>
                  <span className="num hidden text-muted group-open:inline" aria-hidden>
                    –
                  </span>
                </summary>
                <p className="-mt-1 pr-6 pb-5 pl-12 text-sm leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* Sign in */}
        <section className="mx-auto max-w-6xl px-5 pt-6 pb-20">
          <div className="crop flex flex-col items-start justify-between gap-6 border border-ink bg-paper px-6 py-8 sm:px-10 md:flex-row md:items-end">
            <div>
              <h2 className="text-3xl leading-tight text-ink sm:text-4xl">{T.cta.title}</h2>
              <p className="mt-3 max-w-lg text-muted">{T.cta.body}</p>
              <p className="label mt-4">{T.cta.note}</p>
            </div>
            <ButtonLink href="/login" className="min-h-11 px-6 text-base">
              {T.cta.button}
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-5 px-5 py-8 text-sm text-muted">
          <Wordmark />
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Footer">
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
          <p className="label w-full border-t border-line pt-4">{T.footer}</p>
        </div>
      </footer>
    </div>
  );
}

function Hero({ T }: { T: LandingText }) {
  const h = T.hero;
  return (
    <section className="mx-auto grid max-w-6xl items-start gap-x-14 gap-y-12 px-5 pt-12 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pt-20 lg:pb-20">
      <div className="min-w-0">
        <p className="label">{h.sheet}</p>
        <h1 className="mt-5 max-w-[13ch] text-[2.6rem] leading-[1.02] text-ink sm:text-[3.6rem] lg:text-[4.1rem]">{h.title}</h1>
        <p className="mt-7 max-w-xl text-[1.0625rem] leading-relaxed text-muted">{h.body}</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <ButtonLink href="/login" className="min-h-11 px-6 text-base">
            {h.cta}
          </ButtonLink>
          <a href="#look" className="text-sm text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
            {h.ctaSecondary}
          </a>
        </div>
        <ul className="mt-10 grid max-w-xl grid-cols-1 border-t border-line text-sm sm:grid-cols-2">
          {h.specs.map((s, i) => (
            <li key={s} className={cx("flex gap-3 border-b border-line py-2", i % 2 === 1 && "sm:border-l sm:pl-3")}>
              <span className="num text-xs leading-5 text-muted">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-ink">{s}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Contact sheet: the live booth preview and two strips from real templates */}
      <div className="min-w-0 lg:pt-2" aria-hidden>
        <div className="crop border border-line-strong bg-paper p-4 sm:p-5">
          <div className="mb-4 flex items-baseline justify-between gap-3 border-b border-line pb-2">
            <span className="label text-ink">{h.sheetLabel}</span>
            <span className="label">{h.example}</span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.245fr)_minmax(0,0.245fr)] items-start gap-3 sm:gap-4">
            <Print no="01A" caption={h.boothCaption}>
              <HeroBooth t={T.demo} />
            </Print>
            <Print no="02A">
              <StripPrint id="christmas" className="block h-auto w-full" />
            </Print>
            <Print no="03A">
              <StripPrint id="wedding" className="block h-auto w-full" />
            </Print>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:gap-4">
            {SHEET_THUMBS.map(([look, screen], i) => (
              <Print key={look} no={`0${i + 4}A`}>
                <BoothThumb look={look} screen={screen} t={T.demo} />
              </Print>
            ))}
          </div>
          <p className="mt-4 border-t border-line pt-2 font-mono text-[0.6875rem] text-muted">
            02A · {h.stripCaptions[0]} &nbsp; 03A · {h.stripCaptions[1]}
          </p>
        </div>
      </div>
    </section>
  );
}

/** A numbered sheet: rule, sheet number, serif title, then the content. */
function Section({ id, head, children }: { id?: string; head: { sheet: string; title: string; body?: string }; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl scroll-mt-16 px-5 pt-20 pb-4 sm:pt-24">
      <div className="mb-10 grid gap-x-10 gap-y-3 border-t border-ink pt-4 md:grid-cols-[13rem_minmax(0,1fr)]">
        <p className="label pt-1.5 text-ink">{head.sheet}</p>
        <div className="min-w-0">
          <h2 className="max-w-3xl text-[2rem] leading-[1.1] text-ink sm:text-[2.6rem]">{head.title}</h2>
          {head.body ? <p className="mt-4 max-w-2xl leading-relaxed text-muted">{head.body}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

/** "What it does": a ledger of what the website handles, each line with a small example. */
function Features({ f }: { f: LandingText["features"] }) {
  const examples: ReactNode[] = [
    <Slip key="board" title={f.board.title} tag={f.example}>
      <ul className="divide-y divide-line">
        {f.board.rows.map(([name, state, tone, note]) => (
          <li key={name} className="flex items-center justify-between gap-3 py-1.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className={cx("h-2 w-2 shrink-0 rounded-full", TONE_DOT[tone])} aria-hidden />
              <span className="truncate text-ink">{name}</span>
            </span>
            <span className="num shrink-0 text-right text-xs">
              <span className={TONE_TEXT[tone]}>{state}</span>
              <span className="ml-2 hidden text-muted sm:inline">{note}</span>
            </span>
          </li>
        ))}
      </ul>
    </Slip>,
    <Slip key="log" title={f.log.title} tag={f.example}>
      <ul className="space-y-1.5 font-mono text-xs">
        {f.log.rows.map(([time, tone, text]) => (
          <li key={time} className="flex gap-3">
            <span className="text-muted">{time}</span>
            <span className={cx("min-w-0", TONE_TEXT[tone])}>{text}</span>
          </li>
        ))}
      </ul>
    </Slip>,
    <Slip key="licence" title={f.licence.title} tag={f.example}>
      <p className="num text-sm break-all text-ink">{f.licence.key}</p>
      <p className="mt-1.5 flex gap-3 font-mono text-xs">
        <span className="text-ok">● {f.licence.state}</span>
        <span className="text-muted">{f.licence.until}</span>
      </p>
    </Slip>,
    <Receipt key="receipt" r={f.receipt} tag={f.example} />,
  ];
  return (
    <div className="border-t border-ink">
      <div className="label hidden grid-cols-[3rem_12rem_minmax(0,1fr)_20rem] gap-x-6 border-b border-line py-2 lg:grid">
        <span>No.</span>
        <span>{f.colItem}</span>
        <span>{f.colWhat}</span>
        <span>{f.example}</span>
      </div>
      <ol>
        {f.items.map((it, i) => (
          <li key={it.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 border-b border-line py-5 lg:grid-cols-[3rem_12rem_minmax(0,1fr)_20rem] lg:gap-x-6">
            <span className="num pt-1 text-sm text-muted">03.{i + 1}</span>
            <h3 className="text-xl leading-snug text-ink">{it.title}</h3>
            <p className="col-start-2 max-w-xl text-sm leading-relaxed text-muted lg:col-start-3 lg:row-start-1 lg:pt-1">{it.body}</p>
            {examples[i] ? <div className="col-start-2 mt-2 lg:col-start-4 lg:row-start-1 lg:mt-0">{examples[i]}</div> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Slip({ title, tag, children }: { title: string; tag: string; children: ReactNode }) {
  return (
    <div className="max-w-sm border border-line bg-paper px-3 py-2.5 text-sm">
      <div className="mb-2 flex justify-between gap-2 border-b border-line pb-1.5">
        <span className="label text-ink">{title}</span>
        <span className="label">{tag}</span>
      </div>
      {children}
    </div>
  );
}

/** QRIS revenue as a printed till receipt: dotted leaders, mono totals. */
function Receipt({ r, tag }: { r: LandingText["features"]["receipt"]; tag: string }) {
  return (
    <div className="max-w-sm border border-line bg-paper px-4 py-3 font-mono text-xs text-ink">
      <div className="flex justify-between gap-2 border-b border-dashed border-line-strong pb-2">
        <span className="label text-ink">{r.title}</span>
        <span className="label">{tag}</span>
      </div>
      <div className="mt-2 flex justify-between text-muted">
        <span>{r.colBooth}</span>
        <span>
          {r.colPaid} · {r.colAmount}
        </span>
      </div>
      {r.rows.map(([booth, paid, amount]) => (
        <Leader key={booth} left={booth} right={`${paid.padStart(2, " ")} · ${amount}`} />
      ))}
      <Leader left={r.expired} right="4" muted />
      <Leader left={r.refunded} right="1" muted />
      <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-ink pt-2 text-[0.8125rem] font-semibold">
        <span>{r.total}</span>
        <span className="num">
          {r.totalPaid} · <span className="text-brand">{r.totalAmount}</span>
        </span>
      </div>
      <p className="mt-2 border-t border-dashed border-line-strong pt-2 text-muted">{r.foot} ↓</p>
    </div>
  );
}

function Leader({ left, right, muted }: { left: string; right: string; muted?: boolean }) {
  return (
    <div className={cx("mt-1 flex items-baseline gap-2", muted && "text-muted")}>
      <span className="shrink-0">{left}</span>
      <span className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-line-strong" aria-hidden />
      <span className="num shrink-0 whitespace-pre">{right}</span>
    </div>
  );
}

/** EN | ID: plain links, so each language has its own address and works without JavaScript. */
function LanguageSwitch({ lang, label }: { lang: Lang; label: string }) {
  return (
    <span className="flex items-stretch border border-ink font-mono text-xs" role="group" aria-label={label}>
      {(["en", "id"] as const).map((l) => (
        <a
          key={l}
          href={LANG_PATH[l]}
          hrefLang={l}
          lang={l}
          aria-current={l === lang ? "page" : undefined}
          data-testid={`lang-${l}`}
          className={cx("px-2 py-1.5 leading-none", l === lang ? "bg-ink text-paper" : "text-muted hover:bg-cream-200 hover:text-ink")}
        >
          {l.toUpperCase()}
        </a>
      ))}
    </span>
  );
}
