# MemoriAbadi Cloud: "paper collage" design system

Based on the BloomFrame sheet: retro editorial, warm paper, burnt orange, big serif headlines, surreal cut-outs.
The collage is the loud part (home page hero, sign-in). Everything around it stays plain and quick to use.

## Colours (Tailwind tokens in `apps/web/app/globals.css`)

| Token | Hex | Use |
|---|---|---|
| `cream` | `#F7F3EF` | page background |
| `paper` | `#FFFCF8` | cards, fields, prints |
| `ink` | `#202521` | text, dark buttons, active segment |
| `muted` | `#646762` | secondary text |
| `line` / `line-strong` | `#DDD8D1` / `#9A948A` | rules / field borders |
| `brand` | `#C94F32` | main buttons, very large type, the one highlighted chart value |
| `brand-600` | `#AC3F28` | hover, and **all small orange text** (`brand` is too light for it) |
| `slate` | `#5F696E` | the coloured band, normal chart series |
| `tape` | `#E6CE93` | paper tape |
| `ok` / `warn-700` / `bad` | | status, always together with a word |

About 75% cream, 15% dark, 10% orange. One main (orange) button per form.

## Type

- **Playfair Display** (`font-display`, automatic on `h1`-`h3`): headings and big numbers. Italic for softer moments.
  Extra bold capitals **only** in the home page hero.
- **Inter** (default): everything people read or click. `num` lines numbers up in columns.
- **IBM Plex Mono** (`font-mono`): only what people copy or compare character by character (license keys, voucher codes, log details).

## Shapes and artwork

- 5px corners on buttons and fields, 2px on cards and pictures. No shadows or gradients in the interface; only the
  cut-out artwork has small paper shadows of its own.
- Artwork lives in `public/art` and is used through `components/Art.tsx`: `Art`, `TornEdge`, `BoothArt`.
  All of it is original; no stock photos or real people.
- A photobox is drawn in the state it is in: strip coming out = running, torn scrap = paper low, asleep = offline or
  license off, orange tag = something else is wrong. `boothMood()` in `components/photobox` decides. The words are always next to it.
- `tape` holds a print or a note to the page. Use it for notes that need attention, not for every card.

## Don't

- Small capital labels above headings, or numbers on things that are not steps.
- Rows of identical stat cards at the top of a page when one sentence says it.
- Icons in coloured circles, pills everywhere, middle dots between facts, arrows at the end of links.
- Slogans. Write what happens: "One booth is asleep", "Load a new roll".
- Invented numbers. Example data is labelled as an example.

## Shared pieces (`apps/web/components/ui/index.tsx`)

`PageHeader`, `Card`, `CardTitle`, `Badge`, `Button`, `ButtonLink`, `buttonClass`, `inputClass`, `Field`,
`FormError`, `FormSuccess`, `EmptyState`, `Table`, `Td`, `Stat`. Use these before writing new markup.
