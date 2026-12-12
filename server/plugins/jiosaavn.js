import { decryptSaavnUrl, upgradeSaavnImage, decodeHtmlEntities } from '../engine/crypto.js';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

function mapSaavnSong(item) {
  if (!item) return null;
  const more = item.more_info || {};
  const artistMap = more.artistMap?.primary_artists || more.artistMap?.artists || [];
  const primaryArtistId = artistMap[0]?.id ? String(artistMap[0].id) : '';
  const artists =
    artistMap.length > 0
      ? artistMap.map((a) => decodeHtmlEntities(a.name)).filter(Boolean).join(', ')
      : decodeHtmlEntities(item.subtitle || more.music || item.primary_artists || 'Unknown Artist');

  const encUrl = more.encrypted_media_url || item.encrypted_media_url;
  const streamUrl = encUrl ? decryptSaavnUrl(encUrl, '320') : null;
  const streamUrlMedium = encUrl ? decryptSaavnUrl(encUrl, '160') : null;
  const duration = Number(more.duration || item.duration || 0);
  const rawId = item.id || item.perma_url || Math.random().toString(36).slice(2);

  return {
    id: `jiosaavn:${rawId}`,
    rawId: String(rawId),
    source: 'jiosaavn',
    sourceLabel: 'JioSaavn HD',
    title: decodeHtmlEntities(item.title || item.song || 'Untitled'),
    artist: artists || 'Unknown Artist',
    channelId: primaryArtistId,
    channelSource: primaryArtistId ? 'jiosaavn' : '',
    album: decodeHtmlEntities(more.album || item.album || 'Single'),
    artwork: upgradeSaavnImage(item.image, 500),
    artworkSmall: upgradeSaavnImage(item.image, 150),
    duration,
    language: more.language || item.language || 'unknown',
    year: item.year || more.release_date?.slice(0, 4) || '',
    playCount: Number(item.play_count || more.play_count || 0),
    explicit: more.explicit_content === '1' || item.explicit_content === '1',
    streamUrl,
    streamUrlMedium,
    quality: streamUrl ? '320 kbps AAC' : null,
    permaUrl: item.perma_url || '',
    playable: Boolean(streamUrl),
  };
}

async function fetchJson(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

const NOISE_WORDS_RE = /\b(official|video|music|lyrics|lyric|lyrical|audio|full|song|songs|hd|4k|8k|vevo|feat|ft|by|from|teaser|trailer|promo|version|visualizer|mv|original|motion|poster)\b/gi;
const NOISY_CHANNEL_RE = /\b(clouds|lyrics|lyrical|vevo|music|records|entertainment|official|channel|audio|tv|hits|tunes|pictures|studios|films|media|saregama|tseries|t series|sony|tips|zee|sun)\b/i;

function cleanForMatch(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]|\|.*/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(NOISE_WORDS_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlap(a, b) {
  const qt = cleanForMatch(a).split(' ').filter((w) => w.length >= 2);
  const ct = cleanForMatch(b).split(' ').filter((w) => w.length >= 2);
  if (!qt.length || !ct.length) return { qRatio: 0, cRatio: 0, best: 0 };
  const cSet = new Set(ct);
  const qSet = new Set(qt);
  let qHits = 0;
  for (const w of qt) if (cSet.has(w)) qHits++;
  let cHits = 0;
  for (const w of ct) if (qSet.has(w)) cHits++;
  const qRatio = qHits / qt.length;
  // Prevent a 1-word generic song title (e.g. "Announcement") from falsely matching a multi-word video title
  const cRatio = (ct.length === 1 && qt.length >= 2) ? 0 : (cHits / ct.length);
  return { qRatio, cRatio, best: Math.max(qRatio, cRatio) };
}

function extractArtistTitle(rawTitle = '', rawArtist = '') {
  const withoutPipes = String(rawTitle).split('|')[0].trim();
  const cleaned = withoutPipes
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^\p{L}\p{N}\s\-–—]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const dashMatch = cleaned.split(/\s[-–—]\s/);
  if (dashMatch.length >= 2) {
    const left = dashMatch[0].trim();
    const right = dashMatch.slice(1).join(' ').trim();
    const rightCore = cleanForMatch(right);
    const leftCore = cleanForMatch(left);
    // Do NOT split "Vibe Undi - Lyrical" (where right side is ONLY noise words)
    if (rightCore.length >= 2 && leftCore.length >= 2) {
      return { artist: left, title: right };
    }
    return { artist: String(rawArtist || '').split(',')[0].trim(), title: left || cleaned };
  }
  return {
    artist: String(rawArtist || '').split(',')[0].trim(),
    title: cleaned,
  };
}

export const jiosaavnPlugin = {
  id: 'jiosaavn',

  async search(query, limit = 18, mirror = 'https://www.jiosaavn.com/api.php') {
    const q = encodeURIComponent(query);
    if (mirror.includes('jiosaavn.com')) {
      const url = `${mirror}?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&q=${q}&n=${limit}&p=1`;
      const data = await fetchJson(url);
      return (data.results || []).map(mapSaavnSong).filter(Boolean);
    }
    // saavn.dev style mirror fallback
    const data = await fetchJson(`${mirror}/search/songs?query=${q}&limit=${limit}`);
    return (data.data?.results || []).map((s) => ({
      id: `jiosaavn:${s.id}`,
      rawId: String(s.id),
      source: 'jiosaavn',
      sourceLabel: 'JioSaavn HD',
      title: decodeHtmlEntities(s.name),
      artist: (s.artists?.primary || []).map((a) => a.name).join(', ') || 'Unknown Artist',
      album: decodeHtmlEntities(s.album?.name || 'Single'),
      artwork: s.image?.find((i) => i.quality === '500x500')?.url || s.image?.[0]?.url || '',
      artworkSmall: s.image?.[0]?.url || '',
      duration: Number(s.duration || 0),
      language: s.language || '',
      year: s.year || '',
      streamUrl: s.downloadUrl?.find((d) => d.quality === '320kbps')?.url || s.downloadUrl?.at(-1)?.url || null,
      quality: '320 kbps AAC',
      playable: true,
    }));
  },

  async getSuggestions(query, mirror = 'https://www.jiosaavn.com/api.php') {
    const q = encodeURIComponent(query);
    const data = await fetchJson(`${mirror}?__call=autocomplete.get&_format=json&_marker=0&query=${q}`);
    const out = [];
    for (const s of data.songs?.data || []) {
      if (s.title) out.push(decodeHtmlEntities(s.title));
    }
    for (const a of data.albums?.data || []) {
      if (a.title && !out.includes(a.title)) out.push(decodeHtmlEntities(a.title));
    }
    return out.slice(0, 8);
  },

  async searchArtists(query, limit = 15, mirror = 'https://www.jiosaavn.com/api.php') {
    const q = encodeURIComponent(query);
    const url = `${mirror}?__call=search.getArtistResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&q=${q}&n=${limit}&p=1`;
    const data = await fetchJson(url);
    return (data.results || []).map((a) => ({
      id: String(a.id),
      title: decodeHtmlEntities(a.name || a.title || 'Artist'),
      handle: a.role || 'Artist',
      subscribers: a.description ? decodeHtmlEntities(a.description) : 'JioSaavn Artist',
      artwork: upgradeSaavnImage(a.image, 500),
      source: 'jiosaavn',
      url: a.perma_url || '',
    }));
  },

  async getArtistPage(artistId, mirror = 'https://www.jiosaavn.com/api.php') {
    const cleanId = String(artistId || '').trim();
    if (!cleanId) throw new Error('Invalid JioSaavn artist ID');
    const url = `${mirror}?__call=artist.getArtistPageDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&artistId=${encodeURIComponent(cleanId)}&n_song=50&n_album=50`;
    const data = await fetchJson(url, 9000);
    const name = decodeHtmlEntities(data.name || 'JioSaavn Artist');
    const seenSongs = new Set();
    const videos = [];
    for (const s of data.topSongs || []) {
      const mapped = mapSaavnSong(s);
      if (mapped && !seenSongs.has(mapped.id)) {
        seenSongs.add(mapped.id);
        videos.push(mapped);
      }
    }
    const formatFollowers = (n) => {
      const num = Number(n || 0);
      if (!num) return '';
      if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M followers`;
      if (num >= 1_000) return `${(num / 1_000).toFixed(0)}K followers`;
      return `${num} followers`;
    };
    const playlists = [];
    const seenPl = new Set();
    for (const p of [...(data.dedicated_artist_playlist || []), ...(data.featured_artist_playlist || [])]) {
      if (!p?.id || seenPl.has(`pl:${p.id}`)) continue;
      seenPl.add(`pl:${p.id}`);
      playlists.push({
        id: String(p.id),
        title: decodeHtmlEntities(p.title || 'Playlist'),
        channel: name,
        channelId: cleanId,
        videoCount: p.more_info?.song_count ? `${p.more_info.song_count} songs` : 'Playlist',
        source: 'jiosaavn',
        itemType: 'playlist',
        artwork: upgradeSaavnImage(p.image, 500),
        url: p.perma_url || '',
      });
    }
    for (const al of [...(data.topAlbums || []), ...(data.singles || [])]) {
      if (!al?.id || seenPl.has(`al:${al.id}`)) continue;
      seenPl.add(`al:${al.id}`);
      playlists.push({
        id: String(al.id),
        title: decodeHtmlEntities(al.title || 'Album'),
        channel: name,
        channelId: cleanId,
        videoCount: al.year ? `Album • ${al.year}` : (al.type === 'song' ? 'Single' : 'Album'),
        source: 'jiosaavn',
        itemType: 'album',
        artwork: upgradeSaavnImage(al.image, 500),
        url: al.perma_url || '',
      });
    }
    let desc = '';
    if (typeof data.bio === 'string' && data.bio.trim()) {
      try {
        const parsed = JSON.parse(data.bio);
        desc = Array.isArray(parsed) ? parsed.map((b) => b.text).filter(Boolean).join(' ') : data.bio;
      } catch {
        desc = data.bio;
      }
    }
    return {
      id: cleanId,
      title: name,
      handle: data.subtitle ? decodeHtmlEntities(data.subtitle) : 'JioSaavn Artist',
      subscribers: formatFollowers(data.follower_count),
      videoCount: `${videos.length} top songs`,
      description: desc,
      avatar: upgradeSaavnImage(data.image, 500),
      banner: '',
      source: 'jiosaavn',
      url: data.urls?.overview || data.perma_url || '',
      videos,
      playlists,
    };
  },

  async getCollection(id, itemType = 'playlist', mirror = 'https://www.jiosaavn.com/api.php') {
    const cleanId = String(id || '').trim();
    if (!cleanId) throw new Error('Invalid JioSaavn ID');
    const isAlbum = itemType === 'album';
    const call = isAlbum ? 'content.getAlbumDetails' : 'playlist.getDetails';
    const param = isAlbum ? `albumid=${encodeURIComponent(cleanId)}` : `listid=${encodeURIComponent(cleanId)}`;
    const url = `${mirror}?__call=${call}&_format=json&_marker=0&api_version=4&ctx=web6dot0&${param}`;
    const data = await fetchJson(url, 9000);
    const list = data.list || data.songs || [];
    const tracks = Array.isArray(list) ? list.map(mapSaavnSong).filter(Boolean) : [];
    return {
      id: cleanId,
      title: decodeHtmlEntities(data.title || data.listname || (isAlbum ? 'Album' : 'Playlist')),
      channel: decodeHtmlEntities(data.more_info?.artistMap?.primary_artists?.[0]?.name || data.subtitle || 'JioSaavn'),
      source: 'jiosaavn',
      artwork: upgradeSaavnImage(data.image, 500) || tracks[0]?.artwork || '',
      tracks,
    };
  },

  async getSongById(rawId, mirror = 'https://www.jiosaavn.com/api.php') {
    const url = `${mirror}?__call=song.getDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&pids=${encodeURIComponent(rawId)}`;
    const data = await fetchJson(url);
    const song = data.songs?.[0] || data[rawId];
    return song ? mapSaavnSong(song) : null;
  },

  async getCharts(mirror = 'https://www.jiosaavn.com/api.php') {
    const presets = [
      { id: 'saavn-global-top', title: 'Global Top Hits', subtitle: 'JioSaavn • Live Chart', query: 'english top hits 2025 2026', gradient: 'linear-gradient(135deg, #ff3d81 0%, #7c5cff 100%)' },
      { id: 'saavn-india-hits', title: "India's Biggest Hits", subtitle: 'JioSaavn • Trending Now', query: 'bollywood trending hits 2025 2026', gradient: 'linear-gradient(135deg, #00e5a3 0%, #00a8ff 100%)' },
      { id: 'saavn-tamil-pulse', title: 'Tamil Pulse', subtitle: 'JioSaavn • Kollywood', query: 'anirudh tamil hits 2025 2026', gradient: 'linear-gradient(135deg, #ff8a00 0%, #ff2e63 100%)' },
      { id: 'saavn-lofi-nights', title: 'Midnight Lo-Fi', subtitle: 'JioSaavn • Chill Beats', query: 'lofi chill hindi english', gradient: 'linear-gradient(135deg, #6366f1 0%, #06b6d4 100%)' },
    ];
    const results = [];
    for (const preset of presets) {
      try {
        const tracks = await this.search(preset.query, 6, mirror);
        results.push({
          ...preset,
          source: 'jiosaavn',
          sourceLabel: 'JioSaavn HD',
          artwork: tracks[0]?.artwork || '',
          trackCount: tracks.length,
          previewTracks: tracks.slice(0, 4),
        });
      } catch {
        results.push({ ...preset, source: 'jiosaavn', sourceLabel: 'JioSaavn HD', artwork: '', trackCount: 0, previewTracks: [] });
      }
    }
    return results;
  },

  async resolveStream(track, mirror = 'https://www.jiosaavn.com/api.php') {
    if (track.source === 'jiosaavn' && track.streamUrl && track.streamUrl.startsWith('https://')) {
      return { url: track.streamUrl, quality: track.quality || '320 kbps AAC', source: 'jiosaavn' };
    }
    if (track.rawId && track.source === 'jiosaavn') {
      const fresh = await this.getSongById(track.rawId, mirror);
      if (fresh?.streamUrl) {
        return { url: fresh.streamUrl, quality: fresh.quality || '320 kbps AAC', source: 'jiosaavn' };
      }
    }
    // Smart multi-pass matching for YouTube / YT Music tracks
    const parsed = extractArtistTitle(track.title, track.artist);
    const cleanTitle = cleanForMatch(parsed.title);
    const cleanArtist = cleanForMatch(parsed.artist);
    const rawCore = cleanForMatch(track.title);
    const isNoisyChannel = NOISY_CHANNEL_RE.test(cleanArtist) || NOISY_CHANNEL_RE.test(track.artist || '');
    const queries = [];
    const pushQ = (q) => {
      const c = String(q || '').replace(/\s+/g, ' ').trim();
      if (c && c.length >= 2 && !queries.includes(c)) queries.push(c);
    };
    if (cleanTitle && cleanArtist && !isNoisyChannel) pushQ(`${cleanTitle} ${cleanArtist}`);
    if (cleanTitle) pushQ(cleanTitle);
    if (rawCore) pushQ(rawCore.split(' ').slice(0, 5).join(' '));
    if (!queries.length) return null;

    let best = null;
    let bestScore = 0;
    const seen = new Set();
    for (const q of queries) {
      const candidates = await this.search(q, 8, mirror).catch(() => []);
      for (const c of candidates) {
        if (!c.playable || !c.streamUrl || seen.has(c.id)) continue;
        seen.add(c.id);
        const tOv = tokenOverlap(parsed.title || track.title, c.title);
        const titleRatio = Math.max(tOv.qRatio, tOv.cRatio);
        const aOv = isNoisyChannel ? { best: 1 } : tokenOverlap(parsed.artist || track.artist, c.artist);
        const score = isNoisyChannel ? titleRatio : (titleRatio * 0.72 + aOv.best * 0.28);
        if (titleRatio >= 0.65 && score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      if (best && bestScore >= 0.78) break;
    }
    if (best && bestScore >= 0.58) {
      return {
        url: best.streamUrl,
        quality: best.quality || '320 kbps AAC',
        source: 'jiosaavn',
        matchedTrack: best,
      };
    }
    return null;
  },

  async healthCheck(mirror = 'https://www.jiosaavn.com/api.php') {
    const start = Date.now();
    try {
      const url = mirror.includes('jiosaavn.com')
        ? `${mirror}?__call=autocomplete.get&_format=json&_marker=0&query=test`
        : `${mirror}/search/songs?query=test&limit=1`;
      await fetchJson(url, 5000);
      return { ok: true, latencyMs: Date.now() - start, mirror };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, mirror, error: err.message };
    }
  },
};
