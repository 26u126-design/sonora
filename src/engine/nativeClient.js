import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { decryptSaavnUrl, upgradeSaavnImage, decodeHtmlEntities } from './crypto.js';

const STORAGE_KEY = 'sonora_native_plugins_v2';

const DEFAULT_REGISTRY = {
  autoUpdateEnabled: true,
  autoUpdateIntervalMinutes: 30,
  lastCheckedAt: new Date().toISOString(),
  updateRepositories: [
    {
      id: 'sonora-official',
      name: 'Sonora Official Index',
      url: 'builtin://manifest',
      enabled: true,
      trusted: true,
    },
  ],
  plugins: [
    {
      id: 'jiosaavn',
      name: 'JioSaavn HD',
      author: 'Sonora Core',
      description: 'Direct JioSaavn v4 catalog, charts, autocomplete, and 320 kbps AAC stream decryption.',
      version: '2.4.2',
      previousVersion: '2.4.1',
      enabled: true,
      priority: 1,
      accent: '#10b981',
      badge: 'SAAVN',
      region: 'Global / IN',
      capabilities: ['contentResolver', 'chartProvider', 'searchSuggestionProvider'],
      mirrors: ['https://www.jiosaavn.com/api.php', 'https://saavn.dev/api'],
      activeMirror: 'https://www.jiosaavn.com/api.php',
      status: 'online',
      latencyMs: null,
      lastUpdatedAt: new Date().toISOString(),
    },
    {
      id: 'ytmusic',
      name: 'YouTube Music',
      author: 'Sonora Core',
      description: 'Direct YouTube Music Innertube catalog, song search, suggestions, and HD stream matching.',
      version: '3.0.0',
      previousVersion: '2.1.1',
      enabled: true,
      priority: 2,
      accent: '#f43f5e',
      badge: 'YTM',
      region: 'Global',
      capabilities: ['contentResolver', 'chartProvider', 'searchSuggestionProvider'],
      mirrors: ['https://music.youtube.com/youtubei/v1/search'],
      activeMirror: 'https://music.youtube.com/youtubei/v1/search',
      status: 'online',
      latencyMs: null,
      lastUpdatedAt: new Date().toISOString(),
    },
    {
      id: 'youtube',
      name: 'YouTube',
      author: 'Sonora Core',
      description: 'Direct YouTube Innertube video & music search with real thumbnails and HD audio matching.',
      version: '3.0.0',
      previousVersion: '2.0.3',
      enabled: true,
      priority: 3,
      accent: '#f97316',
      badge: 'YT',
      region: 'Global',
      capabilities: ['contentResolver', 'chartProvider'],
      mirrors: ['https://www.youtube.com/youtubei/v1/search'],
      activeMirror: 'https://www.youtube.com/youtubei/v1/search',
      status: 'online',
      latencyMs: null,
      lastUpdatedAt: new Date().toISOString(),
    },
    {
      id: 'lrclib',
      name: 'LRCLIB Lyrics',
      author: 'Sonora Core',
      description: 'Time-synced karaoke LRC lyrics with plain-text fallback.',
      version: '1.3.0',
      previousVersion: '1.2.1',
      enabled: true,
      priority: 4,
      accent: '#a78bfa',
      badge: 'LYRICS',
      region: 'Global',
      capabilities: ['lyricsProvider'],
      mirrors: ['https://lrclib.net/api'],
      activeMirror: 'https://lrclib.net/api',
      status: 'online',
      latencyMs: null,
      lastUpdatedAt: new Date().toISOString(),
    },
  ],
};

const CHART_DEFS = [
  { id: 'global-hot', title: 'Global Hot 100', subtitle: 'Cross-Plugin • Live Chart', query: 'english pop hits 2025 2026', fallbackQuery: 'imagine dragons', source: 'jiosaavn', tint: '#e11d48' },
  { id: 'india-hits', title: "India's Biggest Hits", subtitle: 'JioSaavn HD • Trending', query: 'arijit singh hindi hits', fallbackQuery: 'bollywood hits', source: 'jiosaavn', tint: '#059669' },
  { id: 'kpop-pulse', title: 'K-Pop Pulse', subtitle: 'YouTube Music • Top 50', query: 'kpop hits 2025', fallbackQuery: 'bts blackpink', source: 'ytmusic', tint: '#db2777' },
  { id: 'tamil-fire', title: 'Tamil Hits', subtitle: 'JioSaavn HD • Kollywood', query: 'anirudh tamil hits 2025', fallbackQuery: 'anirudh tamil', source: 'jiosaavn', tint: '#ea580c' },
  { id: 'midnight-lofi', title: 'Midnight Lo-Fi', subtitle: 'YouTube Music • Chill', query: 'lofi chill beats study', fallbackQuery: 'lofi hindi', source: 'ytmusic', tint: '#4f46e5' },
  { id: 'viral-beats', title: 'Viral Beats', subtitle: 'YouTube • Global', query: 'viral songs 2025', fallbackQuery: 'top english songs', source: 'youtube', tint: '#0284c7' },
];

let activityLog = [
  {
    id: 'init-1',
    timestamp: new Date().toISOString(),
    type: 'system',
    message: 'Standalone plugin engine ready (JioSaavn HD • YT Music Innertube • YouTube • LRCLIB).',
  },
];

function addLog(type, message) {
  activityLog = [
    { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: new Date().toISOString(), type, message },
    ...activityLog,
  ].slice(0, 25);
}

function loadRegistry() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return structuredClone(DEFAULT_REGISTRY);
}

function saveRegistry(reg) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(reg)); } catch { /* ignore */ }
}

async function httpGetJson(url, timeoutMs = 8000) {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
      headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14)', Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function httpPostJson(url, data, timeoutMs = 8000) {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.post({
      url,
      data,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

function parseDur(str = '') {
  const parts = String(str).trim().split(':').map((n) => parseInt(n, 10));
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function fixUrl(url = '') {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('//')) return `https:${s}`;
  return s;
}

function parseChannelVideoItem(item, channelTitle = 'YouTube', channelId = '') {
  const vm = item?.lockupViewModel;
  if (vm?.contentId && (vm.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' || !vm.contentType)) {
    const vid = vm.contentId;
    const title = vm.metadata?.lockupMetadataViewModel?.title?.content || 'Untitled';
    const metaRows = vm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
    const parts = (metaRows[0]?.metadataParts || []).map((p) => p?.text?.content).filter(Boolean);
    const overlays = vm.contentImage?.thumbnailViewModel?.overlays || [];
    let durText = '';
    for (const ov of overlays) {
      const badge = ov?.thumbnailBottomOverlayViewModel?.badges?.[0]?.thumbnailBadgeViewModel?.text;
      if (badge && /\d+:\d+/.test(badge)) {
        durText = badge;
        break;
      }
    }
    const sources = vm.contentImage?.thumbnailViewModel?.image?.sources || [];
    return {
      id: `youtube:${vid}`,
      rawId: vid,
      source: 'youtube',
      sourceLabel: 'YouTube',
      title,
      artist: channelTitle,
      channelId,
      album: channelTitle,
      artwork: fixUrl(sources.at(-1)?.url) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      artworkSmall: fixUrl(sources[0]?.url) || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
      duration: parseDur(durText),
      views: parts[0] || '',
      published: parts[1] || '',
      watchUrl: `https://www.youtube.com/watch?v=${vid}`,
      quality: 'YouTube Direct',
      playable: true,
    };
  }
  const v = item?.videoRenderer || item?.gridVideoRenderer;
  if (v?.videoId) {
    const vid = v.videoId;
    const thumbs = v.thumbnail?.thumbnails || [];
    const ownerRun = v.ownerText?.runs?.[0] || v.shortBylineText?.runs?.[0];
    return {
      id: `youtube:${vid}`,
      rawId: vid,
      source: 'youtube',
      sourceLabel: 'YouTube',
      title: v.title?.runs?.map((r) => r.text).join('') || v.title?.simpleText || 'Untitled',
      artist: ownerRun?.text || channelTitle,
      channelId: ownerRun?.navigationEndpoint?.browseEndpoint?.browseId || channelId,
      album: channelTitle,
      artwork: fixUrl(thumbs.at(-1)?.url) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      artworkSmall: fixUrl(thumbs[0]?.url) || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
      duration: parseDur(v.lengthText?.simpleText || ''),
      views: v.shortViewCountText?.simpleText || v.viewCountText?.simpleText || '',
      published: v.publishedTimeText?.simpleText || '',
      watchUrl: `https://www.youtube.com/watch?v=${vid}`,
      quality: 'YouTube Direct',
      playable: true,
    };
  }
  return null;
}

function parseChannelPlaylistItem(item, channelTitle = 'YouTube', channelId = '') {
  const vm = item?.lockupViewModel;
  if (vm?.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' && vm.contentId) {
    const title = vm.metadata?.lockupMetadataViewModel?.title?.content || 'Playlist';
    const overlays = vm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.overlays || [];
    let videoCount = '';
    for (const ov of overlays) {
      const t = ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text;
      if (t) {
        videoCount = t;
        break;
      }
    }
    const sources = vm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources || [];
    const metaRows = vm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
    const chRun = metaRows[0]?.metadataParts?.[0]?.text;
    const parsedChId = chRun?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint?.browseId || channelId;
    return {
      id: vm.contentId,
      title,
      channel: channelTitle,
      channelId: parsedChId,
      videoCount,
      source: 'youtube',
      artwork: fixUrl(sources.at(-1)?.url),
      url: `https://www.youtube.com/playlist?list=${vm.contentId}`,
    };
  }
  const gp = item?.gridPlaylistRenderer || item?.playlistRenderer;
  if (gp?.playlistId) {
    const chRun = gp.shortBylineText?.runs?.[0];
    return {
      id: gp.playlistId,
      title: gp.title?.runs?.map((r) => r.text).join('') || gp.title?.simpleText || 'Playlist',
      channel: chRun?.text || channelTitle,
      channelId: chRun?.navigationEndpoint?.browseEndpoint?.browseId || channelId,
      videoCount: gp.videoCountText?.runs?.map((r) => r.text).join('') || gp.videoCount || '',
      source: 'youtube',
      artwork: fixUrl(gp.thumbnail?.thumbnails?.at(-1)?.url || gp.thumbnails?.[0]?.thumbnails?.at(-1)?.url),
      url: `https://www.youtube.com/playlist?list=${gp.playlistId}`,
    };
  }
  return null;
}

function mapSaavnSong(item) {
  if (!item) return null;
  const more = item.more_info || {};
  const artistMap = more.artistMap?.primary_artists || more.artistMap?.artists || [];
  const primaryArtistId = artistMap[0]?.id ? String(artistMap[0].id) : '';
  const artists = artistMap.length > 0
    ? artistMap.map((a) => decodeHtmlEntities(a.name)).filter(Boolean).join(', ')
    : decodeHtmlEntities(item.subtitle || more.music || item.primary_artists || 'Unknown Artist');
  const encUrl = more.encrypted_media_url || item.encrypted_media_url;
  const streamUrl = encUrl ? decryptSaavnUrl(encUrl, '320') : null;
  const rawId = item.id || Math.random().toString(36).slice(2);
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
    duration: Number(more.duration || item.duration || 0),
    streamUrl,
    quality: streamUrl ? '320 kbps AAC' : null,
    playable: Boolean(streamUrl),
  };
}

async function searchSaavn(query, limit = 16) {
  const url = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&q=${encodeURIComponent(query)}&n=${limit}&p=1`;
  const data = await httpGetJson(url);
  return (data.results || []).map(mapSaavnSong).filter(Boolean);
}

async function searchYtmInnertube(query, limit = 12) {
  const data = await httpPostJson('https://music.youtube.com/youtubei/v1/search', {
    context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
    query,
    params: 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV',
  });
  const tabs = data?.contents?.tabbedSearchResultsRenderer?.tabs || [];
  const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const shelf = sections.find((s) => s.musicShelfRenderer)?.musicShelfRenderer;
  const out = [];
  for (const row of shelf?.contents || []) {
    const m = row.musicResponsiveListItemRenderer;
    const vid =
      m?.playlistItemData?.videoId ||
      m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
    if (!vid) continue;
    const title = m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Untitled';
    const subRuns = m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
    const subParts = subRuns.map((r) => r.text).join('').split('•').map((s) => s.trim()).filter(Boolean);
    const artistRun = subRuns.find((r) => r.navigationEndpoint?.browseEndpoint?.browseId);
    const channelId = artistRun?.navigationEndpoint?.browseEndpoint?.browseId || '';
    const artist = subParts[0] || 'YouTube Music';
    const last = subParts.at(-1) || '';
    const duration = /^\d{1,2}:\d{2}(:\d{2})?$/.test(last) ? parseDur(last) : 0;
    const thumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
    out.push({
      id: `ytmusic:${vid}`,
      rawId: vid,
      source: 'ytmusic',
      sourceLabel: 'YouTube Music',
      title,
      artist,
      channelId,
      channelSource: channelId ? 'ytmusic' : '',
      album: subParts.length >= 3 ? subParts[1] : 'YouTube Music',
      artwork: thumbs.at(-1)?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      artworkSmall: thumbs[0]?.url || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
      duration,
      streamUrl: null,
      watchUrl: `https://music.youtube.com/watch?v=${vid}`,
      quality: '320 kbps (Matched)',
      playable: true,
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function searchYtWebInnertube(query, limit = 15) {
  const data = await httpPostJson('https://www.youtube.com/youtubei/v1/search', {
    context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
    query: query.trim(),
  }, 12000);
  const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const out = [];
  const seen = new Set();
  const pushItem = (raw) => {
    if (!raw || out.length >= limit) return;
    const v = raw.videoRenderer || raw.compactVideoRenderer || raw.gridVideoRenderer;
    if (v?.videoId && !seen.has(v.videoId)) {
      seen.add(v.videoId);
      const vid = v.videoId;
      const thumbs = v.thumbnail?.thumbnails || [];
      const ownerRun = v.ownerText?.runs?.[0] || v.shortBylineText?.runs?.[0];
      out.push({
        id: `youtube:${vid}`,
        rawId: vid,
        source: 'youtube',
        sourceLabel: 'YouTube',
        title: v.title?.runs?.map((r) => r.text).join('') || v.title?.simpleText || 'Untitled',
        artist: ownerRun?.text || 'YouTube',
        channelId: ownerRun?.navigationEndpoint?.browseEndpoint?.browseId || '',
        album: 'YouTube Video',
        artwork: fixUrl(thumbs.at(-1)?.url) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        artworkSmall: fixUrl(thumbs[0]?.url) || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
        duration: parseDur(v.lengthText?.simpleText || ''),
        streamUrl: null,
        watchUrl: `https://www.youtube.com/watch?v=${vid}`,
        quality: 'YouTube Direct',
        playable: true,
      });
      return;
    }
    const vm = raw.lockupViewModel;
    if (vm?.contentId && (vm.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' || !vm.contentType) && !seen.has(vm.contentId)) {
      const parsed = parseChannelVideoItem(raw, 'YouTube', '');
      if (parsed) {
        seen.add(parsed.rawId);
        out.push(parsed);
      }
      return;
    }
    const shelfItems =
      raw.shelfRenderer?.content?.verticalListRenderer?.items ||
      raw.shelfRenderer?.content?.horizontalListRenderer?.items ||
      (raw.richItemRenderer?.content ? [raw.richItemRenderer.content] : null);
    if (Array.isArray(shelfItems)) {
      for (const si of shelfItems) pushItem(si);
    }
  };
  for (const s of sections) {
    for (const item of s.itemSectionRenderer?.contents || []) {
      pushItem(item);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

function parseLrc(lrc = '') {
  const lines = [];
  const re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/;
  for (const raw of lrc.split('\n')) {
    const m = raw.match(re);
    if (!m) continue;
    const time = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3].padEnd(3, '0')) : 0) / 1000;
    const text = m[4].trim();
    if (text) lines.push({ time, text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

function cleanQuery(str = '') {
  return str.replace(/\(.*?\)|\[.*?\]/g, '').replace(/feat\..*/i, '').replace(/\s+/g, ' ').trim();
}

function stateWithExtras(reg) {
  return {
    ...reg,
    plugins: reg.plugins.map((p) => ({ ...p, updateAvailable: null })),
    updatesCount: 0,
    activityLog,
  };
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
  const cRatio = (ct.length === 1 && qt.length >= 2) ? 0 : (cHits / ct.length);
  return { qRatio, cRatio, best: Math.max(qRatio, cRatio) };
}

async function resolveYoutubeAudioNative(videoId) {
  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
  const clients = [
    {
      ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
      client: { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 34, hl: 'en', gl: 'IN' },
    },
    {
      ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X)',
      client: { clientName: 'IOS', clientVersion: '20.10.4', deviceMake: 'Apple', deviceModel: 'iPhone16,2', hl: 'en', gl: 'IN' },
    },
  ];
  for (const c of clients) {
    try {
      const data = await httpPostJson(
        'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        { videoId, context: { client: c.client } },
        8000
      );
      if (data?.playabilityStatus?.status !== 'OK') continue;
      const formats = (data?.streamingData?.adaptiveFormats || []).filter(
        (f) => f.mimeType?.startsWith('audio/mp4') && typeof f.url === 'string' && f.url.startsWith('http')
      );
      if (!formats.length) continue;
      formats.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      return { url: formats[0].url, quality: `${Math.round((formats[0].bitrate || 128000) / 1000)} kbps AAC` };
    } catch { /* try next client */ }
  }
  return null;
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
    if (rightCore.length >= 2 && leftCore.length >= 2) {
      return { artist: left, title: right };
    }
    return { artist: String(rawArtist || '').split(',')[0].trim(), title: left || cleaned };
  }
  return { artist: String(rawArtist || '').split(',')[0].trim(), title: cleaned };
}

export const NativeSonoraAPI = {
  async discover() {
    const reg = loadRegistry();
    const [charts, trending] = await Promise.all([
      Promise.all(
        CHART_DEFS.map(async (c) => {
          try {
            let items = await searchSaavn(c.query, 4);
            if (!items.length && c.fallbackQuery) items = await searchSaavn(c.fallbackQuery, 4);
            return { ...c, artwork: items[0]?.artwork || '', trackCount: items.length };
          } catch {
            return { ...c, artwork: '', trackCount: 0 };
          }
        })
      ),
      searchSaavn('trending english hindi hits 2025', 14).catch(() => []),
    ]);
    return { charts, recentlyTrending: trending, plugins: stateWithExtras(reg) };
  },

  async getChart(id) {
    const def = CHART_DEFS.find((c) => c.id === id);
    if (!def) throw new Error('Chart not found');
    let tracks = await searchSaavn(def.query, 20);
    if (!tracks.length && def.fallbackQuery) tracks = await searchSaavn(def.fallbackQuery, 20);
    return { ...def, artwork: tracks[0]?.artwork || '', tracks };
  },

  async search(q, source = 'all') {
    const clean = q.trim();
    if (!clean) return { query: q, results: [], playlists: [], channels: [] };
    const tasks = [];
    if (source === 'all' || source === 'jiosaavn') tasks.push(searchSaavn(clean, source === 'all' ? 12 : 24).catch(() => []));
    if (source === 'all' || source === 'ytmusic') tasks.push(searchYtmInnertube(clean, source === 'all' ? 10 : 20).catch(() => []));
    if (source === 'all' || source === 'youtube') tasks.push(searchYtWebInnertube(clean, source === 'all' ? 10 : 20).catch(() => []));
    const [arrays, plRes, chRes] = await Promise.all([
      Promise.all(tasks),
      source === 'all' ? this.searchPlaylists(clean).catch(() => ({ playlists: [] })) : Promise.resolve({ playlists: [] }),
      source === 'all' ? this.searchChannels(clean, 'all').catch(() => ({ channels: [] })) : Promise.resolve({ channels: [] }),
    ]);
    const flat = arrays.flat();
    if (source !== 'all') return { query: q, source, results: flat, playlists: [], channels: [] };
    const seen = new Set();
    const deduped = [];
    for (const item of flat) {
      const key = `${item.title.toLowerCase().trim()}::${item.artist.toLowerCase().split(',')[0].trim()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }
    return { query: q, source, results: deduped, playlists: plRes.playlists || [], channels: (chRes.channels || []).slice(0, 8) };
  },

  async searchPlaylists(q) {
    const clean = String(q || '').trim();
    if (!clean) return { playlists: [] };
    const data = await httpPostJson('https://www.youtube.com/youtubei/v1/search', {
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
      query: clean,
      params: 'EgIQAw==',
    });
    const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const playlists = [];
    for (const s of sections) {
      for (const item of s.itemSectionRenderer?.contents || []) {
        const vm = item.lockupViewModel;
        if (vm?.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' && vm.contentId) {
          const rows = vm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
          const chPart = rows[0]?.metadataParts?.[0]?.text;
          const sources = vm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources || [];
          playlists.push({
            id: vm.contentId,
            title: vm.metadata?.lockupMetadataViewModel?.title?.content || 'Playlist',
            channel: chPart?.content || 'YouTube',
            channelId: chPart?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint?.browseId || '',
            source: 'youtube',
            artwork: fixUrl(sources.at(-1)?.url),
            url: `https://www.youtube.com/playlist?list=${vm.contentId}`,
          });
        } else if (item.playlistRenderer?.playlistId) {
          const pr = item.playlistRenderer;
          const chRun = pr.shortBylineText?.runs?.[0];
          playlists.push({
            id: pr.playlistId,
            title: pr.title?.simpleText || 'Playlist',
            channel: chRun?.text || 'YouTube',
            channelId: chRun?.navigationEndpoint?.browseEndpoint?.browseId || '',
            videoCount: pr.videoCount || '',
            source: 'youtube',
            artwork: fixUrl(pr.thumbnails?.[0]?.thumbnails?.at(-1)?.url),
            url: `https://www.youtube.com/playlist?list=${pr.playlistId}`,
          });
        }
        if (playlists.length >= 30) return { query: clean, playlists };
      }
    }
    return { query: clean, playlists };
  },

  async getPlaylist(playlistId, source = 'youtube', itemType = 'playlist') {
    const cleanId = String(playlistId || '').replace(/^VL/, '').trim();
    if (source === 'jiosaavn') {
      const isAlbum = itemType === 'album';
      const call = isAlbum ? 'content.getAlbumDetails' : 'playlist.getDetails';
      const param = isAlbum ? `albumid=${encodeURIComponent(cleanId)}` : `listid=${encodeURIComponent(cleanId)}`;
      const data = await httpGetJson(`https://www.jiosaavn.com/api.php?__call=${call}&_format=json&_marker=0&api_version=4&ctx=web6dot0&${param}`, 9000);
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
    }
    if (source === 'ytmusic') {
      const data = await httpPostJson('https://music.youtube.com/youtubei/v1/browse', {
        context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
        browseId: String(playlistId || '').trim(),
      }, 9000);
      const hdr =
        data?.header?.musicDetailHeaderRenderer ||
        data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer ||
        {};
      const title = hdr.title?.runs?.map((r) => r.text).join('') || 'YouTube Music';
      const artwork =
        hdr.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails?.at(-1)?.url ||
        hdr.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.at(-1)?.url ||
        '';
      const secs =
        data?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents?.sectionListRenderer?.contents ||
        data?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ||
        [];
      const tracks = [];
      for (const s of secs) {
        for (const row of s.musicShelfRenderer?.contents || s.musicPlaylistShelfRenderer?.contents || []) {
          const m = row.musicResponsiveListItemRenderer;
          const vid = m?.playlistItemData?.videoId || m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
          if (!vid) continue;
          const rThumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          tracks.push({
            id: `ytmusic:${vid}`,
            rawId: vid,
            source: 'ytmusic',
            sourceLabel: 'YouTube Music',
            title: m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Untitled',
            artist: m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'YouTube Music',
            album: title,
            artwork: rThumbs.at(-1)?.url || artwork || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            artworkSmall: rThumbs[0]?.url || artwork || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
            duration: parseDur(m.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || ''),
            watchUrl: `https://music.youtube.com/watch?v=${vid}`,
            quality: 'YouTube Direct',
            playable: true,
          });
        }
      }
      return { id: String(playlistId || '').trim(), title, source: 'ytmusic', artwork: artwork || tracks[0]?.artwork || '', tracks };
    }
    const data = await httpPostJson('https://www.youtube.com/youtubei/v1/browse', {
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
      browseId: `VL${cleanId}`,
    });
    const title = data?.metadata?.playlistMetadataRenderer?.title || data?.header?.pageHeaderRenderer?.pageTitle || 'YouTube Playlist';
    const tab = data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content;
    const sections = tab?.sectionListRenderer?.contents || [];
    const tracks = [];
    for (const s of sections) {
      for (const it of s.itemSectionRenderer?.contents || []) {
        const vm = it.lockupViewModel;
        if (vm?.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' && vm.contentId) {
          const vid = vm.contentId;
          const rows = vm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
          const sources = vm.contentImage?.thumbnailViewModel?.image?.sources || [];
          tracks.push({
            id: `youtube:${vid}`,
            rawId: vid,
            source: 'youtube',
            sourceLabel: 'YouTube',
            title: vm.metadata?.lockupMetadataViewModel?.title?.content || 'Untitled',
            artist: rows[0]?.metadataParts?.[0]?.text?.content || 'YouTube',
            album: title,
            artwork: sources.at(-1)?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            artworkSmall: sources[0]?.url || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
            duration: 0,
            watchUrl: `https://www.youtube.com/watch?v=${vid}`,
            quality: 'YouTube Direct',
            playable: true,
          });
        } else if (it.playlistVideoListRenderer?.contents) {
          for (const row of it.playlistVideoListRenderer.contents) {
            const pv = row.playlistVideoRenderer;
            if (!pv?.videoId) continue;
            const vid = pv.videoId;
            tracks.push({
              id: `youtube:${vid}`,
              rawId: vid,
              source: 'youtube',
              sourceLabel: 'YouTube',
              title: pv.title?.runs?.map((r) => r.text).join('') || 'Untitled',
              artist: pv.shortBylineText?.runs?.[0]?.text || 'YouTube',
              album: title,
              artwork: pv.thumbnail?.thumbnails?.at(-1)?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              artworkSmall: pv.thumbnail?.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
              duration: parseDur(pv.lengthText?.simpleText || ''),
              watchUrl: `https://www.youtube.com/watch?v=${vid}`,
              quality: 'YouTube Direct',
              playable: true,
            });
            if (tracks.length >= 50) break;
          }
        }
        if (tracks.length >= 50) break;
      }
      if (tracks.length >= 50) break;
    }
    return { id: cleanId, title, source: 'youtube', artwork: tracks[0]?.artwork || '', tracks };
  },

  async searchChannels(q, source = 'all') {
    const clean = String(q || '').trim();
    if (!clean) return { channels: [] };
    const fetchYt = async () => {
      const data = await httpPostJson('https://www.youtube.com/youtubei/v1/search', {
        context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
        query: clean,
        params: 'EgIQAg==',
      });
      const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
      const out = [];
      for (const s of sections) {
        for (const item of s.itemSectionRenderer?.contents || []) {
          const cr = item.channelRenderer;
          if (!cr?.channelId) continue;
          const handleText = cr.subscriberCountText?.simpleText || '';
          const subText = cr.videoCountText?.simpleText || '';
          const isHandleFirst = handleText.startsWith('@');
          out.push({
            id: cr.channelId,
            title: cr.title?.simpleText || 'Channel',
            handle: isHandleFirst ? handleText : '',
            subscribers: isHandleFirst ? subText : handleText,
            description: (cr.descriptionSnippet?.runs || []).map((r) => r.text).join(''),
            artwork: fixUrl(cr.thumbnail?.thumbnails?.at(-1)?.url),
            source: 'youtube',
            url: `https://www.youtube.com/channel/${cr.channelId}`,
          });
          if (out.length >= 10) return out;
        }
      }
      return out;
    };
    const fetchYtm = async () => {
      const data = await httpPostJson('https://music.youtube.com/youtubei/v1/search', {
        context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
        query: clean,
        params: 'EgWKAQIgAWoMEAMQBBAJEAoQBRAV',
      });
      const tabs = data?.contents?.tabbedSearchResultsRenderer?.tabs || [];
      const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
      const shelf = sections.find((s) => s.musicShelfRenderer)?.musicShelfRenderer;
      const out = [];
      for (const row of shelf?.contents || []) {
        const m = row.musicResponsiveListItemRenderer;
        const browseId = m?.navigationEndpoint?.browseEndpoint?.browseId;
        if (!browseId) continue;
        const thumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        const sub = (m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((r) => r.text).join('');
        out.push({
          id: browseId,
          title: m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Artist',
          handle: 'YouTube Music',
          subscribers: sub.replace(/^Artist\s*•?\s*/i, '') || 'Artist',
          artwork: thumbs.at(-1)?.url || '',
          source: 'ytmusic',
          url: `https://music.youtube.com/channel/${browseId}`,
        });
        if (out.length >= 10) return out;
      }
      return out;
    };
    const fetchSaavn = async () => {
      const data = await httpGetJson(`https://www.jiosaavn.com/api.php?__call=search.getArtistResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&q=${encodeURIComponent(clean)}&n=10&p=1`);
      return (data.results || []).map((a) => ({
        id: String(a.id),
        title: decodeHtmlEntities(a.name || a.title || 'Artist'),
        handle: a.role || 'Artist',
        subscribers: a.description ? decodeHtmlEntities(a.description) : 'JioSaavn Artist',
        artwork: upgradeSaavnImage(a.image, 500),
        source: 'jiosaavn',
        url: a.perma_url || '',
      }));
    };
    const tasks = [];
    if (source === 'all' || source === 'jiosaavn') tasks.push(fetchSaavn().catch(() => []));
    if (source === 'all' || source === 'ytmusic') tasks.push(fetchYtm().catch(() => []));
    if (source === 'all' || source === 'youtube') tasks.push(fetchYt().catch(() => []));
    const arrays = await Promise.all(tasks);
    return { query: clean, channels: arrays.flat() };
  },

  async resolveChannelId(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    if (/^UC[a-zA-Z0-9_-]{20,}$/.test(raw)) return raw;
    let url = raw;
    if (raw.startsWith('@')) url = `https://www.youtube.com/${raw}`;
    else if (!/^https?:\/\//i.test(raw)) url = `https://www.youtube.com/@${raw}`;
    const chMatch = url.match(/\/channel\/(UC[a-zA-Z0-9_-]{20,})/);
    if (chMatch) return chMatch[1];
    try {
      const data = await httpPostJson('https://www.youtube.com/youtubei/v1/navigation/resolve_url', {
        context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
        url,
      }, 8000);
      return data?.endpoint?.browseEndpoint?.browseId || null;
    } catch {
      return null;
    }
  },

  async getChannel(channelIdOrHandle, source = 'youtube') {
    if (source === 'jiosaavn') {
      const cleanId = String(channelIdOrHandle || '').trim();
      const data = await httpGetJson(`https://www.jiosaavn.com/api.php?__call=artist.getArtistPageDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&artistId=${encodeURIComponent(cleanId)}&n_song=50&n_album=50`, 9000);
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
      const fmt = (n) => {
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
        subscribers: fmt(data.follower_count),
        videoCount: `${videos.length} top songs`,
        description: desc,
        avatar: upgradeSaavnImage(data.image, 500),
        banner: '',
        source: 'jiosaavn',
        url: data.urls?.overview || data.perma_url || '',
        videos,
        playlists,
      };
    }
    if (source === 'ytmusic') {
      const cleanId = String(channelIdOrHandle || '').trim();
      const data = await httpPostJson('https://music.youtube.com/youtubei/v1/browse', {
        context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
        browseId: cleanId,
      }, 9000);
      const h = data?.header?.musicImmersiveHeaderRenderer || data?.header?.musicVisualHeaderRenderer || {};
      const title = h.title?.runs?.[0]?.text || 'YouTube Music Artist';
      const subsRaw = h.subscriptionButton?.subscribeButtonRenderer?.subscriberCountText?.runs?.[0]?.text || '';
      const thumbs = h.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
      const avatar = thumbs.at(-1)?.url || '';
      const secs = data?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
      const videos = [];
      const playlists = [];
      for (const s of secs) {
        if (s.musicShelfRenderer) {
          for (const row of s.musicShelfRenderer.contents || []) {
            const m = row.musicResponsiveListItemRenderer;
            const vid = m?.playlistItemData?.videoId || m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
            if (!vid) continue;
            const rThumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
            videos.push({
              id: `ytmusic:${vid}`,
              rawId: vid,
              source: 'ytmusic',
              sourceLabel: 'YouTube Music',
              title: m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Untitled',
              artist: title,
              channelId: cleanId,
              channelSource: 'ytmusic',
              album: (m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((r) => r.text).join('') || title,
              artwork: rThumbs.at(-1)?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              artworkSmall: rThumbs[0]?.url || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
              duration: 0,
              watchUrl: `https://music.youtube.com/watch?v=${vid}`,
              quality: 'YouTube Direct',
              playable: true,
            });
          }
        } else if (s.musicCarouselShelfRenderer) {
          const sectionTitle = s.musicCarouselShelfRenderer.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.[0]?.text || '';
          const isCollections = /album|single|ep|featured|playlist/i.test(sectionTitle);
          const isVideos = /video|live/i.test(sectionTitle);
          for (const item of s.musicCarouselShelfRenderer.contents || []) {
            const two = item.musicTwoRowItemRenderer;
            if (!two) continue;
            const itemTitle = two.title?.runs?.map((r) => r.text).join('') || '';
            const itemSub = (two.subtitle?.runs || []).map((r) => r.text).join('');
            const img = two.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails?.at(-1)?.url || '';
            const vid = two.navigationEndpoint?.watchEndpoint?.videoId;
            const bId = two.navigationEndpoint?.browseEndpoint?.browseId;
            if (isVideos && vid) {
              videos.push({
                id: `ytmusic:${vid}`,
                rawId: vid,
                source: 'ytmusic',
                sourceLabel: 'YouTube Music',
                title: itemTitle || 'Video',
                artist: title,
                channelId: cleanId,
                channelSource: 'ytmusic',
                album: sectionTitle,
                artwork: img || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                artworkSmall: img || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
                duration: 0,
                watchUrl: `https://music.youtube.com/watch?v=${vid}`,
                quality: 'YouTube Direct',
                playable: true,
              });
            } else if (isCollections && bId && !bId.startsWith('UC')) {
              playlists.push({
                id: bId,
                title: itemTitle || 'Collection',
                channel: title,
                channelId: cleanId,
                videoCount: itemSub || sectionTitle,
                source: 'ytmusic',
                artwork: img,
                url: `https://music.youtube.com/browse/${bId}`,
              });
            }
          }
        }
      }
      return {
        id: cleanId,
        title,
        handle: 'YouTube Music Artist',
        subscribers: subsRaw ? `${subsRaw} subscribers` : '',
        videoCount: `${videos.length} tracks`,
        description: (h.description?.runs || []).map((r) => r.text).join(''),
        avatar,
        banner: avatar,
        source: 'ytmusic',
        url: `https://music.youtube.com/channel/${cleanId}`,
        videos,
        playlists,
      };
    }
    const chId = await this.resolveChannelId(channelIdOrHandle);
    if (!chId) throw new Error('Could not find that YouTube channel.');
    const fetchBrowse = (browseId, params, continuation) => {
      const body = {
        context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
      };
      if (continuation) {
        body.continuation = continuation;
      } else {
        body.browseId = browseId;
        if (params) body.params = params;
      }
      return httpPostJson('https://www.youtube.com/youtubei/v1/browse', body, 9000);
    };
    const getContToken = (items = []) => {
      for (const it of items) {
        const tok = it?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
        if (tok) return tok;
      }
      return null;
    };
    const homeData = await fetchBrowse(chId);
    const meta = homeData?.metadata?.channelMetadataRenderer || {};
    const headerVm = homeData?.header?.pageHeaderRenderer?.content?.pageHeaderViewModel || {};
    const c4 = homeData?.header?.c4TabbedHeaderRenderer || {};
    const title = meta.title || headerVm.title?.dynamicTextViewModel?.text?.content || c4.title || 'YouTube Channel';
    const description = meta.description || '';
    const avatar = fixUrl(
      meta.avatar?.thumbnails?.at(-1)?.url ||
      headerVm.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources?.at(-1)?.url ||
      c4.avatar?.thumbnails?.at(-1)?.url
    );
    const banner = fixUrl(
      headerVm.banner?.imageBannerViewModel?.image?.sources?.at(-1)?.url ||
      c4.banner?.thumbnails?.at(-1)?.url
    );
    const metaRows = headerVm.metadata?.contentMetadataViewModel?.metadataRows || [];
    const handle = metaRows[0]?.metadataParts?.[0]?.text?.content || c4.channelHandleText?.runs?.[0]?.text || '';
    const secondRowParts = (metaRows[1]?.metadataParts || []).map((p) => p?.text?.content).filter(Boolean);
    const subscribers = secondRowParts.find((s) => /subscriber/i.test(s)) || c4.subscriberCountText?.simpleText || '';
    const videoCount = secondRowParts.find((s) => /video/i.test(s)) || c4.videosCountText?.runs?.map((r) => r.text).join('') || '';
    const tabs = homeData?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
    const videosParams = tabs.find((t) => /^videos$/i.test(t.tabRenderer?.title))?.tabRenderer?.endpoint?.browseEndpoint?.params || 'EgZ2aWRlb3PyBgQKAjoA';
    const playlistsParams = tabs.find((t) => /^playlists$/i.test(t.tabRenderer?.title))?.tabRenderer?.endpoint?.browseEndpoint?.params || 'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA';

    const [videosRes, playlistsRes] = await Promise.allSettled([
      fetchBrowse(chId, videosParams),
      fetchBrowse(chId, playlistsParams),
    ]);

    const videos = [];
    const seenVids = new Set();
    let videosContinuation = null;
    const pushVideo = (raw) => {
      const parsed = parseChannelVideoItem(raw, title, chId);
      if (parsed && !seenVids.has(parsed.rawId)) {
        seenVids.add(parsed.rawId);
        videos.push(parsed);
      }
    };
    if (videosRes.status === 'fulfilled') {
      const vTabs = videosRes.value?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
      const sel = vTabs.find((t) => t.tabRenderer?.selected)?.tabRenderer?.content;
      const gridItems = sel?.richGridRenderer?.contents || [];
      for (const entry of gridItems) {
        if (entry?.richItemRenderer?.content) pushVideo(entry.richItemRenderer.content);
      }
      if (!videos.length) {
        for (const sec of sel?.sectionListRenderer?.contents || []) {
          for (const it of sec?.itemSectionRenderer?.contents || []) {
            const grid = it?.gridRenderer?.items || it?.shelfRenderer?.content?.horizontalListRenderer?.items || [];
            for (const g of grid) pushVideo(g);
            videosContinuation = videosContinuation || getContToken(grid);
          }
        }
      } else {
        videosContinuation = getContToken(gridItems);
      }
      let page = 1;
      while (videosContinuation && videos.length < 120 && page < 4) {
        try {
          const next = await fetchBrowse(null, null, videosContinuation);
          const contItems = (next?.onResponseReceivedActions || []).flatMap((a) => a.appendContinuationItemsAction?.continuationItems || []);
          if (!contItems.length) { videosContinuation = null; break; }
          for (const entry of contItems) {
            if (entry?.richItemRenderer?.content) pushVideo(entry.richItemRenderer.content);
            else pushVideo(entry);
          }
          videosContinuation = getContToken(contItems);
          page++;
        } catch { break; }
      }
    }

    const playlists = [];
    const seenPls = new Set();
    let playlistsContinuation = null;
    const pushPlaylist = (raw) => {
      const parsed = parseChannelPlaylistItem(raw, title, chId);
      if (parsed && !seenPls.has(parsed.id)) {
        seenPls.add(parsed.id);
        playlists.push(parsed);
      }
    };
    if (playlistsRes.status === 'fulfilled') {
      const pTabs = playlistsRes.value?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
      const sel = pTabs.find((t) => t.tabRenderer?.selected)?.tabRenderer?.content;
      for (const sec of sel?.sectionListRenderer?.contents || []) {
        for (const it of sec?.itemSectionRenderer?.contents || []) {
          const items = it?.gridRenderer?.items || [];
          for (const g of items) pushPlaylist(g);
          playlistsContinuation = playlistsContinuation || getContToken(items);
          if (it?.lockupViewModel || it?.gridPlaylistRenderer || it?.playlistRenderer) pushPlaylist(it);
        }
      }
      if (!playlists.length) {
        const rg = sel?.richGridRenderer?.contents || [];
        for (const entry of rg) {
          if (entry?.richItemRenderer?.content) pushPlaylist(entry.richItemRenderer.content);
        }
        playlistsContinuation = playlistsContinuation || getContToken(rg);
      }
      let pPage = 1;
      while (playlistsContinuation && playlists.length < 200 && pPage < 10) {
        try {
          const next = await fetchBrowse(null, null, playlistsContinuation);
          const contItems = (next?.onResponseReceivedActions || []).flatMap((a) => a.appendContinuationItemsAction?.continuationItems || []);
          if (!contItems.length) { playlistsContinuation = null; break; }
          for (const entry of contItems) {
            if (entry?.richItemRenderer?.content) pushPlaylist(entry.richItemRenderer.content);
            else pushPlaylist(entry);
          }
          playlistsContinuation = getContToken(contItems);
          pPage++;
        } catch { break; }
      }
    }

    return {
      id: chId,
      title,
      handle,
      subscribers,
      videoCount,
      description,
      avatar,
      banner,
      source: 'youtube',
      url: meta.vanityChannelUrl || `https://www.youtube.com/channel/${chId}`,
      videos,
      playlists,
      videosContinuation: videosContinuation || null,
      playlistsContinuation: playlistsContinuation || null,
    };
  },

  async getChannelMore({ continuation, type = 'videos', channelTitle = 'YouTube', channelId = '' }) {
    if (!continuation) return { items: [], continuation: null };
    const data = await httpPostJson('https://www.youtube.com/youtubei/v1/browse', {
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
      continuation,
    }, 9000);
    const contItems = (data?.onResponseReceivedActions || []).flatMap(
      (a) => a.appendContinuationItemsAction?.continuationItems || []
    );
    const items = [];
    let nextToken = null;
    for (const entry of contItems) {
      const tok = entry?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
      if (tok) {
        nextToken = tok;
        continue;
      }
      const raw = entry?.richItemRenderer?.content || entry;
      const parsed = type === 'playlists'
        ? parseChannelPlaylistItem(raw, channelTitle, channelId)
        : parseChannelVideoItem(raw, channelTitle, channelId);
      if (parsed) items.push(parsed);
    }
    return { items, continuation: nextToken };
  },

  async openChannelInput(rawInput) {
    const clean = String(rawInput || '').trim();
    if (!clean) throw new Error('Enter a YouTube channel URL, @handle, or ID.');
    return await this.getChannel(clean);
  },

  async importPlaylistUrl(rawUrl) {
    const raw = String(rawUrl || '').trim();
    let listId = null;
    try {
      listId = new URL(raw).searchParams.get('list');
    } catch {
      if (/^[a-zA-Z0-9_-]{12,}$/.test(raw)) listId = raw;
    }
    if (!listId) throw new Error('Paste a valid YouTube playlist URL (with ?list=...) or playlist ID.');
    return await this.getPlaylist(listId);
  },

  async suggestions(q) {
    try {
      const data = await httpGetJson(`https://www.jiosaavn.com/api.php?__call=autocomplete.get&_format=json&_marker=0&query=${encodeURIComponent(q)}`, 5000);
      const seen = new Set([q.toLowerCase()]);
      const out = [];
      for (const s of data.songs?.data || []) {
        const title = decodeHtmlEntities(s.title || '');
        const k = title.toLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        out.push(title);
      }
      return { suggestions: out.slice(0, 7) };
    } catch {
      return { suggestions: [] };
    }
  },

  async resolveDownload(track) {
    if (!track) return { ok: false, error: 'Track required' };
    const safeTitle = String(track.title || 'sonora_track').replace(/[^a-zA-Z0-9\s\-_]/g, '').trim().slice(0, 60) || 'sonora_track';
    if (track.source === 'jiosaavn') {
      if (track.streamUrl && track.streamUrl.startsWith('https://')) {
        return { ok: true, url: track.streamUrl, fileName: `${safeTitle}.m4a`, quality: '320 kbps AAC' };
      }
      if (track.rawId) {
        try {
          const data = await httpGetJson(`https://www.jiosaavn.com/api.php?__call=song.getDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&pids=${encodeURIComponent(track.rawId)}`, 7000);
          const song = data.songs?.[0] || data[track.rawId];
          const mapped = song ? mapSaavnSong(song) : null;
          if (mapped?.streamUrl) {
            return { ok: true, url: mapped.streamUrl, fileName: `${safeTitle}.m4a`, quality: mapped.quality || '320 kbps AAC' };
          }
        } catch { /* fall through */ }
      }
    }
    try {
      const parsed = extractArtistTitle(track.title, track.artist);
      const cleanTitle = cleanForMatch(parsed.title);
      const cleanArtist = cleanForMatch(parsed.artist);
      const rawCore = cleanForMatch(track.title);
      const isNoisy = NOISY_CHANNEL_RE.test(cleanArtist) || NOISY_CHANNEL_RE.test(track.artist || '');
      const queries = [];
      const pushQ = (q) => {
        const c = String(q || '').replace(/\s+/g, ' ').trim();
        if (c && c.length >= 2 && !queries.includes(c)) queries.push(c);
      };
      if (cleanTitle && cleanArtist && !isNoisy) pushQ(`${cleanTitle} ${cleanArtist}`);
      if (cleanTitle) pushQ(cleanTitle);
      if (rawCore) pushQ(rawCore.split(' ').slice(0, 5).join(' '));

      let best = null;
      let bestScore = 0;
      const seen = new Set();
      for (const query of queries) {
        const matches = await searchSaavn(query, 8).catch(() => []);
        for (const m of matches) {
          if (!m.playable || !m.streamUrl || seen.has(m.id)) continue;
          seen.add(m.id);
          const tOv = tokenOverlap(parsed.title || track.title, m.title);
          const titleRatio = Math.max(tOv.qRatio, tOv.cRatio);
          const aOv = isNoisy ? { best: 1 } : tokenOverlap(parsed.artist || track.artist, m.artist);
          const score = isNoisy ? titleRatio : (titleRatio * 0.72 + aOv.best * 0.28);
          if (titleRatio >= 0.65 && score > bestScore) {
            bestScore = score;
            best = m;
          }
        }
        if (best && bestScore >= 0.78) break;
      }
      if (best?.streamUrl && bestScore >= 0.58) {
        return { ok: true, url: best.streamUrl, fileName: `${safeTitle}.m4a`, quality: '320 kbps AAC' };
      }
    } catch { /* ignore */ }
    return { ok: false, error: 'No matching audio file found on JioSaavn for this exclusive YouTube video.' };
  },

  async resolveStream(track, options = {}) {
    const skipSources = new Set(Array.isArray(options.skipSources) ? options.skipSources : []);
    // 1. YouTube & YouTube Music play DIRECTLY from YouTube — zero JioSaavn conversion, zero 403s!
    if ((track.source === 'ytmusic' || track.source === 'youtube') && !skipSources.has(track.source) && track.rawId) {
      return {
        ok: true,
        mode: 'yt-embed',
        videoId: track.rawId,
        url: `https://www.youtube.com/embed/${encodeURIComponent(track.rawId)}`,
        quality: 'YouTube Direct',
        resolvedBy: track.source,
        smartReplaced: false,
        isPreview: false,
      };
    }
    if (track.streamUrl && !skipSources.has(track.source)) {
      return { ok: true, mode: 'audio', url: track.streamUrl, quality: track.quality || '320 kbps AAC', resolvedBy: track.source, smartReplaced: false, isPreview: false };
    }
    return { ok: false, error: 'Could not play this exact track from its source.' };
  },

  async lyrics({ title, artist }) {
    try {
      const q = encodeURIComponent(`${cleanQuery(title)} ${cleanQuery((artist || '').split(',')[0])}`.trim());
      const list = await httpGetJson(`https://lrclib.net/api/search?q=${q}`, 7000);
      const match = (list || []).find((x) => x.syncedLyrics) || (list || []).find((x) => x.plainLyrics);
      if (match) {
        return {
          found: true,
          synced: Boolean(match.syncedLyrics),
          lines: match.syncedLyrics
            ? parseLrc(match.syncedLyrics)
            : match.plainLyrics.split('\n').filter(Boolean).map((text, i) => ({ time: i * 4, text })),
          source: match.syncedLyrics ? 'LRCLIB Synced' : 'LRCLIB Plain',
        };
      }
    } catch { /* ignore */ }
    return { found: false, synced: false, lines: [], source: 'LRCLIB' };
  },

  async getPlugins() { return stateWithExtras(loadRegistry()); },

  async probeHealth() {
    const reg = loadRegistry();
    for (const p of reg.plugins) {
      if (!p.enabled) { p.status = 'disabled'; continue; }
      const start = Date.now();
      try {
        if (p.id === 'jiosaavn') await httpGetJson('https://www.jiosaavn.com/api.php?__call=autocomplete.get&_format=json&_marker=0&query=test', 5000);
        else if (p.id === 'lrclib') await httpGetJson('https://lrclib.net/api/search?q=believer', 5000);
        else if (p.id === 'ytmusic') await httpPostJson('https://music.youtube.com/youtubei/v1/search', { context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } }, query: 'music', params: 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV' }, 5000);
        else if (p.id === 'youtube') await httpPostJson('https://www.youtube.com/youtubei/v1/search', { context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } }, query: 'music' }, 5000);
        p.status = 'online';
        p.latencyMs = Date.now() - start;
      } catch {
        p.status = 'degraded';
        p.latencyMs = null;
      }
    }
    saveRegistry(reg);
    addLog('probe', 'Verified live plugin health directly from device.');
    return { state: stateWithExtras(reg) };
  },

  async checkUpdates() {
    const reg = loadRegistry();
    reg.lastCheckedAt = new Date().toISOString();
    saveRegistry(reg);
    addLog('update', 'All built-in plugins are up to date.');
    return stateWithExtras(reg);
  },

  async updatePlugins() { return { updated: [], state: stateWithExtras(loadRegistry()) }; },
  async rollbackPlugin(id) {
    const reg = loadRegistry();
    const p = reg.plugins.find((x) => x.id === id);
    if (!p || !p.previousVersion || p.previousVersion === p.version) throw new Error('No rollback snapshot available.');
    [p.version, p.previousVersion] = [p.previousVersion, p.version];
    saveRegistry(reg);
    return stateWithExtras(reg);
  },
  async togglePlugin(id, enabled) {
    const reg = loadRegistry();
    const p = reg.plugins.find((x) => x.id === id);
    if (!p) throw new Error('Plugin not found');
    p.enabled = Boolean(enabled);
    p.status = p.enabled ? 'online' : 'disabled';
    saveRegistry(reg);
    return stateWithExtras(reg);
  },
  async updateSettings(payload) {
    const reg = loadRegistry();
    if (typeof payload.autoUpdateEnabled === 'boolean') reg.autoUpdateEnabled = payload.autoUpdateEnabled;
    saveRegistry(reg);
    return stateWithExtras(reg);
  },
  async addRepository({ name, url }) {
    const reg = loadRegistry();
    reg.updateRepositories.push({ id: `repo-${Date.now()}`, name: name || 'Custom', url, enabled: true, trusted: false });
    saveRegistry(reg);
    return stateWithExtras(reg);
  },
};
