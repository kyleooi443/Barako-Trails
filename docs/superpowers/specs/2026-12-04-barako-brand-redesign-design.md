# Barako Trails brand redesign — design spec

Date: 2026-12-04
Branch: `kyle-branch`
Status: Approved design; style sample pending approval

## Intent

The site reads as several sites stitched together: two brand names, two display faces that never meet, 23 heading sizes, 7 background colours, 4 competing accents, square editorial components next to rounded iOS ones, and near-empty full-screen intro steps on desktop. The goal is one confident brand that feels more advanced in craft and motion, without adding content or features.

## Goals

- One brand: **Barako Trails** everywhere (wordmark, footer, copyright, page title). Batangas is the subject, not the brand.
- Personality: warm kapeng-barako craft with an iOS feel.
- A small, fixed design system (type, colour, shape, surfaces, motion) that every section uses.
- Advanced craft: scroll-driven motion, spring micro-interactions, animated state changes, layered glass where it earns its place.

## Non-goals

- No new sections, features, or copy. Section order stays. Planner, filters, gallery, dialogs, and share stay as they are functionally.
- No automatic dark mode: the light/dark section rhythm is the brand.

## Anti-goals

- Motion that hides content or blocks reading. Reduce Motion must give a complete static page.
- Glass everywhere. Glass is for floating elements only.
- Regressing the HIG work already done: 44px touch targets, 12px text floor, 4.5:1 text contrast, safe-area insets.

## Constraints

- Plain HTML, CSS, and JavaScript. No framework or build step. Google Fonts is the only external dependency.
- Class names and HTML hooks used by `js/script.js` and `js/story.js` stay, so behaviour keeps working.
- The Playwright checks in `tests/` keep passing and are extended for the new rules.

## Approaches considered

1. **Rewrite `style.css` in place (chosen).** Tokens, then components, then sections. The 600-line duplicate "restored motion" block is folded in and removed. Bigger diff, but one source of truth for teammates.
2. **Override layer (`brand.css`).** Faster, but leaves ~4,000 lines of dead rules underneath and keeps the "fix it twice" problem.

## Design system

### Typography

| Role | Face | Use |
| --- | --- | --- |
| Logo | Barabara (local `assets/fonts/barabara-final.otf`) | Wordmark in navbar and footer, hero headline only |
| Headings | Fraunces (Google Fonts, variable `opsz`, `wght`, `SOFT`, italic) | Every heading; italic for the emphasised second line |
| Text & controls | `-apple-system, BlinkMacSystemFont, "Inter", …` | Body, labels, buttons. SF on Apple devices, Inter elsewhere |

Eight-step scale (builder may tune values, not add steps):

| Step | Size | Use |
| --- | --- | --- |
| display-xl | clamp(3.5rem, 11vw, 9rem) | Hero headline (Barabara) |
| display | clamp(2.75rem, 6vw, 5.5rem) | Section headings |
| title-1 | clamp(1.75rem, 3vw, 2.5rem) | Feature titles, planner title |
| title-2 | 1.5rem | Card titles |
| body-lg | 1.125rem | Lead paragraphs |
| body | 1rem (1.0625rem on phones) | Body copy |
| footnote | 0.875rem | Captions, notes, legal |
| caption | 0.75rem | The one uppercase label per block |

Letter-spacing: headings −0.02em; uppercase labels +0.08em; everything else normal.

### Colour

| Token | Hex | Role |
| --- | --- | --- |
| Espresso | `#1E1512` | Text on light; dark surfaces (15.5:1 on Crema) |
| Roast | `#3A2620` | Raised dark panels |
| Bean | `#5C4A3F` | Secondary text (7.2:1 on Crema) |
| Crema | `#F5EDE3` | Light surfaces |
| Oat | `#E8DCCB` | Cards and panels on light |
| Ember | `#A8501F` on light, `#E07A3F` on dark | The only accent: primary buttons, italics, active states, numbers |

Ember `#A8501F` is for text on Crema only (4.72:1); on Oat it is used for non-text marks or large text. Teal, orange, mist, and the ocean blues are retired; photography supplies the blues.

### Shape

- `--radius-s: 12px` — small controls, badges.
- `--radius-m: 20px` — cards, images, sheets, the planner.
- `--radius-pill: 999px` — buttons, filters, segmented controls, navbar, back-to-top.

### Surfaces

Two tones in a fixed rhythm:

`Hero D · Province L · Destinations L · Experiences D · Culture L · Food D · Guide L · Gallery D · Closing D · Footer D`

- Light = Crema, dark = Espresso. Panels on them use Oat and Roast.
- The 16% ghost photos on light sections are removed. Dark sections keep full-bleed photo backdrops.
- A faint paper grain overlays the page (fixed, non-interactive, ~6% opacity).

### Glass

Only on elements that float over content or photos: navbar, back-to-top, photo tags, lightbox controls, sheet top bars. Everything else is solid. `prefers-reduced-transparency: reduce` makes every glass surface solid.

### Labels and numbers

- Buttons and controls: sentence case, 16px semibold.
- One uppercase caption label per section heading, at most one small label per block. Label stacks (eyebrow + title + sub-eyebrow) are removed.
- Numbers appear only as chapter numbers in section labels (`03 · Destinations`) and the planner's three steps, in Fraunces italic Ember. Card, food, culture, and experience numbering is removed.

## Motion

- Dark, photo-led sections (Hero, Experiences, Food, Gallery, Closing) keep pinned full-bleed scenes.
- Light sections scroll normally with element-level motion: headlines rise line by line, images reveal through a growing rounded mask, slight image drift inside cards.
- Section headings share the first screen with their content: no empty intro screens. The 40% step fade is removed everywhere.
- Hero: full-bleed Taal photo; on scroll it shrinks into an inset 20px-radius card while Province slides up over it like a sheet.
- Micro-interactions use a spring ease; filter changes animate; the planner draws its route line day by day; desktop cards respond subtly to the cursor.
- `prefers-reduced-motion: reduce` renders everything static and fully visible.
- Implementation: CSS scroll-driven animations where supported, with an IntersectionObserver/scroll fallback.

## Navbar

- Floating glass capsule (already built) whose tone follows the section beneath it: dark glass over dark sections, light glass over light ones.
- The current chapter (`03 Destinations`) and its progress line show inside the capsule.
- Phones: once past the hero, the wordmark crossfades to the chapter name; tapping it scrolls to top. Desktop shows wordmark and chapter together.
- The desktop chapter rail and the bottom progress bar are removed.

## Hero

Centred Barabara `DISCOVER BATANGAS` with the `Timog Katagalugan` label above, an Ember capsule (`Explore destinations`) and a glass capsule (`Plan your journey`). Scroll behaviour as described under Motion.

## Left to the builder

- Exact type-scale values within the steps above.
- Grain technique (inline SVG noise is expected).
- Spring curve values and durations.
- Which Inter weights to load (400/500/600 expected).
- Per-section layout details, within the system above.

## Verification

- Existing Playwright checks pass; new checks cover: no Playfair/Barlow left, only system colours in use, radius tokens on buttons/cards, one uppercase label per section head, navbar tone matches the section under it, Reduce Motion leaves no hidden or transformed content.
- Visual review at 390px and 1440px.
