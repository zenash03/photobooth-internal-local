import { Art, BoothArt, TornEdge } from "@/components/Art";
import { Wordmark } from "@/components/brand/Logo";
import { ButtonLink, buttonClass, cx } from "@/components/ui";
import { FrameShowcase, LookDemo } from "./LandingDemos";
import { LANDING_TEXT, LANG_PATH, type Lang, type LandingText } from "./content";
import { SetPageLang } from "./SetPageLang";

/*
 * Public home page: a paper collage. The hero is the one loud thing; below it everything is quiet.
 * The artwork is original (public/art) and shows no real people or customer data.
 */

const WRAP = "mx-auto w-full max-w-[1280px] px-5 lg:px-12";
const STEP_ART = ["step1", "step2", "step3", "step4", "step5"] as const;

export function LandingPage({ lang }: { lang: Lang }) {
  const T = LANDING_TEXT[lang];
  const NAV = [
    { href: "#look", label: T.nav.look },
    { href: "#work", label: T.nav.work },
    { href: "#guests", label: T.nav.guests },
    { href: "#faq", label: T.nav.faq },
  ];
  return (
    <div className="flex flex-1 flex-col overflow-x-clip bg-cream">
      <SetPageLang lang={lang} />
      <header className={cx(WRAP, "flex h-[88px] items-center justify-between gap-4 whitespace-nowrap")}>
        <Wordmark />
        <nav className="hidden gap-8 text-sm font-medium lg:flex" aria-label="Main">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="py-2 hover:text-brand-600">
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          <LanguageSwitch lang={lang} label={T.nav.language} />
          <a href="/login" className="inline-flex min-h-11 items-center rounded-md bg-ink px-5 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-accent-600">
            {T.nav.signIn}
          </a>
        </div>
      </header>

      <main>
        <Hero h={T.hero} />

        <TornEdge side="top" className="relative z-10 -mt-7 sm:-mt-12" />
        <section id="look" className="relative z-10 -mt-px scroll-mt-10 bg-slate text-paper">
          <div className={cx(WRAP, "pt-12 pb-16 sm:pt-16 sm:pb-20")}>
            <LookDemo key={lang} T={T} />
          </div>
        </section>
        <TornEdge side="bottom" />

        <section id="work" className={cx(WRAP, "grid scroll-mt-6 gap-x-6 gap-y-10 pt-16 pb-24 lg:grid-cols-12")}>
          <div className="lg:col-span-5">
            <h2 className="max-w-[13ch] text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.05] tracking-[-0.02em]">{T.work.title}</h2>
            <BoothArt mood="on" className="mt-8 hidden w-[320px] lg:block" />
          </div>
          <dl className="lg:col-span-6 lg:col-start-7 lg:pt-2">
            {T.work.items.map((it) => (
              <div key={it.title} className="border-t border-line-strong/60 py-6 first:border-t-0 first:pt-0">
                <dt className="font-display text-[1.625rem] leading-tight">{it.title}</dt>
                <dd className="mt-2 max-w-[56ch] text-[1.0625rem] leading-relaxed text-muted">{it.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="frames" className={cx(WRAP, "pb-24")}>
          <h2 className="text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.05] tracking-[-0.02em]">{T.frames.title}</h2>
          <p className="mt-4 max-w-[52ch] text-[1.0625rem] leading-relaxed text-muted">{T.frames.body}</p>
          <FrameShowcase t={T.frames} />
        </section>

        <section id="guests" className={cx(WRAP, "scroll-mt-6 pb-24")}>
          <h2 className="text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.02em] italic">{T.guests.title}</h2>
          <div className="mt-8 overflow-x-auto pb-3" tabIndex={0} role="region" aria-label={T.guests.title}>
            <ol className="grid min-w-[1040px] grid-cols-5 gap-4 border border-line bg-paper p-4 pb-5">
              {T.guests.steps.map((s, i) => (
                <li key={s}>
                  <Art name={STEP_ART[i]!} className="block h-auto w-full" />
                  <p className="mt-3.5 font-display text-[1.3125rem] leading-snug font-semibold">
                    <span className="mr-2 text-brand-600">{i + 1}</span>
                    {s}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="faq" className={cx(WRAP, "grid scroll-mt-6 gap-x-6 gap-y-8 pb-24 lg:grid-cols-12")}>
          <h2 className="max-w-[12ch] text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.05] tracking-[-0.02em] lg:col-span-5">{T.faq.title}</h2>
          <div className="lg:col-span-6 lg:col-start-7">
            {T.faq.items.map((f) => (
              <details key={f.q} className="group border-b border-line-strong/60 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 py-4 text-[1.0625rem] font-medium hover:text-brand-600">
                  {f.q}
                  <span aria-hidden className="text-xl leading-none text-brand-600 transition-transform group-open:rotate-45 motion-reduce:transition-none">
                    +
                  </span>
                </summary>
                <p className="max-w-[60ch] pb-5 leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={cx(WRAP, "flex flex-col items-start gap-8 pb-20 sm:flex-row sm:items-center sm:gap-12")}>
          <Art name="postcard" alt="" className="h-auto w-64 shrink-0 -rotate-2 sm:w-80" />
          <div>
            <h2 className="text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.02em] italic">{T.cta.title}</h2>
            <p className="mt-3 text-[1.0625rem] text-muted">{T.cta.body}</p>
            <ButtonLink href="/login" className="mt-6 min-h-12 px-7">
              {T.cta.button}
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className={cx(WRAP, "flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8 text-sm text-muted")}>
          <div>
            <Wordmark className="text-xl" />
            <p className="mt-2">{T.footer}</p>
          </div>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="Footer">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hover:text-brand-600">
                {n.label}
              </a>
            ))}
            <LanguageSwitch lang={lang} label={T.nav.language} />
          </nav>
        </div>
      </footer>
    </div>
  );
}

/**
 * The headline runs through the collage: slate sun and torn paper at the back, then the dark lines,
 * then the figure, then the orange lines. On small screens it simply stacks.
 */
function Hero({ h }: { h: LandingText["hero"] }) {
  const line = "text-[clamp(2.25rem,11.6vw,6.625rem)] lg:text-[clamp(4.25rem,7.3vw,6.625rem)]";
  const art = "[grid-area:5/1/6/-1] -mx-2 mt-3 h-auto w-[calc(100%+1rem)] max-w-none lg:[grid-area:1/2/6/9] lg:mx-0 lg:mt-3 lg:ml-9 lg:w-full lg:self-end";
  return (
    <section className={cx(WRAP, "relative grid grid-cols-12 gap-x-6 lg:grid-rows-[repeat(4,auto)_1fr]")}>
      <h1 className="contents leading-[0.94] font-extrabold tracking-[-0.035em] uppercase">
        <span className={cx(line, "relative z-[1] [grid-area:1/1/2/-1] lg:mt-5")}>{h.lines[0]} </span>
        <span className={cx(line, "relative z-[3] [grid-area:2/1/3/-1] text-brand")}>{h.lines[1]} </span>
        <span className={cx(line, "relative z-[1] [grid-area:3/1/4/-1] mt-2 text-right lg:mt-7")}>{h.lines[2]} </span>
        <span className={cx(line, "relative z-[3] [grid-area:4/1/5/-1] text-right text-brand")}>{h.lines[3]}</span>
      </h1>
      <Art name="back" className={cx(art, "relative z-0")} priority />
      <Art name="figure" alt={h.figureAlt} className={cx(art, "collage-in pointer-events-none relative z-[2]")} priority />
      <Art name="sprig" className="relative z-[1] [grid-area:1/10/3/-1] hidden h-auto w-[190px] justify-self-end lg:block" />
      <Art name="postcard" alt={h.postcardAlt} className="relative z-[3] [grid-area:5/1/6/4] mb-21 hidden h-auto w-[88%] self-end lg:block" />
      <div className="relative z-[3] [grid-area:6/1/7/-1] pt-7 pb-20 lg:[grid-area:5/10/6/-1] lg:self-end lg:pt-8 lg:pb-24">
        <p className="max-w-[46ch] text-[1.0625rem] leading-relaxed text-ink/90">{h.body}</p>
        <a href="/login" className={buttonClass("primary", "mt-6 min-h-12 px-7")}>
          {h.cta}
        </a>
      </div>
    </section>
  );
}

/** EN / ID: plain links, so each language has its own address and works without JavaScript. */
function LanguageSwitch({ lang, label }: { lang: Lang; label: string }) {
  return (
    <span className="flex items-center text-sm font-medium text-ink" role="group" aria-label={label}>
      {(["en", "id"] as const).map((l, i) => (
        <span key={l}>
          {i ? <span aria-hidden className="text-muted">/</span> : null}
          <a
            href={LANG_PATH[l]}
            hrefLang={l}
            lang={l}
            aria-current={l === lang ? "page" : undefined}
            data-testid={`lang-${l}`}
            className={cx("px-1.5 py-2 hover:text-brand-600", l === lang && "text-brand-600 underline underline-offset-4")}
          >
            {l.toUpperCase()}
          </a>
        </span>
      ))}
    </span>
  );
}
