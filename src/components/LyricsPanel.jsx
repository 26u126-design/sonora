import React, { useEffect, useRef } from 'react';
import { Loader2, Music } from 'lucide-react';

export function LyricsPanel({ lyrics, loading, currentTime, onSeek }) {
  const activeRef = useRef(null);

  const lines = lyrics?.lines || [];
  let activeIndex = -1;
  if (lyrics?.synced && lines.length > 0) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= currentTime + 0.25) activeIndex = i;
      else break;
    }
  }

  useEffect(() => {
    if (activeRef.current) {
      activeRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex]);

  if (loading) {
    return (
      <div className="lyrics-stage" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, color: 'var(--text-secondary)' }}>
          <Loader2 size={28} />
          <span style={{ fontSize: '0.88rem' }}>Fetching synced lyrics from LRCLIB...</span>
        </div>
      </div>
    );
  }

  if (!lyrics?.found || lines.length === 0) {
    return (
      <div className="lyrics-stage" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Music size={34} style={{ opacity: 0.45 }} />
          <div>No synced lyrics available for this track yet.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="lyrics-stage">
      {lines.map((line, i) => {
        const isActive = i === activeIndex;
        const isPast = activeIndex >= 0 && i < activeIndex;
        return (
          <div
            key={`${i}-${line.time}`}
            ref={isActive ? activeRef : null}
            className={`lyric-line ${isActive ? 'active' : isPast ? 'past' : ''}`}
            onClick={() => lyrics.synced && onSeek(line.time)}
          >
            {line.text}
          </div>
        );
      })}
      <div style={{ marginTop: 28, fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
        Source: {lyrics.source} • Click any line to seek
      </div>
    </div>
  );
}
