import React, { useState } from 'react';
import { Heart, Play, Pause, Music2, Trash2, History, ListPlus, Link2, Loader2, FolderOpen, Tv, BellOff, Download, CheckCircle2, HardDrive, RefreshCw, AlertCircle } from 'lucide-react';
import { SonoraAPI, formatTime, sourceColor, sourceShort } from '../api/client.js';

export function LibraryView({
  likedTracks,
  downloadedTracks = [],
  downloadedPlaylists = [],
  downloadedIds = new Set(),
  playHistory,
  playlists,
  subscribedChannels = [],
  currentTrack,
  isPlaying,
  onPlayTrack,
  onToggleLike,
  onDownloadTrack,
  onDownloadPlaylist,
  onRemoveDownload,
  onRemoveDownloadedPlaylist,
  onVerifyDownloads,
  onClearDownloads,
  onClearPlayHistory,
  onCreatePlaylist,
  onOpenPlaylist,
  onDeletePlaylist,
  onSaveImportedPlaylist,
  onOpenYoutubeChannel,
  onToggleSubscribeChannel,
  onNotify,
}) {
  const [tab, setTab] = useState('playlists'); // playlists | channels | liked | downloaded | history
  const [newName, setNewName] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [channelInput, setChannelInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [openingChannel, setOpeningChannel] = useState(false);

  const handleOpenChannel = async (e) => {
    e.preventDefault();
    const clean = channelInput.trim();
    if (!clean) return;
    setOpeningChannel(true);
    try {
      await onOpenYoutubeChannel?.(clean);
      setChannelInput('');
    } finally {
      setOpeningChannel(false);
    }
  };

  const handleCreate = (e) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    onCreatePlaylist(clean);
    setNewName('');
  };

  const handleImport = async (e) => {
    e.preventDefault();
    const clean = importUrl.trim();
    if (!clean) return;
    setImporting(true);
    try {
      const pl = await SonoraAPI.importPlaylistUrl(clean);
      onSaveImportedPlaylist(pl);
      setImportUrl('');
      onOpenPlaylist({ ...pl, isCustom: false });
      onNotify(`Imported "${pl.title}" (${pl.tracks.length} videos)`);
    } catch (err) {
      onNotify(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Library</h1>
          <p className="page-subtitle">Your playlists, imported YouTube lists, likes &amp; history</p>
        </div>
      </header>

      <div className="chip-row" style={{ marginBottom: 18, overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 4 }}>
        <button className={`filter-chip ${tab === 'playlists' ? 'active' : ''}`} style={{ flexShrink: 0 }} onClick={() => setTab('playlists')}>
          Playlists ({playlists.length})
        </button>
        <button className={`filter-chip ${tab === 'channels' ? 'active' : ''}`} style={{ flexShrink: 0 }} onClick={() => setTab('channels')}>
          Channels ({subscribedChannels.length})
        </button>
        <button className={`filter-chip ${tab === 'liked' ? 'active' : ''}`} style={{ flexShrink: 0 }} onClick={() => setTab('liked')}>
          Saved ({likedTracks.length})
        </button>
        <button className={`filter-chip ${tab === 'downloaded' ? 'active' : ''}`} style={{ flexShrink: 0 }} onClick={() => setTab('downloaded')}>
          Downloaded ({downloadedTracks.length})
        </button>
        <button className={`filter-chip ${tab === 'history' ? 'active' : ''}`} style={{ flexShrink: 0 }} onClick={() => setTab('history')}>
          History ({playHistory.length})
        </button>
      </div>

      {tab === 'downloaded' && (
        <div>
          <div className="section-head" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h2 className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <HardDrive size={18} color="#10b981" /> Downloaded on Device
              </h2>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Real files in Downloads/Sonora/ — verified on device, separate from Saved (Likes).
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {onVerifyDownloads && (
                <button className="btn-glass" style={{ padding: '5px 10px', minHeight: 30, fontSize: '0.72rem' }} onClick={onVerifyDownloads}>
                  <RefreshCw size={12} /> Verify
                </button>
              )}
              {(downloadedTracks.length > 0 || downloadedPlaylists.length > 0) && onClearDownloads && (
                <button className="btn-glass" style={{ padding: '5px 10px', minHeight: 30, fontSize: '0.72rem' }} onClick={onClearDownloads}>
                  <Trash2 size={12} /> Clear
                </button>
              )}
            </div>
          </div>

          {downloadedPlaylists.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Downloaded Playlists ({downloadedPlaylists.length})
              </div>
              <div className="track-grid-2">
                {downloadedPlaylists.map((pl) => {
                  const total = (pl.tracks || []).length;
                  const doneCount = (pl.tracks || []).filter((t) => downloadedIds.has(t.id)).length;
                  return (
                    <div
                      key={pl.id}
                      className="track-card"
                      onClick={() => onOpenPlaylist({ ...pl, isCustom: false })}
                    >
                      <div className="track-thumb-wrap" style={{ display: 'grid', placeItems: 'center' }}>
                        {pl.artwork ? <img src={pl.artwork} alt={pl.title} /> : <FolderOpen size={18} color="#10b981" />}
                      </div>
                      <div className="track-meta">
                        <div className="track-title" title={pl.title}>{pl.title}</div>
                        <div className="track-artist">
                          {doneCount}/{total} downloaded • Downloads/Sonora/{pl.folderName || pl.title}/
                        </div>
                      </div>
                      <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                        {doneCount < total && onDownloadPlaylist && (
                          <button
                            className="icon-pill-btn"
                            style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: '#f59e0b' }}
                            onClick={() => onDownloadPlaylist(pl.tracks, pl)}
                            title="Retry missing tracks"
                          >
                            <RefreshCw size={14} />
                          </button>
                        )}
                        {onRemoveDownloadedPlaylist && (
                          <button
                            className="icon-pill-btn"
                            style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                            onClick={() => onRemoveDownloadedPlaylist(pl.id)}
                            title="Remove playlist record"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {downloadedTracks.length === 0 ? (
            <div style={{ padding: 42, textAlign: 'center', borderRadius: 18, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <Download size={30} style={{ opacity: 0.4, marginBottom: 10 }} />
              <div style={{ fontWeight: 600, marginBottom: 5 }}>No downloaded songs yet</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Tap the Download button on any song, video, or <strong>Download as Playlist</strong> to save files to your device.
                Hearting a song only puts it in <strong>Saved</strong> (streaming).
              </div>
            </div>
          ) : (
            <div>
              {downloadedPlaylists.length > 0 && (
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 10 }}>
                  All Download Items ({downloadedTracks.length})
                </div>
              )}
              <div className="track-grid-2">
                {downloadedTracks.map((track) => {
                  const active = currentTrack?.id === track.id;
                  const status = track.status || 'completed';
                  const mb = track.bytes ? `${(track.bytes / (1024 * 1024)).toFixed(1)} MB` : '';
                  const badgeColor = status === 'completed' ? '#10b981' : status === 'downloading' ? '#f59e0b' : '#f43f5e';
                  const badgeText = status === 'completed' ? 'FILE' : status === 'downloading' ? 'DL...' : 'FAIL';
                  const subText = status === 'failed'
                    ? (track.reason || 'Download failed')
                    : status === 'downloading'
                      ? `Downloading${track.folderName ? ` to ${track.folderName}/` : '...'}`
                      : [track.artist, mb || track.quality || '320 kbps AAC', track.folderName ? `${track.folderName}/` : ''].filter(Boolean).join(' • ');
                  return (
                    <div
                      key={`dl-${track.id}`}
                      className={`track-card ${active ? 'playing' : ''}`}
                      onClick={() => onPlayTrack(track, downloadedTracks)}
                    >
                      <div className="track-thumb-wrap">
                        {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} />}
                        <div className="track-play-overlay">
                          {active && isPlaying ? <Pause size={16} fill="#fff" /> : <Play size={16} fill="#fff" />}
                        </div>
                      </div>
                      <div className="track-meta">
                        <div className="track-title" title={track.title}>{track.title}</div>
                        <div className="track-artist" style={status === 'failed' ? { color: '#fda4af' } : undefined} title={subText}>
                          {subText}
                        </div>
                      </div>
                      <span className="source-chip" style={{ color: badgeColor }}>{badgeText}</span>
                      <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                        {onDownloadTrack && (
                          <button
                            className="icon-pill-btn"
                            style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: status === 'failed' ? '#f59e0b' : '#10b981' }}
                            onClick={() => onDownloadTrack(track, { folderName: track.folderName || '' })}
                            title={status === 'failed' ? 'Retry download' : 'Download again'}
                          >
                            {status === 'failed' ? <AlertCircle size={14} /> : status === 'downloading' ? <Loader2 size={14} /> : <Download size={14} />}
                          </button>
                        )}
                        {onRemoveDownload && (
                          <button
                            className="icon-pill-btn"
                            style={{ width: 30, height: 30, border: 'none', background: 'transparent' }}
                            onClick={() => onRemoveDownload(track.id)}
                            title="Remove from Downloaded list"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'channels' && (
        <div>
          <form className="search-bar-box" onSubmit={handleOpenChannel} style={{ marginBottom: 20 }}>
            <Tv size={18} color="#f97316" style={{ flexShrink: 0 }} />
            <input
              className="search-input"
              placeholder="Paste YouTube channel URL, @handle, or ID..."
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
            />
            <button className="btn-primary" type="submit" disabled={openingChannel} style={{ padding: '8px 14px', minHeight: 36, flexShrink: 0 }}>
              {openingChannel ? <Loader2 size={15} /> : 'Open'}
            </button>
          </form>

          {subscribedChannels.length === 0 ? (
            <div style={{ padding: 38, textAlign: 'center', borderRadius: 18, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <Tv size={30} style={{ opacity: 0.4, marginBottom: 10 }} />
              <div style={{ fontWeight: 600, marginBottom: 5 }}>No subscribed channels yet</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Open any YouTube channel from Search → Channels or paste a @handle above, then tap Subscribe.
              </div>
            </div>
          ) : (
            <div className="track-grid-2">
              {subscribedChannels.map((ch) => (
                <div
                  key={`${ch.source || 'youtube'}-${ch.id}`}
                  className="track-card"
                  onClick={() => onOpenYoutubeChannel?.(ch.id, ch.source || 'youtube')}
                >
                  <div className="track-thumb-wrap" style={{ borderRadius: '50%', overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
                    {ch.avatar ? <img src={ch.avatar} alt={ch.title} /> : <Tv size={18} color="var(--text-muted)" />}
                  </div>
                  <div className="track-meta">
                    <div className="track-title" title={ch.title}>{ch.title}</div>
                    <div className="track-artist">
                      {[ch.handle, ch.subscribers].filter(Boolean).join(' • ') || 'YouTube Channel'}
                    </div>
                  </div>
                  <button
                    className="icon-pill-btn"
                    style={{ width: 32, height: 32, border: 'none', background: 'transparent' }}
                    onClick={(e) => { e.stopPropagation(); onToggleSubscribeChannel?.(ch); }}
                    title="Unsubscribe"
                  >
                    <BellOff size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'playlists' && (
        <div>
          <form className="search-bar-box" onSubmit={handleCreate}>
            <ListPlus size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
            <input
              className="search-input"
              placeholder="Create a new playlist..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button className="btn-primary" type="submit" style={{ padding: '8px 14px', minHeight: 36, flexShrink: 0 }}>
              Create
            </button>
          </form>

          <form className="search-bar-box" onSubmit={handleImport} style={{ marginBottom: 20 }}>
            <Link2 size={18} color="#f97316" style={{ flexShrink: 0 }} />
            <input
              className="search-input"
              placeholder="Paste YouTube playlist URL or ID..."
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
            />
            <button className="btn-glass" type="submit" disabled={importing} style={{ padding: '8px 14px', minHeight: 36, flexShrink: 0 }}>
              {importing ? <Loader2 size={15} /> : 'Import'}
            </button>
          </form>

          {playlists.length === 0 ? (
            <div style={{ padding: 38, textAlign: 'center', borderRadius: 18, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <FolderOpen size={30} style={{ opacity: 0.4, marginBottom: 10 }} />
              <div style={{ fontWeight: 600, marginBottom: 5 }}>No playlists yet</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Create one above, paste a YouTube playlist URL, or search playlists (e.g. &quot;Nikhil Kamath WTF&quot;) in Search → Playlists.
              </div>
            </div>
          ) : (
            <div className="track-grid-2">
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  className="track-card"
                  onClick={() => onOpenPlaylist(pl)}
                >
                  <div className="track-thumb-wrap" style={{ display: 'grid', placeItems: 'center' }}>
                    {pl.artwork || pl.tracks?.[0]?.artwork ? (
                      <img src={pl.artwork || pl.tracks[0].artwork} alt={pl.title} />
                    ) : (
                      <Play size={18} color="var(--text-muted)" />
                    )}
                  </div>
                  <div className="track-meta">
                    <div className="track-title" title={pl.title}>{pl.title}</div>
                    <div className="track-artist">
                      {pl.tracks?.length || 0} item{(pl.tracks?.length || 0) === 1 ? '' : 's'} • {pl.isCustom ? 'My Playlist' : 'YouTube'}
                    </div>
                  </div>
                  <button
                    className="icon-pill-btn"
                    style={{ width: 32, height: 32, border: 'none', background: 'transparent' }}
                    onClick={(e) => { e.stopPropagation(); onDeletePlaylist(pl.id); }}
                    title="Delete playlist"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'liked' && (
        likedTracks.length === 0 ? (
          <div style={{ padding: 42, textAlign: 'center', borderRadius: 18, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
            <Music2 size={30} style={{ opacity: 0.4, marginBottom: 10 }} />
            <div style={{ fontWeight: 600, marginBottom: 5 }}>No saved songs yet</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              Tap the heart on any track to save it here for streaming. Use the Download button to save files to your device under <strong>Downloaded</strong>.
            </div>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 10 }}>
              Saved for streaming in Sonora — tap the download icon to store an offline audio file in <strong>Downloaded</strong>.
            </div>
            <div className="track-grid-2">
              {likedTracks.map((track) => {
                const active = currentTrack?.id === track.id;
                const isDownloaded = downloadedIds.has(track.id);
                return (
                  <div
                    key={track.id}
                    className={`track-card ${active ? 'playing' : ''}`}
                    onClick={() => onPlayTrack(track, likedTracks)}
                  >
                    <div className="track-thumb-wrap">
                      {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} />}
                      <div className="track-play-overlay">
                        {active && isPlaying ? <Pause size={16} fill="#fff" /> : <Play size={16} fill="#fff" />}
                      </div>
                    </div>
                    <div className="track-meta">
                      <div className="track-title" title={track.title}>{track.title}</div>
                      <div className="track-artist" title={track.artist}>{track.artist}</div>
                    </div>
                    <span className="source-chip" style={{ color: sourceColor(track.source) }}>{sourceShort(track.source)}</span>
                    <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                      {onDownloadTrack && (
                        <button
                          className="icon-pill-btn"
                          style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: isDownloaded ? '#10b981' : undefined }}
                          onClick={() => onDownloadTrack(track)}
                          title={isDownloaded ? 'Downloaded' : 'Download'}
                        >
                          {isDownloaded ? <CheckCircle2 size={15} /> : <Download size={15} />}
                        </button>
                      )}
                      <button
                        className="icon-pill-btn"
                        aria-label="Remove from saved songs"
                        style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: '#f43f5e' }}
                        onClick={() => onToggleLike(track)}
                      >
                        <Heart size={15} fill="#f43f5e" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {tab === 'history' && (
        <div>
          <div className="section-head">
            <h2 className="section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <History size={18} /> Recently Played
            </h2>
            {playHistory.length > 0 && (
              <button className="btn-glass" style={{ padding: '5px 12px', minHeight: 32, fontSize: '0.75rem' }} onClick={onClearPlayHistory}>
                <Trash2 size={13} /> Clear History
              </button>
            )}
          </div>
          {playHistory.length === 0 ? (
            <div style={{ padding: 42, textAlign: 'center', borderRadius: 18, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <History size={30} style={{ opacity: 0.4, marginBottom: 10 }} />
              <div style={{ fontWeight: 600, marginBottom: 5 }}>Your listening history is empty</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Songs you play will automatically be saved here.
              </div>
            </div>
          ) : (
            <div className="track-grid-2">
              {playHistory.map((track) => {
                const active = currentTrack?.id === track.id;
                const isDownloaded = downloadedIds.has(track.id);
                const playedAt = track.playedAt
                  ? new Date(track.playedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : '';
                return (
                  <div
                    key={`${track.id}-${track.playedAt || ''}`}
                    className={`track-card ${active ? 'playing' : ''}`}
                    onClick={() => onPlayTrack(track, playHistory, [], { disableShuffle: true, skipHistoryRecord: true })}
                  >
                    <div className="track-thumb-wrap">
                      {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} />}
                      <div className="track-play-overlay">
                        {active && isPlaying ? <Pause size={16} fill="#fff" /> : <Play size={16} fill="#fff" />}
                      </div>
                    </div>
                    <div className="track-meta">
                      <div className="track-title" title={track.title}>{track.title}</div>
                      <div className="track-artist">{track.artist}{playedAt ? ` • ${playedAt}` : ''}</div>
                    </div>
                    <span className="source-chip" style={{ color: sourceColor(track.source) }}>{sourceShort(track.source)}</span>
                    <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                      <span className="track-duration">{formatTime(track.duration)}</span>
                      {onDownloadTrack && (
                        <button
                          className="icon-pill-btn"
                          style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: isDownloaded ? '#10b981' : undefined }}
                          onClick={() => onDownloadTrack(track)}
                          title={isDownloaded ? 'Downloaded' : 'Download'}
                        >
                          {isDownloaded ? <CheckCircle2 size={14} /> : <Download size={14} />}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
