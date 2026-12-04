# Barako Trails

An editorial travel-magazine concept site for Batangas, Philippines. Built with plain HTML5, CSS3, and vanilla JavaScript — no frameworks, build step, package manager, or backend.

## Run locally

No build or install is required. Open `index.html` directly, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Structure

```
index.html              Page structure, sections, dialogs, inline SVG icons
css/style.css           Brand system: tokens, type, components, sections, motion, preferences
css/story.css           Pinned scroll scenes for the dark, photo-led sections
js/script.js            Navigation, filters, planner, lightbox, reveals, card tilt, dialogs
js/story.js             Scroll scene state, hero lift, navbar tone
assets/images/          32 local photographs (Wikimedia Commons)
assets/fonts/           Barabara (the wordmark face)
assets/icons/favicon.svg
tests/                  Playwright checks (brand system and scrollytelling)
```

## Features

- One brand system: Barabara wordmark, Fraunces headings, system text; a kapeng-barako palette (Espresso, Roast, Bean, Crema, Oat, Ember) in a fixed light/dark section rhythm
- Floating glass navbar whose tone follows the section beneath it
- Dark mode toggle in the navbar: follows the system setting until you choose, and remembers the choice
- Hero that lifts into a rounded card as Province slides up over it
- Pinned full-bleed photo scenes for the dark sections; light sections scroll as plain flow
- Headlines that rise line by line, images that open through a rounded mask, scroll-linked image drift, and a slight desktop card tilt
- Filterable destination grid with detail dialogs (bottom sheets on phones)
- 45-combination trip planner (5 landscapes × 3 durations × 3 paces) with a day-by-day route line and sharing
- Accessible gallery lightbox (keyboard arrows, Escape, swipe, wrap-around)
- Mobile navigation with focus trapping and Escape-to-close
- Native `<dialog>` modals, focus restoration, and body scroll locking
- 44 px touch targets, Reduce Motion, Reduce Transparency, and print styles; responsive from 320 px upward

## Verification

Serve the folder on port 8765, then run the Playwright checks:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
node tests/brand.js
node tests/story-structure.js
node tests/story-layout.js
node tests/story-state.js
node tests/story-motion.js
node tests/story-regression.js
node tests/story-screenshots.js
```

Screenshots are written to `~/Downloads`.

## Content notes

- Taal Volcano Island is a **Permanent Danger Zone**; the site presents it as a view from safe vantage points.
- Travel times, routes, and schedules change; the site asks visitors to confirm locally.
- Contact details in the footer are clearly labelled placeholders.
- This is an independent editorial concept and is not affiliated with the Provincial Government of Batangas.

## Photography

All photographs are stored locally in `assets/images/`. Sources, authors, and licenses are listed in the in-page **Photo credits** dialog (footer → *Photo credits*) and link back to the original Wikimedia Commons files.

## Browser support

Modern evergreen browsers. Native `<dialog>` is used for the destination, gallery, and credits overlays, with a basic open/close fallback for browsers without `showModal`.
