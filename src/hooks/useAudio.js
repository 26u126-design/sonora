import { useEffect, useRef, useState, useCallback } from 'react';

let ytApiPromise = null;
function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    tag.onerror = () => {
      ytApiPromise = null;
      reject(new Error('Failed to load YouTube IFrame API'));
    };
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

export function useAudio({ onEnded, onError, onPrev, onNext }) {
  const audioRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytPollRef = useRef(null);
  const modeRef = useRef('audio'); // 'audio' | 'yt' | 'native'
  const volumeRef = useRef(0.9);
  const currentTimeRef = useRef(0);
  const pendingYtRef = useRef(null);
  const currentYtVideoIdRef = useRef(null);
  const ytHostRef = useRef('https://www.youtube.com');
  const ytPlayerHostRef = useRef('https://www.youtube.com');
  const ytRetriedHostRef = useRef(false);
  const activeYtReadyDoneRef = useRef(null);
  const isNativeAudioAvailable = useCallback(
    () => typeof window !== 'undefined' && typeof window.SonoraAndroid?.nativePlay === 'function',
    []
  );

  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  const onPrevRef = useRef(onPrev);
  const onNextRef = useRef(onNext);
  onEndedRef.current = onEnded;
  onErrorRef.current = onError;
  onPrevRef.current = onPrev;
  onNextRef.current = onNext;

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.9);
  const [isBuffering, setIsBuffering] = useState(false);

  const isPlayingRef = useRef(false);
  const userPausedRef = useRef(false);

  // Sync live playback state to Android native bridge for live camera-cutout pill
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (modeRef.current === 'native') return;
    try {
      window.SonoraAndroid?.setPlaying?.(isPlaying);
    } catch { /* web/desktop */ }
  }, [isPlaying]);

  // Listen to native Android MediaPlayer progress & state events (survives app exit & screen off!)
  useEffect(() => {
    const onNative = (e) => {
      if (modeRef.current !== 'native') return;
      const d = e.detail || {};
      if (typeof d.time === 'number' && Number.isFinite(d.time)) {
        currentTimeRef.current = d.time;
        setCurrentTime(d.time);
      }
      if (typeof d.duration === 'number' && d.duration > 0) setDuration(d.duration);
      setIsPlaying(Boolean(d.playing));
      setIsBuffering(Boolean(d.buffering));
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = d.playing ? 'playing' : 'paused';
      }
      if (d.ended) onEndedRef.current?.();
      if (d.error) onErrorRef.current?.();
    };
    window.addEventListener('sonora-native-audio', onNative);
    return () => window.removeEventListener('sonora-native-audio', onNative);
  }, []);

  const setMediaMetadata = useCallback((track) => {
    if ('mediaSession' in navigator && typeof window.MediaMetadata !== 'undefined' && track) {
      try {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: track.title || 'Sonora',
          artist: track.artist || '',
          album: track.album || '',
          artwork: track.artwork
            ? [
                { src: track.artworkSmall || track.artwork, sizes: '150x150', type: 'image/jpeg' },
                { src: track.artwork, sizes: '500x500', type: 'image/jpeg' },
              ]
            : [],
        });
      } catch { /* ignore */ }
    }
  }, []);

  const stopYtPolling = useCallback(() => {
    if (ytPollRef.current) {
      clearInterval(ytPollRef.current);
      ytPollRef.current = null;
    }
  }, []);

  const startYtPolling = useCallback(() => {
    stopYtPolling();
    ytPollRef.current = setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p || modeRef.current !== 'yt' || typeof p.getCurrentTime !== 'function') return;
      try {
        const t = p.getCurrentTime() || 0;
        const d = p.getDuration() || 0;
        currentTimeRef.current = t;
        setCurrentTime(t);
        if (d > 0) setDuration(d);
      } catch { /* player not ready */ }
    }, 250);
  }, [stopYtPolling]);

  // Recover YouTube IFrame playback when returning from background (Android WebView surface/decoder freeze)
  useEffect(() => {
    let lastRecoverAt = 0;
    const recoverYt = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      if (modeRef.current !== 'yt' || !ytPlayerRef.current || !isPlayingRef.current) return;
      const now = Date.now();
      if (now - lastRecoverAt < 500) return;
      lastRecoverAt = now;
      try {
        const p = ytPlayerRef.current;
        const tBefore = p.getCurrentTime?.() || 0;
        p.playVideo?.();
        startYtPolling();
        setTimeout(() => {
          try {
            if (modeRef.current !== 'yt' || !isPlayingRef.current) return;
            const tAfter = p.getCurrentTime?.() || 0;
            if (Math.abs(tAfter - tBefore) < 0.05) {
              if (Number.isFinite(tBefore) && tBefore >= 0) p.seekTo?.(tBefore, true);
              p.playVideo?.();
            }
          } catch { /* ignore */ }
        }, 1200);
      } catch { /* ignore */ }
    };
    document.addEventListener('visibilitychange', recoverYt);
    window.addEventListener('focus', recoverYt);
    window.addEventListener('pageshow', recoverYt);
    window.addEventListener('sonora-app-resume', recoverYt);
    return () => {
      document.removeEventListener('visibilitychange', recoverYt);
      window.removeEventListener('focus', recoverYt);
      window.removeEventListener('pageshow', recoverYt);
      window.removeEventListener('sonora-app-resume', recoverYt);
    };
  }, [startYtPolling]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = 0.9;
    audioRef.current = audio;

    const wakeLockRef = { current: null };
    const acquireWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
        }
      } catch { /* ignore */ }
    };
    const releaseWakeLock = async () => {
      try { await wakeLockRef.current?.release(); wakeLockRef.current = null; } catch { /* ignore */ }
    };

    const syncPositionState = () => {
      if ('mediaSession' in navigator && typeof navigator.mediaSession.setPositionState === 'function') {
        try {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            navigator.mediaSession.setPositionState({
              duration: audio.duration,
              playbackRate: audio.playbackRate || 1,
              position: Math.min(audio.duration, Math.max(0, audio.currentTime || 0)),
            });
          }
        } catch { /* ignore */ }
      }
    };

    const handleTime = () => {
      if (modeRef.current !== 'audio') return;
      currentTimeRef.current = audio.currentTime || 0;
      setCurrentTime(audio.currentTime || 0);
      syncPositionState();
    };
    const handleMeta = () => {
      if (modeRef.current !== 'audio') return;
      setDuration(audio.duration || 0);
      syncPositionState();
    };
    const handlePlay = () => {
      if (modeRef.current !== 'audio') return;
      setIsPlaying(true);
      setIsBuffering(false);
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
      acquireWakeLock();
    };
    const handlePause = () => {
      if (modeRef.current !== 'audio') return;
      setIsPlaying(false);
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
      releaseWakeLock();
    };
    const handleWaiting = () => { if (modeRef.current === 'audio') setIsBuffering(true); };
    const handleCanPlay = () => { if (modeRef.current === 'audio') setIsBuffering(false); };
    const handleEnd = () => { if (modeRef.current === 'audio') onEndedRef.current?.(); };
    const handleErr = () => {
      if (modeRef.current !== 'audio' || !audio.src) return;
      setIsBuffering(false);
      setIsPlaying(false);
      releaseWakeLock();
      onErrorRef.current?.();
    };

    audio.addEventListener('timeupdate', handleTime);
    audio.addEventListener('loadedmetadata', handleMeta);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('ended', handleEnd);
    audio.addEventListener('error', handleErr);

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => {
          if (modeRef.current === 'native') {
            if (!isPlayingRef.current) window.SonoraAndroid?.nativeTogglePlay?.();
          } else if (modeRef.current === 'yt') {
            ytPlayerRef.current?.playVideo?.();
          } else {
            audio.play().catch(() => {});
          }
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          if (modeRef.current === 'native') window.SonoraAndroid?.nativePause?.();
          else if (modeRef.current === 'yt') ytPlayerRef.current?.pauseVideo?.();
          else audio.pause();
        });
        navigator.mediaSession.setActionHandler('previoustrack', () => onPrevRef.current?.());
        navigator.mediaSession.setActionHandler('nexttrack', () => onNextRef.current?.());
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime == null) return;
          if (modeRef.current === 'native') window.SonoraAndroid?.nativeSeek?.(details.seekTime);
          else if (modeRef.current === 'yt') ytPlayerRef.current?.seekTo?.(details.seekTime, true);
          else audio.currentTime = details.seekTime;
        });
      } catch { /* ignore */ }
    }

    return () => {
      stopYtPolling();
      releaseWakeLock();
      audio.pause();
      audio.src = '';
      audio.removeEventListener('timeupdate', handleTime);
      audio.removeEventListener('loadedmetadata', handleMeta);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('ended', handleEnd);
      audio.removeEventListener('error', handleErr);
    };
  }, [stopYtPolling]);

  const ensureYtPlayer = useCallback(async (videoId, hostOverride = null) => {
    const YT = await loadYouTubeIframeApi();
    const targetHost = hostOverride || ytHostRef.current;
    const hostMismatch = ytPlayerRef.current && ytPlayerHostRef.current !== targetHost;
    if (ytPlayerRef.current && !hostOverride && !hostMismatch && typeof ytPlayerRef.current.loadVideoById === 'function') {
      return { player: ytPlayerRef.current, created: false };
    }
    if ((hostOverride || hostMismatch) && ytPlayerRef.current) {
      try { ytPlayerRef.current.destroy?.(); } catch { /* ignore */ }
      ytPlayerRef.current = null;
      if (!document.getElementById('sonora-yt-host')) {
        const div = document.createElement('div');
        div.id = 'sonora-yt-host';
        const wrap = document.querySelector('[data-sonora-yt-wrap]');
        if (wrap) wrap.appendChild(div);
      }
    }
    const isLocalOrigin =
      typeof window === 'undefined' ||
      window.location.protocol === 'file:' ||
      /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
    const playerVars = {
      autoplay: 1,
      controls: 0,
      modestbranding: 1,
      rel: 0,
      playsinline: 1,
      enablejsapi: 1,
    };
    if (!isLocalOrigin && window.location.origin?.startsWith('http')) {
      playerVars.origin = window.location.origin;
    }
    const player = await new Promise((resolve) => {
      const host = document.getElementById('sonora-yt-host');
      if (!host) { resolve(null); return; }
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(readyTimer);
        if (activeYtReadyDoneRef.current === done) {
          activeYtReadyDoneRef.current = null;
        }
        resolve(val);
      };
      activeYtReadyDoneRef.current = done;
      const readyTimer = setTimeout(() => done(ytPlayerRef.current), 10000);
      ytPlayerHostRef.current = targetHost;
      const p = new YT.Player('sonora-yt-host', {
        height: '180',
        width: '320',
        host: targetHost,
        videoId,
        playerVars,
        events: {
          onReady: (ev) => {
            try {
              const iframe = ev.target.getIframe?.();
              if (iframe) {
                iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
              }
            } catch { /* ignore */ }
            ev.target.setVolume(Math.round(volumeRef.current * 100));
            const nextId = pendingYtRef.current;
            pendingYtRef.current = null;
            if (nextId && nextId !== videoId) {
              ev.target.loadVideoById(nextId);
            }
            ev.target.playVideo();
            done(ev.target);
          },
          onStateChange: (ev) => {
            if (modeRef.current !== 'yt') return;
            const st = ev.data;
            if (st === YT.PlayerState.PLAYING) {
              ytRetriedHostRef.current = false;
              userPausedRef.current = false;
              setIsPlaying(true);
              setIsBuffering(false);
              if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
              startYtPolling();
            } else if (st === YT.PlayerState.PAUSED) {
              // If YouTube paused automatically on background/visibility loss (user did NOT tap Pause), resume immediately!
              if (!userPausedRef.current && document.visibilityState === 'hidden') {
                try { ev.target.playVideo(); } catch { /* ignore */ }
                return;
              }
              setIsPlaying(false);
              setIsBuffering(false);
              stopYtPolling();
              if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
            } else if (st === YT.PlayerState.BUFFERING) {
              setIsBuffering(true);
            } else if (st === YT.PlayerState.ENDED) {
              setIsPlaying(false);
              stopYtPolling();
              onEndedRef.current?.();
            }
          },
          onError: (ev) => {
            if (modeRef.current !== 'yt') return;
            const code = Number(ev?.data);
            const activeId = currentYtVideoIdRef.current || videoId;
            // Automatically retry once on the alternate YouTube embed host for Error 153 / 150 / 101
            if ((code === 153 || code === 150 || code === 101) && !ytRetriedHostRef.current && activeId) {
              ytRetriedHostRef.current = true;
              const altHost = targetHost.includes('nocookie')
                ? 'https://www.youtube.com'
                : 'https://www.youtube-nocookie.com';
              ytHostRef.current = altHost;
              pendingYtRef.current = activeId;
              const prevDone = activeYtReadyDoneRef.current;
              ensureYtPlayer(activeId, altHost)
                .then((res) => prevDone?.(res?.player || null))
                .catch(() => prevDone?.(null));
              return;
            }
            setIsBuffering(false);
            setIsPlaying(false);
            stopYtPolling();
            onErrorRef.current?.(ev?.data);
          },
        },
      });
      ytPlayerRef.current = p;
      try {
        const iframe = p.getIframe?.() || document.querySelector('iframe#sonora-yt-host');
        if (iframe) {
          iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
        }
      } catch { /* ignore */ }
    });
    return { player, created: true };
  }, [startYtPolling, stopYtPolling]);

  const loadAndPlay = useCallback(async (url, track = null, startSeconds = 0) => {
    if (!url) return;
    stopYtPolling();
    try { ytPlayerRef.current?.stopVideo?.(); } catch { /* ignore */ }
    setIsBuffering(true);
    currentTimeRef.current = startSeconds || 0;
    setCurrentTime(startSeconds || 0);
    setDuration(track?.duration || 0);
    if (track) setMediaMetadata(track);

    // Live check on every play call — never stale even if WebView injected SonoraAndroid after mount!
    if (isNativeAudioAvailable()) {
      try {
        audioRef.current?.pause();
        if (audioRef.current) audioRef.current.src = '';
      } catch { /* ignore */ }
      modeRef.current = 'native';
      try {
        window.SonoraAndroid.nativeSetVolume?.(volumeRef.current);
        if (typeof window.SonoraAndroid.nativePlayAt === 'function') {
          window.SonoraAndroid.nativePlayAt(url, track?.title || 'Sonora', track?.artist || '', startSeconds || 0);
        } else {
          window.SonoraAndroid.nativePlay(url, track?.title || 'Sonora', track?.artist || '');
        }
      } catch {
        setIsPlaying(false);
        setIsBuffering(false);
        onErrorRef.current?.();
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    modeRef.current = 'audio';
    audio.src = url;
    audio.volume = volumeRef.current;
    if (startSeconds > 0) {
      try { audio.currentTime = startSeconds; } catch { /* ignore */ }
    }
    try {
      await audio.play();
    } catch {
      setIsPlaying(false);
      setIsBuffering(false);
    }
  }, [isNativeAudioAvailable, setMediaMetadata, stopYtPolling]);

  const loadLocalFile = useCallback((fileName, folderName, track = null) => {
    if (typeof window === 'undefined' || typeof window.SonoraAndroid?.nativePlayLocalFile !== 'function') {
      return false;
    }
    stopYtPolling();
    try { ytPlayerRef.current?.stopVideo?.(); } catch { /* ignore */ }
    try {
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.src = '';
    } catch { /* ignore */ }
    setIsBuffering(true);
    currentTimeRef.current = 0;
    setCurrentTime(0);
    setDuration(track?.duration || 0);
    if (track) setMediaMetadata(track);
    modeRef.current = 'native';
    try {
      window.SonoraAndroid.nativeSetVolume?.(volumeRef.current);
      return Boolean(window.SonoraAndroid.nativePlayLocalFile(fileName, folderName || '', track?.title || 'Sonora', track?.artist || ''));
    } catch {
      return false;
    }
  }, [setMediaMetadata, stopYtPolling]);

  const loadYoutube = useCallback(async (videoId, track = null) => {
    if (!videoId) return;
    if (isNativeAudioAvailable()) {
      try { window.SonoraAndroid.nativeStopEngine?.(); } catch { /* ignore */ }
    }
    modeRef.current = 'yt';
    currentYtVideoIdRef.current = videoId;
    ytHostRef.current = 'https://www.youtube.com';
    ytRetriedHostRef.current = false;
    userPausedRef.current = false;
    try {
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.src = '';
    } catch { /* ignore */ }
    setIsBuffering(true);
    currentTimeRef.current = 0;
    setCurrentTime(0);
    setDuration(track?.duration || 0);
    if (track) {
      setMediaMetadata(track);
      try { window.SonoraAndroid?.updateTrack?.(track.title || 'Sonora', track.artist || '', true); } catch { /* web */ }
    }
    pendingYtRef.current = videoId;
    try {
      const { player, created } = await ensureYtPlayer(videoId);
      if (player && typeof player.loadVideoById === 'function') {
        pendingYtRef.current = null;
        player.setVolume(Math.round(volumeRef.current * 100));
        if (!created) {
          player.loadVideoById(videoId);
          player.playVideo();
        }
        startYtPolling();
      }
    } catch {
      setIsBuffering(false);
      setIsPlaying(false);
      onErrorRef.current?.();
    }
  }, [ensureYtPlayer, isNativeAudioAvailable, setMediaMetadata, startYtPolling]);

  const togglePlay = useCallback(async () => {
    if (modeRef.current === 'native') {
      try { window.SonoraAndroid?.nativeTogglePlay?.(); } catch { /* ignore */ }
      return;
    }
    if (modeRef.current === 'yt') {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        const st = p.getPlayerState?.();
        if (st === 1) {
          userPausedRef.current = true;
          p.pauseVideo();
        } else {
          userPausedRef.current = false;
          p.playVideo();
        }
      } catch { /* ignore */ }
      return;
    }
    const audio = audioRef.current;
    if (!audio || !audio.src) return;
    if (audio.paused) {
      try { await audio.play(); } catch { /* ignore */ }
    } else {
      audio.pause();
    }
  }, []);

  const pause = useCallback(() => {
    if (modeRef.current === 'native') {
      try { window.SonoraAndroid?.nativePause?.(); } catch { /* ignore */ }
    } else if (modeRef.current === 'yt') {
      userPausedRef.current = true;
      try { ytPlayerRef.current?.pauseVideo?.(); } catch { /* ignore */ }
    } else {
      audioRef.current?.pause();
    }
  }, []);

  const fadeAndPause = useCallback(() => {
    const startVol = volumeRef.current;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      const v = Math.max(0, startVol * (1 - step / 10));
      if (modeRef.current === 'native') {
        try { window.SonoraAndroid?.nativeSetVolume?.(v); } catch { /* ignore */ }
      } else if (modeRef.current === 'yt') {
        try { ytPlayerRef.current?.setVolume?.(Math.round(v * 100)); } catch { /* ignore */ }
      } else if (audioRef.current) {
        audioRef.current.volume = v;
      }
      if (step >= 10) {
        clearInterval(timer);
        if (modeRef.current === 'native') {
          try {
            window.SonoraAndroid?.nativePause?.();
            window.SonoraAndroid?.nativeSetVolume?.(startVol);
          } catch { /* ignore */ }
        } else if (modeRef.current === 'yt') {
          try { ytPlayerRef.current?.pauseVideo?.(); ytPlayerRef.current?.setVolume?.(Math.round(startVol * 100)); } catch { /* ignore */ }
        } else if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.volume = startVol;
        }
      }
    }, 250);
  }, []);

  const seek = useCallback((time) => {
    if (!Number.isFinite(time)) return;
    if (modeRef.current === 'native') {
      const clamped = Math.max(0, time);
      try { window.SonoraAndroid?.nativeSeek?.(clamped); } catch { /* ignore */ }
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      return;
    }
    if (modeRef.current === 'yt') {
      const clamped = Math.max(0, time);
      try {
        ytPlayerRef.current?.seekTo?.(clamped, true);
        currentTimeRef.current = clamped;
        setCurrentTime(clamped);
      } catch { /* ignore */ }
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(audio.duration || time, time));
    audio.currentTime = clamped;
    currentTimeRef.current = clamped;
    setCurrentTime(clamped);
  }, []);

  const setVolume = useCallback((v) => {
    const clamped = Math.max(0, Math.min(1, v));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (audioRef.current) audioRef.current.volume = clamped;
    try { window.SonoraAndroid?.nativeSetVolume?.(clamped); } catch { /* ignore */ }
    try { ytPlayerRef.current?.setVolume?.(Math.round(clamped * 100)); } catch { /* ignore */ }
  }, []);

  const getEngineMode = useCallback(() => modeRef.current, []);
  const getCurrentTime = useCallback(() => currentTimeRef.current || 0, []);

  return {
    isPlaying,
    currentTime,
    duration,
    volume,
    isBuffering,
    loadAndPlay,
    loadLocalFile,
    loadYoutube,
    togglePlay,
    pause,
    fadeAndPause,
    seek,
    setVolume,
    getEngineMode,
    getCurrentTime,
  };
}
