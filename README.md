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

<h2 align="center">Features</h2>

- A scrolling guide to Batangas: destinations, experiences, culture and heritage, food, and a gallery
- A trip planner: choose a landscape, a number of days and a pace for a day-by-day route you can share
- A memory map where anyone can pin a memory with a 30-second song and a photo, with no sign-up
- Light and dark sections, full-screen photo scenes, and a dark mode that remembers your choice
- Works on phones from 320 px wide up to desktops, with keyboard support, 44 px touch targets and Reduce Motion
- Photographs of real places from Wikimedia Commons, each one credited on the site

<h2 align="center">Photography</h2>

All photographs are stored locally in `assets/images/`. Sources, authors, and licenses are listed in the in-page **Photo credits** dialog (footer > *Full credits*) and link back to the original Wikimedia Commons files.

<details>
<summary><b>For developers</b></summary>

<h3 align="center">Structure</h3>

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
docs/readme/            Images used in this README
```

</details>

<h2 align="center">Team (Group 7)</h2>

Semestral project for CC 100, Introduction to Computing.

<div align="center">

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/readme/team/dela-cruz.jpg" width="140" height="140" alt="Lui B. Dela Cruz"><br><b>Dela Cruz,<br>Lui B.</b><br>&nbsp;</td>
    <td align="center" width="25%"><img src="docs/readme/team/ortega.jpg" width="140" height="140" alt="Bernardo A. Ortega"><br><b>Ortega,<br>Bernardo A.</b><br>&nbsp;</td>
    <td align="center" width="25%"><img src="docs/readme/team/rafols.jpg" width="140" height="140" alt="Eddjamarcus R. Rafols"><br><b>Rafols,<br>Eddjamarcus R.</b><br>&nbsp;</td>
    <td align="center" width="25%"><img src="docs/readme/team/masilang.jpg" width="140" height="140" alt="Kyle Andrew B. Masilang"><br><b>Masilang,<br>Kyle Andrew B.</b><br>&nbsp;</td>
  </tr>
</table>

</div>
