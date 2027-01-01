/**
 * The designer draws text on a canvas, which only uses fonts the page has loaded under their real
 * family names (next/font renames them), so the OFL fonts in /public/designer-fonts are loaded here.
 */
const FILES: Array<{ family: string; file: string; weight: string; style: string }> = [
  { family: "Poppins", file: "poppins-latin-400-normal", weight: "400", style: "normal" },
  { family: "Poppins", file: "poppins-latin-400-italic", weight: "400", style: "italic" },
  { family: "Poppins", file: "poppins-latin-700-normal", weight: "700", style: "normal" },
  { family: "Poppins", file: "poppins-latin-700-italic", weight: "700", style: "italic" },
  { family: "Playfair Display", file: "playfair-display-latin-400-normal", weight: "400", style: "normal" },
  { family: "Playfair Display", file: "playfair-display-latin-400-italic", weight: "400", style: "italic" },
  { family: "Playfair Display", file: "playfair-display-latin-700-normal", weight: "700", style: "normal" },
  { family: "Playfair Display", file: "playfair-display-latin-700-italic", weight: "700", style: "italic" },
  { family: "Bebas Neue", file: "bebas-neue-latin-400-normal", weight: "400", style: "normal" },
  { family: "Pacifico", file: "pacifico-latin-400-normal", weight: "400", style: "normal" },
  { family: "Dancing Script", file: "dancing-script-latin-400-normal", weight: "400", style: "normal" },
  { family: "Dancing Script", file: "dancing-script-latin-700-normal", weight: "700", style: "normal" },
];

/** @font-face rules with the files inside them, for pictures of a design that are saved outside the page. */
export async function embeddedFontCss(families: ReadonlySet<string>): Promise<string> {
  const rules = await Promise.all(
    FILES.filter((f) => families.has(f.family)).map(async (f) => {
      const res = await fetch(`/designer-fonts/${f.file}.woff2`);
      if (!res.ok) return "";
      return `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:${f.style};src:url(${await blobToDataUrl(await res.blob())}) format('woff2');}`;
    }),
  );
  return rules.join("");
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error("Could not read the picture"));
    r.readAsDataURL(blob);
  });
}

let loading: Promise<void> | null = null;

/** Resolves when every designer font is ready (a font that fails to load falls back quietly). */
export function loadDesignerFonts(): Promise<void> {
  if (!loading) {
    loading = Promise.all(
      FILES.map(async (f) => {
        try {
          const face = new FontFace(f.family, `url(/designer-fonts/${f.file}.woff2) format("woff2")`, { weight: f.weight, style: f.style });
          document.fonts.add(await face.load());
        } catch {
          // The text is drawn with a fallback font.
        }
      }),
    ).then(() => undefined);
  }
  return loading;
}
