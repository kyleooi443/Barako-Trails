/* Batangas memory map: everything on screen. Network and file work lives in data.js. */
import { currentUserId, deletePin, isConnected, listPins, photoUrl, postPin, searchPlaces, searchSongs } from './data.js';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const BBOX = [[120.55, 13.45], [121.45, 14.25]];

/* Barako colours over a mostly white map: [layer id pattern, paint]. */
const PALETTE = [
  [/^background$/, { 'background-color': '#FFFFFF' }],
  [/^water$/, { 'fill-color': '#D9E4E8' }],
  [/^waterway$/, { 'line-color': '#D9E4E8' }],
  [/^(park|landcover_wood)$/, { 'fill-color': '#E6EDDF' }],
  [/^landuse_residential$/, { 'fill-color': '#FAF7F2' }],
  [/^building$/, { 'fill-color': '#F1ECE4' }],
  [/^highway_(minor|path)$/, { 'line-color': '#EDE6DC' }],
  [/^highway_(major|motorway)_inner$/, { 'line-color': '#E8DCCB' }],
  [/^highway_(major|motorway)_casing$/, { 'line-color': 'rgba(92, 74, 63, 0.35)' }],
  [/^label_(village|town|city|city_capital)$/, { 'text-color': '#1E1512' }],
  [/^(label_other|highway-name-.+|water_name_.+)$/, { 'text-color': '#5C4A3F' }]
];

const COPY = {
  tilesDown: "The map couldn't load. Check your connection and refresh.",
  outside: "You're outside Batangas, so the map stays here.",
  pinsDown: "Memories couldn't load. Check your connection and refresh.",
  placesDown: "Place search isn't responding. Try again.",
  noPlaces: 'No places found in Batangas.',
  songsDown: "Song search isn't responding. Try again.",
  noSongs: 'No songs found.',
  posted: 'Memory posted',
  postFailed: "Couldn't post your memory. Check your connection and try again.",
  rateLimit: "You've posted 5 memories this hour. Try again later.",
  badPhoto: "This photo can't be used. Choose a JPEG or PNG, or post without a photo.",
  confirmDelete: "Delete this memory? This can't be undone.",
  deleteFailed: "Couldn't delete your memory. Try again."
};

/* Debounced search on an input: show(list) on results, show(null) when the
   query is too short, show(null, true) when the service fails. Stale replies are dropped. */
function liveSearch(input, fetcher, show) {
  let timer;
  let seq = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    const mine = ++seq;
    if (q.length < 2) {
      show(null);
      return;
    }
    timer = setTimeout(async () => {
      try {
        const found = await fetcher(q);
        if (mine === seq) show(found);
      } catch {
        if (mine === seq) show(null, true);
      }
    }, 300);
  });
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const moveTo = (view) => (reduceMotion.matches ? map.jumpTo(view) : map.flyTo(view));

const notice = document.getElementById('notice');
let noticeTimer;
/* Brief notes clear themselves; failures stay until the page reloads. */
function say(text, brief = false) {
  clearTimeout(noticeTimer);
  notice.textContent = text;
  if (brief) noticeTimer = setTimeout(() => { notice.textContent = ''; }, 4000);
}

/* Recolour the style before the first frame, so positron's greys never flash. */
function recolour(style) {
  for (const layer of style.layers) {
    const match = PALETTE.find(([pattern]) => pattern.test(layer.id));
    if (match) layer.paint = { ...layer.paint, ...match[1] };
  }
  return style;
}

let map;

/* ---- Player: one shared Audio, started only from a tap ---- */
const player = new Audio();
player.preload = 'none';
const memory = document.getElementById('memory');
const playButton = memory.querySelector('.memory-play');
const unavailable = memory.querySelector('.memory-unavailable');

function setPlaying(on) {
  playButton.setAttribute('aria-pressed', String(on));
  playButton.setAttribute('aria-label', on ? 'Pause song' : 'Play song');
}

/* The part of the preview that plays: a memory's chosen clip, or all of it. */
let part = { start: 0, end: Infinity };
const partOf = (pin) => ({ start: pin.clip_start ?? 0, end: (pin.clip_start ?? 0) + (pin.clip_length ?? 30) });

function play(url, newPart) {
  if (url) player.src = url;
  if (newPart) part = newPart;
  if (url || newPart || player.ended || player.currentTime >= part.end) player.currentTime = part.start;
  player.play().catch(() => setPlaying(false));
}

player.addEventListener('timeupdate', () => {
  if (player.currentTime >= part.end) player.pause();
});

player.addEventListener('play', () => setPlaying(true));
player.addEventListener('pause', () => setPlaying(false));
player.addEventListener('error', () => {
  playButton.hidden = true;
  unavailable.hidden = false;
});
playButton.addEventListener('click', () => (player.paused ? play() : player.pause()));

/* ---- Memory panel ---- */
let openPin = null;
let opener = null;
const deleteButton = memory.querySelector('.memory-delete');
const markers = new Map();
/* Default avatar: head and shoulders, cut off by the round frame. */
const PERSON = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">'
  + '<circle cx="20" cy="15" r="7.5"/><path d="M4 40c0-9.4 7.2-15.5 16-15.5S36 30.6 36 40z"/></svg>';

function openMemory(pin, button, fromKeyboard = false) {
  const photo = memory.querySelector('.memory-photo');
  photo.hidden = !pin.photo_path;
  if (pin.photo_path) photo.src = photoUrl(pin.photo_path);
  else photo.removeAttribute('src');
  memory.querySelector('.memory-quote').textContent = pin.quote;
  const name = memory.querySelector('.memory-name');
  name.hidden = !pin.name;
  name.textContent = pin.name ? `— ${pin.name}` : '';
  memory.querySelector('.memory-artwork').src = pin.artwork_url;
  memory.querySelector('.memory-track strong').textContent = pin.track_name;
  memory.querySelector('.memory-track span').textContent = pin.artist_name;
  playButton.hidden = false;
  unavailable.hidden = true;
  deleteButton.hidden = true;
  currentUserId().then((id) => {
    if (openPin === pin) deleteButton.hidden = !id || id !== pin.user_id;
  });

  document.querySelector('.pin.is-open')?.classList.remove('is-open');
  button?.classList.add('is-open');
  openPin = pin;
  opener = button;
  memory.hidden = false;
  if (fromKeyboard) memory.querySelector('.memory-close').focus({ preventScroll: true });
  play(pin.preview_url, partOf(pin));
}

function closeMemory() {
  if (!openPin) return;
  player.pause();
  memory.hidden = true;
  opener?.classList.remove('is-open');
  opener?.focus({ preventScroll: true });
  openPin = null;
  opener = null;
}

memory.querySelector('.memory-close').addEventListener('click', closeMemory);

deleteButton.addEventListener('click', async () => {
  const pin = openPin;
  if (!pin || !confirm(COPY.confirmDelete)) return;
  try {
    await deletePin(pin);
    closeMemory();
    markers.get(pin.id)?.remove();
    markers.delete(pin.id);
    document.querySelector('.map-empty').hidden = markers.size > 0;
  } catch {
    say(COPY.deleteFailed);
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMemory(); });

/* ---- Pins ---- */
const firstWords = (text, n = 6) => {
  const words = text.trim().split(/\s+/);
  return words.length > n ? `${words.slice(0, n).join(' ')}…` : words.join(' ');
};

function renderPin(pin) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pin';
  const avatar = document.createElement('span');
  avatar.className = 'pin-avatar';
  avatar.innerHTML = PERSON;
  if (pin.photo_path) {
    /* shortcut: markers load the full post photo (up to 1600px); past ~100 photo
       pins, upload a small thumbnail beside each photo and show that here. */
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.src = photoUrl(pin.photo_path);
    img.addEventListener('error', () => img.remove()); // the person shows through
    avatar.append(img);
  }
  button.append(avatar);
  button.setAttribute('aria-label', `Memory: ${firstWords(pin.quote)} — ${pin.track_name}`);
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    openMemory(pin, button, e.detail === 0); // detail 0: Enter or Space, not a pointer
  });
  markers.set(pin.id, new maplibregl.Marker({ element: button, anchor: 'center' }).setLngLat([pin.lng, pin.lat]).addTo(map));
  return button;
}

async function loadPins() {
  const actions = document.querySelector('.map-actions');
  if (!isConnected) {
    document.getElementById('addMemory').remove();
    actions.querySelector('.map-offline').hidden = false;
    return;
  }
  try {
    const pins = await listPins();
    pins.reverse().forEach(renderPin); // oldest first, so newer pins sit on top
    actions.querySelector('.map-empty').hidden = pins.length > 0;
  } catch {
    say(COPY.pinsDown);
  }
}

/* ---- Place search: a combobox over Photon results ---- */
const search = document.getElementById('placeSearch');
const placeList = document.getElementById('placeResults');
let places = [];
let active = -1;

function showPlaces(list, message = '') {
  places = list;
  active = -1;
  search.removeAttribute('aria-activedescendant');
  const items = list.map((place, i) => {
    const li = document.createElement('li');
    li.id = `place-${i}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', 'false');
    const name = document.createElement('strong');
    name.textContent = place.name;
    const area = document.createElement('span');
    area.textContent = place.area;
    li.append(name, area);
    li.addEventListener('click', () => choosePlace(i));
    return li;
  });
  if (message) {
    const li = document.createElement('li');
    li.className = 'place-message';
    li.setAttribute('role', 'option');
    li.setAttribute('aria-disabled', 'true');
    li.textContent = message;
    items.push(li);
  }
  placeList.replaceChildren(...items);
  placeList.hidden = items.length === 0;
  search.setAttribute('aria-expanded', String(items.length > 0));
}

function setActive(i) {
  const options = placeList.querySelectorAll('[id^="place-"]');
  if (!options.length) return;
  active = (i + options.length) % options.length;
  options.forEach((el, n) => {
    el.classList.toggle('is-active', n === active);
    el.setAttribute('aria-selected', String(n === active));
  });
  search.setAttribute('aria-activedescendant', options[active].id);
}

function choosePlace(i) {
  const place = places[i];
  if (!place) return;
  search.value = place.name;
  showPlaces([]);
  moveTo({ center: [place.lng, place.lat], zoom: 14 });
}

liveSearch(search, searchPlaces, (found, failed) => {
  if (failed) showPlaces([], COPY.placesDown);
  else showPlaces(found || [], found && !found.length ? COPY.noPlaces : '');
});

search.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    setActive(active + (e.key === 'ArrowDown' ? 1 : -1));
  } else if (e.key === 'Enter') {
    e.preventDefault();
    choosePlace(Math.max(active, 0));
  } else if (e.key === 'Escape') {
    e.stopPropagation(); // clear the list without closing an open memory
    showPlaces([]);
  }
});

/* ---- Add flow: pick a spot, then fill the form ---- */
const addButton = document.getElementById('addMemory');
const pickBar = document.getElementById('pickBar');
const pickPin = document.querySelector('.pick-pin');
const postForm = document.getElementById('postForm');
const form = postForm.querySelector('form');
const quote = document.getElementById('quote');
const count = form.querySelector('.post-count');
const songSearch = document.getElementById('songSearch');
const songList = document.getElementById('songResults');
const songChosen = form.querySelector('.song-chosen');
const photo = document.getElementById('photo');
const photoPreview = form.querySelector('.photo-preview');
const submit = form.querySelector('.post-submit');
const postError = form.querySelector('.post-error');
const nameInput = document.getElementById('name');
const chosen = { lng: 0, lat: 0, song: null };
const clipBox = form.querySelector('.song-clip');
const clipStart = document.getElementById('clipStart');
const clipLength = document.getElementById('clipLength');
const clipPart = () => ({ start: Number(clipStart.value), end: Number(clipStart.value) + Number(clipLength.value) });

/* Start and length share the 30-second preview, so the length gives way as the start moves on. */
function updateClip() {
  clipLength.max = String(30 - Number(clipStart.value)); // the browser clamps the value to fit
  const start = `0:${clipStart.value.padStart(2, '0')}`;
  const length = `${clipLength.value} seconds`;
  document.getElementById('clipStartOut').value = start;
  document.getElementById('clipLengthOut').value = length;
  clipStart.setAttribute('aria-valuetext', start);
  clipLength.setAttribute('aria-valuetext', length);
}

function resetClip() {
  clipStart.value = '0';
  updateClip();
  clipLength.value = '30';
  updateClip();
}

for (const range of [clipStart, clipLength]) {
  range.addEventListener('input', updateClip);
  range.addEventListener('change', () => { if (!player.paused) play(chosen.song.previewUrl, clipPart()); });
}
form.querySelector('.clip-play').addEventListener('click', () => play(chosen.song.previewUrl, clipPart()));

function setPicking(on) {
  pickBar.hidden = !on;
  pickPin.hidden = !on;
  addButton.hidden = on;
  if (on) {
    closeMemory();
    document.querySelector('.map-empty').hidden = true;
  }
}

const updateSubmit = () => { submit.disabled = !(quote.value.trim() && chosen.song); };

function showSongs(list, message = '') {
  const rows = (list || []).map((song) => {
    const li = document.createElement('li');
    li.className = 'song-row';
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.className = 'song-choose';
    const art = document.createElement('img');
    art.src = song.artworkUrl;
    art.alt = '';
    art.width = art.height = 44;
    const text = document.createElement('span');
    text.className = 'song-text';
    const title = document.createElement('strong');
    title.textContent = song.trackName;
    const artist = document.createElement('span');
    artist.textContent = song.artistName;
    text.append(title, artist);
    choose.append(art, text);
    choose.addEventListener('click', () => chooseSong(song));
    const preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'song-preview';
    preview.setAttribute('aria-label', `Preview ${song.trackName}`);
    preview.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
    preview.addEventListener('click', () => play(song.previewUrl, { start: 0, end: Infinity }));
    li.append(choose, preview);
    return li;
  });
  if (message) {
    const li = document.createElement('li');
    li.className = 'song-message';
    li.textContent = message;
    rows.push(li);
  }
  songList.replaceChildren(...rows);
}

function chooseSong(song) {
  chosen.song = song;
  player.pause();
  songChosen.querySelector('img').src = song.artworkUrl;
  songChosen.querySelector('strong').textContent = song.trackName;
  songChosen.querySelector('.song-text span').textContent = song.artistName;
  songChosen.hidden = false;
  songSearch.hidden = true;
  resetClip();
  clipBox.hidden = false;
  showSongs([]);
  updateSubmit();
}

songChosen.querySelector('.song-change').addEventListener('click', () => {
  chosen.song = null;
  player.pause();
  songChosen.hidden = true;
  clipBox.hidden = true;
  songSearch.hidden = false;
  songSearch.focus();
  updateSubmit();
});

liveSearch(songSearch, searchSongs, (found, failed) => {
  if (failed) showSongs([], COPY.songsDown);
  else showSongs(found, found && !found.length ? COPY.noSongs : '');
});

quote.addEventListener('input', () => {
  count.textContent = `${quote.value.length}/280`;
  updateSubmit();
});

photo.addEventListener('change', () => {
  if (photoPreview.src) URL.revokeObjectURL(photoPreview.src);
  const file = photo.files[0];
  photoPreview.hidden = !file;
  if (file) photoPreview.src = URL.createObjectURL(file);
  else photoPreview.removeAttribute('src');
});

addButton.addEventListener('click', () => setPicking(true));
pickBar.querySelector('.pick-cancel').addEventListener('click', () => setPicking(false));
pickBar.querySelector('.pick-use').addEventListener('click', () => {
  const { lng, lat } = map.getCenter();
  Object.assign(chosen, { lng, lat });
  setPicking(false);
  postForm.showModal();
});
postForm.querySelector('.post-close').addEventListener('click', () => postForm.close());
postForm.addEventListener('close', () => player.pause());
function resetForm() {
  form.reset();
  chosen.song = null;
  songChosen.hidden = true;
  clipBox.hidden = true;
  resetClip();
  songSearch.hidden = false;
  showSongs([]);
  count.textContent = '0/280';
  photo.dispatchEvent(new Event('change'));
  postError.hidden = true;
  updateSubmit();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  submit.textContent = 'Posting…';
  postError.hidden = true;
  try {
    const row = await postPin({
      lng: chosen.lng,
      lat: chosen.lat,
      quote: quote.value,
      name: nameInput.value,
      song: chosen.song,
      clip: { start: Number(clipStart.value), length: Number(clipLength.value) },
      photo: photo.files[0]
    });
    postForm.close();
    resetForm();
    document.querySelector('.map-empty').hidden = true;
    openMemory(row, renderPin(row), true); // focus the memory, not the hidden pick button
    say(COPY.posted, true);
  } catch (error) {
    postError.textContent = { 'rate-limit': COPY.rateLimit, photo: COPY.badPhoto }[error.kind] || COPY.postFailed;
    postError.hidden = false;
  } finally {
    submit.textContent = 'Post memory';
    updateSubmit();
  }
});

async function start() {
  let style;
  try {
    const res = await fetch(STYLE_URL);
    if (!res.ok) throw new Error(`style ${res.status}`);
    style = recolour(await res.json());
  } catch {
    document.body.dataset.map = 'failed';
    say(COPY.tilesDown);
    return;
  }

  map = new maplibregl.Map({
    container: 'map',
    style,
    bounds: BBOX,
    maxBounds: BBOX,
    hash: true,
    attributionControl: { compact: true }
  });

  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
  const locate = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } });
  locate.on('outofmaxbounds', () => say(COPY.outside));
  map.addControl(locate, 'bottom-right');

  map.on('click', closeMemory);
  map.on('load', () => {
    document.body.dataset.map = 'ready';
    loadPins();
  });
}

start();
