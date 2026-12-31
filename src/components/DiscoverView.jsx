import React, { useRef } from 'react';
import { Play, Pause, Heart, Moon, RefreshCw, ChevronLeft, ChevronRight, Plus, Download, CheckCircle2, ExternalLink } from 'lucide-react';
import { formatTime, formatPlayedAt, getTrackSourceUrl, sourceColor, sourceShort } from '../api/client.js';
import { SonoraLogo } from './SonoraLogo.jsx';

export function DiscoverView({
  charts,
  trending,
  playHistory,
  pluginsState,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds = new Set(),
  onToggleLike,
  onPlayTrack,
  onAddQueue,
  onDownloadTrack,
  onOpenChart,
  onOpenRecent,
  onOpenSleep,
  onNavigatePlugins,
}) {
  const railRef = useRef(null);
  const onlineCount = (pluginsState?.plugins || []).filter((p) => p.enabled && p.status === 'online').length;
  const totalEnabled = (pluginsState?.plugins || []).filter((p) => p.enabled).length;

  const scrollRail = (dir) => {
    railRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <div style={{ marginBottom: 6 }} className="mobile-brand-row">
            <SonoraLogo size={28} showWordmark />
          </div>
          <h1 className="page-title">Discover</h1>
          <p className="page-subtitle">JioSaavn, YouTube Music &amp; YouTube</p>
        </div>
        <div className="header-actions">
          <button className="health-pill" onClick={onNavigatePlugins} title="Open Plugin Hub">
            <span className="health-dot" />
            <span>{onlineCount}/{totalEnabled || 4} Plugins Live</span>
            {pluginsState?.updatesCount > 0 && (
              <span style={{ color: '#ffb703', fontWeight: 800 }}>• {pluginsState.updatesCount} upd</span>
            )}
          </button>
          <button className="icon-pill-btn" onClick={onOpenSleep} title="Sleep Timer">
            <Moon size={18} />
          </button>
          <button className="icon-pill-btn" onClick={onNavigatePlugins} title="Plugin Auto-Updates">
            <RefreshCw size={18} />
          </button>
        </div>
      </header>

      {/* Live Source Status Strip */}
      <div className="source-strip">
        {(pluginsState?.plugins || []).map((p) => (
          <button
            key={p.id}
            className="source-status-pill"
            onClick={onNavigatePlugins}
            title={`${p.name} v${p.version} — ${p.activeMirror}`}
          >
            <span
              className="dot"
              style={{
                background: !p.enabled ? '#64748b' : p.status === 'online' ? p.accent : '#f59e0b',
                boxShadow: p.enabled && p.status === 'online' ? `0 0 10px ${p.accent}` : 'none',
              }}
            />
            <span style={{ fontWeight: 600 }}>{p.name}</span>
            <span className="lat">v{p.version}</span>
            {p.latencyMs != null && <span className="lat">{p.latencyMs}ms</span>}
          </button>
        ))}
      </div>

      {/* Hero Chart Carousel (vivid evolution of screenshot 3) */}
      <div className="section-head">
        <h2 className="section-title">Featured Charts</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="icon-pill-btn" style={{ width: 34, height: 34 }} onClick={() => scrollRail(-1)}>
            <ChevronLeft size={16} />
          </button>
          <button className="icon-pill-btn" style={{ width: 34, height: 34 }} onClick={() => scrollRail(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="carousel-wrap">
        <div className="carousel-track" ref={railRef}>
          {charts.map((chart) => (
            <div key={chart.id} className="chart-card" onClick={() => onOpenChart(chart.id)}>
              {chart.artwork && (
                <div className="chart-card-bg" style={{ backgroundImage: `url(${chart.artwork})` }} />
              )}
              <div className="chart-card-scrim" style={{ background: chart.gradient }} />
              <div className="chart-card-vignette" />
              <div className="chart-card-content">
                <span className="chart-tag">{sourceShort(chart.source)}</span>
                <div style={{ paddingRight: 48 }}>
                  <div className="chart-title">{chart.title}</div>
                  <div className="chart-sub">{chart.subtitle}</div>
                </div>
              </div>
              <div className="chart-play-fab">
                <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recently Played List (matches Trending Right Now layout, tap heading to view all) */}
      {playHistory?.length > 0 && (
        <div style={{ marginBottom: 26 }}>
          <div className="section-head" style={{ marginBottom: 12 }}>
            <button
              type="button"
              onClick={() => onOpenRecent?.()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'transparent',
                padding: 0,
                color: 'inherit',
                cursor: 'pointer',
              }}
            >
              <h2 className="section-title" style={{ margin: 0 }}>Recently Played</h2>
              <ChevronRight size={18} color="var(--text-secondary)" />
            </button>
            <button
              type="button"
              onClick={() => onOpenRecent?.()}
              style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}
            >
              See all ({playHistory.length})
            </button>
          </div>
          <div className="track-grid-2">
            {playHistory.slice(0, 6).map((track) => {
              const active = currentTrack?.id === track.id;
              const liked = likedIds.has(track.id);
              const isDownloaded = downloadedIds.has(track.id);
              const playedAt = formatPlayedAt(track.playedAt);
              const sourceUrl = getTrackSourceUrl(track);
              return (
                <div
                  key={`hist-${track.id}`}
                  className={`track-card ${active ? 'playing' : ''}`}
                  onClick={() => onPlayTrack(track, playHistory, [], { disableShuffle: true })}
                >
                  <div className="track-thumb-wrap">
                    {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} loading="lazy" />}
                    <div className="track-play-overlay">
                      {active && isPlaying ? <Pause size={18} fill="#fff" /> : <Play size={18} fill="#fff" style={{ marginLeft: 2 }} />}
                    </div>
                  </div>
                  <div className="track-meta">
                    <div className="track-title" title={track.title}>{track.title}</div>
                    <div className="track-artist" title={track.artist}>
                      {track.artist}{playedAt ? ` • ${playedAt}` : ''}
                    </div>
                  </div>
                  <span className="source-chip" style={{ color: sourceColor(track.source) }}>
                    {sourceShort(track.source)}
                  </span>
                  <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                    <span className="track-duration">{formatTime(track.duration)}</span>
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
                    <button
                      className="icon-pill-btn"
                      style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                      onClick={() => onAddQueue(track)}
                      title="Add to queue"
                    >
                      <Plus size={15} />
                    </button>
                    <button
                      className="icon-pill-btn"
                      style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: liked ? '#ff3d81' : undefined }}
                      onClick={() => onToggleLike(track)}
                      title="Like"
                    >
                      <Heart size={15} fill={liked ? '#ff3d81' : 'none'} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Trending 2-Column Grid */}
      <div className="section-head">
        <h2 className="section-title">Trending Right Now</h2>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {trending.length} playable tracks • Smart Replace enabled
        </span>
      </div>

      <div className="track-grid-2">
        {trending.map((track) => {
          const active = currentTrack?.id === track.id;
          const liked = likedIds.has(track.id);
          const isDownloaded = downloadedIds.has(track.id);
          return (
            <div
              key={track.id}
              className={`track-card ${active ? 'playing' : ''}`}
              onClick={() => onPlayTrack(track, trending)}
            >
              <div className="track-thumb-wrap">
                {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} loading="lazy" />}
                <div className="track-play-overlay">
                  {active && isPlaying ? <Pause size={18} fill="#fff" /> : <Play size={18} fill="#fff" style={{ marginLeft: 2 }} />}
                </div>
              </div>
              <div className="track-meta">
                <div className="track-title" title={track.title}>{track.title}</div>
                <div className="track-artist" title={track.artist}>{track.artist}</div>
              </div>
              <span className="source-chip" style={{ color: sourceColor(track.source) }}>
                {sourceShort(track.source)}
              </span>
              <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                <span className="track-duration">{formatTime(track.duration)}</span>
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
                <button
                  className="icon-pill-btn"
                  style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                  onClick={() => onAddQueue(track)}
                  title="Add to queue"
                >
                  <Plus size={15} />
                </button>
                <button
                  className="icon-pill-btn"
                  style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: liked ? '#ff3d81' : undefined }}
                  onClick={() => onToggleLike(track)}
                  title="Like"
                >
                  <Heart size={15} fill={liked ? '#ff3d81' : 'none'} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
