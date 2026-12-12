import React, { useState } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  Shuffle,
  Heart,
  Plus,
  Download,
  Bell,
  BellOff,
  ListVideo,
  Video,
  ExternalLink,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { formatTime, sourceColor, sourceShort } from '../api/client.js';

export function ChannelView({
  channel,
  isSubscribed,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds = new Set(),
  onBack,
  onToggleSubscribe,
  onPlayTrack,
  onShuffleVideos,
  onToggleLike,
  onAddQueue,
  onDownloadTrack,
  onDownloadAll,
  batchDownloading = false,
  onOpenPlaylist,
  onLoadMore,
  loadingMore = false,
}) {
  const [tab, setTab] = useState('videos'); // videos | playlists
  const [expandDesc, setExpandDesc] = useState(false);

  if (!channel) return null;
  const videos = channel.videos || [];
  const playlists = channel.playlists || [];
  const src = channel.source || 'youtube';
  const badgeColor = sourceColor(src);
  const badgeLabel =
    src === 'jiosaavn' ? 'JIOSAAVN ARTIST' : src === 'ytmusic' ? 'YT MUSIC ARTIST' : 'YOUTUBE CHANNEL';
  const songsTabLabel = src === 'jiosaavn' ? 'Songs' : src === 'ytmusic' ? 'Tracks & Videos' : 'Videos';
  const listsTabLabel = src === 'youtube' ? 'Playlists' : 'Playlists & Albums';

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
      <button className="btn-glass" style={{ marginBottom: 14 }} onClick={onBack}>
        <ArrowLeft size={16} /> Back
      </button>

      {/* Channel Banner */}
      {channel.banner && (
        <div
          style={{
            width: '100%',
            height: 140,
            borderRadius: 16,
            overflow: 'hidden',
            marginBottom: 14,
            background: '#18181d',
            border: '1px solid var(--border)',
          }}
        >
          <img
            src={channel.banner}
            alt={`${channel.title} banner`}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      )}

      {/* Channel Header Card */}
      <div
        style={{
          display: 'flex',
          gap: 16,
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          padding: 18,
          borderRadius: 18,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          marginBottom: 18,
        }}
      >
        <div
          style={{
            width: 78,
            height: 78,
            borderRadius: '50%',
            overflow: 'hidden',
            background: '#27272a',
            border: '2px solid rgba(255,255,255,0.1)',
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {channel.avatar ? (
            <img
              src={channel.avatar}
              alt={channel.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Video size={28} color="var(--text-muted)" />
          )}
        </div>

        <div style={{ flex: 1, minWidth: 200 }}>
          <span className="source-chip" style={{ color: badgeColor, marginBottom: 6 }}>
            {badgeLabel}
          </span>
          <h1 className="page-title" style={{ fontSize: '1.45rem', marginTop: 4, lineHeight: 1.2 }}>
            {channel.title}
          </h1>
          <div
            style={{
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              marginTop: 4,
              display: 'flex',
              flexWrap: 'wrap',
              gap: '4px 8px',
            }}
          >
            {channel.handle && <span>{channel.handle}</span>}
            {channel.subscribers && <span>• {channel.subscribers}</span>}
            {channel.videoCount && <span>• {channel.videoCount}</span>}
          </div>

          {channel.description && (
            <div style={{ marginTop: 8 }}>
              <p
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.45,
                  display: '-webkit-box',
                  WebkitLineClamp: expandDesc ? 'unset' : 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {channel.description}
              </p>
              {channel.description.length > 100 && (
                <button
                  style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 3, fontWeight: 600 }}
                  onClick={() => setExpandDesc((v) => !v)}
                >
                  {expandDesc ? 'Show less' : 'More'}
                </button>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14, alignItems: 'center' }}>
            <button
              className="btn-primary"
              disabled={!videos.length}
              onClick={() => videos[0] && onPlayTrack(videos[0], videos, [], { disableShuffle: true })}
            >
              <Play size={15} fill="#fff" /> Play All
            </button>
            <button
              className="btn-glass"
              disabled={!videos.length}
              onClick={() => onShuffleVideos?.(videos)}
            >
              <Shuffle size={14} /> Shuffle
            </button>
            {onDownloadAll && (
              <button
                className="btn-glass"
                disabled={!videos.length || batchDownloading}
                onClick={() => onDownloadAll(videos)}
              >
                {batchDownloading ? <Loader2 size={14} /> : <Download size={14} />}
                {batchDownloading ? 'Downloading...' : 'Download All'}
              </button>
            )}
            <button
              className="btn-glass"
              style={isSubscribed ? { borderColor: 'rgba(244,63,94,0.45)', color: '#fda4af' } : undefined}
              onClick={() => onToggleSubscribe?.(channel)}
            >
              {isSubscribed ? <BellOff size={14} /> : <Bell size={14} />}
              {isSubscribed ? 'Subscribed' : 'Subscribe'}
            </button>
            {channel.url && (
              <a
                href={channel.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-glass"
                style={{ textDecoration: 'none' }}
                title="Open on YouTube"
              >
                <ExternalLink size={14} />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="chip-row" style={{ marginBottom: 16 }}>
        <button
          className={`filter-chip ${tab === 'videos' ? 'active' : ''}`}
          onClick={() => setTab('videos')}
        >
          <Video size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
          {songsTabLabel} ({videos.length})
        </button>
        <button
          className={`filter-chip ${tab === 'playlists' ? 'active' : ''}`}
          onClick={() => setTab('playlists')}
        >
          <ListVideo size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
          {listsTabLabel} ({playlists.length})
        </button>
      </div>

      {/* Videos Tab */}
      {tab === 'videos' && (
        videos.length === 0 ? (
          <div style={{ padding: 36, textAlign: 'center', borderRadius: 16, background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            No public videos found on this channel.
          </div>
        ) : (
          <div>
            <div className="track-grid-2">
              {videos.map((track) => {
                const active = currentTrack?.id === track.id;
                const liked = likedIds.has(track.id);
                const isDownloaded = downloadedIds.has(track.id);
                const sub = [track.views, track.published].filter(Boolean).join(' • ') || track.artist;
                return (
                  <div
                    key={track.id}
                    className={`track-card ${active ? 'playing' : ''}`}
                    onClick={() => onPlayTrack(track, videos, [], { disableShuffle: true })}
                  >
                    <div className="track-thumb-wrap" style={{ width: 64, height: 42, borderRadius: 8 }}>
                      {track.artwork && (
                        <img src={track.artworkSmall || track.artwork} alt={track.title} loading="lazy" />
                      )}
                      <div className="track-play-overlay">
                        {active && isPlaying ? <Pause size={15} fill="#fff" /> : <Play size={15} fill="#fff" />}
                      </div>
                    </div>
                    <div className="track-meta">
                      <div className="track-title" title={track.title}>{track.title}</div>
                      <div className="track-artist">{sub}</div>
                    </div>
                    <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                      {track.duration > 0 && <span className="track-duration">{formatTime(track.duration)}</span>}
                      {onDownloadTrack && (
                        <button
                          className="icon-pill-btn"
                          style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: isDownloaded ? '#10b981' : undefined }}
                          onClick={() => onDownloadTrack(track)}
                          title={isDownloaded ? 'Downloaded (tap to download again)' : 'Download'}
                          aria-label="Download video audio"
                        >
                          {isDownloaded ? <CheckCircle2 size={14} /> : <Download size={14} />}
                        </button>
                      )}
                      <button
                        className="icon-pill-btn"
                        style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                        onClick={() => onAddQueue(track)}
                        title="Add to playlist"
                      >
                        <Plus size={15} />
                      </button>
                      <button
                        className="icon-pill-btn"
                        style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: liked ? '#f43f5e' : undefined }}
                        onClick={() => onToggleLike(track)}
                        title="Like"
                      >
                        <Heart size={14} fill={liked ? '#f43f5e' : 'none'} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {channel.videosContinuation && onLoadMore && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
                <button className="btn-glass" disabled={loadingMore} onClick={() => onLoadMore('videos')}>
                  {loadingMore ? <Loader2 size={15} /> : null}
                  {loadingMore ? 'Loading more...' : 'Load More Videos'}
                </button>
              </div>
            )}
          </div>
        )
      )}

      {/* Playlists Tab */}
      {tab === 'playlists' && (
        playlists.length === 0 ? (
          <div style={{ padding: 36, textAlign: 'center', borderRadius: 16, background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            No public playlists found on this channel.
          </div>
        ) : (
          <div>
            <div className="track-grid-2">
              {playlists.map((pl) => (
                <div
                  key={`${pl.source || src}-${pl.id}`}
                  className="track-card"
                  onClick={() => onOpenPlaylist?.(pl.id, pl.source || src, pl.itemType || 'playlist')}
                >
                  <div className="track-thumb-wrap" style={{ width: 64, height: 42, borderRadius: 8, display: 'grid', placeItems: 'center' }}>
                    {pl.artwork ? (
                      <img src={pl.artwork} alt={pl.title} loading="lazy" />
                    ) : (
                      <ListVideo size={18} color="var(--text-muted)" />
                    )}
                  </div>
                  <div className="track-meta">
                    <div className="track-title" title={pl.title}>{pl.title}</div>
                    <div className="track-artist">{pl.videoCount || 'Playlist'}</div>
                  </div>
                  <span className="source-chip" style={{ color: badgeColor }}>{sourceShort(pl.source || src)}</span>
                </div>
              ))}
            </div>
            {channel.playlistsContinuation && onLoadMore && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
                <button className="btn-glass" disabled={loadingMore} onClick={() => onLoadMore('playlists')}>
                  {loadingMore ? <Loader2 size={15} /> : null}
                  {loadingMore ? 'Loading more...' : 'Load More Playlists'}
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
