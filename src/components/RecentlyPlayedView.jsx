import React from 'react';
import { ArrowLeft, Play, Pause, Shuffle, Heart, Plus, Download, CheckCircle2, Trash2, History, ExternalLink } from 'lucide-react';
import { formatTime, formatPlayedAt, getTrackSourceUrl, sourceColor, sourceShort } from '../api/client.js';

export function RecentlyPlayedView({
  playHistory = [],
  currentTrack,
  isPlaying,
  likedIds = new Set(),
  downloadedIds = new Set(),
  onBack,
  onPlayTrack,
  onShuffle,
  onToggleLike,
  onAddQueue,
  onDownloadTrack,
  onClearHistory,
}) {
  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
      <button className="btn-glass" style={{ marginBottom: 18 }} onClick={onBack}>
        <ArrowLeft size={16} /> Back to Discover
      </button>

      <header className="page-header" style={{ marginBottom: 18 }}>
        <div>
          <h1 className="page-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <History size={24} color="var(--accent)" /> Recently Played
          </h1>
          <p className="page-subtitle">
            {playHistory.length} song{playHistory.length === 1 ? '' : 's'} &amp; video{playHistory.length === 1 ? '' : 's'} played
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className="btn-primary"
            disabled={!playHistory.length}
            onClick={() => playHistory[0] && onPlayTrack(playHistory[0], playHistory, [], { disableShuffle: true })}
          >
            <Play size={15} fill="#fff" /> Play All
          </button>
          <button
            className="btn-glass"
            disabled={!playHistory.length}
            onClick={() => onShuffle?.(playHistory)}
          >
            <Shuffle size={15} /> Shuffle
          </button>
          {playHistory.length > 0 && onClearHistory && (
            <button
              className="btn-glass"
              style={{ color: '#fda4af' }}
              onClick={onClearHistory}
            >
              <Trash2 size={14} /> Clear
            </button>
          )}
        </div>
      </header>

      {playHistory.length === 0 ? (
        <div style={{ padding: 42, textAlign: 'center', borderRadius: 18, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
          <History size={32} style={{ opacity: 0.4, marginBottom: 10 }} />
          <div style={{ fontWeight: 600, marginBottom: 5 }}>Nothing played yet</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            Songs and videos you play will appear here in exact listening order.
          </div>
        </div>
      ) : (
        <div className="track-grid-2">
          {playHistory.map((track, idx) => {
            const active = currentTrack?.id === track.id;
            const liked = likedIds.has(track.id);
            const isDownloaded = downloadedIds.has(track.id);
            const playedAt = formatPlayedAt(track.playedAt);
            const sourceUrl = getTrackSourceUrl(track);
            return (
              <div
                key={`${track.id}-${track.playedAt || idx}`}
                className={`track-card ${active ? 'playing' : ''}`}
                onClick={() => onPlayTrack(track, playHistory, [], { disableShuffle: true })}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', width: 22, textAlign: 'center', color: 'var(--text-muted)', flexShrink: 0 }}>
                  {idx + 1}
                </span>
                <div className="track-thumb-wrap" style={{ width: 46, height: 46 }}>
                  {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} loading="lazy" />}
                  <div className="track-play-overlay">
                    {active && isPlaying ? <Pause size={16} fill="#fff" /> : <Play size={16} fill="#fff" />}
                  </div>
                </div>
                <div className="track-meta">
                  <div className="track-title" title={track.title}>{track.title}</div>
                  <div className="track-artist" title={track.artist}>
                    {track.artist}{playedAt ? ` • ${playedAt}` : ''}
                  </div>
                </div>
                <span className="source-chip" style={{ color: sourceColor(track.source) }}>{sourceShort(track.source)}</span>
                <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                  {track.duration > 0 && <span className="track-duration">{formatTime(track.duration)}</span>}
                  {sourceUrl && (
                    <a
                      href={sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="icon-pill-btn"
                      style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                      title="Open original video / song"
                      aria-label="Open original video or song"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                  {onDownloadTrack && (
                    <button
                      className="icon-pill-btn"
                      style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: isDownloaded ? '#10b981' : undefined }}
                      onClick={() => onDownloadTrack(track)}
                      title={isDownloaded ? 'Downloaded (tap to download again)' : 'Download'}
                      aria-label="Download track"
                    >
                      {isDownloaded ? <CheckCircle2 size={15} /> : <Download size={15} />}
                    </button>
                  )}
                  {onAddQueue && (
                    <button
                      className="icon-pill-btn"
                      style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                      onClick={() => onAddQueue(track)}
                      title="Add to playlist"
                    >
                      <Plus size={15} />
                    </button>
                  )}
                  <button
                    className="icon-pill-btn"
                    style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: liked ? '#f43f5e' : undefined }}
                    onClick={() => onToggleLike(track)}
                    title="Like"
                  >
                    <Heart size={15} fill={liked ? '#f43f5e' : 'none'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
