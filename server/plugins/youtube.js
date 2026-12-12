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
    const views = parts[0] || '';
    const published = parts[1] || '';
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
      duration: parseDurationToSec(durText),
      views,
      published,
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
      duration: parseDurationToSec(v.lengthText?.simpleText || ''),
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

export function mapYtWebInnertubeResults(data, limit = 15) {
  const contents =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const out = [];
  const seen = new Set();
  const pushItem = (raw) => {
    if (!raw || out.length >= limit) return;
    const v = raw.videoRenderer || raw.compactVideoRenderer || raw.gridVideoRenderer;
    if (v?.videoId && !seen.has(v.videoId)) {
      seen.add(v.videoId);
      const vid = v.videoId;
      const title = v.title?.runs?.map((r) => r.text).join('') || v.title?.simpleText || 'Untitled';
      const ownerRun = v.ownerText?.runs?.[0] || v.shortBylineText?.runs?.[0];
      const artist = ownerRun?.text || 'YouTube';
      const channelId = ownerRun?.navigationEndpoint?.browseEndpoint?.browseId || '';
      const durText = v.lengthText?.simpleText || '';
      const duration = parseDurationToSec(durText);
      const thumbs = v.thumbnail?.thumbnails || [];
      const artwork = fixUrl(thumbs.at(-1)?.url) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
      const artworkSmall = fixUrl(thumbs[0]?.url) || `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;

      out.push({
        id: `youtube:${vid}`,
        rawId: vid,
        source: 'youtube',
        sourceLabel: 'YouTube',
        title,
        artist,
        channelId,
        album: 'YouTube Video',
        artwork,
        artworkSmall,
        duration,
        streamUrl: null,
        watchUrl: `https://www.youtube.com/watch?v=${vid}`,
        quality: 'YouTube Direct',
        playable: true,
      });
      return;
    }
    if (raw.lockupViewModel?.contentId && (raw.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' || !raw.lockupViewModel.contentType)) {
      const parsed = parseChannelVideoItem(raw, 'YouTube', '');
      if (parsed && !seen.has(parsed.rawId)) {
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
  for (const section of contents) {
    const items = section.itemSectionRenderer?.contents || [];
    for (const item of items) {
      pushItem(item);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export const youtubePlugin = {
  id: 'youtube',

  async search(query, limit = 15, mirror = 'https://www.youtube.com/youtubei/v1/search') {
    const url = Array.isArray(mirror) ? (mirror[0] || 'https://www.youtube.com/youtubei/v1/search') : mirror;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
          query: query.trim(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return mapYtWebInnertubeResults(data, limit);
    } finally {
      clearTimeout(t);
    }
  },

  async searchPlaylists(query, limit = 15, mirror = 'https://www.youtube.com/youtubei/v1/search') {
    const url = Array.isArray(mirror) ? (mirror[0] || 'https://www.youtube.com/youtubei/v1/search') : mirror;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
          query: query.trim(),
          params: 'EgIQAw==',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const contents =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
      const out = [];
      for (const section of contents) {
        for (const item of section.itemSectionRenderer?.contents || []) {
          const vm = item.lockupViewModel;
          if (vm?.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' && vm.contentId) {
            const title = vm.metadata?.lockupMetadataViewModel?.title?.content || 'Playlist';
            const rows = vm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
            const chPart = rows[0]?.metadataParts?.[0]?.text;
            const channel = chPart?.content || 'YouTube';
            const channelId = chPart?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint?.browseId || '';
            const sources = vm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources || [];
            out.push({
              id: vm.contentId,
              title,
              channel,
              channelId,
              source: 'youtube',
              artwork: fixUrl(sources.at(-1)?.url),
              url: `https://www.youtube.com/playlist?list=${vm.contentId}`,
            });
          } else if (item.playlistRenderer?.playlistId) {
            const pr = item.playlistRenderer;
            const chRun = pr.shortBylineText?.runs?.[0];
            out.push({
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
          if (out.length >= limit) return out;
        }
      }
      return out;
    } finally {
      clearTimeout(t);
    }
  },

  async searchChannels(query, limit = 15, mirror = 'https://www.youtube.com/youtubei/v1/search') {
    const url = Array.isArray(mirror) ? (mirror[0] || 'https://www.youtube.com/youtubei/v1/search') : mirror;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
          query: query.trim(),
          params: 'EgIQAg==',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const contents =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
      const out = [];
      for (const section of contents) {
        for (const item of section.itemSectionRenderer?.contents || []) {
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
          if (out.length >= limit) return out;
        }
      }
      return out;
    } finally {
      clearTimeout(t);
    }
  },

  async resolveChannelId(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    if (/^UC[a-zA-Z0-9_-]{20,}$/.test(raw)) return raw;
    let url = raw;
    if (raw.startsWith('@')) {
      url = `https://www.youtube.com/${raw}`;
    } else if (!/^https?:\/\//i.test(raw)) {
      url = `https://www.youtube.com/@${raw}`;
    }
    const chMatch = url.match(/\/channel\/(UC[a-zA-Z0-9_-]{20,})/);
    if (chMatch) return chMatch[1];

    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/navigation/resolve_url', {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
          url,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.endpoint?.browseEndpoint?.browseId || null;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  },

  async getChannel(channelIdOrHandle, { limit = 120, playlistLimit = 200 } = {}) {
    const chId = await this.resolveChannelId(channelIdOrHandle);
    if (!chId) throw new Error('Could not find that YouTube channel.');

    const fetchBrowse = async (browseId, params, continuation) => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 9000);
      try {
        const body = {
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
        };
        if (continuation) {
          body.continuation = continuation;
        } else {
          body.browseId = browseId;
          if (params) body.params = params;
        }
        const res = await fetch('https://www.youtube.com/youtubei/v1/browse', {
          method: 'POST',
          headers: INNERTUBE_HEADERS,
          signal: ctrl.signal,
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } finally {
        clearTimeout(t);
      }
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
    const handle =
      metaRows[0]?.metadataParts?.[0]?.text?.content ||
      c4.channelHandleText?.runs?.[0]?.text ||
      '';
    const secondRowParts = (metaRows[1]?.metadataParts || []).map((p) => p?.text?.content).filter(Boolean);
    const subscribers = secondRowParts.find((s) => /subscriber/i.test(s)) || c4.subscriberCountText?.simpleText || '';
    const videoCount = secondRowParts.find((s) => /video/i.test(s)) || c4.videosCountText?.runs?.map((r) => r.text).join('') || '';

    const tabs = homeData?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
    const videosParams =
      tabs.find((t) => /^videos$/i.test(t.tabRenderer?.title))?.tabRenderer?.endpoint?.browseEndpoint?.params ||
      'EgZ2aWRlb3PyBgQKAjoA';
    const playlistsParams =
      tabs.find((t) => /^playlists$/i.test(t.tabRenderer?.title))?.tabRenderer?.endpoint?.browseEndpoint?.params ||
      'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA';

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
        const secs = sel?.sectionListRenderer?.contents || [];
        for (const sec of secs) {
          for (const it of sec?.itemSectionRenderer?.contents || []) {
            const grid = it?.gridRenderer?.items || it?.shelfRenderer?.content?.horizontalListRenderer?.items || [];
            for (const g of grid) pushVideo(g);
            videosContinuation = videosContinuation || getContToken(grid);
          }
        }
      } else {
        videosContinuation = getContToken(gridItems);
      }

      // Automatically follow up to 3 more continuation pages (~120 videos total)
      let page = 1;
      while (videosContinuation && videos.length < limit && page < 4) {
        try {
          const next = await fetchBrowse(null, null, videosContinuation);
          const contItems = (next?.onResponseReceivedActions || []).flatMap(
            (a) => a.appendContinuationItemsAction?.continuationItems || []
          );
          if (!contItems.length) {
            videosContinuation = null;
            break;
          }
          for (const entry of contItems) {
            if (entry?.richItemRenderer?.content) pushVideo(entry.richItemRenderer.content);
            else pushVideo(entry);
          }
          videosContinuation = getContToken(contItems);
          page++;
        } catch {
          break;
        }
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
      const secs = sel?.sectionListRenderer?.contents || [];
      for (const sec of secs) {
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

      // Automatically fetch remaining playlist pages (up to 10 pages / ~200 playlists)
      let pPage = 1;
      while (playlistsContinuation && playlists.length < playlistLimit && pPage < 10) {
        try {
          const next = await fetchBrowse(null, null, playlistsContinuation);
          const contItems = (next?.onResponseReceivedActions || []).flatMap(
            (a) => a.appendContinuationItemsAction?.continuationItems || []
          );
          if (!contItems.length) {
            playlistsContinuation = null;
            break;
          }
          for (const entry of contItems) {
            if (entry?.richItemRenderer?.content) pushPlaylist(entry.richItemRenderer.content);
            else pushPlaylist(entry);
          }
          playlistsContinuation = getContToken(contItems);
          pPage++;
        } catch {
          break;
        }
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
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/browse', {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
          continuation,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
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
    } finally {
      clearTimeout(t);
    }
  },

  async getPlaylistVideos(playlistId, limit = 50) {
    const cleanId = String(playlistId || '').replace(/^VL/, '').trim();
    if (!cleanId) throw new Error('Invalid playlist ID');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/browse', {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
          browseId: `VL${cleanId}`,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const title =
        data?.metadata?.playlistMetadataRenderer?.title ||
        data?.header?.pageHeaderRenderer?.pageTitle ||
        'YouTube Playlist';
      const tab = data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content;
      const sections = tab?.sectionListRenderer?.contents || [];
      const tracks = [];
      for (const s of sections) {
        const items = s.itemSectionRenderer?.contents || [];
        for (const it of items) {
          const vm = it.lockupViewModel;
          if (vm?.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' && vm.contentId) {
            const vid = vm.contentId;
            const vTitle = vm.metadata?.lockupMetadataViewModel?.title?.content || 'Untitled';
            const rows = vm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
            const channel = rows[0]?.metadataParts?.[0]?.text?.content || 'YouTube';
            const sources = vm.contentImage?.thumbnailViewModel?.image?.sources || [];
            tracks.push({
              id: `youtube:${vid}`,
              rawId: vid,
              source: 'youtube',
              sourceLabel: 'YouTube',
              title: vTitle,
              artist: channel,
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
                duration: parseDurationToSec(pv.lengthText?.simpleText || ''),
                watchUrl: `https://www.youtube.com/watch?v=${vid}`,
                quality: 'YouTube Direct',
                playable: true,
              });
              if (tracks.length >= limit) break;
            }
          }
          if (tracks.length >= limit) break;
        }
        if (tracks.length >= limit) break;
      }
      return {
        id: cleanId,
        title,
        source: 'youtube',
        artwork: tracks[0]?.artwork || '',
        tracks,
      };
    } finally {
      clearTimeout(t);
    }
  },

  async resolveStream(track) {
    if (track.source !== 'youtube' || !track.rawId) return null;
    // Play DIRECTLY from YouTube via official IFrame JS API — zero 403s, zero JioSaavn conversion!
    return {
      url: `https://www.youtube.com/embed/${encodeURIComponent(track.rawId)}`,
      mode: 'yt-embed',
      videoId: track.rawId,
      quality: 'YouTube Direct',
      source: 'youtube',
      isPreview: false,
      localProxy: true,
    };
  },

  async healthCheck(mirror = 'https://www.youtube.com/youtubei/v1/search') {
    const start = Date.now();
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(mirror, {
        method: 'POST',
        headers: INNERTUBE_HEADERS,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'IN' } },
          query: 'music',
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
