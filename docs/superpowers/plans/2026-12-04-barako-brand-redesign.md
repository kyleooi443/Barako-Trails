# Barako Trails brand redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the site's visual system so it reads as one Barako Trails brand: barako palette, Barabara/Fraunces/system type, rounded iOS shapes, two-tone section rhythm, and richer motion, without changing copy, section order, or features.

**Architecture:** `css/style.css` is rewritten from scratch in a fixed order (tokens → base → type → components → header → hero → sections → planner → dialogs → motion → responsive → preferences/print), keeping every class name and id the JavaScript uses. `css/story.css` keeps only scene layout (pinned scenes for dark sections). `js/story.js` drives scene state, navbar tone/chapter, and the hero lift; `js/script.js` keeps behaviour and gains the interaction layer (line reveals, filter transitions, card tilt). A new `tests/brand.js` holds the design-system checks; the existing Playwright suites are updated where behaviour intentionally changes.

**Tech Stack:** Plain HTML/CSS/JS, Google Fonts (Fraunces, Inter), Playwright (existing local install via `tests/helpers.js`).

**Spec:** `docs/superpowers/specs/2026-12-04-barako-brand-redesign-design.md`

## Global Constraints

- No commits or pushes. Leave every change in the working tree; the user commits.
- No new sections, features, or copy changes, except brand-name fixes (`© 2026 Batangas` → `© 2026 Barako Trails`) and removing numbering/labels the spec retires.
- Keep all ids and classes listed under "JS hooks" below.
- Palette only: Espresso `#1E1512`, Roast `#3A2620`, Bean `#5C4A3F`, Crema `#F5EDE3`, Oat `#E8DCCB`, Ember `#A8501F` (light) / `#E07A3F` (dark). Translucent variants of these are allowed for glass, lines, and secondary text.
- Fonts: Barabara = logo + hero only; Fraunces = all headings; `-apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif` = text and controls. No Playfair Display, no Barlow.
- Radius tokens only: 12px, 20px, 999px (and 50% for dots).
- Keep: 44px touch targets on phones and `(pointer: coarse)`, 12px text floor, 4.5:1 text contrast, safe-area insets, `prefers-reduced-motion` gives a static fully visible page, `prefers-reduced-transparency` makes glass solid.
- Section tone order: home dark, province light, destinations light, experiences dark, culture light, food dark, guide light, gallery dark, closing dark, footer dark.
- Run the suite with the server up: `python3 -m http.server 8765 --bind 127.0.0.1` from the repo root, then `node tests/<file>.js`.

## JS hooks that must survive

Ids: `siteHeader primaryNav menuToggle backToTop destinationGrid filterCount destinationModal destinationImage destinationTag destinationLocation destinationTitle destinationDesc destinationHighlights destinationNote planFromDestination tripPlanner plannerResult shareItinerary seasonNote lightbox lightboxImage lightboxCaption lightboxCounter lightboxPrev lightboxNext lightboxClose creditsModal creditsList footerYear`.
Classes/attrs: `.story-scene[data-scene][data-chapter] .scene-visual .scene-content .scene-step[data-step] .nav-link[data-nav] .filter[data-filter] .destination-card[data-category] .gallery-item[data-full][data-caption] .season-tab[data-season] .chip-row .chip-row--segmented [data-reveal] [data-open-destination] [data-close-modal] [data-stop-destination]`; state classes `is-active is-visible is-scrolled is-updated is-animating is-loading nav-open modal-open has-story`.

## Review Focus

1. **Fonts unavailable** (offline presentation): Fraunces/Inter blocked → headings fall back to Georgia, text to system, no overflow at 390/1440. Test in Task 1.
2. **No scroll-driven animation support** (older Safari/Firefox): `CSS.supports('animation-timeline: view()')` false → JS fallback still reveals every `[data-reveal]` after it scrolls into view. Test in Task 8.
3. **Deep link or reload mid-page** (`index.html#food`): navbar tone and chapter are correct on first paint, before any scroll. Test in Task 3.
4. **Rapid filter taps during a transition:** final visible-card count matches the last filter tapped. Test in Task 8.
5. **Reduce Transparency + Reduce Motion together:** glass becomes solid, nothing animates, all content visible. Test in Task 9.

---

### Task 1: Foundation — tokens, fonts, base, type scale

**Files:**
- Modify: `index.html:1-30` (head font link, title stays `Barako Trails`)
- Rewrite: `css/style.css` (replace entire file; this task writes sections 01–03 only)
- Create: `tests/brand.js`

**Interfaces:**
- Produces CSS custom properties used by every later task: `--espresso --roast --bean --crema --oat --ember --ember-dark`, `--ink-2` (rgba Espresso 0.72), `--on-dark-2` (rgba Crema 0.74), `--line` (rgba Espresso 0.12), `--line-dark` (rgba Crema 0.14); `--font-logo --font-head --font-text`; `--fs-display-xl --fs-display --fs-title-1 --fs-title-2 --fs-body-lg --fs-body --fs-footnote --fs-caption` (values from the spec table; `--fs-body` is 1.0625rem under 640px); `--radius-s --radius-m --radius-pill`; `--ease` `cubic-bezier(0.22,1,0.36,1)`, `--spring` `cubic-bezier(0.34,1.56,0.64,1)`; `--shadow`; `--gutter` (keeps the safe-area `max()` form); `--shell-max: 1240px`; `--header-h: 68px`; glass: `--glass-light rgba(245,237,227,.72)`, `--glass-dark rgba(30,21,18,.45)`.
- Produces classes: `.shell`, `.display`, `.title-1`, `.title-2`, `.lead`, `.section-label` (caption style, uppercase, +0.08em) with child `.section-num` (Fraunces italic Ember, no uppercase), `.skip-link`, `:focus-visible` ring (2px Ember, offset 3px).
- `tests/brand.js` exports nothing; it uses `createPage` and `check` from `tests/helpers.js` and prints `N/M brand checks passed`, exiting non-zero on failure. Later tasks append checks to it.

- [ ] **Step 1: Write failing checks in `tests/brand.js`**

```js
check('no Playfair or Barlow anywhere', ...)        // every visible text element's computed font-family excludes both
check('hero headline uses Barabara', ...)            // getComputedStyle('.hero-title').fontFamily starts with "Barabara"
check('section headings use Fraunces', ...)          // every main h2 fontFamily starts with "Fraunces"
check('body text uses the system stack', ...)        // getComputedStyle(document.body).fontFamily includes "-apple-system" and "Inter"
check('page background is Crema', ...)               // body backgroundColor === 'rgb(245, 237, 227)'
check('fonts blocked: no overflow at 390 and 1440', ...) // page.route('**/fonts.googleapis.com/**', r => r.abort()); scrollWidth - innerWidth <= 0
```

- [ ] **Step 2: Run** `node tests/brand.js` — Expected: FAIL on Playfair/Barlow, Fraunces, background.
- [ ] **Step 3:** Replace the Google Fonts link with `Fraunces:ital,opsz,wght,SOFT@0,9..144,300..700,0..100;1,9..144,300..700,0..100` and `Inter:wght@400;500;600`. Rewrite `css/style.css` with a header comment listing the 12 section names from Architecture, then sections 01 Tokens, 02 Base (box-sizing, body, media defaults, grain on `body::before`: fixed, inset 0, `pointer-events:none`, z-index 1, opacity 0.06, inline SVG `feTurbulence` data URI), 03 Type. Display headings: Fraunces 450, `font-variation-settings: "SOFT" 60, "opsz" 144`, letter-spacing −0.02em, `em` italic 400 in Ember (`--ember-dark` inside `[data-tone="dark"]`).
- [ ] **Step 4: Run** `node tests/brand.js` — Expected: the six checks PASS (other sections look unstyled until later tasks; that is expected).
- [ ] **Step 5: No commit** — leave changes in the working tree.

---

### Task 2: Components

**Files:**
- Modify: `css/style.css` (section 04 Components)
- Modify: `index.html` (hero/closing/modal button classes only: `.btn--light` → `.btn--primary`, `.btn--outline-light` → `.btn--glass`, `.btn--dark` → `.btn--primary`)
- Modify: `tests/brand.js`

**Interfaces:**
- Consumes: Task 1 tokens.
- Produces: `.btn` (min-height 48px, pill, 16px/600 system, sentence case, `:active` scale(0.96) with `--spring`), `.btn--primary` (Ember bg / Crema text; inside dark tone `--ember-dark` bg / Espresso text), `.btn--secondary` (Oat / Espresso), `.btn--glass` (Crema 16% + blur 16px + Crema 30% border), `.text-link` (Ember, underline offset 5px, 44px hit area on touch), `.inline-link`, `.glass` utility (light/dark by `[data-tone]` ancestor), `.filter` (44px pill, count `<span>` as 28px Oat badge; active = Espresso/Crema with `--ember-dark` badge), `.chip-row label` (44px pill), `.chip-row--segmented` (Oat track, 4px padding, raised Crema thumb on `:checked + label`), `.season-tab` (segmented style, group `.season-tabs` is the track), `.card-tag/.food-tag/.modal-tag` (glass pill, 13px/600, sentence case), `.back-to-top` (44px glass circle).

- [ ] **Step 1: Append failing checks**

```js
check('buttons are pills in sentence case', ...)   // every .btn: borderRadius '999px', textTransform 'none', fontSize '16px'
check('primary button is Ember on light', ...)      // first visible .btn--primary in a light section: bg rgb(168, 80, 31)
check('filters and chips are 44px pills', ...)      // .filter, .chip-row label, .season-tab: height >= 44 at 390px, radius '999px'
check('segmented thumb is raised Crema', ...)       // #days-mid:checked + label bg rgb(245, 237, 227) and boxShadow !== 'none'
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3:** Implement section 04 to the Produces list; port `.chip-row input` visually-hidden rule unchanged.
- [ ] **Step 4: Run** `node tests/brand.js` — Expected: PASS.
- [ ] **Step 5: No commit.**

---

### Task 3: Header, navbar tone and chapter, menu

**Files:**
- Modify: `index.html` (add `data-tone` to every `main > section` and `footer` per Global Constraints; remove `<aside class="story-rail">`; add inside `.nav-shell` after `.brand`: `<button class="nav-chapter" type="button" aria-label="Back to top"><span class="nav-chapter-num"></span><span class="nav-chapter-name"></span></button>`; wordmark keeps text `Barako Trails`)
- Modify: `css/style.css` (section 05 Header), `css/story.css` (delete rail rules and the `body::after` bottom bar)
- Modify: `js/story.js` (remove `railItems`; add `updateNav()`)
- Modify: `tests/story-structure.js` (drop "chapter rail has nine text labels"), `tests/story-layout.js` (drop both rail checks), `tests/story-state.js` (replace "matching rail item is active" with "navbar chapter shows 02")
- Modify: `tests/brand.js`

**Interfaces:**
- Consumes: Task 1 glass tokens, Task 2 `.glass`.
- Produces: `#siteHeader[data-tone="light"|"dark"]` = tone of the section under the header's vertical midpoint; `.nav-chapter-num` / `.nav-chapter-name` text from the active scene's `data-chapter` (`"03 Destinations"` → `03`, `Destinations`); `body[data-past-hero]` present once the hero's bottom is above the header bottom; `--active-progress` (existing) drives `.nav-shell::after`. `updateNav()` runs on load, scroll (rAF), resize, and `hashchange`.
- Capsule: port the existing floating `.nav-shell` + `::before` glass; tone colours come from `#siteHeader[data-tone]`, not `.is-scrolled`. Phones (≤640px): `.brand` and `.nav-chapter` overlap in one grid cell and crossfade on `body[data-past-hero]`; desktop shows both. `.nav-chapter` click → `scrollTo({top:0})`. Open menu (`body.nav-open`): full-screen Espresso overlay, Fraunces links, Ember active link.

- [ ] **Step 1: Append failing checks**

```js
check('navbar tone follows the section under it', ...) // scroll to #province, #experiences, #guide, #gallery: header dataset.tone === light, dark, light, dark
check('navbar shows the current chapter', ...)       // at #culture: .nav-chapter-num '05', .nav-chapter-name 'Culture'
check('deep link sets tone and chapter on load', ...)// goto index.html#food (no scroll): tone 'dark', num '06'
check('chapter rail and bottom bar are gone', ...)   // no .story-rail; getComputedStyle(body, '::after').content === 'none'
check('phone: chapter replaces wordmark past hero', ...) // 390px at #destinations: .nav-chapter opacity 1, .brand opacity 0
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3:** Implement markup, CSS, and `updateNav()`; update the three story test files as listed.
- [ ] **Step 4: Run** `node tests/brand.js && node tests/story-structure.js && node tests/story-layout.js && node tests/story-state.js` — Expected: all PASS.
- [ ] **Step 5: No commit.**

---

### Task 4: Hero and the card lift

**Files:**
- Modify: `index.html:84-120` (hero: label stays `Timog Katagalugan`, title stays, buttons per Task 2 classes)
- Modify: `css/style.css` (section 06 Hero), `js/story.js` (hero progress)
- Modify: `tests/brand.js`, `tests/story-motion.js` (the "scene visual parallaxes" check targets the hero lift instead)

**Interfaces:**
- Consumes: Task 3 `body[data-past-hero]`.
- Produces: `--hero-lift` (0–1) on `.hero`, computed in `story.js` as hero scroll progress clamped to [0,1]. CSS maps it to the hero `.scene-visual`: `inset` grows to `calc(var(--hero-lift) * 16px)`, `border-radius` to `calc(var(--hero-lift) * var(--radius-m))`, `scale(calc(1 - var(--hero-lift) * 0.06))`. `.intro` (Province) gets `border-radius: var(--radius-m) var(--radius-m) 0 0`, `margin-top: calc(var(--radius-m) * -1)`, z-index above the hero, so it reads as a sheet sliding up.
- Hero type: `.hero-title` Barabara `--fs-display-xl`, uppercase, line-height 0.94, `padding-top: 0.3em` (glyphs rise above the box); second line Oat. Label `.hero-eyebrow` uses `.section-label` style in Crema.

- [ ] **Step 1: Append failing checks**

```js
check('hero lifts into a rounded card on scroll', ...) // scroll to 50% of hero height: hero .scene-visual borderRadius parses > 0, transform !== 'none'
check('hero is static under reduced motion', ...)      // reducedMotion 'reduce', same scroll: borderRadius '0px', transform 'none'
check('province overlaps the hero like a sheet', ...)  // #province top-left radius '20px' and marginTop '-20px'
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4: Run** `node tests/brand.js && node tests/story-motion.js` — Expected: PASS.
- [ ] **Step 5: No commit.**

---

### Task 5: Light sections — Province, Destinations, Culture, Guide (with planner)

**Files:**
- Modify: `index.html` (in these four sections: delete each `.scene-visual`; one `.section-label` per section head with `<span class="section-num">02</span>` etc.; delete numbering: `.card-number`, `.culture-feature-index`, `.guide-fact-number`, and the `NN —` prefixes in `.culture-chapter-label` (`.stat-number` stays: those are data, not numbering); planner legends keep their step numbers)
- Modify: `css/style.css` (section 07 Sections — light part; section 08 Planner), `css/story.css` (light scenes: `.story-scene` without `.scene-visual` is plain flow, steps `min-height: 0`)
- Modify: `tests/story-structure.js` ("each scene has one visual and one content layer" → dark scenes have one visual, light scenes none), `tests/story-layout.js` ("normal steps fill the viewport" → only dark scenes), `tests/brand.js`

**Interfaces:**
- Consumes: Tasks 1–2 type and components.
- Produces layouts (port grids from the old file via `git show HEAD:css/style.css`, simplified to tokens): Province intro grid (figure + copy, stats row in Fraunces numerals), Destinations (split head, filter bar, card grid; card = Oat panel, 8px padding, 12px-radius media, 20px outer radius, glass `.card-tag`), Culture (feature figure 20px radius, chapter cards on Oat, quote in Fraunces italic), Guide (aside + planner; guide facts as Oat cards).
- Planner: `.planner` Oat panel 20px radius; legends `.planner-field legend span` render as Fraunces italic Ember numerals; `.planner-result` Crema panel; `.result-stops` is the route: `padding-left: 30px`, `::before` 2px Ember line, `li::before` 14px Crema dot with 2px Ember ring; `.stop-day` in Fraunces italic Ember (sentence case `Day 1`, not uppercase). Line draws via `transform: scaleY` 0→1 when `.planner-result.is-updated` (motion allowed only).
- No light section has a first screen without its content: section head and first content block share the opening viewport.

- [ ] **Step 1: Append failing checks**

```js
check('light sections are Crema with no ghost photo', ...)   // #province #destinations #culture #guide: bg rgb(245, 237, 227), no .scene-visual inside
check('one label per section head, with chapter number', ...) // each main section head: exactly one .section-label, its .section-num text matches /^\d\d$/
check('no numbering outside chapters and planner', ...)      // no .card-number, .culture-feature-index, .guide-fact-number elements (Task 6 extends to .food-number, .experience-number)
check('destination cards are Oat with nested radii', ...)    // .destination-card bg rgb(232, 220, 203), radius 20px; .card-media radius 12px
check('destinations content is in the first screen', ...)    // 1440x900, scroll #destinations top to header-h: first .filter top < 900
check('planner route line and day labels', ...)              // .result-stops::before width '2px'; .stop-day fontFamily starts "Fraunces", textTransform 'none'
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3:** Implement; update the two story tests.
- [ ] **Step 4: Run** `node tests/brand.js && node tests/story-structure.js && node tests/story-layout.js && node tests/story-regression.js` — Expected: PASS (regression covers filters/planner/share behaviour).
- [ ] **Step 5: No commit.**

---

### Task 6: Dark sections — Experiences, Food, Gallery, Closing, Footer

**Files:**
- Modify: `index.html` (Food section gets `data-tone="dark"` and keeps its `.scene-visual` as a full-bleed backdrop; delete experience/food numbering; one label per section head; footer copyright `© <span id="footerYear">2026</span> Barako Trails.`; footer wordmark in Barabara)
- Modify: `css/style.css` (section 07 Sections — dark part), `css/story.css` (pinned scenes: `.story-scene` inside `[data-tone="dark"]` keeps the sticky 100svh visual with an Espresso scrim `linear-gradient(180deg, rgba(30,21,18,.55), rgba(30,21,18,.75))`)
- Modify: `tests/brand.js`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: dark sections on Espresso with Crema text and `--on-dark-2` secondary text; panels on Roast; experience copy blocks on the pinned photo; food cards as Roast panels with 12px-radius media; gallery grid tiles 20px radius with glass caption chips; closing headline Fraunces with Ember-dark italic; footer Espresso, Barabara wordmark, columns in system text.

- [ ] **Step 1: Append failing checks**

```js
check('dark sections are Espresso with Crema text', ...)  // #experiences #food #gallery footer: bg rgb(30, 21, 18) (or transparent over a pinned visual whose section bg is Espresso), h2 color rgb(245, 237, 227)
check('only dark scenes pin a visual', ...)               // every .scene-visual is inside [data-tone="dark"], computed position 'sticky'
check('no numbering in dark sections', ...)         // no .food-number, .experience-number elements
check('brand name in copyright', ...)                     // footer text includes '© 2026 Barako Trails' and not '© 2026 Batangas'
check('footer wordmark uses Barabara', ...)               // .footer-wordmark fontFamily starts "Barabara"
check('dark text contrast', ...)                          // every visible text in dark sections: contrast vs rgb(30,21,18) >= 4.5 (compute in page)
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4: Run** `node tests/brand.js && node tests/story-layout.js && node tests/story-state.js` — Expected: PASS.
- [ ] **Step 5: No commit.**

---

### Task 7: Dialogs, sheets, lightbox

**Files:**
- Modify: `css/style.css` (section 09 Dialogs)
- Modify: `tests/brand.js`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `.modal` Crema, 20px radius (desktop centred; ≤640px bottom sheet with top radius only, safe-area bottom padding, `sheetUp` keyframes); `.modal-close` as a glass pill (`Close`, 44px on touch) pinned in a sticky glass top bar on sheets; destination modal body in the type scale; `dialog::backdrop` Espresso 70% + blur 8px; lightbox on Espresso with glass Close/Prev/Next (44px circles for Prev/Next) and caption in `--on-dark-2`; credits list in two columns ≥641px.

- [ ] **Step 1: Append failing checks**

```js
check('destination sheet on phones', ...)   // 390px open taal: modal radius starts '20px 20px 0px 0px', rect.bottom === innerHeight
check('dialog controls are glass and 44px', ...) // .modal-close and #lightboxPrev at 390px: height >= 44, backdropFilter !== 'none'
check('modal surface is Crema', ...)        // #destinationModal bg rgb(245, 237, 227)
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4: Run** `node tests/brand.js && node tests/story-regression.js` — Expected: PASS.
- [ ] **Step 5: No commit.**

---

### Task 8: Motion and interaction layer

**Files:**
- Modify: `js/script.js` (section 05 Reveal; section 06 Filtering; new "Card tilt" block), `css/style.css` (section 10 Motion), `css/story.css` (remove the 40% step fade and step transforms entirely)
- Modify: `tests/story-motion.js` ("active step is revealed with a transform" → "display headings rise line by line"), `tests/brand.js`

**Interfaces:**
- Consumes: Task 3 `updateNav`, Task 5 `.is-updated` route line.
- Produces:
  - `splitLines(heading: Element): void` in `script.js` — wraps each `<br>`-separated chunk of `.display`, `.closing-title`, and `.hero-title` in `<span class="line"><span class="line-inner">…</span></span>` (keeps `<em>` inside its chunk); runs once before the reveal observer. `.line` has `overflow: clip`; `.line-inner` rises from `translateY(105%)` with a 90ms stagger per line when the heading gains `.is-visible`.
  - Image reveal: images inside `[data-reveal]` media wrappers animate `clip-path: inset(12% 12% 12% 12% round var(--radius-m))` → `inset(0 round var(--radius-m))` on `.is-visible`.
  - Drift: inside `@supports (animation-timeline: view())`, card/feature images use `animation: drift linear both; animation-timeline: view();` with `translateY(-4%)`→`translateY(4%)` and `scale(1.08)`. No JS fallback (decorative).
  - Reveal fallback: the existing IntersectionObserver adds `.is-visible`; it runs whether or not scroll timelines are supported.
  - Filter transition: `setDestinationFilter(filter)` wraps its DOM update in `document.startViewTransition(() => …)` when available and motion is allowed; cards get `view-transition-name: card-<id>` from their `data-open-destination`. Without the API or under reduced motion it updates directly.
  - Card tilt: only under `(hover: hover) and (pointer: fine)` and motion allowed; on `pointermove` over `.destination-card`, `.food-card`, `.gallery-item`, set `--tilt-x/--tilt-y` (±3deg) via rAF; reset on `pointerleave`. CSS: `transform: perspective(900px) rotateX(var(--tilt-y)) rotateY(var(--tilt-x))` with a `--spring` transition.

- [ ] **Step 1: Append failing checks**

```js
check('display headings are split into lines', ...)        // #destinations .display has >= 2 .line-inner
check('reveals work without scroll timelines', ...)        // addInitScript: CSS.supports = () => false; scroll whole page in 400px steps; every [data-reveal] has .is-visible
check('rapid filter taps settle on the last filter', ...)  // click mountains, beaches, all within 150ms; wait 900ms; 8 visible .destination-card
check('reduced motion: nothing hidden or transformed', ...)// reducedMotion: every .line-inner and [data-reveal] transform 'none', opacity '1', clipPath 'none'
check('no step fades remain', ...)                         // every .scene-step opacity '1' at 1440 with motion allowed
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3:** Implement; update `tests/story-motion.js`.
- [ ] **Step 4: Run** `node tests/brand.js && node tests/story-motion.js && node tests/story-state.js` — Expected: PASS.
- [ ] **Step 5: No commit.**

---

### Task 9: Responsive, preferences, print, and full verification

**Files:**
- Modify: `css/style.css` (sections 11 Responsive, 12 Preferences & print)
- Modify: `tests/brand.js`
- Modify: `README.md` (Features list: describe the brand system in one line; replace "Cinematic hero, reading-progress bar…" wording that no longer applies)

**Interfaces:**
- Consumes: everything above.
- Produces: breakpoints at 1024px, 768px, 640px, 380px only; `@media (max-width: 640px), (pointer: coarse)` touch-target block; `prefers-reduced-motion: reduce` disables all animation/transition and resets `--hero-lift` to 0; `prefers-reduced-transparency: reduce` sets every glass surface to its solid token (light glass → Crema, dark glass → Espresso, and no `backdrop-filter`); print hides header/back-to-top and prints Crema as white.

- [ ] **Step 1: Append failing checks**

```js
check('reduced transparency makes glass solid', ...) // CDP Emulation.setEmulatedMedia features [{name:'prefers-reduced-transparency', value:'reduce'}, {name:'prefers-reduced-motion', value:'reduce'}]; .nav-shell::before backdropFilter 'none', bg rgb(245,237,227) or rgb(30,21,18); every [data-reveal] opacity '1'
check('only palette colours in use', ...)            // every visible element's color/backgroundColor/borderColor, alpha ignored, is one of the 7 palette RGBs or white/black/transparent
check('radius tokens only', ...)                     // every element's borderTopLeftRadius in {0px, 12px, 20px, 999px, 50%} (sheets allow top-only 20px)
check('uppercase only on labels and logo', ...)      // visible elements with textTransform 'uppercase' are only .section-label, .hero-eyebrow, .hero-title, .brand-word, .footer-wordmark; total <= 20
```

- [ ] **Step 2: Run** — Expected: FAIL until responsive/preferences rules exist.
- [ ] **Step 3:** Implement; update README.
- [ ] **Step 4: Run the whole suite** `for t in structure layout state motion regression; do node tests/story-$t.js; done; node tests/brand.js` — Expected: every file prints all checks passed. Then take 390px and 1440px screenshots at each section (the contact-sheet script from the critique) and compare against the approved style sample.
- [ ] **Step 5: No commit.** Report changed files to the user.
