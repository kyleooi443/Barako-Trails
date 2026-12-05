/* Captures the real map app (map/) for the promo: each step of leaving a memory, at
   1920x1080 and 2x, plus where the cursor has to click. Memories are sample content at
   real places (the same spots the Blender shots track); songs are live iTunes results.
   Supabase is stubbed, so nothing is posted anywhere.

   node promo/capture/capture_ui.cjs   (with the site served on 127.0.0.1:8765) */
const fs = require('fs');
const path = require('path');
const { chromium } = require('/Users/kylemasilang/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, 'promo/assets/ui');
const AVATARS = path.join(ROOT, 'promo/assets/avatars');
const SITE = 'http://127.0.0.1:8765';
const SUPA = 'https://test.supabase.co';
const EXE = '/Users/kylemasilang/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell';

// id: [lng, lat, photo or null, quote, song search]
const MEMORIES = {
  anilao: [120.928, 13.760, 'gallery-anilao-sunset.jpg', 'Saw a sea turtle on our first dive', 'tadhana up dharma down'],
  lipa: [121.163, 13.941, 'food-kape.jpg', 'Kapeng barako with Lola every Sunday', 'kathang isip ben&ben'],
  taal: [120.923, 13.879, 'culture-heritage.jpg', 'Walked the old houses of Taal at dusk', 'buwan juan karlos'],
  volcano: [120.997, 14.010, 'gallery-taal-air.jpg', 'First time seeing the volcano up close', 'mundo iv of spades'],
  batangas: [121.058, 13.756, 'food-goto.jpg', 'Goto after the night shift', 'sana up dharma down'],
  laiya: [121.403, 13.670, 'dest-laiya.jpg', 'Laiya with the whole barkada', 'binibini zack tabudlo'],
  batulao: [120.803, 14.040, 'dest-batulao.jpg', 'Sunrise at the summit of Batulao', 'leaves ben&ben'],
  masasa: [120.875, 13.655, 'dest-masasa.jpg', 'Swam till the sun went down', 'pagtingin ben&ben'],
  nasugbu: [120.632, 14.068, null, 'Our first trip as a family', 'tadhana up dharma down'],
  tanauan: [121.150, 14.085, 'food-bulalo.jpg', 'Bulalo after the rain', 'kathang isip ben&ben'],
  calatagan: [120.632, 13.833, null, 'Fixed the boat with Tatay all afternoon', 'buwan juan karlos'],
  rosario: [121.205, 13.846, null, 'Where we got engaged', 'pagtingin ben&ben'],
  lobo: [121.212, 13.648, null, 'Quiet beach, loud cousins', 'leaves ben&ben'],
};
// The memory posted on camera: Lipa's, at 9 PM in the film. Lipa is left out of the sample pins so this is the only one there.
const POST = { id: 'lipa', quote: 'Kapeng barako with Lola every Sunday', photo: 'food-kape.jpg', song: 'ben&ben', pick: 'Kathang Isip' };
const VIEW = '#11.6/13.941/121.163'; // the map opens on Lipa, so "Use this spot" lands there

async function song(term) {
  const q = new URLSearchParams({ term, entity: 'song', limit: 1, country: 'PH' });
  const [r] = (await (await fetch(`https://itunes.apple.com/search?${q}`)).json()).results;
  return { track_id: r.trackId, track_name: r.trackName, artist_name: r.artistName, preview_url: r.previewUrl, artwork_url: r.artworkUrl100 };
}

/* Centre-cropped square JPEG of a site photo, drawn in the page (same origin, so the canvas is readable). */
const square = (page, file, size, quality) => page.evaluate(async ([src, size, quality]) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const side = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return c.toDataURL('image/jpeg', quality);
}, [`${SITE}/assets/images/${file}`, size, quality]);

const box = async (loc) => {
  const b = await loc.boundingBox();
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), cx: Math.round(b.x + b.width / 2), cy: Math.round(b.y + b.height / 2) };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(AVATARS, { recursive: true });
  const browser = await chromium.launch({ executablePath: EXE });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  await page.goto(`${SITE}/`);

  const pins = [];
  let n = 0;
  for (const [id, [lng, lat, photo, quote, term]] of Object.entries(MEMORIES)) {
    n += 1;
    const row = {
      id, created_at: `2026-12-0${(n % 5) + 1}T00:00:00Z`, user_id: 'someone', lng, lat, quote, name: null,
      photo_path: photo ? `sample/${photo}` : null, photo_thumb: photo ? await square(page, photo, 96, 0.8) : null,
      clip_start: 0, clip_length: 30, ...(await song(term))
    };
    pins.push(row);
    // Avatar picture for the tracked 3D shots: the same photo, sharper (192 px).
    if (photo) fs.writeFileSync(path.join(AVATARS, `${id}.jpg`), Buffer.from((await square(page, photo, 192, 0.9)).split(',')[1], 'base64'));
  }
  fs.writeFileSync(path.join(AVATARS, 'memories.json'), JSON.stringify(Object.fromEntries(pins.map((p) => [p.id, {
    quote: p.quote, track: p.track_name, artist: p.artist_name, artwork: p.artwork_url, photo: Boolean(p.photo_path)
  }])), null, 2));

  await page.route('**/map/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `export default { supabaseUrl: '${SUPA}', supabaseKey: 'sample' };` }));
  await page.route(`${SUPA}/rest/v1/pins*`, async (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: pins.filter((p) => p.id !== POST.id) });
    const body = r.request().postDataJSON();
    return r.fulfill({ status: 201, json: { id: 'posted', user_id: 'me', created_at: '2026-12-05T00:00:00Z', ...body } });
  });
  await page.route(`${SUPA}/auth/v1/**`, (r) => r.fulfill({ json: {
    access_token: 'x.eyJzdWIiOiJtZSJ9.x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r',
    user: { id: 'me', aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: '2026-12-05T00:00:00Z' }
  } }));
  await page.route(`${SUPA}/storage/v1/object/**`, (r) => {
    if (r.request().method() !== 'GET') return r.fulfill({ json: { Key: 'x' } });
    const file = decodeURIComponent(r.request().url().split('/').pop());
    let local = path.join(ROOT, 'assets/images', file);
    if (!fs.existsSync(local)) local = path.join(ROOT, 'assets/images', POST.photo); // the memory posted on camera
    return fs.existsSync(local) ? r.fulfill({ path: local, contentType: 'image/jpeg' }) : r.fulfill({ status: 404, body: '' });
  });

  const ui = {};
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 92 });

  await page.goto(`${SITE}/map/${VIEW}`);
  await page.waitForSelector('body[data-map="ready"]');
  await page.waitForTimeout(3500); // tiles and avatar photos
  ui.view = await page.evaluate(() => location.hash);
  ui.pins = {};
  for (const p of pins.filter((q) => q.id !== POST.id)) {
    const pin = page.locator(`button.pin[aria-label^="Memory: ${p.quote.split(' ').slice(0, 3).join(' ')}"]`).first();
    if (await pin.isVisible()) ui.pins[p.id] = await box(pin);
  }
  await shot('map');

  ui.add = await box(page.locator('#addMemory'));
  await page.locator('#addMemory').click();
  await page.waitForTimeout(400);
  ui.useSpot = await box(page.getByRole('button', { name: 'Use this spot' }));
  ui.pickPin = await box(page.locator('.pick-pin'));
  await shot('pick');

  await page.getByRole('button', { name: 'Use this spot' }).click();
  await page.locator('dialog#postForm[open]').waitFor();
  await page.fill('#quote', POST.quote);
  await page.waitForTimeout(500); // dialog entrance
  await shot('form');
  ui.form = await box(page.locator('#postForm'));
  ui.songSearch = await box(page.locator('#songSearch'));
  await page.fill('#songSearch', POST.song);
  await page.locator('#songResults .song-choose').nth(3).waitFor();
  await page.waitForTimeout(1200); // artwork
  ui.results = await box(page.locator('#songResults'));
  const chosen = page.locator('#songResults .song-choose').filter({ hasText: POST.pick }).first();
  ui.song = await box(chosen);
  await shot('search');

  await chosen.click();
  await page.waitForTimeout(300);
  ui.clipStart = await box(page.locator('#clipStart'));
  ui.clipLength = await box(page.locator('#clipLength'));
  ui.clipStartOut = await box(page.locator('#clipStartOut'));
  ui.clipLengthOut = await box(page.locator('#clipLengthOut'));
  ui.clipBox = await box(page.locator('.song-clip'));
  await shot('chosen');

  await page.focus('#clipStart');
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  await page.focus('#clipLength');
  await page.keyboard.press('Home');
  for (let i = 5; i < 18; i++) await page.keyboard.press('ArrowRight');
  await page.locator('#postForm').evaluate((el) => document.activeElement.blur());
  await page.waitForTimeout(200);
  await shot('part');

  await page.setInputFiles('#photo', path.join(ROOT, 'assets/images', POST.photo));
  await page.waitForTimeout(600);
  await page.locator('.post-submit').scrollIntoViewIfNeeded();
  ui.post = await box(page.locator('.post-submit'));
  await shot('photo');

  await page.locator('.post-submit').click();
  await page.waitForFunction(() => document.getElementById('notice').textContent.includes('Memory posted'));
  await page.waitForTimeout(1500);
  ui.posted = await box(page.locator('button.pin.is-open'));
  ui.memory = await box(page.locator('#memory'));
  await shot('posted');

  fs.writeFileSync(path.join(OUT, 'ui.json'), JSON.stringify(ui, null, 2));
  console.log(JSON.stringify({ view: ui.view, shots: fs.readdirSync(OUT) }));
  await browser.close();
})();
