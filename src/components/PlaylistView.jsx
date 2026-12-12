import React from 'react';
import { ArrowLeft, Play, Pause, Shuffle, Heart, Plus, Trash2, BookmarkCheck, BookmarkPlus, Download, CheckCircle2, Loader2 } from 'lucide-react';
import { formatTime, sourceColor, sourceShort } from '../api/client.js';

export function PlaylistView({
  playlist,
  isSaved,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds = new Set(),
  onBack,
  onPlayTrack,
  onShufflePlaylist,
  onToggleLike,
  onAddQueue,
  onDownloadTrack,
  onDownloadPlaylist,
  batchDownloading = false,
  onSavePlaylist,
  onRemoveTrack,
  onDeletePlaylist,
}) {
  if (!playlist) return null;
  const tracks = playlist.tracks || [];
  const isCustom = Boolean(playlist.isCustom);

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
      <button className="btn-glass" style={{ marginBottom: 18 }} onClick={onBack}>
        <ArrowLeft size={16} /> Back
      </button>

      <div className="chart-hero">
        <div
          className="chart-hero-art"
          style={{ background: 'linear-gradient(135deg, #27272a, #18181b)', display: 'grid', placeItems: 'center' }}
        >
          {playlist.artwork || tracks[0]?.artwork ? (
            <img src={playlist.artwork || tracks[0].artwork} alt={playlist.title} />
          ) : (
            <Play size={42} color="var(--text-muted)" />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <span className="source-chip" style={{ color: isCustom ? '#f43f5e' : sourceColor(playlist.source || 'youtube'), marginBottom: 8 }}>
            {isCustom
              ? 'MY PLAYLIST'
              : playlist.source === 'jiosaavn'
                ? 'JIOSAAVN'
                : playlist.source === 'ytmusic'
                  ? 'YOUTUBE MUSIC'
                  : 'YOUTUBE PLAYLIST'}
          </span>
          <h1 className="page-title" style={{ marginTop: 6 }}>{playlist.title}</h1>
          <p className="page-subtitle" style={{ marginBottom: 16 }}>
            {playlist.channel ? `${playlist.channel} • ` : ''}{tracks.length} item{tracks.length === 1 ? '' : 's'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              className="btn-primary"
              disabled={!tracks.length}
              onClick={() => tracks[0] && onPlayTrack(tracks[0], tracks, [], { disableShuffle: true })}
            >
              <Play size={16} fill="#fff" /> Play All
            </button>
            <button className="btn-glass" disabled={!tracks.length} onClick={() => onShufflePlaylist(tracks)}>
              <Shuffle size={15} /> Shuffle
            </button>
            {onDownloadPlaylist && (
              <button
                className="btn-glass"
                disabled={!tracks.length || batchDownloading}
                onClick={() => onDownloadPlaylist(tracks)}
                title="Download all tracks in this playlist"
              >
                {batchDownloading ? <Loader2 size={15} /> : <Download size={15} />}
                {batchDownloading ? 'Downloading...' : 'Download as Playlist'}
              </button>
            )}
            {!isCustom && (
              <button className="btn-glass" onClick={() => onSavePlaylist(playlist)}>
                {isSaved ? <BookmarkCheck size={15} color="#10b981" /> : <BookmarkPlus size={15} />}
                {isSaved ? 'Saved' : 'Save Playlist'}
              </button>
            )}
            {isCustom && onDeletePlaylist && (
              <button className="btn-glass" style={{ color: '#fda4af' }} onClick={() => onDeletePlaylist(playlist.id)}>
                <Trash2 size={15} /> Delete
              </button>
            )}
          </div>
        </div>
      </div>

      {tracks.length === 0 ? (
        <div style={{ padding: 36, textAlign: 'center', borderRadius: 16, background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          This playlist is empty. Add songs or videos from Search or Discover using the + button!
        </div>
      ) : (
        <div className="track-grid-2">
          {tracks.map((track, idx) => {
            const active = currentTrack?.id === track.id;
            const liked = likedIds.has(track.id);
            const isDownloaded = downloadedIds.has(track.id);
            return (
              <div
                key={`${track.id}-${idx}`}
                className={`track-card ${active ? 'playing' : ''}`}
                onClick={() => onPlayTrack(track, tracks, [], { disableShuffle: true })}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', width: 20, textAlign: 'center', color: 'var(--text-muted)', flexShrink: 0 }}>
                  {idx + 1}
                </span>
                <div className="track-thumb-wrap" style={{ width: 46, height: 46 }}>
                  {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} loading="lazy" />}
                  <div className="track-play-overlay">
                    {active && isPlaying ? <Pause size={15} fill="#fff" /> : <Play size={15} fill="#fff" />}
                  </div>
                </div>
                <div className="track-meta">
                  <div className="track-title" title={track.title}>{track.title}</div>
                  <div className="track-artist" title={track.artist}>{track.artist}</div>
                </div>
                <span className="source-chip" style={{ color: sourceColor(track.source) }}>{sourceShort(track.source)}</span>
                <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                  {track.duration > 0 && <span className="track-duration">{formatTime(track.duration)}</span>}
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
                  {isCustom ? (
                    <button
                      className="icon-pill-btn"
                      style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                      onClick={() => onRemoveTrack(playlist.id, track.id)}
                      title="Remove from playlist"
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : (
                    <button
                      className="icon-pill-btn"
                      style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                      onClick={() => onAddQueue(track)}
                      title="Add to queue"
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
                    <Heart size={14} fill={liked ? '#f43f5e' : 'none'} />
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
