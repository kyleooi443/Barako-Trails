# Batangas memory map: design

Status: draft for review, 2026-12-05.

## Intent

`map.html` becomes a shared map of Batangas where visitors leave memories. Each
memory is pinned to a spot in the province. It holds a quote, a song and,
optionally, a photo. Anyone who taps a pin sees the memory and hears its song.
The home page's "New / Explore the Batangas map" capsule leads here.

Why: the rest of Barako Trails tells visitors about Batangas. The map lets them
answer back, and turns the site from a brochure into a place people add to.

## Goals

- A white, Google-Maps-like map of Batangas: smooth pan and zoom, a floating
  search box, teardrop pins, and a place sheet that opens on tap. It feels like
  Google Maps but has none of Google's name or logo.
- Any visitor can post with no sign-in step. A post goes live at once.
- A post has a spot, a quote and a song. A photo and a display name are
  optional.
- The song comes from a search inside the form and plays as a 30-second
  preview.
- Tapping a pin opens its memory and starts its song. Opening another pin or
  closing the sheet stops it.
- Everyone sees every pin.

## Non-goals (v1)

- Sign-in screens, profiles, comments, likes, editing a posted memory.
- An approval queue or a report button. Moderation happens in the Supabase
  dashboard.
- Full-length songs, uploaded audio, Spotify or YouTube.
- A dark map. The map page is light-only in v1.
- Pin clustering. That can come later, once there are hundreds of pins.

## Anti-goals

- Anything that needs a credit card or a billing account.
- Pins outside Batangas.
- Photos that leak where they were taken, through EXIF GPS data.
- Sound that starts without a tap.
- A build step. The site stays plain HTML/CSS/JS on GitHub Pages.

## Constraints

- Static hosting: GitHub Pages deploys from `kyle-branch`. No server code of our
  own.
- Apple HIG rules apply across the site:
  - 44px tap targets.
  - 12px minimum text, 17px body text on phones.
  - 4.5:1 contrast.
  - Safe areas.
  - Reduce Motion and Reduce Transparency.
- Libraries load from a CDN at a pinned version, with no bundler.
- Tests follow the repo's pattern: Node scripts using Playwright under `tests/`.
  Network calls to Supabase, Apple, Photon and the tiles are stubbed with
  `page.route`, so tests run offline and never touch the real project.
- Kyle commits and pushes. The builder never does.

## Approaches considered

| | Map | Data | Trade-off |
|---|---|---|---|
| **A (chosen)** | MapLibre GL JS + OpenFreeMap vector tiles | Supabase (Postgres, Storage, Auth) | Closest to Google Maps without a card. Every layer can be recoloured. Free Supabase projects pause after 7 idle days and are restored with one click. |
| B | Google Maps JS API, styled | Firebase | The genuine look and Google place search. Both need a billing account with a card, and an abused key bills that card. |
| C | Leaflet + CARTO raster tiles | Supabase | Simplest library. The tiles are flat images that can't be recoloured, so it feels less like Google Maps. |

Kyle chose A.

## Decided with Kyle

- Shared wall: everyone sees every pin.
- Anyone can post, with no visible sign-in. Posts go live straight away.
- Songs are found by an in-form search and play as 30-second previews.
- A real map in Barako colours, mostly white, as close to Google Maps as
  possible.
- MapLibre + Supabase.

## Design

### Services (all verified from a browser origin on 2026-12-05, all `Access-Control-Allow-Origin: *`)

- **Tiles:**
  - Source: `https://tiles.openfreemap.org/styles/positron`.
  - The style has 55 layers. It is recoloured at load with `setPaintProperty`.
  - No key is needed.
- **Song search:**
  - Endpoint: `https://itunes.apple.com/search?term=<q>&media=music&entity=song&limit=8&country=PH`.
  - Each result carries `trackId`, `trackName`, `artistName`, `previewUrl` and
    `artworkUrl100`.
  - The PH catalogue includes OPM (e.g. Ben&Ben).
- **Place search:**
  - Endpoint: `https://photon.komoot.io/api/?q=<q>&limit=5&bbox=120.55,13.45,121.45,14.25`.
  - It returns GeoJSON points.
  - Requests are debounced to stay within fair use.
- **Data:**
  - A Supabase project that Kyle creates on the free tier.
  - The site reads its URL and publishable (anon) key from `js/map-config.js`.
  - Row Level Security makes a public key safe to ship.

### Identity without sign-in

When someone posts for the first time, the page calls
`supabase.auth.signInAnonymously()`. Visitors see no sign-in, but each browser
gets a stable user id. That id gives us three things:

- an hourly posting cap per browser;
- "Delete" on your own pins, from the same browser;
- Supabase's own limit of 30 anonymous sign-ins per hour per IP.

Just viewing never signs anyone in. Supabase keeps the session in
`localStorage`. A pin counts as yours when its `user_id` matches the session's
user id, which is how "Delete" knows when to show.

Anonymous sign-ins must be switched on in the Supabase dashboard (Auth,
Providers).

### Data model (`supabase/schema.sql`, pasted by Kyle into the SQL editor)

Table `pins`:

| Column | Type | Rule |
|---|---|---|
| `id` | uuid pk | `gen_random_uuid()` |
| `created_at` | timestamptz | `now()` |
| `user_id` | uuid | `auth.uid()`, references `auth.users` |
| `lng`, `lat` | double precision | inside the Batangas bbox, enforced by a check |
| `quote` | text | 1–280 characters, required |
| `name` | text | ≤ 40 characters, optional |
| `photo_path` | text | optional, a path in the `pin-photos` bucket |
| `track_id` | bigint | required |
| `track_name`, `artist_name`, `preview_url`, `artwork_url` | text | required |

Policies and limits:

- **RLS on `pins`:**
  - Anyone can select.
  - Signed-in users, including anonymous ones, insert with `user_id = auth.uid()`.
  - Users delete only rows where `user_id = auth.uid()`.
- **Posting cap:** a trigger rejects a sixth pin from the same `user_id` within
  one hour. The cap of 5 per hour is my call.
- **Bucket `pin-photos`:**
  - Public read.
  - Inserts are allowed only under the folder `<auth.uid()>/`.
  - `file_size_limit` is 2 MB.
  - Allowed MIME types are `image/jpeg` and `image/webp`.
  - Owners can delete their own files.

### Photos

Before upload, the page resizes the photo to at most 1600px on the long edge and
re-encodes it as JPEG (quality ~0.82) through a canvas. Re-encoding drops all
EXIF data, including GPS, so a photo can't reveal where it was taken.

### Map page layout (light only)

`map.html` loads `css/style.css` but leaves out the theme script, so
`html[data-theme]` is never set and the dark tokens never apply.

```
┌───────────────────────────────────────────┐
│ [‹ Barako Trails] [ 🔍 Search Batangas  ] │  floating glass bar, safe-area aware
│                                       [+] │
│        ● (Ember teardrop pins)        [−] │  zoom + "my location"
│                  ●                    [◎] │
│      ●                                    │
│            [ ＋ Add your memory ]          │  Ember pill, bottom centre
└───────────────────────────────────────────┘
```

**Map**
- The map fills the screen.
- It is limited to Batangas with `maxBounds` and opens fitted to the province.
- Palette, set by my call and tunable when built:
  - land and background are white;
  - minor roads are white with light grey casing;
  - major roads are Oat (`#E8DCCB`) with a Bean (`#5C4A3F`) hairline casing;
  - water is a pale blue-grey (around `#D9E4E8`), because the palette has no
    blue and water must read as water;
  - parks are a pale sage;
  - labels are Bean, and place names are Espresso (`#1E1512`).

**Pins**
- Each pin is a MapLibre HTML `Marker` holding a `<button>`.
- It is a teardrop in Ember-dark (`#E07A3F`) with an Espresso dot.
- Its `aria-label` reads "Memory: <first words of quote> — <song>".
- Its hit area is 44px.
- HTML markers keep pins keyboard- and VoiceOver-reachable, which is why
  clustering is out of v1. A `shortcut:` comment notes switching to a clustered
  source past roughly 300 pins.

**Search**
- Search uses Photon, limited to the Batangas bbox.
- Results appear as a listbox under the bar.
- Choosing one flies the map there, or jumps there under Reduce Motion.

**My location**
- It uses browser geolocation.
- If the visitor is outside Batangas, a message says so and the map stays put.

**Back**
- "‹ Barako Trails" links to `index.html`.

### Memory sheet (tap a pin)

- On phones it is a bottom sheet. On desktop it is a 400px panel on the left.
- Contents, in order:
  - the photo, if any;
  - the quote in Fraunces;
  - the name, if any;
  - a song row with artwork, title and artist, and a play/pause button.
- Opening the sheet starts the song. The tap is the user gesture that browsers
  require.
- Only one song plays at a time. Opening another pin swaps the song. Closing
  the sheet stops it.
- On your own pins, a "Delete memory" button sits at the bottom. It asks for
  confirmation, then deletes the row and the photo.
- If the preview fails to load, the row reads "Preview unavailable" and the
  rest of the sheet still works.

### Posting flow

1. "Add your memory" puts the map in pick mode: a fixed centre pin and the hint
   "Move the map to your spot". The bottom row shows "Cancel" and "Use this
   spot".
2. "Use this spot" opens the form sheet:
   - **Quote:** required, a textarea with a live count out of 280.
   - **Song:** required. A search field returns up to 8 rows, each with artwork,
     title, artist and a preview button. Choosing a row pins it as the
     selection.
   - **Photo:** optional, a file input that accepts images and shows a preview
     once chosen.
   - **Name:** optional, "Shown as" up to 40 characters, left blank to stay
     anonymous.
   - **Post:** "Post memory".
3. When posting succeeds, the sheet closes, the new pin drops in and its memory
   sheet opens. The button wording stays consistent: "Post memory" → "Memory
   posted".
4. Errors say what happened and keep everything typed:
   - "Couldn't post your memory. Check your connection and try again."
   - The hourly cap: "You've posted 5 memories this hour. Try again later."
   - A failed song search: "Song search isn't responding. Try again."

### Empty and failure states

- **No pins yet:** a small card reads "No memories here yet. Be the first to pin
  one." It sits above the add button.
- **`js/map-config.js` not filled in:** the map still shows, and the add button
  is replaced by "Memories aren't connected yet". This keeps the page usable
  before Kyle sets up Supabase.
- **Tiles fail:** a message on a plain background reads "The map couldn't
  load. Check your connection and refresh."

### Home page

- The capsule keeps "New". Its wording changes to "Pin your Batangas memory"
  (my call).
- The capsule still links to `map.html`. The placeholder page is replaced.

### Accessibility and motion

- Every control meets the HIG list above.
- Sheets trap focus and close on Escape.
- Under Reduce Motion, `flyTo` becomes `jumpTo`, sheets appear without sliding
  and pins don't drop.
- Under Reduce Transparency, the floating bar and sheets turn solid Crema.

### Setup Kyle does once (documented in README)

1. Create a free Supabase project.
2. Paste `supabase/schema.sql` into the SQL editor and run it.
3. Turn on Auth → Providers → Anonymous sign-ins.
4. Copy the project URL and publishable key into `js/map-config.js`.

### Moderation

Kyle removes a bad memory in the Supabase dashboard. He deletes the row in the
Table editor, then deletes its photo in Storage.

## Risks

- **Spam or abuse from anonymous posting.** Mitigated by:
  - the hourly cap;
  - the IP limit on anonymous sign-ins;
  - the photo size and type limits;
  - dashboard deletion.

  If that isn't enough, upgrade to Cloudflare Turnstile on anonymous sign-in,
  which Supabase supports.
- **Free-tier pause.** The project pauses after 7 idle days and is restored with
  one click in the dashboard. Worth checking before a demo or grading.
- **No uptime promise.** Apple preview URLs can change, and OpenFreeMap and
  Photon are free community services with no SLA. Each failure has its own
  message, so the page degrades rather than breaks.

## My calls (Kyle to check)

- Display name optional, quote capped at 280, posting capped at 5 per hour.
- Invisible anonymous sign-in, which also gives delete-your-own-pin.
- Photos resized to 1600px and stripped of EXIF.
- No clustering in v1; HTML button markers instead, for accessibility.
- Light-only map page.
- Map palette as listed, with pale blue-grey water.
- Home capsule wording "Pin your Batangas memory".

## Left to the builder

- Exact layer-to-colour mapping in the OpenFreeMap style.
- Debounce timings, sheet animation curves and the pin drop animation.
- CDN choice and the pinned versions of MapLibre GL JS and `@supabase/supabase-js`.
- How the test fixtures stub the style, tiles and APIs.
