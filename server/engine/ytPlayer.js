const PLAYER_URL = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';

const CLIENTS = [
  {
    name: 'ANDROID',
    userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
    context: {
      client: {
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        androidSdkVersion: 34,
        hl: 'en',
        gl: 'IN',
      },
    },
  },
  {
    name: 'IOS',
    userAgent: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X)',
    context: {
      client: {
        clientName: 'IOS',
        clientVersion: '20.10.4',
        deviceMake: 'Apple',
        deviceModel: 'iPhone16,2',
        hl: 'en',
        gl: 'IN',
      },
    },
  },
];

// In-memory cache: videoId -> { url, mimeType, bitrate, contentLength, durationSec, userAgent, expiresAt }
const cache = new Map();
const CACHE_TTL_MS = 25 * 60 * 1000;

export async function resolveYoutubeAudio(videoId) {
  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;

  const cached = cache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) return cached;

  for (const client of CLIENTS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(PLAYER_URL, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': client.userAgent,
          Accept: 'application/json',
        },
        body: JSON.stringify({ videoId, context: client.context }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.playabilityStatus?.status !== 'OK') continue;

      const formats = (data?.streamingData?.adaptiveFormats || []).filter(
        (f) => f.mimeType?.startsWith('audio/mp4') && typeof f.url === 'string' && f.url.startsWith('http')
      );
      if (!formats.length) continue;

      formats.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      const best = formats[0];
      const entry = {
        url: best.url,
        mimeType: best.mimeType?.split(';')[0] || 'audio/mp4',
        bitrate: best.bitrate || 128000,
        contentLength: best.contentLength ? Number(best.contentLength) : null,
        durationSec: best.approxDurationMs ? Math.round(Number(best.approxDurationMs) / 1000) : 0,
        userAgent: client.userAgent,
        clientName: client.name,
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
      cache.set(videoId, entry);
      return entry;
    } catch {
      // Try next client
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

export function clearYoutubeCache(videoId) {
  cache.delete(videoId);
}
