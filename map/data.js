/* Batangas memory map: network and file work. No DOM code lives here. */
import config from './config.js';

/* Also false when the supabase-js script is blocked: the map still works, posting doesn't. */
export const isConnected = Boolean(config.supabaseUrl && config.supabaseKey && window.supabase);

const sb = isConnected ? window.supabase.createClient(config.supabaseUrl, config.supabaseKey) : null;

/* shortcut: newest 1,000 pins, one HTML marker each; past ~300 pins switch to a
   clustered GeoJSON source, and past 1,000 page the query by map bounds. */
export async function listPins() {
  const { data, error } = await sb.from('pins').select('*').order('created_at', { ascending: false }).limit(1000);
  if (error) throw error;
  return data;
}

const BBOX = '120.55,13.45,121.45,14.25';

/* Apple's catalogue: 30-second previews, Philippine store so OPM shows up.
   No media=music: with it, Apple redirects iPhones and iPads to the Music app
   (musics://), which a web page can't follow. entity=song already means music. */
export async function searchSongs(term) {
  const query = new URLSearchParams({ term, entity: 'song', limit: 8, country: 'PH' });
  const res = await fetch(`https://itunes.apple.com/search?${query}`);
  if (!res.ok) throw new Error(`songs ${res.status}`);
  const { results } = await res.json();
  return results
    .filter((r) => r.previewUrl)
    .map(({ trackId, trackName, artistName, previewUrl, artworkUrl100 }) => ({ trackId, trackName, artistName, previewUrl, artworkUrl: artworkUrl100 }));
}

/* Photon place search, limited to Batangas. */
export async function searchPlaces(q) {
  const res = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ q, limit: 5, bbox: BBOX })}`);
  if (!res.ok) throw new Error(`places ${res.status}`);
  const { features } = await res.json();
  return features
    .filter((f) => f.properties.name)
    .map(({ geometry, properties: p }) => ({
      name: p.name,
      area: p.city || p.county || p.state || '',
      lng: geometry.coordinates[0],
      lat: geometry.coordinates[1]
    }));
}

export const photoUrl = (path) => `${config.supabaseUrl}/storage/v1/object/public/pin-photos/${path}`;

/* The id of this browser's anonymous user, if it has posted before. Never signs in. */
export async function currentUserId() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

/* Resize to 1600px on the long edge and re-encode as JPEG. Re-encoding drops
   all EXIF data, GPS included, so a photo can't reveal where it was taken. */
export async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  /* The map avatar's picture: a centred 96px square, a few KB, stored in the pin
     row itself so the map never downloads full photos. */
  const side = Math.min(bitmap.width, bitmap.height);
  const square = new OffscreenCanvas(96, 96);
  square.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 96, 96);
  bitmap.close();
  const thumbBlob = await square.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
  const thumb = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(thumbBlob);
  });
  return { jpeg: await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 }), thumb };
}

/* Signs this browser in anonymously on its first post. Throws an Error whose
   kind is 'photo' (the browser can't read it), 'rate-limit' (the hourly cap) or 'failed'. */
export async function postPin({ lng, lat, quote, name, song, clip, photo }) {
  const photos = sb.storage.from('pin-photos');
  let photoPath = null;
  let jpeg = null;
  let thumb = null;
  if (photo) {
    try {
      ({ jpeg, thumb } = await shrinkPhoto(photo));
    } catch (error) {
      throw Object.assign(new Error('photo unreadable', { cause: error }), { kind: 'photo' });
    }
  }
  try {
    let { data: { session } } = await sb.auth.getSession();
    if (!session) {
      const { data, error } = await sb.auth.signInAnonymously();
      if (error) throw error;
      session = data.session;
    }
    if (jpeg) {
      photoPath = `${session.user.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await photos.upload(photoPath, jpeg, { contentType: 'image/jpeg' });
      if (error) {
        photoPath = null;
        throw error;
      }
    }
    const { data, error } = await sb.from('pins').insert({
      lng, lat,
      quote: quote.trim(),
      name: name.trim() || null,
      photo_path: photoPath,
      photo_thumb: photoPath ? thumb : null,
      track_id: song.trackId,
      track_name: song.trackName,
      artist_name: song.artistName,
      preview_url: song.previewUrl,
      artwork_url: song.artworkUrl,
      clip_start: clip.start,
      clip_length: clip.length
    }).select().single();
    if (error) throw error;
    return data;
  } catch (error) {
    if (photoPath) await photos.remove([photoPath]).catch(() => {});
    throw Object.assign(new Error('post failed', { cause: error }), {
      kind: /rate_limit/.test(error?.message || '') ? 'rate-limit' : 'failed'
    });
  }
}

/* Photo first: if it can't be removed, the memory stays and nothing is left
   public without it. Removing an already-gone photo succeeds, so a retry works. */
export async function deletePin(pin) {
  if (pin.photo_path) {
    const { error } = await sb.storage.from('pin-photos').remove([pin.photo_path]);
    if (error) throw error;
  }
  const { error } = await sb.from('pins').delete().eq('id', pin.id);
  if (error) throw error;
}
