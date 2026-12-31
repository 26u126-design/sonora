import { Capacitor } from '@capacitor/core';
import { NativeSonoraAPI } from '../engine/nativeClient.js';

const API_BASE_STORAGE_KEY = 'sonora_api_base';

export function getApiBase() {
  try {
    const stored = localStorage.getItem(API_BASE_STORAGE_KEY);
    if (stored && /^https?:\/\//i.test(stored.trim())) {
      return stored.trim().replace(/\/+$/, '');
    }
  } catch { /* ignore */ }
  const envBase = import.meta.env.VITE_API_BASE || '';
  return envBase ? String(envBase).trim().replace(/\/+$/, '') : '';
}

export function setApiBase(url) {
  try {
    const clean = String(url || '').trim().replace(/\/+$/, '');
    if (clean && /^https?:\/\//i.test(clean)) {
      localStorage.setItem(API_BASE_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(API_BASE_STORAGE_KEY);
    }
  } catch { /* ignore */ }
}

const isStaticGithubHost =
  typeof window !== 'undefined' && /\.github\.io$/i.test(window.location.hostname);

export const IS_BROWSER_CORS_LIMITED =
  !Capacitor.isNativePlatform() &&
  typeof window !== 'undefined' &&
  window.location.protocol !== 'file:' &&
  isStaticGithubHost &&
  !getApiBase();

const IS_NATIVE =
  Capacitor.isNativePlatform() ||
  (typeof window !== 'undefined' && window.location.protocol === 'file:') ||
  IS_BROWSER_CORS_LIMITED;

async function apiGet(path) {
  const res = await fetch(`${getApiBase()}${path}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function apiPost(path, body = {}) {
  const res = await fetch(`${getApiBase()}${path}`, {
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

export function formatPlayedAt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, now)) return `Today, ${timeStr}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return `Yesterday, ${timeStr}`;
  const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  return `${dateStr}, ${timeStr}`;
}

export function getTrackSourceUrl(track) {
  if (!track) return '';
  if (track.watchUrl && /^https?:\/\//i.test(track.watchUrl)) return track.watchUrl;
  if (track.source === 'ytmusic' && track.rawId) {
    return `https://music.youtube.com/watch?v=${encodeURIComponent(track.rawId)}`;
  }
  if (track.source === 'youtube' && track.rawId) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(track.rawId)}`;
  }
  if (track.permaUrl && /^https?:\/\//i.test(track.permaUrl)) return track.permaUrl;
  if (track.externalUrl && /^https?:\/\//i.test(track.externalUrl)) return track.externalUrl;
  if (track.url && /^https?:\/\//i.test(track.url) && !/\.(m4a|mp3|aac|mp4)(\?|$)/i.test(track.url)) {
    return track.url;
  }
  return '';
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
