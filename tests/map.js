/* Map page checks. `node tests/map.js` runs everything;
   `node tests/map.js N` runs only blocks 1–N. Every outside service is stubbed. */
const { chromium } = require('/Users/kylemasilang/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const { assert, check } = require('./helpers');

const EXECUTABLE = '/Users/kylemasilang/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const MAP_URL = 'http://127.0.0.1:8765/map/';
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const SUPA = 'https://test.supabase.co';
const upTo = Number(process.argv[2]) || Infinity;
const BBOX = { w: 120.55, s: 13.45, e: 121.45, n: 14.25 };

/* Fixture style: black background and black water over the west half, so the
   page's own palette has to recolour both. */
const STYLE = {
  version: 8,
  sources: {
    west: {
      type: 'geojson',
      data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[120.55, 13.45], [121.0, 13.45], [121.0, 14.25], [120.55, 14.25], [120.55, 13.45]]] } }
    }
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#000000' } },
    { id: 'water', type: 'fill', source: 'west', paint: { 'fill-color': '#000000' } }
  ]
};

const SONGS = [
  { trackId: 1, trackName: 'Maybe the Night', artistName: 'Ben&Ben', previewUrl: 'https://audio-ssl.itunes.apple.com/test/maybe.m4a', artworkUrl100: 'https://is1-ssl.mzstatic.com/test/maybe.jpg' },
  { trackId: 2, trackName: 'Kathang Isip', artistName: 'Ben&Ben', previewUrl: 'https://audio-ssl.itunes.apple.com/test/kathang.m4a', artworkUrl100: 'https://is1-ssl.mzstatic.com/test/kathang.jpg' }
];
const PLACES = [
  { type: 'Feature', geometry: { type: 'Point', coordinates: [121.1730543, 13.9057762] }, properties: { name: 'Anilao', county: 'Batangas' } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [120.9279593, 13.7607684] }, properties: { name: 'Anilao Proper', city: 'Mabini' } }
];

/* A pin row as the database returns it. */
let pinCount = 0;
function pin(extra = {}) {
  pinCount += 1;
  return {
    id: `pin-${pinCount}`, created_at: '2026-12-01T00:00:00Z', user_id: 'someone-else',
    lng: 120.8 + pinCount * 0.05, lat: 13.8, quote: `Sunset over the bay, number ${pinCount}, always`, name: null, photo_path: null,
    track_id: 1, track_name: 'Maybe the Night', artist_name: 'Ben&Ben',
    preview_url: `https://audio-ssl.itunes.apple.com/test/pin-${pinCount}.m4a`, artwork_url: 'https://is1-ssl.mzstatic.com/test/maybe.jpg',
    ...extra
  };
}

function silentWav(seconds = 1, rate = 8000) {
  const n = seconds * rate;
  const b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
}
const WAV = silentWav(30); // as long as an iTunes preview, so clips can seek inside it
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: 'user-1', role: 'authenticated', is_anonymous: true, exp: 4102444800 })}.sig`;

async function mapPage({
  viewport = { width: 1440, height: 900 }, reducedMotion = 'no-preference', colorScheme = 'light',
  connected = true, pins = [], fail = {}, geo, hash = '', userAgent
} = {}) {
  const browser = await chromium.launch({ executablePath: EXECUTABLE, headless: true });
  const context = await browser.newContext({
    viewport, reducedMotion, colorScheme, ...(userAgent ? { userAgent } : {}),
    ...(geo ? { geolocation: geo, permissions: ['geolocation'] } : {})
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  const db = { pins: pins.map((p) => ({ ...p })), posts: [], deletes: [], uploads: [], queries: [], photoLoads: [] };

  await page.addInitScript(() => {
    window.__plays = [];
    for (const act of ['play', 'pause']) {
      const orig = HTMLMediaElement.prototype[act];
      HTMLMediaElement.prototype[act] = function (...args) {
        window.__player = this;
        window.__plays.push({ act, src: this.src });
        return orig.apply(this, args);
      };
    }
  });
  await page.route(STYLE_URL, (r) => (fail.tiles ? r.abort() : r.fulfill({ json: STYLE })));
  await page.route('**/map/config.js', (r) => r.fulfill({
    contentType: 'text/javascript',
    body: connected ? `export default { supabaseUrl: '${SUPA}', supabaseKey: 'test-key' };` : `export default { supabaseUrl: '', supabaseKey: '' };`
  }));
  await page.route(`${SUPA}/rest/v1/pins*`, async (r) => {
    const req = r.request();
    const single = /vnd\.pgrst\.object/.test(req.headers().accept || '');
    if (req.method() === 'GET') db.queries.push(req.url());
    if (req.method() === 'GET') return fail.list ? r.fulfill({ status: 500, json: { message: 'boom' } }) : r.fulfill({ json: db.pins });
    if (req.method() === 'POST') {
      if (fail.post) return r.fulfill({ status: 500, json: { message: 'boom' } });
      if (fail.rate) return r.fulfill({ status: 400, json: { code: 'P0001', message: 'rate_limit', details: null, hint: null } });
      const rows = [].concat(req.postDataJSON());
      db.posts.push(...rows);
      const out = rows.map((b, i) => ({ id: `new-${db.pins.length + i}`, user_id: 'user-1', created_at: new Date().toISOString(), name: null, photo_path: null, ...b }));
      db.pins.push(...out);
      return r.fulfill({ status: 201, json: single ? out[0] : out });
    }
    if (req.method() === 'DELETE') {
      const id = (new URL(req.url()).searchParams.get('id') || '').replace('eq.', '');
      db.deletes.push(id);
      db.pins = db.pins.filter((p) => p.id !== id);
      return r.fulfill({ status: 204, body: '' });
    }
    return r.continue();
  });
  await page.route(`${SUPA}/auth/v1/**`, (r) => r.fulfill({ json: {
    access_token: TOKEN, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'refresh',
    user: { id: 'user-1', aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: '2026-12-05T00:00:00Z' }
  } }));
  await page.route(`${SUPA}/storage/v1/object/**`, (r) => {
    const req = r.request();
    if (req.method() === 'POST' || req.method() === 'PUT') {
      db.uploads.push({ url: req.url(), body: req.postDataBuffer() });
      return r.fulfill({ json: { Key: 'pin-photos/x', Id: 'x' } });
    }
    if (req.method() === 'DELETE') return fail.remove ? r.fulfill({ status: 400, json: { statusCode: '400', error: 'boom', message: 'boom' } }) : r.fulfill({ json: [] });
    db.photoLoads.push(req.url());
    if (/dead/.test(req.url())) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: 'image/png', body: PNG });
  });
  if (fail.lib) await page.route('https://cdn.jsdelivr.net/npm/@supabase/**', (r) => r.abort());
  await page.route('https://itunes.apple.com/search*', (r) => {
    if (fail.songs) return r.fulfill({ status: 500, body: '' });
    /* Apple sends iPhones and iPads asking for media=music off to the Music app. */
    const url = new URL(r.request().url());
    if (/iPhone|iPad/.test(r.request().headers()['user-agent']) && url.searchParams.get('media') === 'music') {
      return r.fulfill({ status: 301, headers: { location: `musics://mzstoreservices-st.itunes.apple.com${url.pathname}${url.search}`, 'access-control-allow-origin': '*' } });
    }
    return r.fulfill({ json: { resultCount: SONGS.length, results: SONGS } });
  });
  await page.route('https://photon.komoot.io/api/*', (r) => (fail.places ? r.fulfill({ status: 500, body: '' }) : r.fulfill({ json: { type: 'FeatureCollection', features: PLACES } })));
  await page.route('https://audio-ssl.itunes.apple.com/**', (r) => {
    if (fail.audio || /dead/.test(r.request().url())) return r.fulfill({ status: 404, body: '' });
    /* Byte ranges, as Apple's CDN serves them: without them the browser can't seek into a clip. */
    const range = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
    if (!range) return r.fulfill({ contentType: 'audio/wav', headers: { 'Accept-Ranges': 'bytes' }, body: WAV });
    const from = Number(range[1]);
    const to = range[2] ? Number(range[2]) : WAV.length - 1;
    return r.fulfill({ status: 206, contentType: 'audio/wav', headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${from}-${to}/${WAV.length}` }, body: WAV.subarray(from, to + 1) });
  });
  await page.route('https://*.mzstatic.com/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));

  await page.goto(MAP_URL + hash, { waitUntil: 'load' });
  await page.waitForSelector('body[data-map="ready"], body[data-map="failed"]', { timeout: 15000 });
  return { browser, page, consoleErrors, db, plays: () => page.evaluate(() => window.__plays) };
}

/* One screen pixel as [r, g, b], decoded in the page. */
async function pixel(page, x, y) {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }, png.toString('base64'));
}
const near = (a, b, tol = 6) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const hashView = (page) => page.evaluate(() => location.hash.slice(1).split('/').map(Number));

const tasks = {
  /* Map page shell */
  1: async (results) => {
    const m = await mapPage();
    const { page } = m;

    results.push(await check('map page loads with no console errors', async () => {
      assert.strictEqual(await page.getAttribute('body', 'data-map'), 'ready');
      assert.deepStrictEqual(m.consoleErrors, []);
    }));

    results.push(await check('back link goes home', async () => {
      const link = page.getByRole('link', { name: /barako trails/i });
      assert.strictEqual(await link.getAttribute('href'), '../index.html');
      assert.ok((await link.boundingBox()).height >= 44);
    }));

    results.push(await check('map is white with Barako water', async () => {
      const { width, height } = page.viewportSize();
      const west = await pixel(page, Math.round(width * 0.3), Math.round(height * 0.5));
      const east = await pixel(page, Math.round(width * 0.7), Math.round(height * 0.5));
      assert.ok(near(west, [217, 228, 232]), `west ${west}`);
      assert.ok(near(east, [255, 255, 255]), `east ${east}`);
    }));

    results.push(await check('zoom and locate controls are 44px', async () => {
      const boxes = await page.locator('.maplibregl-ctrl button').evaluateAll((els) =>
        els.filter((el) => el.offsetParent).map((el) => [el.className, el.offsetWidth, el.offsetHeight]));
      assert.ok(boxes.length >= 3, `only ${boxes.length} controls`);
      assert.deepStrictEqual(boxes.filter(([, w, h]) => w < 44 || h < 44), []);
    }));
    await m.browser.close();

    const dark = await mapPage({ colorScheme: 'dark' });
    results.push(await check('map page is light only', async () => {
      assert.strictEqual(await dark.page.evaluate(() => document.documentElement.dataset.theme), undefined);
    }));
    await dark.browser.close();

    const far = await mapPage({ hash: '#10/40.7/-74.0' });
    results.push(await check('deep link outside Batangas is clamped', async () => {
      const { width, height } = far.page.viewportSize();
      await far.page.mouse.move(width / 2, height / 2);
      await far.page.mouse.wheel(0, -200);
      await far.page.waitForTimeout(800);
      const [, lat, lng] = await hashView(far.page);
      assert.ok(lat >= BBOX.s && lat <= BBOX.n && lng >= BBOX.w && lng <= BBOX.e, `centre ${lat},${lng}`);
    }));
    await far.browser.close();

    const away = await mapPage({ geo: { latitude: 40.7, longitude: -74.0 } });
    results.push(await check('locating outside Batangas says so', async () => {
      await away.page.locator('.maplibregl-ctrl-geolocate').click();
      await away.page.waitForFunction(() => /outside Batangas/.test(document.getElementById('notice')?.textContent || ''), null, { timeout: 5000 });
      const text = await away.page.locator('#notice').textContent();
      assert.strictEqual(text.trim(), "You're outside Batangas, so the map stays here.");
    }));
    await away.browser.close();

    const down = await mapPage({ fail: { tiles: true } });
    results.push(await check('tiles down shows a message', async () => {
      assert.strictEqual(await down.page.getAttribute('body', 'data-map'), 'failed');
      assert.strictEqual((await down.page.locator('#notice').textContent()).trim(), "The map couldn't load. Check your connection and refresh.");
    }));
    results.push(await check('no add button without a map', async () => {
      assert.ok(await down.page.locator('#addMemory').isHidden(), 'Add your memory shows with no map');
    }));
    await down.browser.close();
  }
};

const lastPlay = async (m) => (await m.plays()).at(-1);
const pinButton = (page, text) => page.getByRole('button', { name: new RegExp(`^Memory: ${text}`) });

Object.assign(tasks, {
  /* Pins, memory panel, player */
  2: async (results) => {
    const THUMB = `data:image/png;base64,${PNG.toString('base64')}`;
    const A = pin({ quote: 'The water at Anilao was so clear we could see every fish', name: 'Kyle', photo_path: 'user-x/a.jpg', photo_thumb: THUMB });
    const B = pin({ quote: 'Lomi at midnight after the long drive home' });
    const m = await mapPage({ pins: [A, B] });
    const { page } = m;

    results.push(await check('map avatars use the thumbnail, never the full photo', async () => {
      assert.deepStrictEqual(m.db.photoLoads, []);
    }));

    results.push(await check('each pin is a labelled 44px button', async () => {
      const pins = await page.locator('button.pin').evaluateAll((els) => els.map((el) => [el.getAttribute('aria-label'), el.offsetWidth, el.offsetHeight]));
      assert.strictEqual(pins.length, 2);
      for (const [label, w, h] of pins) {
        assert.match(label, /^Memory: .+ — Maybe the Night$/);
        assert.ok(w >= 44 && h >= 44, `${label} ${w}x${h}`);
      }
    }));

    results.push(await check('tapping a pin opens its memory and plays', async () => {
      await pinButton(page, 'The water at Anilao').click();
      const memory = page.locator('#memory');
      assert.ok(await memory.isVisible(), 'memory hidden');
      const text = await memory.textContent();
      assert.ok(text.includes(A.quote) && text.includes('Kyle') && text.includes('Maybe the Night'), text);
      assert.deepStrictEqual(await lastPlay(m), { act: 'play', src: A.preview_url });
    }));

    results.push(await check('another pin swaps the song', async () => {
      await pinButton(page, 'Lomi at midnight').click();
      assert.strictEqual((await lastPlay(m)).src, B.preview_url);
      assert.ok((await page.locator('#memory').textContent()).includes(B.quote));
    }));

    results.push(await check('closing stops the song', async () => {
      await page.keyboard.press('Escape');
      assert.ok(await page.locator('#memory').isHidden(), 'memory still open');
      assert.strictEqual((await lastPlay(m)).act, 'pause');
    }));

    results.push(await check('newest memories load first, up to 1,000', async () => {
      const q = new URL(m.db.queries[0]).searchParams;
      assert.strictEqual(q.get('order'), 'created_at.desc');
      assert.strictEqual(q.get('limit'), '1000');
    }));

    results.push(await check('memory avatars show the photo, or a person when there is none', async () => {
      const avatar = (text) => pinButton(page, text).evaluate((el) => {
        const a = el.querySelector('.pin-avatar');
        const cs = getComputedStyle(a);
        return { round: cs.borderRadius === '50%' && a.offsetWidth === a.offsetHeight, img: a.querySelector('img')?.getAttribute('src') || null, person: Boolean(a.querySelector('svg')) };
      });
      const withPhoto = await avatar('The water at Anilao');
      assert.ok(withPhoto.round, 'photo avatar is not round');
      assert.strictEqual(withPhoto.img, THUMB);
      const without = await avatar('Lomi at midnight');
      assert.ok(without.round, 'person avatar is not round');
      assert.strictEqual(without.img, null);
      assert.ok(without.person, 'no person silhouette');
    }));

    results.push(await check('the spot picker is a pinpoint', async () => {
      const pick = await page.locator('.pick-pin').evaluate((el) => ({ svg: Boolean(el.querySelector('svg')), before: getComputedStyle(el, '::before').content }));
      assert.ok(!pick.svg && pick.before !== 'none', JSON.stringify(pick));
    }));

    results.push(await check('pins pass 3:1 against white', async () => {
      const ratio = await page.locator('button.pin .pin-avatar').first().evaluate((el) => {
        const [r, g, b] = getComputedStyle(el).borderTopColor.match(/\d+/g).map(Number);
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        return 1.05 / (0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) + 0.05);
      });
      assert.ok(ratio >= 3, ratio.toFixed(2));
    }));

    results.push(await check('escape in search keeps the memory open', async () => {
      await pinButton(page, 'Lomi at midnight').click();
      await page.fill('#placeSearch', 'anilao');
      await page.locator('#placeResults [role="option"]').first().waitFor();
      await page.keyboard.press('Escape');
      assert.ok(await page.locator('#placeResults').isHidden(), 'results still open');
      assert.ok(await page.locator('#memory').isVisible(), 'memory closed');
    }));
    await m.browser.close();

    const clipped = pin({ quote: 'The chorus hit as we reached Taal', clip_start: 12, clip_length: 8 });
    const lost = pin({ quote: 'A photo that went missing', photo_path: 'user-x/dead.jpg' });
    const c = await mapPage({ pins: [clipped, lost] });
    results.push(await check('a photo that will not load falls back to the person', async () => {
      const button = pinButton(c.page, 'A photo that went missing');
      await button.locator('img').waitFor({ state: 'detached', timeout: 5000 });
      assert.ok(await button.locator('.pin-avatar svg').count(), 'no person after the photo failed');
    }));
    results.push(await check('a memory plays only its chosen part', async () => {
      await pinButton(c.page, 'The chorus hit as we').click();
      await c.page.waitForFunction(() => window.__player && !window.__player.paused && window.__player.currentTime > 0, null, { timeout: 5000 });
      const at = await c.page.evaluate(() => window.__player.currentTime);
      assert.ok(at >= 12 && at < 14, `started at ${at}`);
      await c.page.evaluate(() => { window.__player.currentTime = 19.7; });
      await c.page.waitForFunction(() => window.__player.paused, null, { timeout: 3000 });
      const stop = await c.page.evaluate(() => window.__player.currentTime);
      assert.ok(stop < 20.6, `ran on to ${stop}`);
    }));
    await c.browser.close();

    const noLib = await mapPage({ fail: { lib: true } });
    results.push(await check('blocked Supabase script still shows the map', async () => {
      assert.strictEqual(await noLib.page.getAttribute('body', 'data-map'), 'ready');
      assert.ok(await noLib.page.getByText("Memories aren't connected yet").isVisible());
    }));
    await noLib.browser.close();

    const quiet = await mapPage({ pins: [pin()] });
    results.push(await check('no sound before a tap', async () => {
      await quiet.page.waitForTimeout(1500);
      assert.deepStrictEqual(await quiet.plays(), []);
    }));
    await quiet.browser.close();

    const evil = await mapPage({ pins: [pin({ quote: '<img src=x onerror="window.__x=1"> hello' })] });
    results.push(await check('pin text renders as text', async () => {
      await evil.page.locator('button.pin').click();
      await evil.page.waitForTimeout(300);
      const s = await evil.page.evaluate(() => ({
        x: window.__x,
        injected: document.querySelectorAll('#memory img[src="x"]').length,
        text: document.getElementById('memory').textContent
      }));
      assert.strictEqual(s.x, undefined);
      assert.strictEqual(s.injected, 0);
      assert.ok(s.text.includes('<img src=x'), s.text);
    }));
    await evil.browser.close();

    const dead = await mapPage({ pins: [pin({ preview_url: 'https://audio-ssl.itunes.apple.com/test/dead.m4a' })] });
    results.push(await check('dead preview says so', async () => {
      await dead.page.locator('button.pin').click();
      await dead.page.getByText('Preview unavailable').waitFor({ timeout: 5000 });
      assert.ok(await dead.page.locator('#memory').isVisible());
    }));
    await dead.browser.close();

    for (const [viewport, name] of [[{ width: 390, height: 844 }, 'bottom sheet on phones'], [{ width: 1440, height: 900 }, 'side panel on desktop']]) {
      const v = await mapPage({ viewport, reducedMotion: 'reduce', pins: [pin()] });
      results.push(await check(`memory is a ${name}`, async () => {
        await v.page.locator('button.pin').click();
        const box = await v.page.locator('#memory').boundingBox();
        if (viewport.width < 640) {
          assert.ok(Math.abs(box.y + box.height - 844) <= 1 && Math.abs(box.width - 390) <= 1, JSON.stringify(box));
        } else {
          assert.ok(box.x <= 16 && box.width >= 380 && box.width <= 420, JSON.stringify(box));
        }
      }));
      await v.browser.close();
    }

    const empty = await mapPage({ pins: [] });
    results.push(await check('empty map invites the first pin', async () => {
      assert.ok(await empty.page.getByText('No memories here yet. Be the first to pin one.').isVisible());
      assert.ok(await empty.page.locator('#addMemory').isVisible());
    }));
    await empty.browser.close();

    const down = await mapPage({ pins: [pin()], fail: { list: true } });
    results.push(await check('memories down says so', async () => {
      await down.page.waitForFunction(() => /couldn't load/.test(document.getElementById('notice').textContent));
      assert.strictEqual((await down.page.locator('#notice').textContent()).trim(), "Memories couldn't load. Check your connection and refresh.");
    }));
    await down.browser.close();

    const off = await mapPage({ connected: false });
    results.push(await check('unconnected map still shows, cannot post', async () => {
      assert.strictEqual(await off.page.getAttribute('body', 'data-map'), 'ready');
      assert.ok(await off.page.getByText("Memories aren't connected yet").isVisible());
      assert.strictEqual(await off.page.locator('#addMemory').count(), 0);
    }));
    await off.browser.close();
  }
});

const nearView = async (page, lat, lng) => {
  const [, la, ln] = await hashView(page);
  return Math.abs(la - lat) < 0.01 && Math.abs(ln - lng) < 0.01;
};

Object.assign(tasks, {
  /* Place search */
  3: async (results) => {
    const [anilao, proper] = PLACES.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
    const m = await mapPage();
    const { page } = m;

    results.push(await check('typing lists Batangas places', async () => {
      await page.fill('#placeSearch', 'anilao');
      await page.locator('#placeResults [role="option"]').nth(1).waitFor();
      const texts = await page.locator('#placeResults [role="option"]').allTextContents();
      assert.strictEqual(texts.length, 2);
      assert.ok(texts[0].includes('Anilao') && texts[0].includes('Batangas'), texts[0]);
      assert.ok(texts[1].includes('Anilao Proper') && texts[1].includes('Mabini'), texts[1]);
    }));

    results.push(await check('choosing a place moves the map there', async () => {
      await page.locator('#placeResults [role="option"]').first().click();
      await page.waitForFunction(() => document.getElementById('placeResults').hidden);
      await page.waitForTimeout(3500);
      assert.ok(await nearView(page, anilao.lat, anilao.lng), `hash ${await hashView(page)}`);
    }));

    results.push(await check('keyboard picks a place', async () => {
      await page.fill('#placeSearch', 'anilao proper');
      await page.locator('#placeResults [role="option"]').nth(1).waitFor();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      assert.strictEqual(await page.getAttribute('#placeSearch', 'aria-activedescendant'), await page.locator('#placeResults [role="option"]').nth(1).getAttribute('id'));
      await page.keyboard.press('Enter');
      await page.waitForTimeout(3500);
      assert.ok(await nearView(page, proper.lat, proper.lng), `hash ${await hashView(page)}`);
    }));

    results.push(await check('search bar controls are 44px', async () => {
      const boxes = await page.locator('.map-bar a, .map-bar input').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
      assert.ok(boxes.every((h) => h >= 44), `${boxes}`);
    }));
    await m.browser.close();

    const still = await mapPage({ reducedMotion: 'reduce' });
    results.push(await check('reduced motion jumps instead of flying', async () => {
      await still.page.fill('#placeSearch', 'anilao');
      await still.page.locator('#placeResults [role="option"]').first().click();
      await still.page.waitForTimeout(500);
      assert.ok(await nearView(still.page, anilao.lat, anilao.lng), `hash ${await hashView(still.page)}`);
    }));
    await still.browser.close();

    const phone = await mapPage({ viewport: { width: 390, height: 844 } });
    results.push(await check('search fits beside the back button on phones', async () => {
      const [back, input] = await Promise.all(['.map-back', '#placeSearch'].map((sel) => phone.page.locator(sel).boundingBox()));
      assert.ok(back.x + back.width <= input.x && input.width >= 200 && input.x + input.width <= 390, JSON.stringify({ back, input }));
      assert.ok(await phone.page.getByRole('link', { name: /barako trails/i }).isVisible());
    }));
    await phone.browser.close();

    const down = await mapPage({ fail: { places: true } });
    results.push(await check('place search down says so', async () => {
      await down.page.fill('#placeSearch', 'anilao');
      await down.page.waitForFunction(() => /isn't responding/.test(document.getElementById('placeResults').textContent));
      assert.ok(await down.page.locator('#placeResults').isVisible());
    }));
    await down.browser.close();
  }
});

async function openForm(page) {
  await page.locator('#addMemory').click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await page.locator('dialog#postForm[open]').waitFor();
}

async function chooseSong(page, n = 0) {
  await page.fill('#songSearch', 'ben');
  await page.locator('#songResults .song-choose').nth(1).waitFor();
  await page.locator('#songResults .song-choose').nth(n).click();
}

Object.assign(tasks, {
  /* Add flow: pick mode, form, song search */
  4: async (results) => {
    const m = await mapPage({ pins: [pin()] });
    const { page } = m;
    const submit = page.locator('#postForm button[type="submit"]');

    results.push(await check('add enters pick mode', async () => {
      await page.locator('#addMemory').click();
      assert.ok(await page.locator('#pickBar').isVisible(), 'no pick bar');
      assert.ok(await page.getByText('Move the map to your spot').isVisible());
      assert.ok(await page.locator('#addMemory').isHidden(), 'add button still showing');
    }));

    results.push(await check('cancel leaves pick mode', async () => {
      await page.locator('#pickBar').getByRole('button', { name: 'Cancel' }).click();
      assert.ok(await page.locator('#pickBar').isHidden());
      assert.ok(await page.locator('#addMemory').isVisible());
    }));

    results.push(await check('use this spot opens the form', async () => {
      await openForm(page);
      assert.strictEqual(await submit.textContent().then((t) => t.trim()), 'Post memory');
    }));

    results.push(await check('song search lists songs with artwork', async () => {
      await page.fill('#songSearch', 'ben');
      await page.locator('#songResults .song-choose').nth(1).waitFor();
      const rows = await page.locator('#songResults .song-choose').evaluateAll((els) => els.map((el) => [el.querySelectorAll('img').length, el.textContent]));
      assert.strictEqual(rows.length, 2);
      assert.ok(rows.every(([imgs, text]) => imgs === 1 && text.includes('Ben&Ben')), JSON.stringify(rows));
      assert.ok(rows[0][1].includes('Maybe the Night'));
    }));

    results.push(await check('song preview plays from the form', async () => {
      await page.getByRole('button', { name: 'Preview Maybe the Night' }).click();
      assert.deepStrictEqual(await lastPlay(m), { act: 'play', src: SONGS[0].previewUrl });
    }));

    results.push(await check('post waits for quote and song', async () => {
      assert.ok(await submit.isDisabled(), 'enabled with nothing');
      await page.fill('#quote', 'Sunrise at the lighthouse');
      assert.ok(await submit.isDisabled(), 'enabled without a song');
      await page.locator('#songResults .song-choose').first().click();
      assert.ok(await submit.isEnabled(), 'disabled with quote and song');
      assert.ok((await page.locator('#postForm').textContent()).includes('Maybe the Night'));
      await page.fill('#quote', '   ');
      assert.ok(await submit.isDisabled(), 'enabled with a blank quote');
    }));

    results.push(await check('the part sliders stay inside 30 seconds', async () => {
      const start = page.getByLabel(/starts at/i);
      const length = page.getByLabel(/plays for/i);
      assert.strictEqual(await start.inputValue(), '0');
      assert.strictEqual(await length.inputValue(), '30');
      await start.focus();
      await page.keyboard.press('End');
      assert.strictEqual(await start.inputValue(), '25');
      assert.strictEqual(await length.inputValue(), '5');
      const text = await page.locator('#postForm').textContent();
      assert.ok(text.includes('0:25') && text.includes('5 seconds'), text);
    }));

    results.push(await check('play this part starts at the chosen start', async () => {
      await page.getByRole('button', { name: 'Play this part' }).click();
      await page.waitForFunction(() => window.__player && !window.__player.paused && window.__player.currentTime > 0, null, { timeout: 5000 });
      const at = await page.evaluate(() => window.__player.currentTime);
      assert.ok(at >= 25 && at < 27, `started at ${at}`);
    }));

    results.push(await check('quote counts to 280', async () => {
      await page.fill('#quote', 'abcdefghij');
      assert.ok((await page.locator('#postForm').textContent()).includes('10/280'));
      assert.strictEqual(await page.getAttribute('#quote', 'maxlength'), '280');
      assert.strictEqual(await page.getAttribute('#name', 'maxlength'), '40');
    }));

    results.push(await check('name hint promises no name, not anonymity', async () => {
      assert.strictEqual(await page.getAttribute('#name', 'placeholder'), 'Leave blank to post without a name');
    }));

    results.push(await check('form controls are 44px', async () => {
      const small = await page.locator('#postForm').evaluate((form) => [...form.querySelectorAll('button, input, textarea')]
        .filter((el) => el.offsetParent)
        .map((el) => [el.id || el.className || el.tagName, el.getBoundingClientRect().height])
        .filter(([, h]) => h < 44));
      assert.deepStrictEqual(small, []);
    }));

    results.push(await check('escape closes the form and keeps what was typed', async () => {
      await page.keyboard.press('Escape');
      assert.strictEqual(await page.locator('dialog#postForm[open]').count(), 0);
      await openForm(page);
      assert.strictEqual(await page.inputValue('#quote'), 'abcdefghij');
      assert.ok(await submit.isEnabled(), 'song choice lost');
    }));
    await m.browser.close();

    const phone = await mapPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    results.push(await check('form is a bottom sheet on phones', async () => {
      await openForm(phone.page);
      const box = await phone.page.locator('#postForm').boundingBox();
      assert.ok(Math.abs(box.y + box.height - 844) <= 1 && Math.abs(box.width - 390) <= 1, JSON.stringify(box));
    }));
    await phone.browser.close();

    const iphone = await mapPage({
      viewport: { width: 390, height: 844 },
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
    });
    results.push(await check('song search works on an iPhone', async () => {
      await openForm(iphone.page);
      await iphone.page.fill('#songSearch', 'ben');
      await iphone.page.waitForFunction(() => document.querySelectorAll('#songResults .song-choose').length || /isn't responding/.test(document.getElementById('songResults').textContent));
      assert.strictEqual(await iphone.page.locator('#songResults .song-choose').count(), SONGS.length, await iphone.page.locator('#songResults').textContent());
    }));
    await iphone.browser.close();

    const down = await mapPage({ fail: { songs: true } });
    results.push(await check('song search down says so', async () => {
      await openForm(down.page);
      await down.page.fill('#songSearch', 'ben');
      await down.page.waitForFunction(() => /isn't responding/.test(document.getElementById('songResults').textContent));
      assert.strictEqual((await down.page.locator('#songResults').textContent()).trim(), "Song search isn't responding. Try again.");
    }));
    await down.browser.close();
  }
});

/* The JPEG inside an upload body, raw or multipart. */
function jpegIn(buf) {
  const start = buf.indexOf(Buffer.from([0xFF, 0xD8, 0xFF]));
  const end = buf.lastIndexOf(Buffer.from([0xFF, 0xD9])) + 2;
  return buf.subarray(start, end);
}

/* A 3000×2000 JPEG with an EXIF (APP1) segment spliced in after SOI. */
async function exifJpeg(page) {
  const bytes = await page.evaluate(async () => {
    const c = new OffscreenCanvas(3000, 2000);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#E07A3F';
    ctx.fillRect(0, 0, 3000, 2000);
    const jpeg = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer());
    const payload = [...new TextEncoder().encode('Exif'), 0, 0, 0x4D, 0x4D, 0, 0x2A, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0];
    const len = payload.length + 2;
    return [0xFF, 0xD8, 0xFF, 0xE1, len >> 8, len & 255, ...payload, ...jpeg.slice(2)];
  });
  return Buffer.from(bytes);
}

async function fillAndPost(page, { name = '', file, clip } = {}) {
  await openForm(page);
  await page.fill('#quote', 'Sunrise on Mt. Batulao with the whole barkada');
  await chooseSong(page);
  if (clip) {
    const [start, length] = clip;
    await page.focus('#clipStart');
    await page.keyboard.press('Home');
    for (let i = 0; i < start; i++) await page.keyboard.press('ArrowRight');
    await page.focus('#clipLength');
    await page.keyboard.press('Home');
    for (let i = 5; i < length; i++) await page.keyboard.press('ArrowRight');
  }
  if (name) await page.fill('#name', name);
  if (file) await page.setInputFiles('#photo', { name: 'big.jpg', mimeType: 'image/jpeg', buffer: file });
  await page.locator('#postForm button[type="submit"]').click();
}

Object.assign(tasks, {
  /* Posting and deleting */
  5: async (results) => {
    const other = pin({ quote: 'Bulalo in Tagaytay after the rain' });
    const m = await mapPage({ pins: [other] });
    const { page, db } = m;

    results.push(await check('posting adds a pin and opens it', async () => {
      await fillAndPost(page, { name: 'Ana' });
      await page.waitForFunction(() => document.getElementById('notice').textContent.includes('Memory posted'));
      assert.strictEqual(db.pins.length, 2);
      assert.strictEqual(await page.locator('button.pin').count(), 2);
      assert.strictEqual(await page.locator('dialog#postForm[open]').count(), 0);
      const text = await page.locator('#memory').textContent();
      assert.ok(text.includes('Sunrise on Mt. Batulao') && text.includes('Ana'), text);
      assert.deepStrictEqual([db.posts[0].clip_start, db.posts[0].clip_length], [0, 30]);
    }));

    results.push(await check('focus lands on the new memory after posting', async () => {
      assert.ok(await page.evaluate(() => document.activeElement?.matches('.memory-close')), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
    }));

    results.push(await check('post sends no user id or timestamp', async () => {
      const body = db.posts[0];
      assert.ok(!('user_id' in body) && !('created_at' in body), JSON.stringify(body));
      assert.ok(body.lng >= BBOX.w && body.lng <= BBOX.e && body.lat >= BBOX.s && body.lat <= BBOX.n, `${body.lng},${body.lat}`);
      assert.deepStrictEqual(
        [body.quote, body.name, body.photo_path, body.photo_thumb, body.track_id, body.track_name, body.artist_name, body.preview_url, body.artwork_url],
        ['Sunrise on Mt. Batulao with the whole barkada', 'Ana', null, null, 1, 'Maybe the Night', 'Ben&Ben', SONGS[0].previewUrl, SONGS[0].artworkUrl100]
      );
    }));

    results.push(await check('own pin can be deleted', async () => {
      const del = page.getByRole('button', { name: 'Delete memory' });
      await del.waitFor();
      let asked = '';
      page.once('dialog', (d) => { asked = d.message(); d.accept(); });
      await del.click();
      await page.waitForFunction(() => document.querySelectorAll('button.pin').length === 1);
      assert.strictEqual(asked, "Delete this memory? This can't be undone.");
      assert.deepStrictEqual(m.db.deletes, ['new-1']);
      assert.ok(await page.locator('#memory').isHidden());
    }));

    results.push(await check('others\' pins show no delete', async () => {
      await pinButton(page, 'Bulalo in Tagaytay').click();
      await page.waitForTimeout(300);
      assert.ok(await page.getByRole('button', { name: 'Delete memory' }).isHidden());
    }));

    results.push(await check('posting saves the chosen part of the song', async () => {
      await fillAndPost(page, { clip: [10, 8] });
      await page.waitForFunction(() => document.querySelectorAll('button.pin').length === 2);
      assert.deepStrictEqual([db.posts.at(-1).clip_start, db.posts.at(-1).clip_length], [10, 8]);
    }));
    await m.browser.close();

    const p = await mapPage();
    results.push(await check('photo is shrunk and stripped', async () => {
      const file = await exifJpeg(p.page);
      assert.ok(file.includes('Exif'), 'fixture lost its EXIF');
      await fillAndPost(p.page, { file });
      await p.page.waitForFunction(() => document.getElementById('notice').textContent.includes('Memory posted'));
      assert.strictEqual(p.db.uploads.length, 1);
      const jpeg = jpegIn(p.db.uploads[0].body);
      assert.ok(!jpeg.includes('Exif'), 'EXIF survived');
      const size = await p.page.evaluate(async (b64) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob());
        return [bmp.width, bmp.height];
      }, jpeg.toString('base64'));
      assert.deepStrictEqual(size, [1600, 1067]);
      assert.match(p.db.posts[0].photo_path, /^user-1\/[\w-]+\.jpg$/);
      assert.ok(p.db.uploads[0].url.endsWith(p.db.posts[0].photo_path), p.db.uploads[0].url);
    }));
    results.push(await check('a small square thumbnail is saved for the map avatar', async () => {
      const thumb = p.db.posts[0].photo_thumb;
      assert.match(thumb || '', /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/);
      assert.ok(thumb.length <= 16000, `${thumb.length} characters`);
      const size = await p.page.evaluate(async (url) => {
        const bmp = await createImageBitmap(await (await fetch(url)).blob());
        return [bmp.width, bmp.height];
      }, thumb);
      assert.deepStrictEqual(size, [96, 96]);
      assert.strictEqual(await p.page.locator('button.pin .pin-avatar img').getAttribute('src'), thumb);
    }));
    await p.browser.close();

    const stuck = await mapPage({ fail: { remove: true } });
    results.push(await check('failed photo removal keeps the memory and says so', async () => {
      await fillAndPost(stuck.page, { file: await exifJpeg(stuck.page) });
      await stuck.page.waitForFunction(() => document.getElementById('notice').textContent.includes('Memory posted'));
      stuck.page.once('dialog', (d) => d.accept());
      await stuck.page.getByRole('button', { name: 'Delete memory' }).click();
      await stuck.page.waitForFunction(() => /Couldn't delete/.test(document.getElementById('notice').textContent));
      assert.deepStrictEqual(stuck.db.deletes, [], 'row deleted while its photo stayed public');
      assert.strictEqual(await stuck.page.locator('button.pin').count(), 1);
      await stuck.page.waitForTimeout(4500);
      assert.strictEqual((await stuck.page.locator('#notice').textContent()).trim(), "Couldn't delete your memory. Try again.");
    }));
    await stuck.browser.close();

    const failed = await mapPage({ fail: { post: true } });
    results.push(await check('failed post keeps everything typed', async () => {
      await fillAndPost(failed.page, { name: 'Ana' });
      await failed.page.locator('.post-error').waitFor();
      assert.strictEqual((await failed.page.locator('.post-error').textContent()).trim(), "Couldn't post your memory. Check your connection and try again.");
      assert.strictEqual(await failed.page.locator('dialog#postForm[open]').count(), 1);
      assert.strictEqual(await failed.page.inputValue('#quote'), 'Sunrise on Mt. Batulao with the whole barkada');
      assert.strictEqual(await failed.page.inputValue('#name'), 'Ana');
      assert.ok(await failed.page.locator('#postForm button[type="submit"]').isEnabled());
    }));
    await failed.browser.close();

    const heic = await mapPage();
    results.push(await check('unreadable photo says so', async () => {
      await fillAndPost(heic.page, { file: Buffer.from('not really an image') });
      await heic.page.locator('.post-error').waitFor();
      assert.strictEqual((await heic.page.locator('.post-error').textContent()).trim(), "This photo can't be used. Choose a JPEG or PNG, or post without a photo.");
      assert.strictEqual(heic.db.posts.length, 0);
    }));
    await heic.browser.close();

    const capped = await mapPage({ fail: { rate: true } });
    results.push(await check('hourly cap says so', async () => {
      await fillAndPost(capped.page);
      await capped.page.locator('.post-error').waitFor();
      assert.strictEqual((await capped.page.locator('.post-error').textContent()).trim(), "You've posted 5 memories this hour. Try again later.");
    }));
    await capped.browser.close();
  }
});

(async () => {
  const results = [];
  for (const [n, run] of Object.entries(tasks)) {
    if (Number(n) <= upTo) await run(results);
  }
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} map checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})();
