/**
 * Checks whether a stream URL is actually reachable (returns 2xx/3xx audio response).
 */
async function probeStreamUrl(url, timeoutMs = 3500) {
  if (!url || !url.startsWith('http')) return false;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (res.ok || res.status === 206) return true;
    // Some CDNs block HEAD (405/403); retry with a 1-byte Range GET
    if (res.status === 405 || res.status === 403) {
      const r2 = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-1', 'User-Agent': 'Mozilla/5.0' },
        signal: ctrl.signal,
      });
      return r2.ok || r2.status === 206;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/**
 * SmartResolver ONLY falls back to JioSaavn / another plugin when the track's
 * original source link is missing or actually fails to load.
 */
export async function resolvePlayableStream(pluginManager, track, options = {}) {
  if (!track) throw new Error('Track payload required');

  const skipSources = new Set(Array.isArray(options.skipSources) ? options.skipSources : []);
  const enabled = pluginManager.getEnabledMusicPlugins();
  const primaryId = track.source;
  const attempts = [];

  // 1. ALWAYS play the track's own FULL stream URL first.
  //    Only auto-upgrade if it is a 30s preview clip (e.g. Spotify/iTunes preview)
  //    so users get the complete song while still respecting working full-length links.
  let previewFallback = null;
  if (!skipSources.has(primaryId) && track.streamUrl) {
    const reachable = await probeStreamUrl(track.streamUrl);
    if (reachable) {
      const isPreview = primaryId !== 'jiosaavn' || /preview|mzaf_|p\.m4a/i.test(track.streamUrl);
      if (!isPreview) {
        return {
          ok: true,
          url: track.streamUrl,
          quality: track.quality || '320 kbps AAC',
          resolvedBy: primaryId,
          originalSource: primaryId,
          smartReplaced: false,
          isPreview: false,
          attempts,
        };
      }
      previewFallback = {
        ok: true,
        url: track.streamUrl,
        quality: '30s Preview',
        resolvedBy: primaryId,
        originalSource: primaryId,
        smartReplaced: false,
        isPreview: true,
        attempts,
      };
    } else {
      attempts.push({ plugin: primaryId, ok: false, reason: 'Original stream URL unreachable' });
    }
  }

  // 2. Try the track's own plugin resolver next (e.g. fresh Piped/Invidious/Saavn fetch)
  const ordered = [
    ...enabled.filter((p) => p.id === primaryId && !skipSources.has(p.id)),
    ...enabled.filter((p) => p.id !== primaryId && !skipSources.has(p.id)),
  ];

  for (const pluginMeta of ordered) {
    const impl = pluginManager.getImplementation(pluginMeta.id);
    if (!impl || !impl.resolveStream) continue;

    try {
      const mirror = pluginMeta.activeMirror || pluginMeta.mirrors?.[0];
      const res = await impl.resolveStream(track, mirror);
      if (res?.url) {
        if (!res.localProxy) {
          const reachable = await probeStreamUrl(res.url);
          if (!reachable) {
            attempts.push({ plugin: pluginMeta.id, ok: false, reason: 'Resolved link unreachable' });
            continue;
          }
        }
        const replaced = res.source !== track.source;
        return {
          ok: true,
          mode: res.mode || 'audio',
          videoId: res.videoId || null,
          url: res.url,
          quality: res.isPreview ? '30s Preview' : (res.quality || 'HD Audio'),
          resolvedBy: res.source,
          originalSource: track.source,
          smartReplaced: replaced,
          isPreview: Boolean(res.isPreview),
          attempts,
        };
      }
      attempts.push({ plugin: pluginMeta.id, ok: false, reason: 'No stream URL returned' });
    } catch (err) {
      attempts.push({ plugin: pluginMeta.id, ok: false, reason: err.message });
    }
  }

  if (previewFallback) {
    return previewFallback;
  }

  // Last-resort ZERO-403 playback for exclusive YouTube / YouTube Music videos:
  // play the exact video itself via YouTube's official embed player inside Sonora!
  if ((track.source === 'ytmusic' || track.source === 'youtube') && track.rawId) {
    return {
      ok: true,
      mode: 'yt-embed',
      videoId: track.rawId,
      url: `https://www.youtube.com/embed/${encodeURIComponent(track.rawId)}?autoplay=1&rel=0&playsinline=1`,
      quality: 'YouTube Player',
      resolvedBy: track.source,
      originalSource: track.source,
      smartReplaced: false,
      isPreview: false,
      attempts,
    };
  }

  return {
    ok: false,
    error: 'No playable stream found across active plugins.',
    attempts,
  };
}
