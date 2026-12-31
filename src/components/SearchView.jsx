import React, { useState, useEffect, useRef } from 'react';
import { Search as SearchIcon, Play, Pause, Heart, Plus, Loader2, Clock, X, Trash2, Download, CheckCircle2, ExternalLink } from 'lucide-react';
import { SonoraAPI, formatTime, getTrackSourceUrl, sourceColor, sourceShort } from '../api/client.js';

const SOURCES = [
  { id: 'all', label: 'All' },
  { id: 'jiosaavn', label: 'JioSaavn' },
  { id: 'ytmusic', label: 'YT Music' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'channels', label: 'Channels' },
];

const QUICK_PICKS = ['Blinding Lights', 'Anirudh', 'Nikhil Kamath WTF', 'Doomsday teaser', 'Arijit Singh', 'Lo-Fi Chill'];

export function SearchView({
  liteMode = false,
  currentTrack,
  isPlaying,
  likedIds,
  downloadedIds = new Set(),
  searchHistory,
  onSaveSearch,
  onRemoveSearch,
  onClearSearchHistory,
  onToggleLike,
  onPlayTrack,
  onAddQueue,
  onDownloadTrack,
  onOpenYoutubePlaylist,
  onOpenYoutubeChannel,
}) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [results, setResults] = useState([]);
  const [playlistResults, setPlaylistResults] = useState([]);
  const [channelResults, setChannelResults] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchSeqRef = useRef(0);

  const runSearch = async (q = query, src = source) => {
    const clean = q.trim();
    if (!clean) return;
    const reqId = ++searchSeqRef.current;
    onSaveSearch?.(clean);
    setLoading(true);
    setHasSearched(true);
    setSearchError('');
    setSuggestions([]);
    try {
      if (src === 'channels') {
        const data = await SonoraAPI.searchChannels(clean, 'all');
        if (reqId !== searchSeqRef.current) return;
        setChannelResults(data.channels || []);
        setPlaylistResults([]);
        setResults([]);
      } else {
        const data = await SonoraAPI.search(clean, src);
        if (reqId !== searchSeqRef.current) return;
        setResults(data.results || []);
        setPlaylistResults(src === 'all' ? (data.playlists || []) : []);
        setChannelResults(src === 'all' ? (data.channels || []) : []);
      }
    } catch (err) {
      if (reqId !== searchSeqRef.current) return;
      setResults([]);
      setPlaylistResults([]);
      setChannelResults([]);
      setSearchError(err?.message || 'Search failed — please retry.');
    } finally {
      if (reqId === searchSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const d = await SonoraAPI.suggestions(clean);
        if (!active) return;
        const seen = new Set([clean.toLowerCase()]);
        const deduped = [];
        for (const s of d.suggestions || []) {
          const k = String(s).toLowerCase().trim();
          if (!k || seen.has(k)) continue;
          seen.add(k);
          deduped.push(s);
        }
        setSuggestions(deduped);
      } catch {
        if (active) setSuggestions([]);
      }
    }, 260);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Search</h1>
          <p className="page-subtitle">{liteMode ? 'Simple, clean search' : 'JioSaavn, YouTube Music & YouTube'}</p>
        </div>
      </header>

      <form
        className="search-bar-box"
        onSubmit={(e) => {
          e.preventDefault();
          document.activeElement?.blur?.();
          runSearch();
        }}
      >
        <SearchIcon size={18} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
        <input
          className="search-input"
          placeholder="Search songs, teasers, videos..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            type="button"
            className="icon-pill-btn"
            style={{ width: 30, height: 30, border: 'none', background: 'transparent', flexShrink: 0 }}
            onClick={() => { setQuery(''); setResults([]); setPlaylistResults([]); setChannelResults([]); setHasSearched(false); setSearchError(''); }}
            title="Clear"
          >
            <X size={15} />
          </button>
        )}
        <button type="submit" className="btn-primary" style={{ padding: '8px 14px', minHeight: 36, flexShrink: 0 }}>
          {loading ? <Loader2 size={15} /> : 'Go'}
        </button>
      </form>

      {suggestions.length > 0 && (
        <div className="chip-row" style={{ marginBottom: 12 }}>
          {suggestions.map((s) => (
            <button
              key={s}
              className="filter-chip"
              onClick={() => { setQuery(s); runSearch(s, source); }}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="chip-row" style={{ overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 4 }}>
        {SOURCES.map((s) => (
          <button
            key={s.id}
            className={`filter-chip ${source === s.id ? 'active' : ''}`}
            style={{ flexShrink: 0 }}
            onClick={() => {
              setSource(s.id);
              if (query.trim()) runSearch(query, s.id);
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {!loading && hasSearched && !results.length && !playlistResults.length && !channelResults.length && (
        <div style={{ padding: 34, textAlign: 'center', borderRadius: 16, background: 'var(--bg-elevated)', border: '1px solid var(--border)', marginBottom: 18 }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>
            {searchError ? 'Could not load results' : `No results found for "${query.trim()}"`}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
            {searchError || `Nothing came back from ${source === 'all' ? 'the active sources' : source}. Try a slightly different query or tap Retry.`}
          </div>
          <button className="btn-glass" onClick={() => runSearch(query, source)}>
            Retry
          </button>
        </div>
      )}

      {/* Saved Search History */}
      {!results.length && !playlistResults.length && !channelResults.length && !loading && searchHistory?.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title" style={{ fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)' }}>
              <Clock size={15} /> Recent Searches
            </h2>
            <button
              className="btn-glass"
              style={{ padding: '4px 10px', minHeight: 28, fontSize: '0.72rem' }}
              onClick={onClearSearchHistory}
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>
          <div className="chip-row">
            {searchHistory.map((item) => (
              <div
                key={item}
                className="filter-chip"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, paddingRight: 8, cursor: 'pointer' }}
                onClick={() => { setQuery(item); runSearch(item, source); }}
              >
                <span>{item}</span>
                <button
                  type="button"
                  style={{ display: 'grid', placeItems: 'center', opacity: 0.6 }}
                  onClick={(e) => { e.stopPropagation(); onRemoveSearch?.(item); }}
                  title="Remove"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!liteMode && !results.length && !playlistResults.length && !channelResults.length && !loading && (
        <div>
          <div className="section-title" style={{ marginBottom: 12, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
            Quick picks
          </div>
          <div className="chip-row">
            {QUICK_PICKS.map((pick) => (
              <button
                key={pick}
                className="btn-glass"
                onClick={() => { setQuery(pick); runSearch(pick, source); }}
              >
                {pick}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Searching plugins...
        </div>
      )}

      {!loading && channelResults.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          {source === 'all' && (
            <div className="section-head" style={{ marginBottom: 10 }}>
              <h2 className="section-title" style={{ fontSize: '0.98rem' }}>Channels ({channelResults.length})</h2>
            </div>
          )}
          <div className="track-grid-2">
            {channelResults.map((ch) => (
              <div
                key={`${ch.source}-${ch.id}`}
                className="track-card"
                onClick={() => onOpenYoutubeChannel?.(ch.id, ch.source || 'youtube')}
              >
                <div className="track-thumb-wrap" style={{ borderRadius: '50%', overflow: 'hidden' }}>
                  {ch.artwork && <img src={ch.artwork} alt={ch.title} loading="lazy" />}
                </div>
                <div className="track-meta">
                  <div className="track-title" title={ch.title}>{ch.title}</div>
                  <div className="track-artist">
                    {[ch.handle, ch.subscribers].filter(Boolean).join(' • ') || 'Artist / Channel'}
                  </div>
                </div>
                <span className="source-chip" style={{ color: sourceColor(ch.source) }}>{sourceShort(ch.source)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && playlistResults.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          {source === 'all' && (
            <div className="section-head" style={{ marginBottom: 10 }}>
              <h2 className="section-title" style={{ fontSize: '0.98rem' }}>Playlists ({playlistResults.length})</h2>
            </div>
          )}
          <div className="track-grid-2">
            {playlistResults.map((pl) => (
              <div
                key={pl.id}
                className="track-card"
                onClick={() => onOpenYoutubePlaylist?.(pl.id)}
              >
                <div className="track-thumb-wrap">
                  {pl.artwork && <img src={pl.artwork} alt={pl.title} loading="lazy" />}
                </div>
                <div className="track-meta">
                  <div className="track-title" title={pl.title}>{pl.title}</div>
                  <div
                    className="track-artist"
                    style={pl.channelId ? { cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'rgba(255,255,255,0.2)' } : undefined}
                    onClick={pl.channelId ? (e) => { e.stopPropagation(); onOpenYoutubeChannel?.(pl.channelId, pl.source || 'youtube'); } : undefined}
                    title={pl.channelId ? `Open channel: ${pl.channel}` : undefined}
                  >
                    {pl.channel}{pl.videoCount ? ` • ${pl.videoCount} videos` : ''}
                  </div>
                </div>
                <span className="source-chip" style={{ color: '#f97316' }}>LIST</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="track-grid-2">
          {results.map((track) => {
            const active = currentTrack?.id === track.id;
            const liked = likedIds.has(track.id);
            const isDownloaded = downloadedIds.has(track.id);
            const sourceUrl = getTrackSourceUrl(track);
            return (
              <div
                key={track.id}
                className={`track-card ${active ? 'playing' : ''}`}
                onClick={() => onPlayTrack(track, results)}
              >
                <div className="track-thumb-wrap">
                  {track.artwork && <img src={track.artworkSmall || track.artwork} alt={track.title} loading="lazy" />}
                  <div className="track-play-overlay">
                    {active && isPlaying ? <Pause size={17} fill="#fff" /> : <Play size={17} fill="#fff" style={{ marginLeft: 2 }} />}
                  </div>
                </div>
                <div className="track-meta">
                  <div className="track-title">{track.title}</div>
                  <div
                    className="track-artist"
                    style={track.channelId ? { cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'rgba(255,255,255,0.2)' } : undefined}
                    onClick={track.channelId ? (e) => { e.stopPropagation(); onOpenYoutubeChannel?.(track.channelId, track.channelSource || track.source || 'youtube'); } : undefined}
                    title={track.channelId ? `Open artist/channel: ${track.artist}` : undefined}
                  >
                    {track.artist}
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
                      style={{ width: 32, height: 32, border: 'none', background: 'transparent' }}
                      title="Open original video / song"
                      aria-label="Open original video or song"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                  <button
                    className="icon-pill-btn"
                    style={{ width: 32, height: 32, border: 'none', background: 'transparent', color: isDownloaded ? '#10b981' : undefined }}
                    onClick={() => onDownloadTrack?.(track)}
                    title={isDownloaded ? 'Downloaded (tap to download again)' : 'Download'}
                    aria-label="Download track"
                  >
                    {isDownloaded ? <CheckCircle2 size={15} /> : <Download size={15} />}
                  </button>
                  <button
                    className="icon-pill-btn"
                    style={{ width: 32, height: 32, border: 'none', background: 'transparent' }}
                    onClick={() => onAddQueue(track)}
                    title="Add to playlist"
                  >
                    <Plus size={15} />
                  </button>
                  <button
                    className="icon-pill-btn"
                    style={{ width: 32, height: 32, border: 'none', background: 'transparent', color: liked ? '#f43f5e' : undefined }}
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
