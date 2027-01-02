import { Art, BoothArt, TornEdge } from "@/components/Art";
import { Wordmark } from "@/components/brand/Logo";
import { cx } from "@/components/ui";
import { BoothFontFaces } from "@/features/booth-look/BoothPreview";
import { Booth } from "./Booth";
import { BoothProvider } from "./BoothContext";
import { FrameRack } from "./FrameRack";
import { OwnerSide } from "./OwnerSide";
import { PartnerForm } from "./PartnerForm";
import { SetPageLang } from "./SetPageLang";
import { LANDING_TEXT, LANG_PATH, type Lang, type LandingText } from "./content";

/*
 * Public home page. The page is a working photobooth: the visitor is the guest at the top, then sees the
 * same session from the owner's side, then finds their photos in every frame. One pretend booth
 * (BoothContext) connects the three. Photos never leave the browser.
 */

const WRAP = "mx-auto w-full max-w-[1280px] px-5 lg:px-12";

export function LandingPage({ lang }: { lang: Lang }) {
  const T = LANDING_TEXT[lang];
  const NAV = [
    { href: "#booth", label: T.nav.booth },
    { href: "#owner", label: T.nav.owner },
    { href: "#frames", label: T.nav.frames },
    { href: "#faq", label: T.nav.faq },
    { href: "#partner", label: T.nav.partner },
  ];
  return (
    <div className="flex flex-1 flex-col overflow-x-clip bg-cream">
      <SetPageLang lang={lang} />
      <BoothFontFaces />
      <header className={cx(WRAP, "relative z-10 flex h-[76px] items-center justify-between gap-4 whitespace-nowrap")}>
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
        <BoothProvider key={lang} T={T}>
          <section className={cx(WRAP, "relative grid gap-x-10 gap-y-7 pt-4 pb-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:pt-6 lg:pb-32")}>
            <div className="relative z-[1] lg:self-center">
              <h1 className="max-w-[10.5ch] text-[clamp(3.1rem,5.7vw,5.1rem)] leading-[0.92] font-bold tracking-[-0.05em]">{T.hero.title}</h1>
              <p className="mt-6 max-w-[40ch] text-[1.0625rem] leading-relaxed">{T.hero.body}</p>
              <p className="mt-4 hidden max-w-[40ch] leading-relaxed text-muted lg:block">
                {T.hero.who} <JoinLink>{T.hero.join}</JoinLink>
              </p>
            </div>
            <div className="relative z-[1] min-w-0">
              <Art name="back" className="pointer-events-none absolute -bottom-20 -left-[1%] -z-10 hidden h-auto w-[116%] max-w-none [clip-path:inset(28%_0_0_0)] lg:block" priority />
              <Booth />
            </div>
            <p className="relative max-w-[40ch] leading-relaxed text-muted lg:hidden">
              {T.hero.who} <JoinLink>{T.hero.join}</JoinLink>
            </p>
          </section>

          <TornEdge side="top" className="relative z-10 -mt-7 sm:-mt-12" />
          <section id="owner" className="relative z-10 -mt-px scroll-mt-4 bg-slate text-paper">
            <div className={cx(WRAP, "pt-10 pb-16 sm:pt-14 sm:pb-20")}>
              <OwnerSide />
            </div>
          </section>
          <TornEdge side="bottom" />

          <section id="frames" className="scroll-mt-6 pt-14 pb-16">
            <FrameRack />
          </section>
        </BoothProvider>

        <Saturday t={T.saturday} />

        <section id="faq" className={cx(WRAP, "scroll-mt-6 pb-24 lg:pl-[22%]")}>
          <h2 className="text-[clamp(2rem,3.4vw,2.875rem)] leading-[1.02] tracking-[-0.04em]">{T.faq.title}</h2>
          <div className="mt-6">
            {T.faq.items.map((f) => (
              <details key={f.q} className="group border-b border-line-strong/60 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 py-4 text-[1.0625rem] font-medium hover:text-brand-600">
                  {f.q}
                  <span aria-hidden className="text-xl leading-none text-brand-600 transition-transform group-open:rotate-45 motion-reduce:transition-none">
                    +
                  </span>
                </summary>
                <p className="max-w-[62ch] pb-5 leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="partner" className="scroll-mt-6 border-t border-line pt-16 pb-24">
          <div className={cx(WRAP, "grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]")}>
            <div>
              <h2 className="max-w-[13ch] text-[clamp(2.375rem,5vw,4.25rem)] leading-[0.98] tracking-[-0.045em]">{T.partner.title}</h2>
              <p className="mt-5 max-w-[44ch] text-[1.0625rem] leading-relaxed">{T.partner.body}</p>
              <p className="mt-4 max-w-[44ch] leading-relaxed text-muted">{T.partner.trial}</p>
              <p className="mt-8 leading-relaxed">
                {T.cta.title}{" "}
                <a href="/login" className="font-semibold text-brand-600 underline underline-offset-4">
                  {T.cta.button}
                </a>
              </p>
            </div>
            <PartnerForm t={T.partner} lang={lang} />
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

function JoinLink({ children }: { children: string }) {
  return (
    <a href="#partner" className="font-semibold text-brand-600 underline underline-offset-4">
      {children}
    </a>
  );
}

/** One busy day told by the clock. The three booths are drawn in the state they are in at that hour. */
function Saturday({ t }: { t: LandingText["saturday"] }) {
  const mood = ["on", "low", "off"] as const;
  return (
    <section className={cx(WRAP, "pt-6 pb-24")}>
      <h2 className="max-w-[20ch] text-[clamp(2.25rem,5vw,4rem)] leading-[0.98] tracking-[-0.045em]">{t.title}</h2>
      <p className="mt-4 max-w-[60ch] text-[1.0625rem] leading-relaxed text-muted">{t.body}</p>
      <ol className="mt-10 grid gap-x-10 gap-y-10 md:grid-cols-6">
        {t.items.map((it, i) => (
          <li key={it.time} className={cx(i < 3 ? "md:col-span-2" : "md:col-span-3", i === 1 && "md:mt-14", i === 2 && "md:mt-5", i === 4 && "md:mt-10")}>
            {mood[i] ? <BoothArt mood={mood[i]} className="mb-4 h-auto w-44 md:w-[82%]" /> : null}
            <time className="num font-display text-[2.25rem] leading-none font-bold tracking-[-0.04em] text-brand">{it.time}</time>
            <p className="mt-2 max-w-[42ch] text-[1.0625rem] leading-relaxed">{it.text}</p>
          </li>
        ))}
      </ol>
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
