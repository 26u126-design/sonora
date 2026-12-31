import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { SonoraAPI } from './api/client.js';
import { useAudio } from './hooks/useAudio.js';
import { Sidebar } from './components/Sidebar.jsx';
import { DiscoverView } from './components/DiscoverView.jsx';
import { SearchView } from './components/SearchView.jsx';
import { ChartView } from './components/ChartView.jsx';
import { RecentlyPlayedView } from './components/RecentlyPlayedView.jsx';
import { LibraryView } from './components/LibraryView.jsx';
import { PlaylistView } from './components/PlaylistView.jsx';
import { ChannelView } from './components/ChannelView.jsx';
import { PluginsView } from './components/PluginsView.jsx';
import { MiniPlayer } from './components/MiniPlayer.jsx';
import { CameraIsland } from './components/CameraIsland.jsx';
import { NowPlayingModal } from './components/NowPlayingModal.jsx';
import { SleepTimerModal } from './components/SleepTimerModal.jsx';

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage full or unavailable */ }
}

const IS_LITE = import.meta.env.VITE_LITE_MODE === 'true';

export default function App() {
  const [activeView, setActiveView] = useState(IS_LITE ? 'search' : 'discover');
  const [charts, setCharts] = useState([]);
  const [trending, setTrending] = useState([]);
  const [selectedChart, setSelectedChart] = useState(null);
  const [pluginsState, setPluginsState] = useState(null);

  const [queue, setQueue] = useState([]);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [resolvedInfo, setResolvedInfo] = useState(null);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);

  const [likedTracks, setLikedTracks] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sonora_likes') || '[]'); } catch { return []; }
  });
  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  const [downloadedTracks, setDownloadedTracks] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sonora_downloads') || '[]'); } catch { return []; }
  });
  const [downloadedPlaylists, setDownloadedPlaylists] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sonora_downloaded_playlists') || '[]'); } catch { return []; }
  });
  const downloadedIds = useMemo(
    () => new Set(downloadedTracks.filter((t) => (t.status || 'completed') === 'completed').map((t) => t.id)),
    [downloadedTracks]
  );
  const [batchDownloading, setBatchDownloading] = useState(false);

  const [playHistory, setPlayHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sonora_play_history') || '[]'); } catch { return []; }
  });
  const [searchHistory, setSearchHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sonora_search_history') || '[]'); } catch { return []; }
  });
  const [playlists, setPlaylists] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sonora_playlists') || '[]'); } catch { return []; }
  });
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [channelLoadingMore, setChannelLoadingMore] = useState(false);
  const [subscribedChannels, setSubscribedChannels] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sonora_subscribed_channels') || '[]'); } catch { return []; }
  });
  const [prevView, setPrevView] = useState('library');
  const [channelBackView, setChannelBackView] = useState('search');
  const [addTargetTrack, setAddTargetTrack] = useState(null);

  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [sleepRemaining, setSleepRemaining] = useState(0);
  const [inPip, setInPip] = useState(false);

  useEffect(() => {
    const onPip = (e) => setInPip(Boolean(e.detail));
    window.addEventListener('sonora-pip', onPip);
    return () => window.removeEventListener('sonora-pip', onPip);
  }, []);

  // Hide mobile bottom nav/mini-player immediately when typing in an input
  useEffect(() => {
    const onFocusIn = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') {
        document.body.classList.add('ime-open');
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          document.body.classList.remove('ime-open');
        }
      }, 120);
    };
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  const [lyrics, setLyrics] = useState(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((msg) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, msg }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  const playNextRef = React.useRef(() => {});
  const playPrevRef = React.useRef(() => {});
  const handleStreamErrorRef = React.useRef(() => {});

  const consecutiveErrorsRef = React.useRef(0);
  const playSeqRef = React.useRef(0);

  const audio = useAudio({
    onEnded: () => playNextRef.current?.(),
    onPrev: () => playPrevRef.current?.(),
    onNext: () => playNextRef.current?.(),
    onError: (code) => handleStreamErrorRef.current?.(code),
  });

  const discoverLoadedRef = React.useRef(false);

  // Initial Discover & Plugin Hub bootstrap (skipped in Lite mode for instant clean Search opening)
  useEffect(() => {
    if (IS_LITE) return;
    if (discoverLoadedRef.current) return;
    discoverLoadedRef.current = true;
    SonoraAPI.discover()
      .then((d) => {
        setCharts(d.charts || []);
        setTrending(d.recentlyTrending || []);
        setPluginsState(d.plugins || null);
        if ((d.recentlyTrending || []).length > 0) setQueue(d.recentlyTrending);
      })
      .catch(() => {
        notify('Unable to load Discover feed — check your internet connection.');
      });
  }, [notify]);

  // Persist liked songs, play history, and search history locally
  useEffect(() => {
    safeSetStorage('sonora_likes', likedTracks);
  }, [likedTracks]);

  useEffect(() => {
    safeSetStorage('sonora_downloads', downloadedTracks);
  }, [downloadedTracks]);

  useEffect(() => {
    safeSetStorage('sonora_downloaded_playlists', downloadedPlaylists);
  }, [downloadedPlaylists]);

  // Receive real Android DownloadManager completion / failure events
  useEffect(() => {
    const onDlStatus = (e) => {
      const d = e.detail || {};
      if (!d.trackId && !d.fileName) return;
      setDownloadedTracks((prev) => prev.map((item) => {
        const match = (d.trackId && item.id === d.trackId) || (!d.trackId && item.fileName === d.fileName);
        if (!match) return item;
        return {
          ...item,
          status: d.status === 'completed' ? 'completed' : 'failed',
          bytes: Number(d.bytes || item.bytes || 0),
          folderName: d.folderName || item.folderName || '',
          reason: d.reason || '',
          downloadedAt: new Date().toISOString(),
        };
      }));
      if (d.status === 'completed') {
        const mb = d.bytes ? ` (${(d.bytes / (1024 * 1024)).toFixed(1)} MB)` : '';
        notify(`Downloaded: ${d.fileName}${mb}`);
      } else if (d.status === 'failed') {
        notify(`Download failed: ${d.fileName} — ${d.reason || 'Error'}`);
      }
    };
    window.addEventListener('sonora-download-status', onDlStatus);
    return () => window.removeEventListener('sonora-download-status', onDlStatus);
  }, [notify]);

  // Reconcile localStorage download entries against real files on disk (Android)
  const verifyDownloadedFiles = useCallback(() => {
    if (!window.SonoraAndroid?.listDownloadedFiles) return;
    try {
      const raw = window.SonoraAndroid.listDownloadedFiles();
      const files = JSON.parse(raw || '[]');
      const byKey = new Map();
      const byName = new Map();
      for (const f of files) {
        if (!f?.fileName) continue;
        const nameKey = String(f.fileName).toLowerCase();
        const folderKey = String(f.folderName || '').toLowerCase();
        byKey.set(`${folderKey}/${nameKey}`, f);
        if (!byName.has(nameKey)) byName.set(nameKey, f);
      }
      setDownloadedTracks((prev) => prev.map((item) => {
        if (item.status === 'downloading') return item;
        const nameKey = String(item.fileName || '').toLowerCase();
        const folderKey = String(item.folderName || '').toLowerCase();
        const found = byKey.get(`${folderKey}/${nameKey}`) || byName.get(nameKey);
        if (found) {
          return { ...item, status: 'completed', bytes: found.bytes || item.bytes || 0, folderName: found.folderName || item.folderName || '', reason: '' };
        }
        return { ...item, status: 'failed', reason: item.reason || 'File not found on device storage' };
      }));
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    verifyDownloadedFiles();
  }, [verifyDownloadedFiles]);

  useEffect(() => {
    safeSetStorage('sonora_play_history', playHistory);
  }, [playHistory]);

  useEffect(() => {
    safeSetStorage('sonora_search_history', searchHistory);
  }, [searchHistory]);

  useEffect(() => {
    safeSetStorage('sonora_playlists', playlists);
  }, [playlists]);

  useEffect(() => {
    safeSetStorage('sonora_subscribed_channels', subscribedChannels);
  }, [subscribedChannels]);

  const createPlaylist = useCallback((name) => {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const pl = { id: `custom-${Date.now()}`, title: clean, isCustom: true, artwork: '', tracks: [] };
    setPlaylists((prev) => [pl, ...prev]);
    notify(`Created playlist "${clean}"`);
    return pl;
  }, [notify]);

  const deletePlaylist = useCallback((id) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
    if (selectedPlaylist?.id === id) {
      setSelectedPlaylist(null);
      setActiveView('library');
    }
    notify('Playlist deleted');
  }, [selectedPlaylist, notify]);

  const saveImportedPlaylist = useCallback((pl) => {
    if (!pl?.id) return;
    setPlaylists((prev) => {
      if (prev.some((x) => x.id === pl.id)) {
        notify(`Removed "${pl.title}" from Library`);
        return prev.filter((x) => x.id !== pl.id);
      }
      notify(`Saved "${pl.title}" to Library`);
      return [{ ...pl, isCustom: false }, ...prev];
    });
  }, [notify]);

  const addTrackToPlaylist = useCallback((playlistId, track) => {
    setPlaylists((prev) => prev.map((p) => {
      if (p.id !== playlistId) return p;
      if ((p.tracks || []).some((t) => t.id === track.id)) return p;
      const tracks = [...(p.tracks || []), track];
      const updated = { ...p, tracks, artwork: p.artwork || track.artwork || '' };
      if (selectedPlaylist?.id === playlistId) setSelectedPlaylist(updated);
      return updated;
    }));
    setAddTargetTrack(null);
    notify(`Added "${track.title}" to playlist`);
  }, [selectedPlaylist, notify]);

  const removeTrackFromPlaylist = useCallback((playlistId, trackId) => {
    setPlaylists((prev) => prev.map((p) => {
      if (p.id !== playlistId) return p;
      const tracks = (p.tracks || []).filter((t) => t.id !== trackId);
      const updated = { ...p, tracks };
      if (selectedPlaylist?.id === playlistId) setSelectedPlaylist(updated);
      return updated;
    }));
  }, [selectedPlaylist]);

  const openYoutubePlaylist = useCallback(async (playlistId, source = 'youtube', itemType = 'playlist') => {
    try {
      notify('Loading playlist...');
      const pl = await SonoraAPI.getPlaylist(playlistId, source, itemType);
      setPrevView(activeView);
      setSelectedPlaylist({ ...pl, isCustom: false });
      setActiveView('playlist');
    } catch (err) {
      notify(err.message || 'Could not load playlist');
    }
  }, [activeView, notify]);

  const openYoutubeChannel = useCallback(async (channelIdOrHandle, source = 'youtube') => {
    if (!channelIdOrHandle) return;
    try {
      notify('Loading channel...');
      const ch = await SonoraAPI.getChannel(channelIdOrHandle, source);
      if (activeView !== 'channel') setChannelBackView(activeView);
      setSelectedChannel(ch);
      setActiveView('channel');
    } catch (err) {
      notify(err.message || 'Could not load channel');
    }
  }, [activeView, notify]);

  const loadMoreChannelItems = useCallback(async (type = 'videos') => {
    if (!selectedChannel || channelLoadingMore) return;
    const continuation = type === 'playlists'
      ? selectedChannel.playlistsContinuation
      : selectedChannel.videosContinuation;
    if (!continuation) return;
    setChannelLoadingMore(true);
    try {
      const data = await SonoraAPI.getChannelMore({
        continuation,
        type,
        channelTitle: selectedChannel.title,
        channelId: selectedChannel.id,
      });
      setSelectedChannel((prev) => {
        if (!prev || prev.id !== selectedChannel.id) return prev;
        if (type === 'playlists') {
          const seen = new Set((prev.playlists || []).map((x) => x.id));
          const added = (data.items || []).filter((x) => !seen.has(x.id));
          return {
            ...prev,
            playlists: [...(prev.playlists || []), ...added],
            playlistsContinuation: data.continuation || null,
          };
        }
        const seen = new Set((prev.videos || []).map((x) => x.id));
        const added = (data.items || []).filter((x) => !seen.has(x.id));
        return {
          ...prev,
          videos: [...(prev.videos || []), ...added],
          videosContinuation: data.continuation || null,
        };
      });
    } catch (err) {
      notify(err.message || 'Could not load more items');
    } finally {
      setChannelLoadingMore(false);
    }
  }, [selectedChannel, channelLoadingMore, notify]);

  const toggleSubscribeChannel = useCallback((ch) => {
    if (!ch?.id) return;
    setSubscribedChannels((prev) => {
      if (prev.some((x) => x.id === ch.id && (x.source || 'youtube') === (ch.source || 'youtube'))) {
        notify(`Unsubscribed from ${ch.title}`);
        return prev.filter((x) => !(x.id === ch.id && (x.source || 'youtube') === (ch.source || 'youtube')));
      }
      notify(`Subscribed to ${ch.title}`);
      return [
        {
          id: ch.id,
          source: ch.source || 'youtube',
          title: ch.title,
          handle: ch.handle || '',
          subscribers: ch.subscribers || '',
          avatar: ch.avatar || '',
          url: ch.url || '',
        },
        ...prev,
      ];
    });
  }, [notify]);

  const openSavedPlaylist = useCallback((pl) => {
    setPrevView(activeView);
    setSelectedPlaylist(pl);
    setActiveView('playlist');
  }, [activeView]);

  const recordPlayHistory = useCallback((track) => {
    if (!track?.id) return;
    setPlayHistory((prev) => {
      const filtered = prev.filter((t) => t.id !== track.id);
      return [{ ...track, playedAt: new Date().toISOString() }, ...filtered].slice(0, 100);
    });
  }, []);

  const saveSearch = useCallback((q) => {
    const clean = String(q || '').trim();
    if (!clean) return;
    setSearchHistory((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== clean.toLowerCase());
      return [clean, ...filtered].slice(0, 20);
    });
  }, []);

  const removeSearch = useCallback((q) => {
    setSearchHistory((prev) => prev.filter((item) => item !== q));
  }, []);

  // Sleep timer countdown with gentle fade-out
  useEffect(() => {
    if (sleepRemaining <= 0) return;
    const t = setInterval(() => {
      setSleepRemaining((prev) => {
        if (prev <= 1) {
          audio.fadeAndPause();
          notify('Sleep timer finished — fading out.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [sleepRemaining, audio, notify]);

  // Sync current track & playback state to Android's Live Camera-Cutout Pill
  // Note: NEVER shift YouTube / YT Music tracks to JioSaavn when exiting the app — keep the exact source!
  useEffect(() => {
    if (!currentTrack) return;
    // When native MediaPlayer is driving playback, it owns the live pill state directly (never overwrite while buffering)
    if (audio.getEngineMode?.() === 'native') return;
    try {
      window.SonoraAndroid?.updateTrack?.(currentTrack.title || 'Sonora', currentTrack.artist || '', audio.isPlaying);
    } catch { /* web/desktop */ }
  }, [currentTrack?.id, audio.isPlaying]);

  // Receive Prev / Play-Pause / Next taps from Android's Live Notification capsule
  useEffect(() => {
    const onMedia = (e) => {
      if (e.detail === 'toggle') audio.togglePlay();
      else if (e.detail === 'prev') playPrevRef.current?.();
      else if (e.detail === 'next') playNextRef.current?.();
    };
    window.addEventListener('sonora-media', onMedia);
    return () => window.removeEventListener('sonora-media', onMedia);
  }, [audio]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        audio.togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [audio]);

  // Fetch synced lyrics whenever current track changes (skip when offline)
  useEffect(() => {
    if (!currentTrack) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setLyrics({ found: false, lines: [] });
      setLyricsLoading(false);
      return;
    }
    let active = true;
    setLyricsLoading(true);
    setLyrics(null);
    SonoraAPI.lyrics({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      duration: currentTrack.duration,
    })
      .then((res) => { if (active) setLyrics(res); })
      .catch(() => { if (active) setLyrics({ found: false, lines: [] }); })
      .finally(() => { if (active) setLyricsLoading(false); });
    return () => { active = false; };
  }, [currentTrack?.id]);

  const playTrack = useCallback(async (track, newQueue = null, skipSources = [], opts = {}) => {
    if (!track) return;
    const playId = ++playSeqRef.current;
    if (Array.isArray(newQueue) && newQueue.length > 0) {
      // Snapshot exact list order so reordering playHistory never shifts what plays Next
      setQueue([...newQueue]);
    }
    if (opts.disableShuffle) {
      setShuffle(false);
    }
    consecutiveErrorsRef.current = 0;
    setCurrentTrack(track);
    if (!opts.skipHistoryRecord) {
      recordPlayHistory(track);
    }
    setResolvedInfo(null);

    // 1. Offline-first: play downloaded .m4a directly via native FileInputStream FD (zero network, zero sockets!)
    const dl = downloadedTracks.find((d) => d.id === track.id && (d.status || 'completed') === 'completed');
    const fileName = dl?.fileName || track.fileName || '';
    const folderName = dl?.folderName ?? track.folderName ?? '';
    if (fileName && typeof window.SonoraAndroid?.nativePlayLocalFile === 'function') {
      const ok = audio.loadLocalFile(fileName, folderName, track);
      if (ok) {
        setResolvedInfo({
          ok: true,
          mode: 'audio',
          url: `file://${fileName}`,
          quality: 'Offline File',
          resolvedBy: 'local',
          smartReplaced: false,
          isPreview: false,
        });
        return;
      }
    }
    if (fileName && window.SonoraAndroid?.getLocalAudioUrl) {
      try {
        const localUrl = window.SonoraAndroid.getLocalAudioUrl(fileName, folderName);
        if (localUrl) {
          setResolvedInfo({
            ok: true,
            mode: 'audio',
            url: localUrl,
            quality: 'Offline File',
            resolvedBy: 'local',
            smartReplaced: false,
            isPreview: false,
          });
          await audio.loadAndPlay(localUrl, track);
          return;
        }
      } catch { /* fall through to online stream */ }
    }

    try {
      const resolved = await SonoraAPI.resolveStream(track, { skipSources });
      if (playId !== playSeqRef.current) return;
      if (resolved?.ok && resolved.url) {
        setResolvedInfo(resolved);
        if (resolved.mode === 'yt-embed' && resolved.videoId) {
          await audio.loadYoutube(resolved.videoId, track);
        } else {
          await audio.loadAndPlay(resolved.url, track);
          if (resolved.smartReplaced) {
            notify(`Fallback: playing from ${(resolved.resolvedBy || 'alt').toUpperCase()} (${resolved.quality})`);
          }
        }
      } else {
        notify(resolved?.error || 'Could not resolve playable audio.');
      }
    } catch (err) {
      if (playId !== playSeqRef.current) return;
      notify(err.message);
    }
  }, [audio, notify, recordPlayHistory, downloadedTracks]);

  handleStreamErrorRef.current = async (errorCode) => {
    if (!currentTrack) return;
    const failedSource = resolvedInfo?.resolvedBy || currentTrack.source;
    // Never silently shift YouTube / YT Music videos or podcasts to JioSaavn!
    if (failedSource === 'youtube' || failedSource === 'ytmusic') {
      const codeNum = Number(errorCode);
      if (codeNum === 101 || codeNum === 150) {
        notify('YouTube blocked embedded playback for this video (Error ' + codeNum + ').');
      } else if (codeNum === 100) {
        notify('This YouTube video is unavailable or private.');
      } else if (codeNum === 153) {
        notify('YouTube player rejected this embed origin (Error 153).');
      } else if (Number.isFinite(codeNum) && codeNum > 0) {
        notify(`YouTube playback error (${codeNum}) — try another video.`);
      } else {
        notify('YouTube playback failed — try again.');
      }
      return;
    }
    consecutiveErrorsRef.current += 1;
    if (consecutiveErrorsRef.current >= 3) {
      consecutiveErrorsRef.current = 0;
      notify('Multiple tracks failed to play — check your connection.');
      return;
    }
    notify('Stream unavailable — skipping to next track.');
    playNextRef.current?.();
  };

  const playNext = useCallback(() => {
    if (!queue.length) return;
    if (repeat && currentTrack) {
      playTrack(currentTrack);
      return;
    }
    if (shuffle) {
      const rand = queue[Math.floor(Math.random() * queue.length)];
      playTrack(rand);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack?.id);
    const next = queue[(idx + 1) % queue.length];
    if (next) playTrack(next);
  }, [queue, currentTrack, repeat, shuffle, playTrack]);

  playNextRef.current = playNext;

  const playPrev = useCallback(() => {
    if (!queue.length) return;
    const idx = queue.findIndex((t) => t.id === currentTrack?.id);
    const prev = queue[(idx - 1 + queue.length) % queue.length];
    if (prev) playTrack(prev);
  }, [queue, currentTrack, playTrack]);

  playPrevRef.current = playPrev;

  const toggleLike = useCallback((track) => {
    setLikedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      if (exists) return prev.filter((t) => t.id !== track.id);
      notify(`Saved "${track.title}" to Library`);
      return [track, ...prev];
    });
  }, [notify]);

  const recordDownload = useCallback((track, meta = {}) => {
    if (!track?.id) return;
    setDownloadedTracks((prev) => {
      const rest = prev.filter((t) => t.id !== track.id);
      return [
        {
          ...track,
          fileName: meta.fileName || `${track.title || 'sonora_track'}.m4a`,
          folderName: meta.folderName || '',
          quality: meta.quality || '320 kbps AAC',
          status: meta.status || 'completed',
          bytes: Number(meta.bytes || 0),
          reason: meta.reason || '',
          downloadedAt: new Date().toISOString(),
        },
        ...rest,
      ].slice(0, 500);
    });
  }, []);

  const removeDownloadEntry = useCallback((trackId) => {
    setDownloadedTracks((prev) => prev.filter((t) => t.id !== trackId));
    notify('Removed from Downloaded list');
  }, [notify]);

  const removeDownloadedPlaylist = useCallback((id) => {
    setDownloadedPlaylists((prev) => prev.filter((p) => p.id !== id));
    notify('Removed downloaded playlist');
  }, [notify]);

  const downloadTrack = useCallback(async (track, { silent = false, folderName = '' } = {}) => {
    if (!track) return false;
    if (!silent) notify(`Preparing download: "${track.title}"...`);
    try {
      const info = await SonoraAPI.resolveDownload(track);
      if (!info?.ok || !info.url) {
        const errMsg = info?.error || 'No matching audio file found.';
        recordDownload(track, {
          fileName: `${String(track.title || 'track').replace(/[^a-zA-Z0-9\s\-_]/g, '').trim().slice(0, 60)}.m4a`,
          folderName,
          status: 'failed',
          reason: errMsg,
        });
        if (!silent) notify(errMsg);
        return false;
      }
      // On Android APK, use native DownloadManager with real completion/failure tracking
      if (window.SonoraAndroid?.downloadFileToFolder) {
        const started = window.SonoraAndroid.downloadFileToFolder(info.url, info.fileName, track.id, folderName);
        if (started) {
          recordDownload(track, { ...info, folderName, status: 'downloading', reason: '' });
          if (!silent) {
            const loc = folderName ? `Downloads/Sonora/${folderName}/${info.fileName}` : `Downloads/Sonora/${info.fileName}`;
            notify(`Downloading to ${loc}`);
          }
          return true;
        }
      } else if (window.SonoraAndroid?.downloadFile) {
        const started = window.SonoraAndroid.downloadFile(info.url, info.fileName);
        if (started) {
          recordDownload(track, { ...info, folderName, status: 'downloading', reason: '' });
          if (!silent) notify(`Downloading to Downloads/Sonora/${info.fileName}`);
          return true;
        }
      }
      // On web / desktop browser
      const a = document.createElement('a');
      a.href = info.url;
      a.download = info.fileName;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      recordDownload(track, { ...info, folderName, status: 'completed', reason: '' });
      if (!silent) notify(`Started download: ${info.fileName}`);
      return true;
    } catch (err) {
      const msg = err.message || 'Download failed.';
      recordDownload(track, { fileName: '', folderName, status: 'failed', reason: msg });
      if (!silent) notify(msg);
      return false;
    }
  }, [notify, recordDownload]);

  const downloadTracksBatch = useCallback(async (tracks = [], metaOrLabel = 'playlist') => {
    if (!Array.isArray(tracks) || !tracks.length || batchDownloading) return;
    const isObj = typeof metaOrLabel === 'object' && metaOrLabel !== null;
    const label = isObj ? (metaOrLabel.title || 'Playlist') : String(metaOrLabel || 'Playlist');
    const folderName = String(label).replace(/[^a-zA-Z0-9\s\-_]/g, '').trim().slice(0, 50) || 'Playlist';
    const plId = isObj && metaOrLabel.id ? `dlpl:${metaOrLabel.id}` : `dlpl:${folderName.toLowerCase()}`;

    setBatchDownloading(true);
    notify(`Downloading playlist "${label}" (${tracks.length} items)...`);

    // Register / update downloaded playlist entry immediately
    setDownloadedPlaylists((prev) => {
      const rest = prev.filter((p) => p.id !== plId);
      return [
        {
          id: plId,
          title: label,
          folderName,
          source: (isObj && metaOrLabel.source) || tracks[0]?.source || 'youtube',
          artwork: (isObj && metaOrLabel.artwork) || tracks[0]?.artwork || '',
          tracks,
          downloadedAt: new Date().toISOString(),
        },
        ...rest,
      ];
    });

    let started = 0;
    let skipped = 0;
    let unavailable = 0;
    try {
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        if (!t?.id) continue;
        if (downloadedIds.has(t.id)) {
          skipped++;
          continue;
        }
        const ok = await downloadTrack(t, { silent: true, folderName });
        if (ok) started++;
        else unavailable++;
        await new Promise((r) => setTimeout(r, 220));
      }
      const parts = [];
      if (started > 0) parts.push(`${started} queued`);
      if (skipped > 0) parts.push(`${skipped} already on device`);
      if (unavailable > 0) parts.push(`${unavailable} no audio match`);
      notify(`Playlist "${label}": ${parts.join(', ')}.`);
    } finally {
      setBatchDownloading(false);
    }
  }, [batchDownloading, downloadedIds, downloadTrack, notify]);

  const addQueue = useCallback((track) => {
    setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
    setAddTargetTrack(track);
  }, []);

  const openChart = async (id) => {
    try {
      const data = await SonoraAPI.getChart(id);
      setSelectedChart(data);
      setActiveView('chart');
    } catch (err) {
      notify(err.message);
    }
  };

  const shuffleChart = (tracks) => {
    if (!tracks.length) return;
    const shuffled = [...tracks].sort(() => Math.random() - 0.5);
    setShuffle(true);
    playTrack(shuffled[0], shuffled);
  };

  return (
    <div className="app-shell">
      {/* Persistent in-viewport YouTube IFrame JS player host (1x1 low-opacity prevents Chromium/WebView off-screen decoder freeze) */}
      <div
        data-sonora-yt-wrap="true"
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: 0,
          right: 0,
          width: 1,
          height: 1,
          opacity: 0.001,
          pointerEvents: 'none',
          overflow: 'hidden',
          zIndex: -1,
        }}
      >
        <div id="sonora-yt-host" />
      </div>

      {/* Dynamic Vivid Aurora Backdrop */}
      <div className="aurora-bg" />
      {currentTrack?.artwork && (
        <div
          className="aurora-artwork-tint"
          style={{ backgroundImage: `url(${currentTrack.artwork})` }}
        />
      )}

      {/* Clean Floating Mini-Window View when Android Picture-in-Picture is active */}
      {inPip && currentTrack && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 200,
            background: '#0c0c0f',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: 10,
          }}
        >
          {currentTrack.artwork && (
            <img
              src={currentTrack.artworkSmall || currentTrack.artwork}
              alt={currentTrack.title}
              style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }}
            />
          )}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#f5f5f7' }}>
              {currentTrack.title}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#a1a1aa', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {currentTrack.artist}
            </div>
          </div>
        </div>
      )}

      {/* Left Floating Navigation Rail (hidden in Lite search-only build) */}
      {!IS_LITE && (
        <Sidebar
          activeView={activeView}
          onNavigate={setActiveView}
          updatesCount={pluginsState?.updatesCount || 0}
        />
      )}

      {/* Main Content */}
      <main className="main-content">
        {activeView === 'discover' && (
          <DiscoverView
            charts={charts}
            trending={trending}
            playHistory={playHistory}
            pluginsState={pluginsState}
            currentTrack={currentTrack}
            isPlaying={audio.isPlaying}
            likedIds={likedIds}
            downloadedIds={downloadedIds}
            onToggleLike={toggleLike}
            onPlayTrack={playTrack}
            onAddQueue={addQueue}
            onDownloadTrack={downloadTrack}
            onOpenChart={openChart}
            onOpenRecent={() => setActiveView('recent')}
            onOpenSleep={() => setSleepOpen(true)}
            onNavigatePlugins={() => setActiveView('plugins')}
          />
        )}

        {activeView === 'search' && (
          <SearchView
            liteMode={IS_LITE}
            currentTrack={currentTrack}
            isPlaying={audio.isPlaying}
            likedIds={likedIds}
            downloadedIds={downloadedIds}
            searchHistory={searchHistory}
            onSaveSearch={saveSearch}
            onRemoveSearch={removeSearch}
            onClearSearchHistory={() => { setSearchHistory([]); notify('Cleared search history'); }}
            onToggleLike={toggleLike}
            onPlayTrack={playTrack}
            onAddQueue={addQueue}
            onDownloadTrack={downloadTrack}
            onOpenYoutubePlaylist={openYoutubePlaylist}
            onOpenYoutubeChannel={openYoutubeChannel}
          />
        )}

        {activeView === 'channel' && (
          <ChannelView
            channel={selectedChannel}
            isSubscribed={Boolean(selectedChannel && subscribedChannels.some((c) => c.id === selectedChannel.id && (c.source || 'youtube') === (selectedChannel.source || 'youtube')))}
            currentTrack={currentTrack}
            isPlaying={audio.isPlaying}
            likedIds={likedIds}
            downloadedIds={downloadedIds}
            onBack={() => setActiveView(channelBackView || 'search')}
            onToggleSubscribe={toggleSubscribeChannel}
            onPlayTrack={playTrack}
            onShuffleVideos={shuffleChart}
            onToggleLike={toggleLike}
            onAddQueue={addQueue}
            onDownloadTrack={downloadTrack}
            onDownloadAll={(tracks) => downloadTracksBatch(tracks, { id: selectedChannel?.id, title: selectedChannel?.title || 'Channel', source: selectedChannel?.source, artwork: selectedChannel?.avatar })}
            batchDownloading={batchDownloading}
            onOpenPlaylist={openYoutubePlaylist}
            onLoadMore={loadMoreChannelItems}
            loadingMore={channelLoadingMore}
          />
        )}

        {activeView === 'playlist' && (
          <PlaylistView
            playlist={selectedPlaylist}
            isSaved={Boolean(selectedPlaylist && playlists.some((p) => p.id === selectedPlaylist.id))}
            currentTrack={currentTrack}
            isPlaying={audio.isPlaying}
            likedIds={likedIds}
            downloadedIds={downloadedIds}
            onBack={() => setActiveView(prevView || 'library')}
            onPlayTrack={playTrack}
            onShufflePlaylist={shuffleChart}
            onToggleLike={toggleLike}
            onAddQueue={addQueue}
            onDownloadTrack={downloadTrack}
            onDownloadPlaylist={(tracks) => downloadTracksBatch(tracks, { id: selectedPlaylist?.id, title: selectedPlaylist?.title || 'Playlist', source: selectedPlaylist?.source, artwork: selectedPlaylist?.artwork })}
            batchDownloading={batchDownloading}
            onSavePlaylist={saveImportedPlaylist}
            onRemoveTrack={removeTrackFromPlaylist}
            onDeletePlaylist={deletePlaylist}
          />
        )}

        {activeView === 'recent' && (
          <RecentlyPlayedView
            playHistory={playHistory}
            currentTrack={currentTrack}
            isPlaying={audio.isPlaying}
            likedIds={likedIds}
            downloadedIds={downloadedIds}
            onBack={() => setActiveView('discover')}
            onPlayTrack={playTrack}
            onShuffle={shuffleChart}
            onToggleLike={toggleLike}
            onAddQueue={addQueue}
            onDownloadTrack={downloadTrack}
            onClearHistory={() => { setPlayHistory([]); notify('Cleared listening history'); }}
          />
        )}

        {activeView === 'chart' && (
          <ChartView
            chart={selectedChart}
            currentTrack={currentTrack}
            isPlaying={audio.isPlaying}
            likedIds={likedIds}
            downloadedIds={downloadedIds}
            onBack={() => setActiveView('discover')}
            onPlayTrack={playTrack}
            onShuffleChart={shuffleChart}
            onToggleLike={toggleLike}
            onAddQueue={addQueue}
            onDownloadTrack={downloadTrack}
            onDownloadAll={(tracks) => downloadTracksBatch(tracks, { id: selectedChart?.id, title: selectedChart?.title || 'Chart', source: selectedChart?.source, artwork: selectedChart?.artwork })}
            batchDownloading={batchDownloading}
          />
        )}

        {activeView === 'library' && (
          <LibraryView
            likedTracks={likedTracks}
            downloadedTracks={downloadedTracks}
            downloadedPlaylists={downloadedPlaylists}
            downloadedIds={downloadedIds}
            playHistory={playHistory}
            playlists={playlists}
            subscribedChannels={subscribedChannels}
            currentTrack={currentTrack}
            isPlaying={audio.isPlaying}
            onPlayTrack={playTrack}
            onToggleLike={toggleLike}
            onDownloadTrack={downloadTrack}
            onDownloadPlaylist={downloadTracksBatch}
            onRemoveDownload={removeDownloadEntry}
            onRemoveDownloadedPlaylist={removeDownloadedPlaylist}
            onVerifyDownloads={verifyDownloadedFiles}
            onClearDownloads={() => { setDownloadedTracks([]); setDownloadedPlaylists([]); notify('Cleared downloaded list'); }}
            onClearPlayHistory={() => { setPlayHistory([]); notify('Cleared listening history'); }}
            onCreatePlaylist={createPlaylist}
            onOpenPlaylist={openSavedPlaylist}
            onDeletePlaylist={deletePlaylist}
            onSaveImportedPlaylist={saveImportedPlaylist}
            onOpenYoutubeChannel={openYoutubeChannel}
            onToggleSubscribeChannel={toggleSubscribeChannel}
            onNotify={notify}
          />
        )}

        {activeView === 'plugins' && (
          <PluginsView
            pluginsState={pluginsState}
            onStateChange={setPluginsState}
            onNotify={notify}
          />
        )}
      </main>

      {/* Dynamic Island–style Now Playing popup near top-center camera cutout */}
      <CameraIsland
        track={currentTrack}
        isPlaying={audio.isPlaying}
        currentTime={audio.currentTime}
        duration={audio.duration || currentTrack?.duration || 0}
        hidden={nowPlayingOpen}
        onTogglePlay={audio.togglePlay}
        onPrev={playPrev}
        onNext={playNext}
        onOpenFull={() => setNowPlayingOpen(true)}
      />

      {/* Persistent Floating Mini-Player */}
      <MiniPlayer
        track={currentTrack}
        resolvedInfo={resolvedInfo}
        isPlaying={audio.isPlaying}
        isBuffering={audio.isBuffering}
        currentTime={audio.currentTime}
        duration={audio.duration || currentTrack?.duration || 0}
        liked={currentTrack ? likedIds.has(currentTrack.id) : false}
        downloaded={currentTrack ? downloadedIds.has(currentTrack.id) : false}
        onOpenFull={() => setNowPlayingOpen(true)}
        onTogglePlay={audio.togglePlay}
        onNext={playNext}
        onToggleLike={toggleLike}
      />

      {/* Full-Screen Vivid Now Playing Sheet */}
      <NowPlayingModal
        open={nowPlayingOpen}
        track={currentTrack}
        resolvedInfo={resolvedInfo}
        queue={queue}
        isPlaying={audio.isPlaying}
        isBuffering={audio.isBuffering}
        currentTime={audio.currentTime}
        duration={audio.duration || currentTrack?.duration || 0}
        volume={audio.volume}
        shuffle={shuffle}
        repeat={repeat}
        liked={currentTrack ? likedIds.has(currentTrack.id) : false}
        downloaded={currentTrack ? downloadedIds.has(currentTrack.id) : false}
        lyrics={lyrics}
        lyricsLoading={lyricsLoading}
        onClose={() => setNowPlayingOpen(false)}
        onTogglePlay={audio.togglePlay}
        onPrev={playPrev}
        onNext={playNext}
        onSeek={audio.seek}
        onVolumeChange={audio.setVolume}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onToggleRepeat={() => setRepeat((r) => !r)}
        onToggleLike={toggleLike}
        onOpenSleep={() => setSleepOpen(true)}
        onSelectTrack={(t) => playTrack(t)}
        onDownloadTrack={downloadTrack}
        onOpenChannel={openYoutubeChannel}
        onPlayFull={() => currentTrack && playTrack(currentTrack, null, [currentTrack.source])}
      />

      {/* Calm Sleep Timer Modal */}
      <SleepTimerModal
        open={sleepOpen}
        remainingSec={sleepRemaining}
        onClose={() => setSleepOpen(false)}
        onStart={(sec) => { setSleepRemaining(sec); notify(`Sleep timer set for ${Math.round(sec / 60)} min`); }}
        onStop={() => { setSleepRemaining(0); notify('Sleep timer stopped'); }}
      />

      {/* Add to Playlist Picker Modal */}
      {addTargetTrack && (
        <div className="modal-backdrop" onClick={() => setAddTargetTrack(null)}>
          <div className="sleep-card" style={{ textAlign: 'left', maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 4 }}>Add to Playlist</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {addTargetTrack.title}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto', marginBottom: 14 }}>
              <button
                className="btn-glass"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => { notify(`Added "${addTargetTrack.title}" to Up Next`); setAddTargetTrack(null); }}
              >
                + Queue (Up Next)
              </button>
              {playlists.filter((p) => p.isCustom).map((pl) => (
                <button
                  key={pl.id}
                  className="btn-glass"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => addTrackToPlaylist(pl.id, addTargetTrack)}
                >
                  {pl.title} ({pl.tracks?.length || 0})
                </button>
              ))}
              {playlists.filter((p) => p.isCustom).length === 0 && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '6px 0' }}>
                  No custom playlists yet — create one in Library → Playlists.
                </div>
              )}
            </div>
            <button className="btn-primary" style={{ width: '100%' }} onClick={() => setAddTargetTrack(null)}>
              Done
            </button>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className="toast">{t.msg}</div>
        ))}
      </div>
    </div>
  );
}
