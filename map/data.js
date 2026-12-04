/* Batangas memory map: network and file work. No DOM code lives here. */
import config from './config.js';

export const isConnected = Boolean(config.supabaseUrl && config.supabaseKey);

const sb = isConnected ? window.supabase.createClient(config.supabaseUrl, config.supabaseKey) : null;

export async function listPins() {
  const { data, error } = await sb.from('pins').select('*').order('created_at');
  if (error) throw error;
  return data;
}

const BBOX = '120.55,13.45,121.45,14.25';

/* Apple's catalogue: 30-second previews, Philippine store so OPM shows up. */
export async function searchSongs(term) {
  const query = new URLSearchParams({ term, media: 'music', entity: 'song', limit: 8, country: 'PH' });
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
  bitmap.close();
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
}

/* Signs this browser in anonymously on its first post. Throws an Error whose
   kind is 'rate-limit' (the database's hourly cap) or 'failed'. */
export async function postPin({ lng, lat, quote, name, song, photo }) {
  const photos = sb.storage.from('pin-photos');
  let photoPath = null;
  try {
    let { data: { session } } = await sb.auth.getSession();
    if (!session) {
      const { data, error } = await sb.auth.signInAnonymously();
      if (error) throw error;
      session = data.session;
    }
    if (photo) {
      photoPath = `${session.user.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await photos.upload(photoPath, await shrinkPhoto(photo), { contentType: 'image/jpeg' });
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
      track_id: song.trackId,
      track_name: song.trackName,
      artist_name: song.artistName,
      preview_url: song.previewUrl,
      artwork_url: song.artworkUrl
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

/* Row first: if the database refuses, the photo stays with its memory. */
export async function deletePin(pin) {
  const { error } = await sb.from('pins').delete().eq('id', pin.id);
  if (error) throw error;
  if (pin.photo_path) await sb.storage.from('pin-photos').remove([pin.photo_path]);
}
