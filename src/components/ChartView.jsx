import React from 'react';
import { ArrowLeft, Play, Pause, Shuffle, Heart, Plus, Download, CheckCircle2, Loader2 } from 'lucide-react';
import { formatTime, sourceColor, sourceShort } from '../api/client.js';

export function ChartView({
  chart,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds = new Set(),
  onBack,
  onPlayTrack,
  onShuffleChart,
  onToggleLike,
  onAddQueue,
  onDownloadTrack,
  onDownloadAll,
  batchDownloading = false,
}) {
  if (!chart) return null;
  const tracks = chart.tracks || [];

  return (
    <div>
      <button className="btn-glass" style={{ marginBottom: 20 }} onClick={onBack}>
        <ArrowLeft size={16} /> Back to Discover
      </button>

      <div className="chart-hero">
        <div className="chart-hero-art" style={{ background: chart.gradient }}>
          {chart.artwork && <img src={chart.artwork} alt={chart.title} />}
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <span className="source-chip" style={{ color: sourceColor(chart.source), marginBottom: 10 }}>
            {sourceShort(chart.source)}
          </span>
          <h1 className="page-title" style={{ marginTop: 8 }}>{chart.title}</h1>
          <p className="page-subtitle" style={{ marginBottom: 18 }}>
            {chart.subtitle} • {tracks.length} tracks
          </p>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              className="btn-primary"
              style={{ padding: '12px 26px', fontSize: '0.92rem' }}
              onClick={() => tracks[0] && onPlayTrack(tracks[0], tracks)}
            >
              <Play size={18} fill="#fff" /> Play All
            </button>
            <button className="btn-glass" onClick={() => onShuffleChart(tracks)}>
              <Shuffle size={16} /> Shuffle
            </button>
            {onDownloadAll && (
              <button className="btn-glass" disabled={!tracks.length || batchDownloading} onClick={() => onDownloadAll(tracks)}>
                {batchDownloading ? <Loader2 size={16} /> : <Download size={16} />}
                {batchDownloading ? 'Downloading...' : 'Download All'}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="track-grid-2">
        {tracks.map((track, idx) => {
          const active = currentTrack?.id === track.id;
          const liked = likedIds.has(track.id);
          const isDownloaded = downloadedIds.has(track.id);
          return (
            <div
              key={track.id}
              className={`track-card ${active ? 'playing' : ''}`}
              onClick={() => onPlayTrack(track, tracks)}
            >
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', width: 22, textAlign: 'center', color: 'var(--text-muted)' }}>
                {idx + 1}
              </span>
              <div className="track-thumb-wrap" style={{ width: 48, height: 48 }}>
                {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} loading="lazy" />}
                <div className="track-play-overlay">
                  {active && isPlaying ? <Pause size={16} fill="#fff" /> : <Play size={16} fill="#fff" />}
                </div>
              </div>
              <div className="track-meta">
                <div className="track-title">{track.title}</div>
                <div className="track-artist">{track.artist}</div>
              </div>
              <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                <span className="track-duration">{formatTime(track.duration)}</span>
                {onDownloadTrack && (
                  <button
                    className="icon-pill-btn"
                    style={{ width: 28, height: 28, border: 'none', background: 'transparent', color: isDownloaded ? '#10b981' : undefined }}
                    onClick={() => onDownloadTrack(track)}
                    title={isDownloaded ? 'Downloaded (tap to download again)' : 'Download'}
                  >
                    {isDownloaded ? <CheckCircle2 size={14} /> : <Download size={14} />}
                  </button>
                )}
                <button className="icon-pill-btn" style={{ width: 28, height: 28, border: 'none', background: 'transparent' }} onClick={() => onAddQueue(track)}>
                  <Plus size={14} />
                </button>
                <button
                  className="icon-pill-btn"
                  style={{ width: 28, height: 28, border: 'none', background: 'transparent', color: liked ? '#ff3d81' : undefined }}
                  onClick={() => onToggleLike(track)}
                >
                  <Heart size={14} fill={liked ? '#ff3d81' : 'none'} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
