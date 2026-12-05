/* Live checks of the Supabase rules in map/schema.sql, run against the real
   project in map/config.js. Skips until config.js is filled in. Creates two
   anonymous users and a few pins, and deletes the pins it made. */
const fs = require('fs');
const path = require('path');
const { assert, check } = require('./helpers');

const config = fs.readFileSync(path.join(__dirname, '..', 'map', 'config.js'), 'utf8');
const URL = (config.match(/supabaseUrl:\s*'([^']*)'/) || [])[1];
const KEY = (config.match(/supabaseKey:\s*'([^']*)'/) || [])[1];

if (!URL || !KEY) {
  console.log('SKIP map-live: config.js not filled');
  process.exit(0);
}

const PREVIEW = 'https://audio-ssl.itunes.apple.com/itunes-assets/test/preview.m4a';
const ARTWORK = 'https://is1-ssl.mzstatic.com/image/thumb/test/100x100bb.jpg';
const pinBody = (extra = {}) => ({
  lng: 121.0, lat: 13.8, quote: 'map-live test pin', track_id: 1, track_name: 'Test', artist_name: 'Test',
  preview_url: PREVIEW, artwork_url: ARTWORK, ...extra
});

async function signUp() {
  const res = await fetch(`${URL}/auth/v1/signup`, {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}'
  });
  const body = await res.json();
  assert.ok(res.ok && body.access_token, `anonymous sign-in failed: ${res.status} ${JSON.stringify(body)}`);
  return { token: body.access_token, id: body.user.id };
}

/* No token: the apikey header alone makes the request anonymous. New
   sb_publishable_ keys aren't JWTs, so they don't go in Authorization. */
async function rest(method, query, { token, body } = {}) {
  const res = await fetch(`${URL}/rest/v1/pins${query}`, {
    method,
    headers: {
      apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=representation',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body && JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function upload(user, name, type, bytes) {
  const res = await fetch(`${URL}/storage/v1/object/pin-photos/${name}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${user.token}`, 'Content-Type': type },
    body: bytes
  });
  return res.status;
}

(async () => {
  const results = [];
  const A = await signUp();
  const B = await signUp();
  let first;

  results.push(await check('anyone can read pins', async () => {
    assert.strictEqual((await rest('GET', '?select=id&limit=1')).status, 200);
  }));

  results.push(await check('reading needs no sign-in, posting does', async () => {
    assert.ok([401, 403].includes((await rest('POST', '', { body: pinBody() })).status));
  }));

  results.push(await check('a signed-in post goes live', async () => {
    const res = await rest('POST', '', { token: A.token, body: pinBody() });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
    first = res.body[0];
  }));

  results.push(await check('forged timestamp and owner are overridden', async () => {
    const res = await rest('POST', '', { token: A.token, body: pinBody({ created_at: '2000-01-01T00:00:00Z', user_id: B.id }) });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
    const row = res.body[0];
    assert.strictEqual(row.user_id, A.id);
    assert.ok(Math.abs(Date.parse(row.created_at) - Date.now()) < 5 * 60 * 1000, row.created_at);
  }));

  results.push(await check('pins outside Batangas are refused', async () => {
    assert.strictEqual((await rest('POST', '', { token: A.token, body: pinBody({ lng: 0 }) })).status, 400);
  }));

  results.push(await check('only Apple previews are accepted', async () => {
    assert.strictEqual((await rest('POST', '', { token: A.token, body: pinBody({ preview_url: 'https://evil.example/a.mp3' }) })).status, 400);
    assert.strictEqual((await rest('POST', '', { token: A.token, body: pinBody({ artwork_url: 'https://evil.example/x.mzstatic.com/a.jpg' }) })).status, 400);
  }));

  results.push(await check('photos must sit in your own folder', async () => {
    for (const photo_path of [`${B.id}/0f0e0d0c-0000-4000-8000-000000000000.jpg`, `${A.id}/../${B.id}/x.jpg`]) {
      const res = await rest('POST', '', { token: A.token, body: pinBody({ photo_path }) });
      assert.ok([400, 401, 403].includes(res.status), `${photo_path} → ${res.status}`);
    }
  }));

  results.push(await check('photo uploads only go in your own folder', async () => {
    const jpeg = Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]);
    assert.ok((await upload(A, `${B.id}/x.jpg`, 'image/jpeg', jpeg)) >= 400, 'uploaded into another user\'s folder');
    const own = `${A.id}/0f0e0d0c-0000-4000-8000-000000000001.jpg`;
    assert.strictEqual(await upload(A, own, 'image/jpeg', jpeg), 200);
    await fetch(`${URL}/storage/v1/object/pin-photos`, {
      method: 'DELETE', headers: { apikey: KEY, Authorization: `Bearer ${A.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [own] })
    });
  }));

  results.push(await check('only JPEG or WebP photos under 2 MB', async () => {
    assert.ok((await upload(A, `${A.id}/x.png`, 'image/png', Buffer.from([0x89, 0x50]))) >= 400, 'PNG accepted');
    assert.ok((await upload(A, `${A.id}/big.jpg`, 'image/jpeg', Buffer.alloc(2 * 1024 * 1024 + 1))) >= 400, 'over 2 MB accepted');
  }));

  results.push(await check('sixth photo upload in an hour is refused', async () => {
    const jpeg = Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]);
    const names = Array.from({ length: 6 }, (_, i) => `${A.id}/0f0e0d0c-0000-4000-8000-00000000001${i}.jpg`);
    const statuses = [];
    for (const name of names) statuses.push(await upload(A, name, 'image/jpeg', jpeg));
    await fetch(`${URL}/storage/v1/object/pin-photos`, {
      method: 'DELETE', headers: { apikey: KEY, Authorization: `Bearer ${A.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: names })
    });
    assert.deepStrictEqual(statuses.slice(0, 5), [200, 200, 200, 200, 200], `${statuses}`);
    assert.ok(statuses[5] >= 400, `sixth upload → ${statuses[5]}`);
  }));

  results.push(await check('sixth post in an hour is refused', async () => {
    for (let i = 0; i < 3; i++) {
      assert.strictEqual((await rest('POST', '', { token: A.token, body: pinBody() })).status, 201, `post ${i + 3}`);
    }
    const sixth = await rest('POST', '', { token: A.token, body: pinBody() });
    assert.strictEqual(sixth.status, 400);
    assert.match(sixth.body.message, /rate_limit/);
  }));

  results.push(await check('the song part must fit inside the preview', async () => {
    assert.deepStrictEqual([first.clip_start, first.clip_length], [0, 30], 'old-style post did not default to the whole preview');
    for (const clip of [{ clip_start: 20, clip_length: 20 }, { clip_start: 26, clip_length: 4 }, { clip_start: 0, clip_length: 4 }]) {
      const res = await rest('POST', '', { token: B.token, body: pinBody(clip) });
      assert.strictEqual(res.status, 400, `${JSON.stringify(clip)} → ${res.status}`);
    }
    const ok = await rest('POST', '', { token: B.token, body: pinBody({ clip_start: 10, clip_length: 8 }) });
    assert.strictEqual(ok.status, 201, JSON.stringify(ok.body));
    assert.deepStrictEqual([ok.body[0].clip_start, ok.body[0].clip_length], [10, 8]);
  }));

  results.push(await check('thumbnails must be small JPEG data URLs', async () => {
    for (const photo_thumb of ['javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', `data:image/jpeg;base64,${'A'.repeat(16000)}`]) {
      const res = await rest('POST', '', { token: B.token, body: pinBody({ photo_thumb }) });
      assert.strictEqual(res.status, 400, `${photo_thumb.slice(0, 30)} → ${res.status}`);
    }
    const ok = await rest('POST', '', { token: B.token, body: pinBody({ photo_thumb: 'data:image/jpeg;base64,/9j/2wBDAA==' }) });
    assert.strictEqual(ok.status, 201, JSON.stringify(ok.body));
  }));

  results.push(await check('you cannot delete someone else\'s pin', async () => {
    const res = await rest('DELETE', `?id=eq.${first.id}`, { token: B.token });
    assert.deepStrictEqual(res.body, []);
    assert.strictEqual((await rest('GET', `?id=eq.${first.id}&select=id`)).body.length, 1);
  }));

  await rest('DELETE', `?user_id=eq.${A.id}`, { token: A.token });
  await rest('DELETE', `?user_id=eq.${B.id}`, { token: B.token });

  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} map-live checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((error) => {
  console.log('FAIL map-live -', error.message);
  process.exit(1);
});
