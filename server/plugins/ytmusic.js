const INNERTUBE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Content-Type': 'application/json',
  Accept: 'application/json',
};

function parseDurationToSec(str = '') {
  const parts = String(str).trim().split(':').map((n) => parseInt(n, 10));
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function mapYtmInnertubeResults(data, limit = 15) {
  const tabs = data?.contents?.tabbedSearchResultsRenderer?.tabs || [];
  const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const shelf = sections.find((s) => s.musicShelfRenderer)?.musicShelfRenderer;
  const rows = shelf?.contents || [];

  const out = [];
  for (const row of rows) {
    const m = row.musicResponsiveListItemRenderer;
    if (!m) continue;
    const vid =
      m.playlistItemData?.videoId ||
      m.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
    if (!vid) continue;

    const title = m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Untitled';
    const subRuns = m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
    const subParts = subRuns.map((r) => r.text).join('').split('•').map((s) => s.trim()).filter(Boolean);
    const artistRun = subRuns.find((r) => r.navigationEndpoint?.browseEndpoint?.browseId);
    const channelId = artistRun?.navigationEndpoint?.browseEndpoint?.browseId || '';

    const artist = subParts[0] || 'YouTube Music';
    const lastPart = subParts.at(-1) || '';
    const durMatch = /^\d{1,2}:\d{2}(:\d{2})?$/.test(lastPart);
    const duration = durMatch ? parseDurationToSec(lastPart) : 0;
    const album = subParts.length >= 3 ? subParts[1] : 'YouTube Music';

    const thumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
    const artwork = thumbs.at(-1)?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    const artworkSmall = thumbs[0]?.url || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;

    out.push({
      id: `ytmusic:${vid}`,
      rawId: vid,
      source: 'ytmusic',
      sourceLabel: 'YouTube Music',
      title,
      artist,
      channelId,
      channelSource: channelId ? 'ytmusic' : '',
      album,
      artwork,
      artworkSmall,
      duration,
      streamUrl: null,
      watchUrl: `https://music.youtube.com/watch?v=${vid}`,
      quality: 'YouTube Direct',
      playable: true,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export const ytmusicPlugin = {
  id: 'ytmusic',

  async search(query, limit = 15, mirror = 'https://music.youtube.com/youtubei/v1/search') {
    const url = Array.isArray(mirror) ? (mirror[0] || 'https://music.youtube.com/youtubei/v1/search') : mirror;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
          query,
          params: 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return mapYtmInnertubeResults(data, limit);
    } finally {
      clearTimeout(t);
    }
  },

  async getSuggestions(query) {
    try {
      const res = await fetch('https://music.youtube.com/youtubei/v1/music/get_search_suggestions', {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
          input: query,
        }),
      });
      if (!res.ok) return [];
      const data = await res.json();
      const contents = data?.contents?.[0]?.searchSuggestionsSectionRenderer?.contents || [];
      return contents
        .map((c) => c.searchSuggestionRenderer?.suggestion?.runs?.map((r) => r.text).join(''))
        .filter(Boolean)
        .slice(0, 7);
    } catch {
      return [];
    }
  },

  async searchArtists(query, limit = 15) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch('https://music.youtube.com/youtubei/v1/search', {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
          query,
          params: 'EgWKAQIgAWoMEAMQBBAJEAoQBRAV',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const tabs = data?.contents?.tabbedSearchResultsRenderer?.tabs || [];
      const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
      const shelf = sections.find((s) => s.musicShelfRenderer)?.musicShelfRenderer;
      const out = [];
      for (const row of shelf?.contents || []) {
        const m = row.musicResponsiveListItemRenderer;
        const browseId = m?.navigationEndpoint?.browseEndpoint?.browseId;
        if (!browseId) continue;
        const title = m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Artist';
        const sub = (m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((r) => r.text).join('');
        const thumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        out.push({
          id: browseId,
          title,
          handle: 'YouTube Music',
          subscribers: sub.replace(/^Artist\s*•?\s*/i, '') || 'Artist',
          artwork: thumbs.at(-1)?.url || '',
          source: 'ytmusic',
          url: `https://music.youtube.com/channel/${browseId}`,
        });
        if (out.length >= limit) break;
      }
      return out;
    } finally {
      clearTimeout(t);
    }
  },

  async getArtistPage(browseId) {
    const cleanId = String(browseId || '').trim();
    if (!cleanId) throw new Error('Invalid YT Music artist ID');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch('https://music.youtube.com/youtubei/v1/browse', {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
          browseId: cleanId,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const h = data?.header?.musicImmersiveHeaderRenderer || data?.header?.musicVisualHeaderRenderer || {};
      const title = h.title?.runs?.[0]?.text || 'YouTube Music Artist';
      const subsRaw = h.subscriptionButton?.subscribeButtonRenderer?.subscriberCountText?.runs?.[0]?.text || '';
      const subscribers = subsRaw ? `${subsRaw} subscribers` : '';
      const description = (h.description?.runs || []).map((r) => r.text).join('');
      const thumbs = h.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
      const avatar = thumbs.at(-1)?.url || '';

      const secs = data?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
      const videos = [];
      const playlists = [];
      for (const s of secs) {
        if (s.musicShelfRenderer) {
          for (const row of s.musicShelfRenderer.contents || []) {
            const m = row.musicResponsiveListItemRenderer;
            const vid =
              m?.playlistItemData?.videoId ||
              m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
            if (!vid) continue;
            const rTitle = m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Untitled';
            const rSub = (m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((r) => r.text).join('');
            const rThumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
            videos.push({
              id: `ytmusic:${vid}`,
              rawId: vid,
              source: 'ytmusic',
              sourceLabel: 'YouTube Music',
              title: rTitle,
              artist: title,
              channelId: cleanId,
              channelSource: 'ytmusic',
              album: rSub || title,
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
            const itemThumbs = two.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
            const img = itemThumbs.at(-1)?.url || '';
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
        subscribers,
        videoCount: `${videos.length} tracks`,
        description,
        avatar,
        banner: avatar,
        source: 'ytmusic',
        url: `https://music.youtube.com/channel/${cleanId}`,
        videos,
        playlists,
      };
    } finally {
      clearTimeout(t);
    }
  },

  async getCollection(browseId) {
    const cleanId = String(browseId || '').trim();
    if (!cleanId) throw new Error('Invalid YT Music collection ID');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch('https://music.youtube.com/youtubei/v1/browse', {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
          browseId: cleanId,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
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
        const rows = s.musicShelfRenderer?.contents || s.musicPlaylistShelfRenderer?.contents || [];
        for (const row of rows) {
          const m = row.musicResponsiveListItemRenderer;
          const vid =
            m?.playlistItemData?.videoId ||
            m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
          if (!vid) continue;
          const tTitle = m.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'Untitled';
          const tArtist = m.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text || 'YouTube Music';
          const fixed = m.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || '';
          const rThumbs = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          tracks.push({
            id: `ytmusic:${vid}`,
            rawId: vid,
            source: 'ytmusic',
            sourceLabel: 'YouTube Music',
            title: tTitle,
            artist: tArtist,
            album: title,
            artwork: rThumbs.at(-1)?.url || artwork || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            artworkSmall: rThumbs[0]?.url || artwork || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
            duration: parseDurationToSec(fixed),
            watchUrl: `https://music.youtube.com/watch?v=${vid}`,
            quality: 'YouTube Direct',
            playable: true,
          });
        }
      }
      return { id: cleanId, title, source: 'ytmusic', artwork: artwork || tracks[0]?.artwork || '', tracks };
    } finally {
      clearTimeout(t);
    }
  },

  async resolveStream(track) {
    if (track.source !== 'ytmusic' || !track.rawId) return null;
    // Play DIRECTLY from YouTube via official IFrame JS API — zero 403s, zero JioSaavn conversion!
    return {
      url: `https://www.youtube.com/embed/${encodeURIComponent(track.rawId)}`,
      mode: 'yt-embed',
      videoId: track.rawId,
      quality: 'YouTube Direct',
      source: 'ytmusic',
      isPreview: false,
      localProxy: true,
    };
  },

  async healthCheck(mirror = 'https://music.youtube.com/youtubei/v1/search') {
    const start = Date.now();
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(mirror, {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'IN' } },
          query: 'music',
          params: 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV',
        }),
      });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, latencyMs: Date.now() - start, mirror };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, mirror, error: err.message };
    }
  },
};
