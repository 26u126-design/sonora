import React, { useState } from 'react';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Heart,
  Volume2,
  VolumeX,
  Moon,
  AlignLeft,
  ListMusic,
  Loader2,
  Sparkles,
  Download,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { formatTime, getTrackSourceUrl, sourceColor, sourceShort } from '../api/client.js';
import { LyricsPanel } from './LyricsPanel.jsx';

export function NowPlayingModal({
  open,
  track,
  resolvedInfo,
  queue,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  shuffle,
  repeat,
  liked,
  downloaded = false,
  lyrics,
  lyricsLoading,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onToggleRepeat,
  onToggleLike,
  onOpenSleep,
  onSelectTrack,
  onDownloadTrack,
  onPlayFull,
  onOpenChannel,
}) {
  const [tab, setTab] = useState('lyrics'); // lyrics | queue
  const [volDragging, setVolDragging] = useState(false);

  if (!open || !track) return null;

  const sourceUrl = getTrackSourceUrl(track);

  const updateVolumeFromPointer = (clientY, el) => {
    const rect = el.getBoundingClientRect();
    if (!rect.height) return;
    const ratio = 1 - (clientY - rect.top) / rect.height;
    onVolumeChange(Math.max(0, Math.min(1, ratio)));
  };

  const handleVolPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setVolDragging(true);
    updateVolumeFromPointer(e.clientY, e.currentTarget);
  };

  const handleVolPointerMove = (e) => {
    if (!volDragging && e.buttons === 0) return;
    updateVolumeFromPointer(e.clientY, e.currentTarget);
  };

  const handleVolPointerUp = (e) => {
    setVolDragging(false);
    try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
  };

  const handleVolWheel = (e) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.05 : -0.05;
    onVolumeChange(Math.max(0, Math.min(1, volume + step)));
  };

  return (
    <div className="np-overlay">
      {track.artwork && (
        <div className="np-backdrop" style={{ backgroundImage: `url(${track.artwork})` }} />
      )}
      <div className="np-tint" />

      <div className="np-inner">
        <div className="np-topbar">
          <button className="icon-pill-btn" onClick={onClose} title="Close">
            <ChevronDown size={20} />
          </button>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--text-secondary)' }}>
              Playing From
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: sourceColor(resolvedInfo?.resolvedBy || track.source) }}>
                {sourceShort(resolvedInfo?.resolvedBy || track.source)}
              </span>
              {resolvedInfo?.smartReplaced && (
                <span style={{ fontSize: '0.7rem', color: '#00e5ff', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Sparkles size={11} /> Smart Replace
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`icon-pill-btn ${tab === 'lyrics' ? 'active' : ''}`}
              onClick={() => setTab('lyrics')}
              title="Synced Lyrics"
            >
              <AlignLeft size={17} />
            </button>
            <button
              className={`icon-pill-btn ${tab === 'queue' ? 'active' : ''}`}
              onClick={() => setTab('queue')}
              title="Up Next Queue"
            >
              <ListMusic size={17} />
            </button>
          </div>
        </div>

        <div className="np-grid">
          {/* Left: Album Art + Integrated Vertical Volume Overlay + Transport */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div className="np-art-stage">
              {track.artwork && <img src={track.artwork} alt={track.title} />}
              {/* Translucent vertical volume slider directly on art */}
              <div
                className={`np-volume-overlay ${volDragging ? 'dragging' : ''}`}
                title={`Volume ${Math.round(volume * 100)}%`}
                onWheel={handleVolWheel}
              >
                <span className="vol-pct">{Math.round(volume * 100)}%</span>
                <div
                  className="vol-track-hit"
                  onPointerDown={handleVolPointerDown}
                  onPointerMove={handleVolPointerMove}
                  onPointerUp={handleVolPointerUp}
                  onPointerCancel={handleVolPointerUp}
                  role="slider"
                  tabIndex={0}
                  aria-label="Volume"
                  aria-valuenow={Math.round(volume * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className="vol-track">
                    <div className="vol-fill" style={{ height: `${Math.round(volume * 100)}%` }}>
                      <div className="vol-thumb" />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={volume === 0 ? 'Unmute volume' : 'Mute volume'}
                  onClick={() => onVolumeChange(volume > 0 ? 0 : 0.8)}
                >
                  {volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div className="np-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={track.title}>
                  {track.title}
                </div>
                <div className="np-artist">
                  {track.channelId && onOpenChannel ? (
                    <button
                      type="button"
                      style={{ color: 'inherit', textDecoration: 'underline', textDecorationColor: 'rgba(255,255,255,0.28)', font: 'inherit', padding: 0 }}
                      onClick={() => { onClose(); onOpenChannel(track.channelId, track.channelSource || track.source || 'youtube'); }}
                    >
                      {track.artist}
                    </button>
                  ) : track.artist} • {track.album}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                {sourceUrl && (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icon-pill-btn"
                    aria-label="Open original video or song"
                    title="Open original video / song"
                  >
                    <ExternalLink size={17} />
                  </a>
                )}
                <button
                  className="icon-pill-btn"
                  aria-label="Download track"
                  style={{ color: downloaded ? '#10b981' : undefined }}
                  title={downloaded ? 'Downloaded (tap to download again)' : 'Download 320kbps AAC'}
                  onClick={() => onDownloadTrack?.(track)}
                >
                  {downloaded ? <CheckCircle2 size={18} /> : <Download size={18} />}
                </button>
                <button
                  className="icon-pill-btn"
                  aria-label={liked ? 'Remove from liked songs' : 'Like song'}
                  style={{ color: liked ? '#f43f5e' : undefined, flexShrink: 0 }}
                  onClick={() => onToggleLike(track)}
                >
                  <Heart size={20} fill={liked ? '#f43f5e' : 'none'} />
                </button>
              </div>
            </div>

            {resolvedInfo?.isPreview && onPlayFull && (
              <button
                className="btn-glass"
                style={{ alignSelf: 'flex-start', padding: '6px 13px', minHeight: 32, fontSize: '0.76rem', borderColor: 'rgba(244,63,94,0.45)', color: '#fda4af' }}
                onClick={onPlayFull}
              >
                Playing 30s Preview • Switch to Full Track
              </button>
            )}

            <div className="scrubber-wrap">
              <input
                type="range"
                className="scrubber-range"
                aria-label="Seek position"
                min={0}
                max={duration || track.duration || 100}
                step={0.1}
                value={currentTime}
                onChange={(e) => onSeek(Number(e.target.value))}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                <span>{formatTime(currentTime)}</span>
                <span>{resolvedInfo?.isPreview ? '30s Preview' : (resolvedInfo?.quality || track.quality || 'HD Audio')}</span>
                <span>{formatTime(duration || track.duration)}</span>
              </div>
            </div>

            <div className="np-transport">
              <button className="icon-pill-btn" onClick={onOpenSleep} aria-label="Sleep Timer" title="Sleep Timer">
                <Moon size={18} />
              </button>
              <button className={`icon-pill-btn ${shuffle ? 'active' : ''}`} onClick={onToggleShuffle} aria-label="Toggle shuffle" title="Shuffle">
                <Shuffle size={18} />
              </button>
              <button className="icon-pill-btn" style={{ width: 46, height: 46 }} onClick={onPrev} aria-label="Previous track" title="Previous">
                <SkipBack size={22} fill="currentColor" />
              </button>
              <button className="np-play-orb" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
                {isBuffering ? (
                  <Loader2 size={30} />
                ) : isPlaying ? (
                  <Pause size={30} fill="#0c0c0f" />
                ) : (
                  <Play size={30} fill="#0c0c0f" style={{ marginLeft: 3 }} />
                )}
              </button>
              <button className="icon-pill-btn" style={{ width: 46, height: 46 }} onClick={onNext} aria-label="Next track" title="Next">
                <SkipForward size={22} fill="currentColor" />
              </button>
              <button className={`icon-pill-btn ${repeat ? 'active' : ''}`} onClick={onToggleRepeat} aria-label="Toggle repeat" title="Repeat">
                <Repeat size={18} />
              </button>
            </div>
          </div>

          {/* Right: Synced Lyrics or Up Next Queue */}
          <div className="np-controls-col">
            {tab === 'lyrics' ? (
              <LyricsPanel lyrics={lyrics} loading={lyricsLoading} currentTime={currentTime} onSeek={onSeek} />
            ) : (
              <div style={{ overflowY: 'auto', maxHeight: '62vh', paddingRight: 6 }}>
                <div className="section-title" style={{ marginBottom: 14 }}>Up Next ({queue.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {queue.map((item) => (
                    <div
                      key={item.id}
                      className={`track-card ${item.id === track.id ? 'playing' : ''}`}
                      onClick={() => onSelectTrack(item)}
                    >
                      <div className="track-thumb-wrap" style={{ width: 46, height: 46 }}>
                        {item.artwork && <img src={item.artworkSmall || item.artwork} alt={item.title} />}
                      </div>
                      <div className="track-meta">
                        <div className="track-title">{item.title}</div>
                        <div className="track-artist">{item.artist}</div>
                      </div>
                      <span className="track-duration">{formatTime(item.duration)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
