import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, SkipBack, SkipForward, Maximize2 } from 'lucide-react';
import { formatTime } from '../api/client.js';

/**
 * Dynamic Island–style Now Playing popup docked near the top-center camera cutout.
 * Compact pill when idle/playing; smoothly expands on tap for quick controls.
 */
export function CameraIsland({
  track,
  isPlaying,
  currentTime,
  duration,
  hidden,
  onTogglePlay,
  onPrev,
  onNext,
  onOpenFull,
}) {
  const [expanded, setExpanded] = useState(false);
  const islandRef = useRef(null);

  useEffect(() => {
    if (!expanded) return;
    const onOutside = (e) => {
      if (islandRef.current && !islandRef.current.contains(e.target)) {
        setExpanded(false);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [expanded]);

  if (!track || hidden) return null;

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="camera-island-anchor">
      <div
        ref={islandRef}
        className={`camera-island ${expanded ? 'expanded' : 'compact'}`}
        onClick={() => !expanded && setExpanded(true)}
      >
        {!expanded ? (
          <div className="island-compact-row">
            {track.artwork && (
              <img src={track.artworkSmall || track.artwork} alt="" className="island-mini-art" />
            )}
            <span className="island-mini-title">{track.title}</span>
            <div className={`island-wave ${isPlaying ? 'animating' : ''}`}>
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : (
          <div className="island-expanded-body">
            <div className="island-exp-top">
              {track.artwork && (
                <img
                  src={track.artworkSmall || track.artwork}
                  alt={track.title}
                  className="island-exp-art"
                  onClick={() => { setExpanded(false); onOpenFull(); }}
                />
              )}
              <div
                style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                onClick={() => { setExpanded(false); onOpenFull(); }}
              >
                <div className="island-exp-title">{track.title}</div>
                <div className="island-exp-artist">{track.artist}</div>
              </div>
              <button
                className="island-icon-btn"
                onClick={() => { setExpanded(false); onOpenFull(); }}
                title="Open full player"
              >
                <Maximize2 size={15} />
              </button>
            </div>

            <div className="island-progress-row">
              <span>{formatTime(currentTime)}</span>
              <div className="island-progress-track">
                <div className="island-progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <span>{formatTime(duration || track.duration)}</span>
            </div>

            <div className="island-controls">
              <button className="island-ctrl-btn" onClick={onPrev} title="Previous">
                <SkipBack size={18} fill="currentColor" />
              </button>
              <button className="island-ctrl-btn primary" onClick={onTogglePlay} title="Play / Pause">
                {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />}
              </button>
              <button className="island-ctrl-btn" onClick={onNext} title="Next">
                <SkipForward size={18} fill="currentColor" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
