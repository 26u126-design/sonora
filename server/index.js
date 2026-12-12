import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { PluginManager } from './engine/pluginManager.js';
import { resolvePlayableStream } from './engine/smartResolver.js';
import { resolveYoutubeAudio, clearYoutubeCache } from './engine/ytPlayer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 4170);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const manager = new PluginManager();

// In-memory chart metadata cache for instant Discover loads
const CHART_DEFS = [
  { id: 'global-hot', title: 'Global Hot 100', subtitle: 'Cross-Plugin • Live Chart', query: 'english pop hits 2025 2026', fallbackQuery: 'imagine dragons', source: 'jiosaavn', gradient: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)' },
  { id: 'india-hits', title: "India's Biggest Hits", subtitle: 'JioSaavn HD • Trending', query: 'arijit singh hindi hits', fallbackQuery: 'bollywood hits', source: 'jiosaavn', gradient: 'linear-gradient(135deg, #059669 0%, #047857 100%)' },
  { id: 'kpop-pulse', title: 'K-Pop Pulse', subtitle: 'YouTube Music • Top 50', query: 'kpop hits 2025', fallbackQuery: 'bts blackpink', source: 'ytmusic', gradient: 'linear-gradient(135deg, #db2777 0%, #9d174d 100%)' },
  { id: 'tamil-fire', title: 'Tamil Hits', subtitle: 'JioSaavn HD • Kollywood', query: 'anirudh tamil hits 2025', fallbackQuery: 'anirudh tamil', source: 'jiosaavn', gradient: 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)' },
  { id: 'midnight-lofi', title: 'Midnight Lo-Fi', subtitle: 'YouTube Music • Chill', query: 'lofi chill beats study', fallbackQuery: 'lofi hindi', source: 'ytmusic', gradient: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)' },
  { id: 'viral-beats', title: 'Viral Beats', subtitle: 'YouTube Audio • Global', query: 'viral songs 2025', fallbackQuery: 'top english songs', source: 'youtube', gradient: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' },
];

async function fetchChartTracks(saavn, def, limit, mirror) {
  let items = await saavn.search(def.query, limit, mirror).catch(() => []);
  if ((!items || items.length === 0) && def.fallbackQuery) {
    items = await saavn.search(def.fallbackQuery, limit, mirror).catch(() => []);
  }
  return items || [];
}

// --- Discover Home ---
app.get('/api/discover', async (_req, res) => {
  try {
    const saavn = manager.getImplementation('jiosaavn');
    const saavnMeta = manager.getPluginMeta('jiosaavn');
    const mirror = saavnMeta?.activeMirror || 'https://www.jiosaavn.com/api.php';

    // Fetch chart covers + trending tracks in parallel
    const [chartPreviews, trendingTracks] = await Promise.all([
      Promise.all(
        CHART_DEFS.map(async (c) => {
          try {
            const items = await fetchChartTracks(saavn, c, 4, mirror);
            return {
              ...c,
              artwork: items[0]?.artwork || '',
              trackCount: items.length,
              previewTracks: items.slice(0, 3),
            };
          } catch {
            return { ...c, artwork: '', trackCount: 0, previewTracks: [] };
          }
        })
      ),
      saavn.search('trending english hindi hits 2025', 12, mirror).catch(() => []),
    ]);

    res.json({
      charts: chartPreviews,
      recentlyTrending: trendingTracks,
      plugins: manager.getState(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Chart Detail ---
app.get('/api/charts/:id', async (req, res) => {
  try {
    const def = CHART_DEFS.find((c) => c.id === req.params.id);
    if (!def) return res.status(404).json({ error: 'Chart not found' });

    const saavn = manager.getImplementation('jiosaavn');
    const saavnMeta = manager.getPluginMeta('jiosaavn');
    const tracks = await fetchChartTracks(saavn, def, 20, saavnMeta?.activeMirror);

    res.json({
      ...def,
      artwork: tracks[0]?.artwork || '',
      tracks,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Multi-Source Search (also returns matching YouTube playlists in 'all' mode) ---
app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const sourceFilter = String(req.query.source || 'all').toLowerCase();
    if (!q) return res.json({ query: q, results: [], playlists: [], channels: [], bySource: {} });

    const enabled = manager.getEnabledMusicPlugins();
    const targets = sourceFilter === 'all' ? enabled : enabled.filter((p) => p.id === sourceFilter);
    const ytImpl = manager.getImplementation('youtube');
    const ytmImpl = manager.getImplementation('ytmusic');
    const saavnImpl = manager.getImplementation('jiosaavn');
    const saavnMeta = manager.getPluginMeta('jiosaavn');

    const bySource = {};
    const [settled, playlists, ytCh, ytmCh, saavnCh] = await Promise.all([
      Promise.allSettled(
        targets.map(async (meta) => {
          const impl = manager.getImplementation(meta.id);
          const items = await impl.search(q, sourceFilter === 'all' ? 12 : 24, meta.id === 'jiosaavn' ? meta.activeMirror : meta.mirrors);
          return { id: meta.id, items };
        })
      ),
      sourceFilter === 'all' && ytImpl?.searchPlaylists
        ? ytImpl.searchPlaylists(q, 24).catch(() => [])
        : Promise.resolve([]),
      sourceFilter === 'all' && ytImpl?.searchChannels
        ? ytImpl.searchChannels(q, 4).catch(() => [])
        : Promise.resolve([]),
      sourceFilter === 'all' && ytmImpl?.searchArtists
        ? ytmImpl.searchArtists(q, 4).catch(() => [])
        : Promise.resolve([]),
      sourceFilter === 'all' && saavnImpl?.searchArtists
        ? saavnImpl.searchArtists(q, 4, saavnMeta?.activeMirror).catch(() => [])
        : Promise.resolve([]),
    ]);
    const channels = [...saavnCh, ...ytmCh, ...ytCh];

    const merged = [];
    const seenKeys = new Set();
    for (const r of settled) {
      if (r.status === 'fulfilled') {
        bySource[r.value.id] = r.value.items;
        for (const item of r.value.items) {
          if (sourceFilter === 'all') {
            const key = `${item.title.toLowerCase().trim()}::${item.artist.toLowerCase().split(',')[0].trim()}`;
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
          }
          merged.push(item);
        }
      }
    }

    // Prioritize playable native streams first while keeping source diversity
    merged.sort((a, b) => {
      if (a.source === 'jiosaavn' && b.source !== 'jiosaavn') return -1;
      if (b.source === 'jiosaavn' && a.source !== 'jiosaavn') return 1;
      return 0;
    });

    res.json({ query: q, source: sourceFilter, results: merged, playlists, channels, bySource });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Resolve downloadable 320kbps AAC URL (exact track match for YT/YTM) ---
app.post('/api/download/resolve', async (req, res) => {
  try {
    const { track } = req.body || {};
    if (!track) return res.status(400).json({ ok: false, error: 'Track required' });
    const saavn = manager.getImplementation('jiosaavn');
    const saavnMeta = manager.getPluginMeta('jiosaavn');
    const match = await saavn.resolveStream(track, saavnMeta?.activeMirror);
    if (!match?.url) {
      return res.status(404).json({ ok: false, error: 'No direct audio file available for this exclusive YouTube video.' });
    }
    const safeTitle = String(track.title || 'sonora_track').replace(/[^a-zA-Z0-9\s\-_]/g, '').trim().slice(0, 60) || 'sonora_track';
    res.json({ ok: true, url: match.url, fileName: `${safeTitle}.m4a`, quality: match.quality || '320 kbps AAC' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- Autocomplete Suggestions ---
app.get('/api/suggestions', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ suggestions: [] });
    const saavn = manager.getImplementation('jiosaavn');
    const raw = await saavn.getSuggestions(q).catch(() => []);
    const seen = new Set([q.toLowerCase()]);
    const suggestions = [];
    for (const s of raw) {
      const k = String(s).toLowerCase().trim();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      suggestions.push(s);
    }
    res.json({ suggestions });
  } catch {
    res.json({ suggestions: [] });
  }
});

// --- Multi-Source Channel / Artist Search & Browse (YouTube, YT Music, JioSaavn) ---
app.get('/api/channels/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const source = String(req.query.source || 'all').toLowerCase();
    if (!q) return res.json({ channels: [] });
    const yt = manager.getImplementation('youtube');
    const ytm = manager.getImplementation('ytmusic');
    const saavn = manager.getImplementation('jiosaavn');
    const saavnMeta = manager.getPluginMeta('jiosaavn');
    const tasks = [];
    if (source === 'all' || source === 'jiosaavn') tasks.push(saavn.searchArtists(q, 10, saavnMeta?.activeMirror).catch(() => []));
    if (source === 'all' || source === 'ytmusic') tasks.push(ytm.searchArtists(q, 10).catch(() => []));
    if (source === 'all' || source === 'youtube') tasks.push(yt.searchChannels(q, 10).catch(() => []));
    const arrays = await Promise.all(tasks);
    res.json({ query: q, source, channels: arrays.flat() });
  } catch (err) {
    res.status(500).json({ error: err.message, channels: [] });
  }
});

app.post('/api/channels/more', async (req, res) => {
  try {
    const { continuation, type = 'videos', channelTitle = 'YouTube', channelId = '' } = req.body || {};
    const yt = manager.getImplementation('youtube');
    const data = await yt.getChannelMore({ continuation, type, channelTitle, channelId });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message, items: [], continuation: null });
  }
});

app.get('/api/channels/:id', async (req, res) => {
  try {
    const source = String(req.query.source || 'youtube').toLowerCase();
    const id = req.params.id;
    let channel;
    if (source === 'jiosaavn') {
      const saavn = manager.getImplementation('jiosaavn');
      const saavnMeta = manager.getPluginMeta('jiosaavn');
      channel = await saavn.getArtistPage(id, saavnMeta?.activeMirror);
    } else if (source === 'ytmusic') {
      const ytm = manager.getImplementation('ytmusic');
      channel = await ytm.getArtistPage(id);
    } else {
      const yt = manager.getImplementation('youtube');
      channel = await yt.getChannel(id, { limit: 120, playlistLimit: 200 });
    }
    res.json(channel);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/channels/open', async (req, res) => {
  try {
    const raw = String(req.body?.input || '').trim();
    if (!raw) return res.status(400).json({ error: 'Enter a YouTube channel URL, @handle, or ID.' });
    const yt = manager.getImplementation('youtube');
    const channel = await yt.getChannel(raw, { limit: 40 });
    res.json(channel);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- YouTube Playlist Search, Browse & Import ---
app.get('/api/playlists/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ playlists: [] });
    const yt = manager.getImplementation('youtube');
    const playlists = await yt.searchPlaylists(q, 30);
    res.json({ query: q, playlists });
  } catch (err) {
    res.status(500).json({ error: err.message, playlists: [] });
  }
});

app.get('/api/playlists/:id', async (req, res) => {
  try {
    const source = String(req.query.source || 'youtube').toLowerCase();
    const itemType = String(req.query.type || 'playlist').toLowerCase();
    if (source === 'jiosaavn') {
      const saavn = manager.getImplementation('jiosaavn');
      const saavnMeta = manager.getPluginMeta('jiosaavn');
      const playlist = await saavn.getCollection(req.params.id, itemType, saavnMeta?.activeMirror);
      return res.json(playlist);
    }
    if (source === 'ytmusic') {
      const ytm = manager.getImplementation('ytmusic');
      const playlist = await ytm.getCollection(req.params.id);
      return res.json(playlist);
    }
    const yt = manager.getImplementation('youtube');
    const playlist = await yt.getPlaylistVideos(req.params.id, 50);
    res.json(playlist);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/playlists/import', async (req, res) => {
  try {
    const raw = String(req.body?.url || '').trim();
    let listId = null;
    try {
      const u = new URL(raw);
      listId = u.searchParams.get('list');
    } catch {
      if (/^[a-zA-Z0-9_-]{12,}$/.test(raw)) listId = raw;
    }
    if (!listId) return res.status(400).json({ error: 'Paste a valid YouTube playlist URL (with ?list=...) or playlist ID.' });
    const yt = manager.getImplementation('youtube');
    const playlist = await yt.getPlaylistVideos(listId, 50);
    res.json(playlist);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Range-aware Direct YouTube Audio Stream Proxy ---
app.get('/api/yt-stream/:videoId', async (req, res) => {
  try {
    const { videoId } = req.params;
    let info = await resolveYoutubeAudio(videoId);
    if (!info?.url) return res.status(404).json({ error: 'YouTube audio stream unavailable' });

    const headers = { 'User-Agent': info.userAgent };
    if (req.headers.range) headers.Range = req.headers.range;

    let upstream = await fetch(info.url, { headers });
    // Retry once with fresh signature/URL if cached URL expired
    if (upstream.status === 403 || upstream.status === 410) {
      clearYoutubeCache(videoId);
      info = await resolveYoutubeAudio(videoId);
      if (!info?.url) return res.status(502).json({ error: 'Stream expired' });
      headers['User-Agent'] = info.userAgent;
      upstream = await fetch(info.url, { headers });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).end();
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || info.mimeType || 'audio/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    for (const h of ['content-length', 'content-range', 'cache-control']) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }

    if (upstream.body) {
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) res.status(502).json({ error: err.message });
  }
});

// --- Smart Stream Resolver ---
app.post('/api/stream/resolve', async (req, res) => {
  try {
    const { track, skipSources } = req.body || {};
    const result = await resolvePlayableStream(manager, track, { skipSources });
    if (!result.ok) return res.status(502).json(result);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- Synced Karaoke Lyrics ---
app.get('/api/lyrics', async (req, res) => {
  try {
    const lrclib = manager.getImplementation('lrclib');
    const data = await lrclib.getLyrics({
      title: String(req.query.title || ''),
      artist: String(req.query.artist || ''),
      album: String(req.query.album || ''),
      duration: Number(req.query.duration || 0),
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ found: false, lines: [], error: err.message });
  }
});

// --- Spotify / External URL Importer ---
app.post('/api/import', async (req, res) => {
  try {
    const { url } = req.body || {};
    const spotify = manager.getImplementation('spotify');
    const imported = await spotify.importFromUrl(url);
    manager.log('system', `Imported "${imported.title}" (${imported.tracks.length} tracks) via Spotify Bridge.`, 'spotify');
    res.json(imported);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Plugin Hub Management ---
app.get('/api/plugins', (_req, res) => {
  res.json(manager.getState());
});

app.post('/api/plugins/health', async (_req, res) => {
  const probe = await manager.runHealthProbe();
  res.json(probe);
});

app.post('/api/plugins/check-updates', async (_req, res) => {
  const state = await manager.checkForUpdates();
  res.json(state);
});

app.post('/api/plugins/update', async (req, res) => {
  const { pluginId } = req.body || {};
  const result = await manager.applyUpdate(pluginId || null);
  res.json(result);
});

app.post('/api/plugins/:id/rollback', async (req, res) => {
  try {
    const state = await manager.rollbackPlugin(req.params.id);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/plugins/:id/toggle', async (req, res) => {
  try {
    const state = await manager.togglePlugin(req.params.id, req.body?.enabled);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/plugins/settings', async (req, res) => {
  const state = await manager.updateSettings(req.body || {});
  res.json(state);
});

app.post('/api/plugins/repositories', async (req, res) => {
  try {
    const state = await manager.addRepository(req.body || {});
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Serve built React frontend in production ---
const distPath = path.resolve(__dirname, '../dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

await manager.init();
app.listen(PORT, () => {
  console.log(`\n  ✦ Sonora Music Server running on http://localhost:${PORT}`);
  console.log(`  ✦ Active Plugins: JioSaavn HD • YouTube Music • YouTube • LRCLIB\n`);
  // Non-blocking startup health probe so latency badges populate right away
  manager.runHealthProbe().catch(() => {});
});
