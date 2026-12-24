import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  BOOTH_FONTS,
  BOOTH_PRESETS,
  applyPreset,
  BOOTH_PICTURE_FADE,
  boothFontFile,
  contrastProblems,
  contrastRatio,
  deriveColors,
  fixContrast,
  parseBoothTheme,
  presetTheme,
  toBoothOverride,
  type BoothFontId,
} from "@memori-abadi/contracts";

const FONT_DIR = path.join(import.meta.dirname, "..", "public", "booth-fonts");

describe("booth looks", () => {
  it("every ready-made look passes the booth's readability rules", () => {
    for (const p of BOOTH_PRESETS) {
      const doc = presetTheme(p.id, "Studio Ceria");
      const r = parseBoothTheme(doc);
      assert.equal(r.ok, true, `${p.id}: ${r.ok ? "" : r.error}`);
      assert.deepEqual(contrastProblems(doc.colors), [], p.id);
      assert.equal(doc.copy.brandName, "Studio Ceria");
    }
  });
  it("every font weight a look can ask for is shipped, with its licence", () => {
    for (const [id, f] of Object.entries(BOOTH_FONTS)) {
      for (const w of f.weights) assert.ok(existsSync(path.join(FONT_DIR, boothFontFile(id as BoothFontId, w))), `${id} ${w}`);
      assert.ok(existsSync(path.join(FONT_DIR, `OFL-${id}.txt`)), `${id} licence`);
    }
  });
  it("refuses colours guests can't read, and fixContrast repairs them", () => {
    const bad = { ...presetTheme("classic"), colors: deriveColors({ background: "#ffffff", text: "#dddddd", primary: "#ffff00", accent: "#00ff00" }) };
    const r = parseBoothTheme(bad);
    assert.equal(r.ok, false);
    const fixed = { ...bad, colors: fixContrast(bad.colors) };
    const r2 = parseBoothTheme(fixed);
    assert.equal(r2.ok, true, r2.ok ? "" : r2.error);
    assert.ok(contrastRatio(fixed.colors.text, fixed.colors.background) >= 4.5);
  });
  it("a headline-only font can't be the text font", () => {
    const doc = { ...presetTheme("classic"), fonts: { display: "poppins" as const, body: "pacifico" as const } };
    const r = parseBoothTheme(doc);
    assert.equal(r.ok, false);
  });
  it("switching look keeps the logo, picture and words", () => {
    const doc = { ...presetTheme("classic"), logo: { assetId: "11111111-1111-4111-8111-111111111111" }, copy: { attractTitle: "Halo!" } };
    const next = applyPreset(doc, "neon");
    assert.equal(next.preset, "neon");
    assert.deepEqual(next.logo, doc.logo);
    assert.equal(next.copy.attractTitle, "Halo!");
  });
});

describe("what the booth receives", () => {
  it("names every font file and picture it must download", () => {
    const doc = {
      ...presetTheme("candy"),
      logo: { assetId: "11111111-1111-4111-8111-111111111111" },
      background: null,
      copy: { attractTitle: "Ayo foto!", thankYou: "" },
    };
    const { override, fonts } = toBoothOverride(doc, "Candy", (kind, id) => `${kind}-${id}.png`);
    const o = override as { assets: { logo: string; attractBackground: string; logoWithName: boolean }; copy: Record<string, string>; fonts: { display: { family: string; faces: { src: string }[] } } };
    assert.equal(o.assets.logo, "cloud-theme:logo-11111111-1111-4111-8111-111111111111.png");
    assert.equal(o.assets.attractBackground, "");
    assert.deepEqual(o.copy, { attractTitle: "Ayo foto!" }, "empty words fall back to the booth's own");
    assert.equal(o.fonts.display.family, "Fredoka");
    for (const face of o.fonts.display.faces) assert.ok(fonts.includes(face.src.replace("cloud-theme:", "")));
    for (const f of fonts) assert.ok(existsSync(path.join(FONT_DIR, f)), f);
  });
  it("no logo: shows the business name, never another client's logo", () => {
    const { override } = toBoothOverride({ ...presetTheme("classic"), logoWithName: false }, "x", () => "");
    const o = override as { assets: { logo: string; logoWithName: boolean } };
    assert.equal(o.assets.logo, "");
    assert.equal(o.assets.logoWithName, true);
  });
});

describe("picking colours", () => {
  it("automatic colours never break a rule when the main colours are readable", () => {
    const backgrounds = ["#ffffff", "#fff4d6", "#0d0221", "#8c373e", "#1d3b2f", "#777777"];
    const texts = ["#000000", "#ffffff", "#1f1a24", "#f3efe3"];
    const primaries = ["#7b2cbf", "#ffd23f", "#05d9e8", "#e4572e", "#111111"];
    for (const background of backgrounds)
      for (const text of texts) {
        if (contrastRatio(text, background) < 4.5) continue;
        for (const primary of primaries) {
          const c = deriveColors({ background, text, primary, accent: primary });
          const blocking = contrastProblems(c).filter((p) => p.blocking);
          assert.deepEqual(blocking, [], `${background}/${text}/${primary}`);
        }
      }
  });
});

describe("start picture", () => {
  it("asks the booth to fade the picture only when there is one", () => {
    const base = presetTheme("midnight", "Test");
    const none = toBoothOverride(base, "x", (k, id) => `${k}-${id}.png`).override as { assets: Record<string, unknown> };
    assert.equal(none.assets.attractScrim, undefined);
    const withPic = toBoothOverride({ ...base, background: { assetId: "00000000-0000-4000-8000-000000000001" } }, "x", (k, id) => `${k}-${id}.jpg`)
      .override as { assets: Record<string, unknown> };
    assert.equal(withPic.assets.attractScrim, BOOTH_PICTURE_FADE);
  });
});
