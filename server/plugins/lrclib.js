const HEADERS = {
  'User-Agent': 'Sonora-Music/1.0 (https://github.com/sonora-music)',
  Accept: 'application/json',
};

function cleanQuery(str = '') {
  return str
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/feat\..*/i, '')
    .replace(/from\s+".*?"/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseLrc(lrc = '') {
  if (!lrc) return [];
  const lines = [];
  const re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/;
  for (const raw of lrc.split('\n')) {
    const m = raw.match(re);
    if (!m) continue;
    const min = Number(m[1]);
    const sec = Number(m[2]);
    const ms = m[3] ? Number(m[3].padEnd(3, '0')) : 0;
    const time = min * 60 + sec + ms / 1000;
    const text = m[4].trim();
    if (text) lines.push({ time, text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

export const lrclibPlugin = {
  id: 'lrclib',

  async getLyrics({ title, artist, album, duration }) {
    const cleanTitle = cleanQuery(title);
    const cleanArtist = cleanQuery((artist || '').split(',')[0]);
    const base = 'https://lrclib.net/api';

    // Try exact search first
    const params = new URLSearchParams({ track_name: cleanTitle });
    if (cleanArtist) params.set('artist_name', cleanArtist);
    if (album) params.set('album_name', cleanQuery(album));
    if (duration > 0) params.set('duration', String(Math.round(duration)));

    try {
      const res = await fetch(`${base}/get?${params.toString()}`, { headers: HEADERS });
      if (res.ok) {
        const d = await res.json();
        if (d.syncedLyrics || d.plainLyrics) {
          return {
            found: true,
            synced: Boolean(d.syncedLyrics),
            lines: d.syncedLyrics ? parseLrc(d.syncedLyrics) : d.plainLyrics.split('\n').filter(Boolean).map((text, i) => ({ time: i * 4, text })),
            plainLyrics: d.plainLyrics || '',
            source: d.syncedLyrics ? 'LRCLIB Synced' : 'LRCLIB Plain',
          };
        }
      }
    } catch {
      // Fallback to fuzzy search
    }

    // Fuzzy search fallback
    try {
      const q = encodeURIComponent(`${cleanTitle} ${cleanArtist}`.trim());
      const res = await fetch(`${base}/search?q=${q}`, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const list = await res.json();
      const match = (list || []).find((x) => x.syncedLyrics) || (list || []).find((x) => x.plainLyrics);
      if (match) {
        return {
          found: true,
          synced: Boolean(match.syncedLyrics),
          lines: match.syncedLyrics
            ? parseLrc(match.syncedLyrics)
            : match.plainLyrics.split('\n').filter(Boolean).map((text, i) => ({ time: i * 4, text })),
          plainLyrics: match.plainLyrics || '',
          source: match.syncedLyrics ? 'LRCLIB Synced' : 'LRCLIB Plain',
        };
      }
    } catch {
      // Handled below
    }

    return { found: false, synced: false, lines: [], plainLyrics: '', source: 'LRCLIB' };
  },

  async healthCheck(mirror = 'https://lrclib.net/api') {
    const start = Date.now();
    try {
      const res = await fetch(`${mirror}/search?q=believer`, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, latencyMs: Date.now() - start, mirror };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, mirror, error: err.message };
    }
  },
};
