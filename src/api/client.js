import { Capacitor } from '@capacitor/core';
import { NativeSonoraAPI } from '../engine/nativeClient.js';

const IS_NATIVE =
  Capacitor.isNativePlatform() ||
  window.location.protocol === 'file:' ||
  /\.github\.io$/i.test(window.location.hostname);

async function apiGet(path) {
  const res = await fetch(path);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const WebSonoraAPI = {
  discover: () => apiGet('/api/discover'),
  getChart: (id) => apiGet(`/api/charts/${encodeURIComponent(id)}`),
  search: (q, source = 'all') => apiGet(`/api/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(source)}`),
  searchPlaylists: (q) => apiGet(`/api/playlists/search?q=${encodeURIComponent(q)}`),
  getPlaylist: (id, source = 'youtube', itemType = 'playlist') =>
    apiGet(`/api/playlists/${encodeURIComponent(id)}?source=${encodeURIComponent(source)}&type=${encodeURIComponent(itemType)}`),
  importPlaylistUrl: (url) => apiPost('/api/playlists/import', { url }),
  searchChannels: (q, source = 'all') =>
    apiGet(`/api/channels/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(source)}`),
  getChannel: (id, source = 'youtube') =>
    apiGet(`/api/channels/${encodeURIComponent(id)}?source=${encodeURIComponent(source)}`),
  getChannelMore: (payload) => apiPost('/api/channels/more', payload),
  openChannelInput: (input) => apiPost('/api/channels/open', { input }),
  resolveDownload: (track) => apiPost('/api/download/resolve', { track }),
  suggestions: (q) => apiGet(`/api/suggestions?q=${encodeURIComponent(q)}`),
  resolveStream: (track, options = {}) => apiPost('/api/stream/resolve', { track, ...options }),
  lyrics: ({ title, artist, album, duration }) =>
    apiGet(`/api/lyrics?title=${encodeURIComponent(title || '')}&artist=${encodeURIComponent(artist || '')}&album=${encodeURIComponent(album || '')}&duration=${Math.round(duration || 0)}`),
  importSpotifyUrl: (url) => apiPost('/api/import', { url }),
  getPlugins: () => apiGet('/api/plugins'),
  probeHealth: () => apiPost('/api/plugins/health'),
  checkUpdates: () => apiPost('/api/plugins/check-updates'),
  updatePlugins: (pluginId = null) => apiPost('/api/plugins/update', { pluginId }),
  rollbackPlugin: (id) => apiPost(`/api/plugins/${encodeURIComponent(id)}/rollback`),
  togglePlugin: (id, enabled) => apiPost(`/api/plugins/${encodeURIComponent(id)}/toggle`, { enabled }),
  updateSettings: (payload) => apiPost('/api/plugins/settings', payload),
  addRepository: (payload) => apiPost('/api/plugins/repositories', payload),
};

export const SonoraAPI = IS_NATIVE ? NativeSonoraAPI : WebSonoraAPI;

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function sourceColor(source) {
  switch (source) {
    case 'jiosaavn': return '#10b981';
    case 'ytmusic': return '#f43f5e';
    case 'youtube': return '#f97316';
    default: return '#a78bfa';
  }
}

export function sourceShort(source) {
  switch (source) {
    case 'jiosaavn': return 'SAAVN';
    case 'ytmusic': return 'YTM';
    case 'youtube': return 'YT';
    default: return 'AUDIO';
  }
}
