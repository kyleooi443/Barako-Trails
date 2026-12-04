# Batangas memory map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `map.html` placeholder with a shared, Google-Maps-like map of Batangas. Visitors pin a quote, a 30-second song preview and an optional photo, and tapping a pin plays its song.

**Architecture:** The whole feature lives in its own folder, `map/`, separate from the home page's `js/` and `css/`:

- `map/data.js` does all network and file work: Supabase, Apple song search, Photon place search, and photo shrinking. It has no DOM code.
- `map/app.js` is all the UI: the map, pins, panel, form and player.
- `map/schema.sql` sets up Supabase, and Kyle runs it once.

Tests stub every external service. A separate live test checks the real database rules once Kyle's project exists.

**Tech Stack:**
- Plain HTML/CSS/JS with ES modules and no build step.
- MapLibre GL JS 5.24.1, the UMD build that exposes the global `maplibregl`.
- OpenFreeMap positron tiles.
- supabase-js 2.120.0, the UMD build that exposes the global `supabase`.
- Apple's iTunes Search API and Photon.
- Playwright, through the existing `tests/helpers.js` install.

**Spec:** `docs/superpowers/specs/2026-12-05-batangas-memory-map-design.md`

## File map

```
map/
  index.html   page shell, served at /map/
  map.css      map page styles; uses tokens and .btn from ../css/style.css
  config.js    export default { supabaseUrl: '', supabaseKey: '' }  (Kyle fills)
  data.js      I/O only (interfaces below)
  app.js       UI only; imports data.js
  schema.sql   tables, RLS, trigger, bucket; Kyle runs once
tests/
  map.js       stubbed browser tests, blocks 1–5  (`node tests/map.js N`)
  map-live.js  real-project rule checks; skips when config.js is empty
```

`map.html` at the repo root is deleted, and the home capsule links to `map/`.

## Global Constraints

- **No commits or pushes.** Leave every change in the working tree.
- **No build step.** `map/index.html` loads, in this order:
  - `../css/style.css`;
  - the MapLibre CSS and JS: `https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.{css,js}`;
  - supabase-js: `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js`;
  - `map.css`;
  - `<script type="module" src="app.js">`.
- **Light only.** `map/index.html` has no theme init script, so `html[data-theme]` is never set.
- **Endpoints:**
  - Style: `https://tiles.openfreemap.org/styles/positron`.
  - Songs: `https://itunes.apple.com/search?term=<q>&media=music&entity=song&limit=8&country=PH`.
  - Places: `https://photon.komoot.io/api/?q=<q>&limit=5&bbox=120.55,13.45,121.45,14.25`.
- **Batangas bbox:** `[[120.55, 13.45], [121.45, 14.25]]`, the same in `maxBounds`, the DB check and Photon.
- **User text is rendered with `textContent` only.** Never use `innerHTML` with pin or API data.
- **HIG rules:**
  - 44px tap targets.
  - 12px minimum text, 17px body text on phones.
  - 4.5:1 contrast.
  - Safe-area insets.
  - Reduce Motion: `flyTo` becomes `jumpTo`, and there is no slide or pin drop.
  - Reduce Transparency: glass becomes solid Crema.
- **Palette:**
  - Base: Espresso `#1E1512`, Bean `#5C4A3F`, Crema `#F5EDE3`, Oat `#E8DCCB`, Ember-dark `#E07A3F`.
  - Map: water `#D9E4E8`, sage `#E6EDDF`, white `#FFFFFF`.
- **Copy, used exactly:**

  | Where | Text |
  |---|---|
  | Back link | "Barako Trails" |
  | Search placeholder | "Search Batangas" |
  | Add button | "Add your memory" |
  | Pick hint | "Move the map to your spot" |
  | Pick buttons | "Cancel" / "Use this spot" |
  | Form submit | "Post memory" |
  | Success | "Memory posted" |
  | Delete button | "Delete memory" |
  | Delete confirm | "Delete this memory? This can't be undone." |
  | Broken song preview | "Preview unavailable" |
  | No pins | "No memories here yet. Be the first to pin one." |
  | Not connected | "Memories aren't connected yet" |
  | Tiles failed | "The map couldn't load. Check your connection and refresh." |
  | Geolocation outside the bbox | "You're outside Batangas, so the map stays here." |
  | Post failed | "Couldn't post your memory. Check your connection and try again." |
  | Hourly cap hit | "You've posted 5 memories this hour. Try again later." |
  | Song search failed | "Song search isn't responding. Try again." |

- **Running tests:** with `python3 -m http.server 8765 --bind 127.0.0.1` running from the repo root, run `node tests/map.js` and the existing suite. MapLibre renders in the headless shell with default flags (spiked 2026-12-05).

## Interfaces

`map/data.js` is an ES module.

```
export const isConnected: boolean            // both config values non-empty
export async function listPins(): Pin[]      // all rows, created_at asc
export function photoUrl(path): string       // `${supabaseUrl}/storage/v1/object/public/pin-photos/${path}`
export async function currentUserId(): string | null   // from stored session; never signs in
export async function postPin({ lng, lat, quote, name, song, photo }): Pin
      // signs in anonymously if no session; shrinks + uploads photo to `${uid}/${uuid}.jpg`;
      // inserts; on insert failure removes the uploaded photo.
      // throws Error with .kind 'rate-limit' (DB message 'rate_limit') or 'failed'
export async function deletePin(pin): void   // row first, then photo if any
export async function searchSongs(term): Song[]
export async function searchPlaces(q): Place[]
export async function shrinkPhoto(file): Blob   // image/jpeg, long edge ≤ 1600, quality 0.82, via canvas (drops EXIF)

Pin   = { id, created_at, user_id, lng, lat, quote, name, photo_path,
          track_id, track_name, artist_name, preview_url, artwork_url }
Song  = { trackId, trackName, artistName, previewUrl, artworkUrl }   // artworkUrl = artworkUrl100
Place = { name, area, lng, lat }   // area = properties.city || county || state
```

`app.js` DOM hooks, used by the tests:

| Hook | What it is |
|---|---|
| `body[data-map="loading\|ready\|failed"]` | Map state |
| `#map` | Map container |
| `button.pin` | One per pin |
| `#memory` | `<aside>` memory panel |
| `#notice` | `role="status"` messages |
| `#addMemory` | Add button |
| `#pickBar` | Pick mode bar |
| `#postForm` | `<dialog>` holding the form |
| `#placeSearch` + `#placeResults` | `role="listbox"` |
| `#songSearch` + `#songResults` | Song search |
| `#quote`, `#name`, `#photo` | Form fields |

## Review Focus

1. **Script injection through pin text.** A quote such as `<img src=x onerror=alert(1)>` must render as literal text. Tested in Task 2.
2. **The client bypassing the rules.** A forged `created_at` to dodge the cap, a foreign `photo_path`, a non-Apple `preview_url`: the database rejects or overrides each. Tested in Task 6 (live).
3. **A service is down** (Photon, Apple, Supabase or the tiles). Each shows its own message, and nothing typed is lost. Tested in Tasks 1, 3, 4 and 5.
4. **A dead preview URL.** "Preview unavailable" shows and the rest of the panel works. Tested in Task 2.
5. **A deep link outside Batangas.** `map/#10/40.7/-74.0` is clamped into the bbox. Tested in Task 1.

## Test harness (`tests/map.js`, built in Task 1, extended by every task)

`tests/map.js` copies `tests/brand.js`: a `tasks` object of blocks, `node tests/map.js N` runs blocks ≤ N, and it prints `N/M map checks passed` and exits non-zero on failure.

`mapPage({ viewport, reducedMotion, connected = true, pins = [], fail = {}, geo })` launches the headless shell, registers routes, and opens `http://127.0.0.1:8765/map/`. It returns `{ browser, page, plays, db }`.

Routes:

- **The style URL** returns a fixture with:
  - a `background` layer;
  - a `water` fill layer from an inline GeoJSON polygon over the west half of the bbox (`120.55–121.0`).
  - With `fail.tiles`, it aborts instead.
- **`**/map/config.js`** returns `export default { supabaseUrl: 'https://test.supabase.co', supabaseKey: 'test-key' }` when `connected`. Otherwise it passes through.
- **Supabase REST** (`https://test.supabase.co/rest/v1/pins*`):
  - GET returns `db.pins`.
  - POST pushes the body with `id`, `user_id: 'user-1'` and `created_at`, and returns `[row]`.
  - DELETE removes the row and returns 204.
  - With `fail.post`, POST returns 500. With `fail.rate`, POST returns 400 `{code:'P0001', message:'rate_limit'}`.
- **`**/auth/v1/signup`** returns a session JSON with `user.id = 'user-1'`.
- **`**/storage/v1/object/**`** returns 200 `{ Key }` for uploads, deletes and public GETs (a 1×1 PNG).
- **iTunes** returns 2 fixture songs. With `fail.songs`, it returns 500.
- **Photon** returns 2 fixture features. With `fail.places`, it returns 500.
- **`https://audio-ssl.itunes.apple.com/**`** returns a 1s silent WAV generated in the test. URLs containing `dead`, or anything when `fail.audio`, return 404.

The init script wraps `HTMLMediaElement.prototype.play` and `.pause` to log `{ act, src }` into `window.__plays`. `plays()` reads that log.

Readiness: wait for `body[data-map="ready"]` or `"failed"`.

---

### Task 1: Map page shell in `map/`

**Files:**
- Create: `map/index.html`, `map/map.css`, `map/app.js`, `map/config.js`, `tests/map.js`
- Delete: `map.html`
- Modify:
  - `index.html`: capsule `href="map/"`, text "Pin your Batangas memory".
  - `tests/brand.js`: the map page check targets `map/` and expects `a[href="../index.html"]`. The promo check expects `href` `map/` and link name `/batangas memory/i`.
  - `css/style.css`: delete `.map-soon*`, since the placeholder is gone.

**Interfaces:**
- Produces: `body[data-map]`, `#map`, the URL hash `#zoom/lat/lng` (MapLibre `hash: true`), the palette applied on `load`, `#notice`, and the back link `a[href="../index.html"]` labelled "Barako Trails".
- Map setup:
  - `new maplibregl.Map({ container: 'map', style: STYLE_URL, maxBounds: BBOX, hash: true, attributionControl: { compact: true } })`.
  - If there is no hash, call `fitBounds(BBOX, { animate: false })`.
- Controls: `NavigationControl({ showCompass: false })` and `GeolocateControl`, both at bottom-right and sized to 44px in `map.css`.
- Geolocation outside the bbox: on `outofmaxbounds`, `#notice` shows the outside-Batangas copy.
- The palette is a `PALETTE` object of `{ layerId: { prop: value } }`, applied with `if (map.getLayer(id)) map.setPaintProperty(...)`:

  | Layers | Property and value |
  |---|---|
  | `background` | `background-color #FFFFFF` |
  | `water` | `fill-color #D9E4E8` |
  | `waterway` | `line-color #D9E4E8` |
  | `park`, `landcover_wood` | `fill-color #E6EDDF` |
  | `landuse_residential` | `fill-color #FAF7F2` |
  | `building` | `fill-color #F1ECE4` |
  | `highway_minor`, `highway_path` | `line-color #EDE6DC` |
  | `highway_major_inner`, `highway_motorway_inner` | `line-color #E8DCCB` |
  | `highway_major_casing`, `highway_motorway_casing` | `line-color rgba(92,74,63,0.35)` |
  | `label_village`, `label_town`, `label_city`, `label_city_capital` | `text-color #1E1512` |
  | `label_other`, `highway-name-*`, `water_name_*` | `text-color #5C4A3F` |

- Errors: a style or tile `error` before `load` sets `data-map="failed"`, and `#notice` shows the tiles-failed copy.
- A visually hidden `<h1>Batangas memory map</h1>`.

- [ ] **Step 1: Write the failing checks (block 1 of `tests/map.js`) and the harness, then update `tests/brand.js`**

```js
check('map page loads with no console errors')          // data-map === 'ready', consoleErrors []
check('map page is light only')                          // html has no data-theme, even with colorScheme 'dark'
check('back link goes home')                             // a[href="../index.html"] name /barako trails/i, ≥44px tall
check('map is white with Barako water')                  // canvas pixel east half ≈ rgb(255,255,255); west half ≈ rgb(217,228,232) (±6 per channel)
check('deep link outside Batangas is clamped')           // goto map/#10/40.7/-74.0 → hash lat in [13.45,14.25], lng in [120.55,121.45]
check('zoom and locate controls are 44px')               // .maplibregl-ctrl button boxes ≥44×44
check('locating outside Batangas says so')               // geo {latitude:40.7, longitude:-74}, click locate → #notice text = outside copy
check('tiles down shows a message')                      // fail.tiles → data-map 'failed', #notice = tiles copy
// brand.js: 'map page placeholder loads and links home' → `map/`, h1 /map/i, a[href="../index.html"]
// brand.js: promo link href 'map/', name /batangas memory/i
```

- [ ] **Step 2: Run the tests. Expected: FAIL, because `map/` doesn't exist and the brand checks fail on `map.html`.**
  Run: `node tests/map.js 1; node tests/brand.js`

- [ ] **Step 3: Implement the files listed above.** Delete `map.html` and every `.map-soon*` rule. Keep the base `.map-sprite*` rules, because the home capsule uses them.

- [ ] **Step 4: Run again. Expected: all of block 1 passes, and brand is 72/72.**
  Run: `node tests/map.js 1 && node tests/brand.js`

- [ ] **Step 5: Leave uncommitted.**

### Task 2: Pins, memory panel, player

**Files:**
- Create: `map/data.js`, with `isConnected`, `listPins`, `photoUrl` and `currentUserId` for now.
- Modify: `map/app.js`, `map/map.css`, `map/index.html`, `tests/map.js` (block 2).

**Interfaces:**
- Consumes: Task 1's `map` and `#notice`.
- Produces:
  - `renderPin(pin)`: a `maplibregl.Marker({ element: button.pin, anchor: 'bottom' })`.
  - The button's `aria-label` is `Memory: ${first 6 words of quote}… — ${track_name}`.
  - The button is an Ember-dark teardrop with an Espresso dot, and its hit box is ≥44px.
  - `openMemory(pin)` and `closeMemory()`.
  - One shared `const player = new Audio()`.

Behaviour:

- **Clicking a pin** fills `#memory` in this order, all via `textContent`:
  - the photo (`img` with `alt=""`) if `photo_path` is set;
  - the quote in Fraunces;
  - the name if set;
  - a song row with artwork, track, artist and a play/pause `button` (`aria-pressed`).

  Then, synchronously in the click handler: `player.src = preview_url; player.play().catch(() => setPlaying(false))`.
- **Player errors:** `player` `error` → the song row shows "Preview unavailable" and the button is hidden.
- **Opening another pin** swaps the `src`. **Closing** (the close button, Escape or a map click) calls `player.pause()` and hides `#memory`.
- **Panel layout:** on screens ≤640px, `#memory` is a bottom sheet (`max-height: 70svh`, safe-area padding). Above that, it's a 400px panel on the left. Under Reduce Motion it doesn't slide. Under Reduce Transparency it's solid Crema.
- **No pins:** a card shows the empty copy above `#addMemory`.
- **`!isConnected`:** no fetch, and `#addMemory` is replaced by the not-connected text.
- **`#addMemory`** exists as a button but is wired up in Task 4.

- [ ] **Step 1: Write the failing checks (block 2)**

```js
check('each pin is a labelled 44px button')            // pins:[A,B] → 2 button.pin, aria-label /^Memory: /, boxes ≥44
check('tapping a pin opens its memory and plays')      // click A → #memory visible, quote text, plays() last = {act:'play', src:A.preview_url}
check('another pin swaps the song')                    // click B → last play src B
check('closing stops the song')                        // Escape → #memory hidden, last act 'pause'
check('no sound before a tap')                         // fresh page, wait 1500 → plays() []
check('pin text renders as text')                      // quote '<img src=x onerror=window.__x=1>' → #memory img count (excluding photo) 0, window.__x undefined, text contains '<img'
check('dead preview says so')                          // preview_url contains 'dead' → song row text 'Preview unavailable'
check('memory is a bottom sheet on phones')            // 390 wide: #memory bottom == innerHeight, width == 390
check('memory is a side panel on desktop')             // 1440: #memory left 0..16, width ≈ 400
check('empty map invites the first pin')               // pins [] → empty copy visible
check('unconnected map still shows, cannot post')      // connected:false → data-map 'ready', not-connected text, no #addMemory
```

- [ ] **Step 2: Run. Expected: FAIL, because there are no `button.pin` elements and no `#memory`.**
  Run: `node tests/map.js 2`

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run. Expected: blocks 1–2 pass.**
  Run: `node tests/map.js 2`

### Task 3: Place search

**Files:**
- Modify: `map/data.js` (`searchPlaces`), `map/app.js`, `map/map.css`, `map/index.html`, `tests/map.js` (block 3).

**Interfaces:**
- Consumes: Task 1's `map` and `#notice`.
- Produces: `#placeSearch` (`role="combobox"`, `aria-controls="placeResults"`) and `#placeResults` (`role="listbox"`, options `role="option"`).

Behaviour:

- **The bar:** a floating glass bar at the top holds the back link and the search field. It's safe-area aware and solid under Reduce Transparency.
- **Typing:** ≥2 characters, debounced 300ms, calls `searchPlaces`. Results show each place's `name` and `area`.
- **Keyboard:** ↑/↓ moves the active option, Enter chooses it, Escape clears the list.
- **Choosing a place:** `flyTo({ center, zoom: 14 })`, or `jumpTo` under Reduce Motion. The list then closes.
- **Failure:** the list shows "Place search isn't responding. Try again." (my call, matching the song copy).

- [ ] **Step 1: Write the failing checks (block 3)**

```js
check('typing lists Batangas places')              // fill 'anilao' → 2 [role=option] with fixture names
check('choosing a place moves the map there')      // click option 1 → hash lat/lng within 0.01 of fixture
check('keyboard picks a place')                    // ArrowDown, Enter → hash moves
check('reduced motion jumps instead of flying')    // reducedMotion 'reduce' → hash updated within 100ms of choosing
check('place search down says so')                 // fail.places → listbox text matches /isn't responding/
```

- [ ] **Step 2: Run. Expected: FAIL, because there is no `#placeSearch`.**
  Run: `node tests/map.js 3`

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run. Expected: blocks 1–3 pass.**
  Run: `node tests/map.js 3`

### Task 4: Add flow: pick mode, form, song search

**Files:**
- Modify: `map/data.js` (`searchSongs`), `map/app.js`, `map/map.css`, `map/index.html`, `tests/map.js` (block 4).

**Interfaces:**
- Consumes: Task 2's `player`.
- Produces:
  - `#addMemory` enters pick mode.
  - `#pickBar` holds the hint, "Cancel" and "Use this spot".
  - `#postForm` is a `<dialog>` holding `#quote`, `#songSearch` + `#songResults`, `#photo` and `#name`, plus a submit button with "Post memory".
  - `chosen = { lng, lat, song }` holds the form state.

Behaviour:

- **Pick mode:**
  - `#addMemory` hides, and a fixed centre pin (CSS, not a marker) shows with `#pickBar`.
  - "Cancel" restores the normal view.
  - "Use this spot" stores `map.getCenter()` and calls `showModal()` on `#postForm`.
- **Quote field:** a `textarea`, `maxlength` 280, with a live count reading "n/280".
- **Song search:** debounced 300ms, calls `searchSongs` and shows ≤8 rows. Each row has:
  - a choose button with artwork, title and artist;
  - a preview button that plays through `player`.

  Choosing a row stores the song and shows it as the selection, with a "Change" button.
- **Posting is disabled** until the quote isn't blank and a song is chosen.
- **The dialog** is a bottom sheet on phones and centred on desktop. Escape or "Cancel" closes it and keeps whatever was typed until the page reloads.
- **Song search failure:** the song error copy shows in `#songResults`.
- **Fields:** `#photo` is `type=file accept="image/*"` and shows an `<img>` preview once a photo is chosen. `#name` has `maxlength` 40.

- [ ] **Step 1: Write the failing checks (block 4)**

```js
check('add enters pick mode')                       // click #addMemory → #pickBar visible, #addMemory hidden
check('cancel leaves pick mode')                    // Cancel → #pickBar hidden, #addMemory visible
check('use this spot opens the form')               // → dialog#postForm[open]
check('song search lists songs with artwork')       // fill #songSearch 'ben' → 2 rows, each img + title + artist
check('song preview plays from the form')           // click row preview → last play src fixture previewUrl
check('post waits for quote and song')              // submit disabled; quote only → disabled; + choose song → enabled
check('quote counts to 280')                        // type 10 chars → text '10/280'; maxlength 280
check('song search down says so')                   // fail.songs → #songResults text = song error copy
check('form controls are 44px')                     // every button/input in #postForm ≥44 tall
```

- [ ] **Step 2: Run. Expected: FAIL, because `#addMemory` does nothing yet.**
  Run: `node tests/map.js 4`

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run. Expected: blocks 1–4 pass.**
  Run: `node tests/map.js 4`

### Task 5: Posting and deleting

**Files:**
- Modify: `map/data.js` (`postPin`, `deletePin`, `shrinkPhoto`), `map/app.js`, `tests/map.js` (block 5).

**Interfaces:**
- Consumes: the form state from Task 4, and `renderPin`/`openMemory` from Task 2.
- Produces: the posting flow and the own-pin delete button.

Behaviour:

- **Submitting:**
  1. The button shows a busy state.
  2. Call `postPin`.
  3. On success:
     - close the dialog and reset the form;
     - call `renderPin(row)` and `openMemory(row)` (play may be refused; the panel then shows play);
     - `#notice` shows "Memory posted".
  4. On error: the dialog stays open with all fields kept, and an inline message shows the copy for `kind`: `'rate-limit'` gives the cap copy, anything else gives the post-failed copy.
- **`#memory` on your own pins** (`pin.user_id === await currentUserId()`) shows "Delete memory". It asks `confirm(copy)`, then calls `deletePin`, removes the marker and closes the panel.
- **`shrinkPhoto`:**
  1. `createImageBitmap(file)`.
  2. Scale so the long edge is ≤1600.
  3. Draw to a canvas, then `canvas.toBlob(res, 'image/jpeg', 0.82)`.

- [ ] **Step 1: Write the failing checks (block 5)**

```js
check('posting adds a pin and opens it')                // full flow → db.pins length 1, new button.pin, #memory shows quote, #notice 'Memory posted'
check('post sends no user id or timestamp')             // captured POST body has no user_id / created_at keys
check('photo is shrunk and stripped')                   // setInputFiles with 3000×2000 JPEG carrying an injected APP1 'Exif' segment (built in test) → uploaded body: starts FFD8, no 'Exif' bytes, decoded long edge 1600
check('failed post keeps everything typed')             // fail.post → dialog open, #quote value kept, post-failed copy shown
check('hourly cap says so')                             // fail.rate → cap copy
check('own pin can be deleted')                         // after posting, open it → 'Delete memory'; accept dialog → DELETE sent, pin gone
check('others\' pins show no delete')                    // pin with user_id 'someone-else' → no 'Delete memory'
```

- [ ] **Step 2: Run. Expected: FAIL, because submitting does nothing.**
  Run: `node tests/map.js 5`

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run. Expected: all map checks pass.**
  Run: `node tests/map.js`

### Task 6: Supabase rules, live check, docs

**Files:**
- Create: `map/schema.sql`, `tests/map-live.js`
- Modify: `README.md`, which gets the 4 setup steps from the spec, a features line and a moderation line.

**`schema.sql` requirements (the spec's data model, plus):**
- **Table `pins`:** the columns and checks from the spec.
  - Bbox: `lng between 120.55 and 121.45`, `lat between 13.45 and 14.25`.
  - `preview_url like 'https://audio-ssl.itunes.apple.com/%'`.
  - `artwork_url like 'https://%.mzstatic.com/%'`.
- **Trigger `before insert`:**
  - It sets `new.user_id := auth.uid()` and `new.created_at := now()`, so the client can't forge either.
  - It raises `'rate_limit'` when that user already has ≥5 pins in the past hour.
- **RLS:**
  - select is open `to anon, authenticated`;
  - insert is `to authenticated`, with check `photo_path is null or photo_path like auth.uid()::text || '/%'`;
  - delete is `to authenticated using (user_id = auth.uid())`.
- **Bucket `pin-photos`:** created with `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('pin-photos','pin-photos', true, 2097152, '{image/jpeg,image/webp}')`.
- **Storage policies:**
  - insert and delete `to authenticated` where `(storage.foldername(name))[1] = auth.uid()::text`;
  - read is public through the bucket's `public` flag.
- The script is idempotent where cheap (`create ... if not exists`, `drop policy if exists`).

**`tests/map-live.js`:**
- It reads `map/config.js`. If the values are empty, it prints `SKIP map-live: config.js not filled` and exits 0.
- Otherwise it uses `fetch` against the real project: two anonymous signups (users A and B), then the REST calls below.
- It deletes whatever it created at the end.

- [ ] **Step 1: Write the live checks**

```js
check('anyone can read pins')                       // GET without token → 200
check('reading needs no sign-in, posting does')     // POST without token → 401/403
check('a signed-in post goes live')                 // A posts valid pin → 201
check('forged timestamp and owner are overridden')  // A posts created_at 2000-01-01, user_id B → row has A's id, created_at ≈ now
check('pins outside Batangas are refused')          // lng 0 → 400
check('only Apple previews are accepted')           // preview_url 'https://evil.example/a.mp3' → 400
check('photos must sit in your own folder')         // photo_path 'B-id/x.jpg' by A → 400/403
check('sixth post in an hour is refused')           // A posts 5 more → last fails with message 'rate_limit'
check('you cannot delete someone else\'s pin')       // B deletes A's pin → 0 rows affected
```

- [ ] **Step 2: Run. Expected: `SKIP map-live: config.js not filled`, exit 0.** The real run happens after Kyle's setup. Record it in the ledger as pending.
  Run: `node tests/map-live.js`

- [ ] **Step 3: Write `schema.sql` and the README changes.**

- [ ] **Step 4: Run the full suite. Expected: everything passes, and map-live skips.**
  Run: `for t in structure layout state motion regression; do node tests/story-$t.js || exit 1; done; node tests/brand.js && node tests/map.js && node tests/map-live.js`

- [ ] **Step 5: Hand-off note to Kyle:** run the setup steps, fill in `config.js`, then run `node tests/map-live.js` and expect 9/9.
