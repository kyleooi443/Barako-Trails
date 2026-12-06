<p align="center">
  <img src="docs/readme/wordmark.png" width="640" alt="Discover Batangas">
</p>

<h1 align="center">Barako Trails</h1>

<p align="center">
  A travel guide to Batangas, Philippines, with a map where anyone can pin a memory and a song.<br>
  <a href="https://kyleooi443.github.io/Barako-Trails/">Visit the site</a> · <a href="https://kyleooi443.github.io/Barako-Trails/map/">Open the memory map</a>
</p>

| | |
|---|---|
| **Course code** | CC 100 |
| **Course description** | Introduction to Computing |
| **Project** | Semestral project |
| **Project title** | Barako Trails |
| **Built with** | HTML5, CSS3 and vanilla JavaScript: no frameworks, build step or package manager. The memory map keeps its pins in a free Supabase project. |

## Features

- A scrolling guide to Batangas: destinations, experiences, culture and heritage, food, and a gallery
- A trip planner: choose a landscape, a number of days and a pace for a day-by-day route you can share
- A memory map where anyone can pin a memory with a 30-second song and a photo, with no sign-up
- Light and dark sections, full-screen photo scenes, and a dark mode that remembers your choice
- Works on phones from 320 px wide up to desktops, with keyboard support, 44 px touch targets and Reduce Motion
- Photographs of real places from Wikimedia Commons, each one credited on the site

## Run locally

No build or install is required. Open `index.html` directly, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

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

## Content notes

- Taal Volcano Island is a **Permanent Danger Zone**; the site presents it as a view from safe vantage points.
- Travel times, routes, and schedules change; the site asks visitors to confirm locally.
- This is an independent editorial concept and is not affiliated with the Provincial Government of Batangas.

## Photography

All photographs are stored locally in `assets/images/`. Sources, authors, and licenses are listed in the in-page **Photo credits** dialog (footer → *Full credits*) and link back to the original Wikimedia Commons files.

<details>
<summary><b>For developers</b></summary>

### Structure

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
docs/readme/            Images used in this README
```

### Verification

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

### Browser support

Modern evergreen browsers. Native `<dialog>` is used for the destination, gallery, and credits overlays, with a basic open/close fallback for browsers without `showModal`.

</details>

## Team

Semestral project for CC 100, Introduction to Computing.

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/readme/team/dela-cruz.jpg" width="140" alt="Lui B. Dela Cruz"><br><b>Dela Cruz, Lui B.</b></td>
    <td align="center" width="25%"><img src="docs/readme/team/ortega.jpg" width="140" alt="Bernardo A. Ortega"><br><b>Ortega, Bernardo A.</b></td>
    <td align="center" width="25%"><img src="docs/readme/team/rafols.jpg" width="140" alt="Eddjamarcus R. Rafols"><br><b>Rafols, Eddjamarcus R.</b></td>
    <td align="center" width="25%"><img src="docs/readme/team/masilang.jpg" width="140" alt="Kyle Andrew B. Masilang"><br><b>Masilang, Kyle Andrew B.</b></td>
  </tr>
</table>
