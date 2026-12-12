import React from 'react';
import { Play, Pause, SkipForward, Heart, AlignLeft, Loader2 } from 'lucide-react';
import { sourceColor, sourceShort } from '../api/client.js';

export function MiniPlayer({
  track,
  resolvedInfo,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  liked,
  onOpenFull,
  onTogglePlay,
  onNext,
  onToggleLike,
}) {
  if (!track) return null;
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="mini-player">
      <div className="mini-track-info" onClick={onOpenFull}>
        {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} className="mini-art" />}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {track.title}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{track.artist}</span>
            <span
              className="source-chip"
              style={{ color: sourceColor(resolvedInfo?.resolvedBy || track.source), fontSize: '0.58rem', padding: '1px 5px' }}
            >
              {sourceShort(resolvedInfo?.resolvedBy || track.source)}
            </span>
          </div>
        </div>
      </div>

      <div className="mini-controls">
        <button
          className="icon-pill-btn"
          style={{ width: 34, height: 34, border: 'none', background: 'transparent', color: liked ? '#ff3d81' : undefined }}
          onClick={() => onToggleLike(track)}
          title="Like"
        >
          <Heart size={17} fill={liked ? '#ff3d81' : 'none'} />
        </button>
        <button
          className="icon-pill-btn"
          style={{ width: 34, height: 34, border: 'none', background: 'transparent' }}
          onClick={onOpenFull}
          title="Synced Lyrics"
        >
          <AlignLeft size={17} />
        </button>
        <button className="mini-play-btn" onClick={onTogglePlay} title="Play / Pause">
          {isBuffering ? (
            <Loader2 size={18} />
          ) : isPlaying ? (
            <Pause size={18} fill="#fff" />
          ) : (
            <Play size={18} fill="#fff" style={{ marginLeft: 2 }} />
          )}
        </button>
        <button
          className="icon-pill-btn"
          style={{ width: 34, height: 34, border: 'none', background: 'transparent' }}
          onClick={onNext}
          title="Next track"
        >
          <SkipForward size={18} fill="currentColor" />
        </button>
      </div>

      <div className="mini-progress-rail">
        <div className="mini-progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
