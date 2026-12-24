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
