"use client";

/* eslint-disable @next/next/no-img-element -- private picture route (logo, start picture); not optimisable */

import {
  BOOTH_PICTURE_FADE,
  BOOTH_FONTS,
  BOOTH_RADIUS,
  boothFontFile,
  copyText,
  nearestWeight,
  type BoothFontId,
  type BoothThemeDoc,
} from "@memori-abadi/contracts";
import { memo, type CSSProperties, type ReactNode } from "react";

export type PreviewScreen = "start" | "frame" | "countdown" | "done";
export const PREVIEW_SCREENS: Array<{ id: PreviewScreen; label: string }> = [
  { id: "start", label: "Start" },
  { id: "frame", label: "Choose frame" },
  { id: "countdown", label: "Countdown" },
  { id: "done", label: "Thank you" },
];

/** @font-face rules for every booth font, so the preview uses the same files the booth downloads. */
export function BoothFontFaces() {
  const css = (Object.keys(BOOTH_FONTS) as BoothFontId[])
    .flatMap((id) =>
      BOOTH_FONTS[id].weights.map(
        (w) => `@font-face{font-family:'${BOOTH_FONTS[id].family}';src:url('/booth-fonts/${boothFontFile(id, w)}') format('woff2');font-weight:${w};font-style:normal;font-display:swap;}`,
      ),
    )
    .join("");
  return <style>{css}</style>;
}

const cq = (px: string) => (parseFloat(px) >= 999 ? "999px" : `${(parseFloat(px) / 19.2).toFixed(2)}cqw`);
const stack = (id: BoothFontId) => `'${BOOTH_FONTS[id].family}', ${BOOTH_FONTS[id].fallback}`;

/**
 * A small copy of the booth's screens (landscape 16:10), drawn with the look's colours, fonts,
 * corners, logo, background and words. Close to the real booth, not pixel-exact.
 */
export const BoothPreview = memo(function BoothPreview({
  doc,
  screen,
  assetUrls,
  className,
}: {
  doc: BoothThemeDoc;
  screen: PreviewScreen;
  assetUrls: Record<string, string>;
  className?: string;
}) {
  const c = doc.colors;
  const r = BOOTH_RADIUS[doc.corners];
  const display = BOOTH_FONTS[doc.fonts.display];
  const vars = {
    "--bg": c.background,
    "--surface": c.surface,
    "--text": c.text,
    "--muted": c.textMuted,
    "--primary": c.primary,
    "--on-primary": c.onPrimary,
    "--accent": c.accent,
    "--on-accent": c.onAccent,
    "--border": c.border,
    // Corners are drawn for a 1920 px wide booth screen: scale them with the preview.
    "--r-md": cq(r.md),
    "--r-lg": cq(r.lg),
    "--r-pill": cq(r.pill),
    "--display": stack(doc.fonts.display),
    "--body": stack(doc.fonts.body),
    "--dw": display.display,
    "--bw": nearestWeight(doc.fonts.display, 700),
    "--tw": nearestWeight(doc.fonts.body, 400),
  } as CSSProperties;
  const t = (k: Parameters<typeof copyText>[1]) => copyText(doc, k);
  const logo = doc.logo ? assetUrls[doc.logo.assetId] : undefined;
  const bg = doc.background ? assetUrls[doc.background.assetId] : undefined;
  const showName = !logo || doc.logoWithName;

  return (
    <div
      className={className}
      style={{
        ...vars,
        aspectRatio: "16 / 10",
        containerType: "inline-size",
        background: "var(--bg)",
        color: "var(--text)",
        fontFamily: "var(--body)",
        fontWeight: "var(--tw)" as unknown as number,
        overflow: "hidden",
        position: "relative",
      }}
      data-testid="booth-preview"
      data-screen={screen}
    >
      {screen === "start" ? (
        <div
          className="flex h-full flex-col items-center justify-center text-center"
          style={{ gap: "3.5cqw", backgroundImage: bg ? `linear-gradient(color-mix(in srgb, var(--bg) ${BOOTH_PICTURE_FADE * 100}%, transparent), color-mix(in srgb, var(--bg) ${BOOTH_PICTURE_FADE * 100}%, transparent)), url("${bg}")` : undefined, backgroundSize: "cover", backgroundPosition: "center", padding: "4cqw" }}
        >
          <LogoCq logo={logo} showName={showName} name={t("brandName")} />
          <h1 style={{ fontFamily: "var(--display)", fontWeight: "var(--dw)" as unknown as number, fontSize: "7.2cqw", lineHeight: 1.05, maxWidth: "14ch", letterSpacing: display.kind === "display" ? "0.02em" : "-0.02em", margin: 0 }}>
            {t("attractTitle")}
          </h1>
          <p style={{ color: "var(--muted)", fontSize: "2.6cqw", margin: 0 }}>{t("attractSubtitle")}</p>
          <span style={{ fontSize: "2.6cqw" }}>
            <PrimaryButton>{t("attractCta")}</PrimaryButton>
          </span>
        </div>
      ) : null}

      {screen === "frame" ? (
        <div className="flex h-full flex-col" style={{ padding: "3.5cqw", gap: "2.5cqw" }}>
          <div className="flex items-center justify-between">
            <LogoCq logo={logo} showName={showName} name={t("brandName")} small />
            <span style={{ fontSize: "1.8cqw", border: "0.2cqw solid var(--border)", borderRadius: "var(--r-pill)", padding: "0.6cqw 1.8cqw", background: "var(--surface)" }}>Back</span>
          </div>
          <h2 style={{ fontFamily: "var(--display)", fontWeight: "var(--dw)" as unknown as number, fontSize: "4.6cqw", margin: 0, textAlign: "center" }}>{t("frameTitle")}</h2>
          <div className="grid flex-1 grid-cols-3" style={{ gap: "2.5cqw" }}>
            {[3, 4, 4].map((n, i) => (
              <div
                key={i}
                className="flex flex-col items-center justify-center"
                style={{ background: "var(--surface)", border: `0.25cqw solid ${i === 0 ? "var(--primary)" : "var(--border)"}`, borderRadius: "var(--r-lg)", gap: "1.2cqw", padding: "1.5cqw" }}
              >
                <div style={{ display: "grid", gap: "0.6cqw", gridTemplateColumns: i === 2 ? "1fr 1fr" : "1fr", width: i === 2 ? "11cqw" : "6cqw", padding: "0.8cqw", background: "#fff", borderRadius: "0.4cqw" }}>
                  {Array.from({ length: n }, (_, k) => (
                    <div key={k} style={{ background: "#d8d1c8", aspectRatio: "4 / 3", borderRadius: "0.2cqw" }} />
                  ))}
                </div>
                <span style={{ fontSize: "1.9cqw", fontWeight: 600 }}>{i === 2 ? "Postcard" : "Strip"}</span>
                <span style={{ fontSize: "1.5cqw", color: "var(--muted)" }}>{n} photos</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {screen === "countdown" ? (
        <div className="relative h-full" style={{ background: "linear-gradient(135deg,#6b7280,#374151)" }}>
          <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.35)" }} />
          <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ gap: "2cqw" }}>
            <div
              className="flex items-center justify-center"
              style={{ width: "26cqw", height: "26cqw", borderRadius: "999px", border: "1.2cqw solid var(--primary)", color: "#fff", fontFamily: "var(--display)", fontWeight: "var(--dw)" as unknown as number, fontSize: "16cqw", lineHeight: 1 }}
            >
              3
            </div>
            <span style={{ fontSize: "3cqw" }}>
              <PrimaryButton>{t("smile")}</PrimaryButton>
            </span>
          </div>
          <span className="absolute" style={{ left: "3cqw", top: "3cqw", fontSize: "1.8cqw", color: "#fff", background: "rgba(0,0,0,0.4)", borderRadius: "var(--r-pill)", padding: "0.5cqw 1.5cqw" }}>
            Photo 1 of 3
          </span>
        </div>
      ) : null}

      {screen === "done" ? (
        <div className="flex h-full flex-col items-center justify-center text-center" style={{ gap: "2.5cqw", padding: "4cqw" }}>
          <LogoCq logo={logo} showName={showName} name={t("brandName")} />
          <h1 style={{ fontFamily: "var(--display)", fontWeight: "var(--dw)" as unknown as number, fontSize: "7cqw", margin: 0 }}>{t("thankYou")}</h1>
          <p style={{ color: "var(--muted)", fontSize: "2.6cqw", margin: 0 }}>{t("thankYouSubtitle")}</p>
          <span style={{ fontSize: "1.8cqw", background: "var(--accent)", color: "var(--on-accent)", borderRadius: "var(--r-pill)", padding: "0.5cqw 1.6cqw" }}>{t("printing")}</span>
          <span style={{ fontSize: "2.4cqw" }}>
            <PrimaryButton>{t("backToHome")}</PrimaryButton>
          </span>
        </div>
      ) : null}
    </div>
  );
});

function PrimaryButton({ children }: { children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center justify-center px-[1.6em] py-[0.55em]"
      style={{ background: "var(--primary)", color: "var(--on-primary)", borderRadius: "var(--r-pill)", fontFamily: "var(--display)", fontWeight: "var(--bw)" as unknown as number }}
    >
      {children}
    </span>
  );
}

/** Logo sized in container units (the preview scales with its box). */
function LogoCq({ logo, showName, name, small }: { logo: string | undefined; showName: boolean; name: string; small?: boolean }) {
  const h = small ? "4cqw" : "7cqw";
  return (
    <div className="flex items-center justify-center" style={{ height: h, gap: "1.2cqw" }}>
      {logo ? <img src={logo} alt="" style={{ height: "100%", width: "auto", objectFit: "contain" }} /> : null}
      {showName ? (
        <span style={{ fontFamily: "var(--display)", fontWeight: "var(--dw)" as unknown as number, fontSize: small ? "2.4cqw" : "3.6cqw", color: "var(--text)" }}>{name}</span>
      ) : null}
    </div>
  );
}
