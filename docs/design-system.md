# MemoriAbadi Cloud: "photo lab" design system

The website should feel like the counter of a real photo lab or print shop, not a generic AI-made SaaS page.
Paper, ink, a darkroom safelight red, hairline rules, square corners, real print vocabulary.

## Do

- **Colours (Tailwind tokens in `apps/web/app/globals.css`):**
  - `bg-cream` is the page (the counter), `bg-paper` is a card/print, `text-ink` is black ink.
  - `border-line` for hairlines, `border-line-strong` or `border-ink` for strong rules.
  - `brand` (safelight red) is rare: the active menu marker, one key number, destructive or "attention" moments, hover on the primary button.
  - `accent` (cyan ink) only for links or a second data series. `ok` / `warn` / `bad` for status.
- **Type:**
  - Headings use the serif (`h1`–`h3` get it automatically; elsewhere `font-display`), weight 600, never bold-black.
  - Body text is IBM Plex Sans (`font-sans`, the default).
  - Numbers, money, codes, keys, ids, timestamps: `num` class or `font-mono` (IBM Plex Mono, tabular).
  - Small labels / column heads / section tags: the `label` class (mono, uppercase, letter-spaced, muted).
- **Shapes:** square corners (radius tokens are 1–4px), 1px borders, **no shadows, no gradients, no blur, no glow**.
  `rounded-full` only for status dots and avatars.
- **Layout:** like a printed form or a contact sheet. Rules (`border-b border-ink`) under page titles,
  section headers as a top bar inside cards (`CardTitle`), dense tables, aligned columns, generous but not
  bloated spacing. Grids of photos/frames look like a contact sheet: thin frames, a frame number in mono
  (e.g. `12A`, `F-03`), caption under it.
- **Motifs (use sparingly, max 1–2 per page):** film-edge strip (`film-edge` class), crop marks (`crop` class),
  frame numbers, "sheet" numbers in the eyebrow (e.g. `Sheet 04 · Frames`), print-order / receipt style for
  summaries (dotted leaders, mono totals).
- **Copy:** plain and specific, the way a lab technician talks. "3 booths offline since 14:02", not
  "Supercharge your workflow". No emoji. No exclamation marks in UI copy.
- **Buttons:** `Button` / `ButtonLink` from `@/components/ui`. Primary = ink block, secondary = ink outline,
  danger = red outline, ghost = underline link. Keep labels short verbs ("Save", "New event").
- **Charts:** bars/lines in `ink` (or `brand` for the highlight series), gridlines `line`, labels mono.

## Don't

- Rounded pills everywhere, soft pastel cards, drop shadows, glassmorphism, gradient blobs or "glow".
- Floating decorative cards, sparkles, confetti in the website UI (frame templates for guests may keep theirs).
- Icon in a coloured circle above every heading. Three-column "feature" grids with icons and one-line blurbs.
- Generic headlines ("Your business, on autopilot", "All-in-one platform"). Centered hero with two buttons.
- Inventing data or numbers. Keep demo content clearly marked as an example where it is shown.

## Shared pieces (`apps/web/components/ui/index.tsx`)

`PageHeader`, `Card`, `CardTitle`, `Badge`, `Button`, `ButtonLink`, `buttonClass`, `inputClass`, `Field`,
`FormError`, `FormSuccess`, `EmptyState`, `Table`, `Td`, `Stat`. Prefer these over hand-rolled markup so the
look stays consistent.
