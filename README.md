# Barako Trails

An editorial travel-magazine concept site for Batangas, Philippines. Built with plain HTML5, CSS3, and vanilla JavaScript — no frameworks, build step, or package manager. The memory map keeps its pins in a free Supabase project.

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
map/index.html          Batangas memory map: the page
map/map.css             Map page styles (uses the tokens in css/style.css)
map/app.js              Map, pins, memory panel, place search, add-a-memory form
map/data.js             Supabase, Apple song search, Photon place search, photo shrinking
map/config.js           Supabase project URL and publishable key
map/schema.sql          Tables, rules and photo storage; run once in Supabase
tests/                  Playwright checks (brand system, scrollytelling, memory map)
```

## Features

- One brand system: Barabara wordmark, Fraunces headings, system text; a kapeng-barako palette (Espresso, Roast, Bean, Crema, Oat, Ember) in a fixed light/dark section rhythm
- Floating glass navbar whose tone follows the section beneath it
- Dark mode toggle in the navbar: follows the system setting until you choose, and remembers the choice
- Map promo at the top of the hero: a capsule that links to the memory map
- Batangas memory map (`map/`): a white, Barako-coloured map where anyone can pin a quote, a 30-second song preview and an optional photo; tapping a pin plays its song. Place search, my-location, and delete-your-own-pin, with no sign-up
- Hero that lifts into a rounded card as Province slides up over it
- Pinned full-bleed photo scenes for the dark sections; light sections scroll as plain flow
- Headlines that rise line by line, images that open through a rounded mask, scroll-linked image drift, and a slight desktop card tilt
- Filterable destination grid with detail dialogs (bottom sheets on phones)
- 45-combination trip planner (5 landscapes × 3 durations × 3 paces) with a day-by-day route line and sharing
- Accessible gallery lightbox (keyboard arrows, Escape, swipe, wrap-around)
- Mobile navigation with focus trapping and Escape-to-close
- Native `<dialog>` modals, focus restoration, and body scroll locking
- 44 px touch targets, Reduce Motion, Reduce Transparency, and print styles; responsive from 320 px upward

## Memory map setup

The map works without setup but can't save memories until it has a Supabase project. Do this once:

1. Create a free project at <https://supabase.com>.
2. Open **SQL Editor**, paste in `map/schema.sql`, and run it.
3. Open **Authentication → Sign In / Providers** and turn on **Anonymous sign-ins**.
4. Open **Project Settings → API** and copy the **Project URL** and the **publishable (anon) key** into `map/config.js`. The publishable key is meant to be public; the rules in `schema.sql` decide what it can do. Never put the `service_role` key there.

Then run `node tests/map-live.js` to check the rules against the real project.

- **Moderation:** delete a bad memory in **Table Editor → pins**, then its photo in **Storage → pin-photos** (the folder is the poster's user id).
- **Free tier:** a project with no traffic for 7 days is paused. Restore it with one click in the dashboard, and check it's awake before a demo.
- **Limits:** 5 memories and 5 photo uploads per visitor per hour; photos are shrunk to 1600 px and stripped of location data before upload, and must be under 2 MB.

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
node tests/map.js          # outside services stubbed
node tests/map-live.js     # real Supabase rules; skips until map/config.js is filled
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
