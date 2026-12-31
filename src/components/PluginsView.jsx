import React, { useState } from 'react';
import { RefreshCw, ShieldCheck, Activity, ArrowUpCircle, RotateCcw, Plus, Power, Globe, Server } from 'lucide-react';
import { SonoraAPI, IS_BROWSER_CORS_LIMITED, getApiBase, setApiBase } from '../api/client.js';

export function PluginsView({ pluginsState, onStateChange, onNotify }) {
  const [busy, setBusy] = useState(false);
  const [repoName, setRepoName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [apiBaseInput, setApiBaseInput] = useState(() => getApiBase());

  const saveBackendUrl = (e) => {
    e.preventDefault();
    const trimmed = apiBaseInput.trim();
    if (trimmed && !/^https?:\/\//i.test(trimmed)) {
      onNotify('Enter a valid http:// or https:// Sonora server URL.');
      return;
    }
    setApiBase(trimmed);
    window.location.reload();
  };

  const backendBanner = (IS_BROWSER_CORS_LIMITED || getApiBase()) ? (
    <form
      onSubmit={saveBackendUrl}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '16px 20px',
        borderRadius: 16,
        background: IS_BROWSER_CORS_LIMITED ? 'rgba(244, 63, 94, 0.1)' : 'rgba(255, 255, 255, 0.04)',
        border: `1px solid ${IS_BROWSER_CORS_LIMITED ? 'rgba(244, 63, 94, 0.35)' : 'var(--border)'}`,
        marginBottom: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Server size={18} color={IS_BROWSER_CORS_LIMITED ? '#f43f5e' : '#10b981'} />
        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
          {IS_BROWSER_CORS_LIMITED
            ? 'Static Web Mode — Connect a Sonora Server or Use the Android APK'
            : `Connected to Sonora Server: ${getApiBase()}`}
        </div>
      </div>
      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
        {IS_BROWSER_CORS_LIMITED
          ? 'Browsers block direct YouTube/JioSaavn requests on GitHub Pages via CORS. Run `node server/index.js` locally (e.g. http://localhost:4170) or enter a hosted Sonora backend URL below.'
          : 'All search, plugin probes, and stream resolution route through your configured Sonora server.'}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          className="text-input"
          style={{ flex: '1 1 240px' }}
          placeholder="http://localhost:4170"
          value={apiBaseInput}
          onChange={(e) => setApiBaseInput(e.target.value)}
        />
        <button type="submit" className="btn-primary" style={{ padding: '8px 16px' }}>
          Connect
        </button>
        {getApiBase() && (
          <button
            type="button"
            className="btn-glass"
            onClick={() => { setApiBase(''); setApiBaseInput(''); window.location.reload(); }}
          >
            Disconnect
          </button>
        )}
      </div>
    </form>
  ) : null;

  if (!pluginsState) return <div>{backendBanner}</div>;

  const runProbe = async () => {
    setBusy(true);
    try {
      const res = await SonoraAPI.probeHealth();
      onStateChange(res.state);
      onNotify('Health probe complete — active mirrors verified & rotated.');
    } catch (err) {
      onNotify(err.message);
    } finally {
      setBusy(false);
    }
  };

  const checkUpdates = async () => {
    setBusy(true);
    try {
      const state = await SonoraAPI.checkUpdates();
      onStateChange(state);
      onNotify(state.updatesCount > 0 ? `${state.updatesCount} plugin update(s) ready!` : 'All plugins are already up to date.');
    } catch (err) {
      onNotify(err.message);
    } finally {
      setBusy(false);
    }
  };

  const applyUpdate = async (pluginId = null) => {
    setBusy(true);
    try {
      const res = await SonoraAPI.updatePlugins(pluginId);
      onStateChange(res.state);
      onNotify(`Updated ${res.updated.length} plugin(s) cleanly!`);
    } catch (err) {
      onNotify(err.message);
    } finally {
      setBusy(false);
    }
  };

  const rollback = async (id) => {
    setBusy(true);
    try {
      const state = await SonoraAPI.rollbackPlugin(id);
      onStateChange(state);
      onNotify(`Rolled back ${id} to previous snapshot.`);
    } catch (err) {
      onNotify(err.message);
    } finally {
      setBusy(false);
    }
  };

  const togglePlugin = async (id, enabled) => {
    try {
      const state = await SonoraAPI.togglePlugin(id, enabled);
      onStateChange(state);
    } catch (err) {
      onNotify(err.message);
    }
  };

  const toggleAutoUpdate = async () => {
    try {
      const state = await SonoraAPI.updateSettings({ autoUpdateEnabled: !pluginsState.autoUpdateEnabled });
      onStateChange(state);
      onNotify(`Auto-update ${state.autoUpdateEnabled ? 'enabled' : 'paused'}`);
    } catch (err) {
      onNotify(err.message);
    }
  };

  const addRepo = async (e) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;
    setBusy(true);
    try {
      const state = await SonoraAPI.addRepository({ name: repoName, url: repoUrl });
      onStateChange(state);
      setRepoName('');
      setRepoUrl('');
      onNotify('Custom plugin repository added & scanned.');
    } catch (err) {
      onNotify(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Plugin Hub</h1>
          <p className="page-subtitle">
            Auto-updating multi-source engine • Smart Replace keeps playback alive when mirrors rotate
          </p>
        </div>
        <div className="header-actions" style={{ flexWrap: 'wrap' }}>
          <button className="btn-glass" onClick={runProbe} disabled={busy}>
            <Activity size={15} /> Probe Mirrors
          </button>
          <button className="btn-glass" onClick={checkUpdates} disabled={busy}>
            <RefreshCw size={15} /> Check Updates
          </button>
          {pluginsState.updatesCount > 0 && (
            <button className="btn-primary" onClick={() => applyUpdate(null)} disabled={busy}>
              <ArrowUpCircle size={16} /> Update All ({pluginsState.updatesCount})
            </button>
          )}
        </div>
      </header>

      {backendBanner}

      {/* Auto-Update Status Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          padding: '16px 20px',
          borderRadius: 20,
          background: 'linear-gradient(135deg, rgba(0,229,163,0.12), rgba(124,92,255,0.12))',
          border: '1px solid rgba(0,229,163,0.28)',
          marginBottom: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <ShieldCheck size={24} color="#00e5a3" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>
              Continuous Auto-Update {pluginsState.autoUpdateEnabled ? 'Active' : 'Paused'}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Checks upstream manifests every {pluginsState.autoUpdateIntervalMinutes} min • Last check:{' '}
              {pluginsState.lastCheckedAt ? new Date(pluginsState.lastCheckedAt).toLocaleTimeString() : 'Just now'}
            </div>
          </div>
        </div>
        <button className="btn-glass" onClick={toggleAutoUpdate}>
          {pluginsState.autoUpdateEnabled ? 'Pause Auto-Update' : 'Enable Auto-Update'}
        </button>
      </div>

      {/* Plugin Cards Grid */}
      <div className="plugin-grid">
        {pluginsState.plugins.map((p) => (
          <div key={p.id} className="plugin-card" style={{ opacity: p.enabled ? 1 : 0.62 }}>
            <div className="plugin-top">
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div
                  className="plugin-icon-box"
                  style={{
                    background: `${p.accent}22`,
                    border: `1px solid ${p.accent}66`,
                    color: p.accent,
                  }}
                >
                  {p.badge.slice(0, 4)}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{p.name}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                    v{p.version} • {p.region} • {p.latencyMs != null ? `${p.latencyMs}ms` : p.status}
                  </div>
                </div>
              </div>
              <button
                className={`icon-pill-btn ${p.enabled ? 'active' : ''}`}
                style={{ width: 34, height: 34 }}
                onClick={() => togglePlugin(p.id, !p.enabled)}
                title={p.enabled ? 'Disable plugin' : 'Enable plugin'}
              >
                <Power size={15} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>{p.description}</p>

            <div className="plugin-caps">
              {(p.capabilities || []).map((c) => (
                <span key={c} className="cap-tag">{c}</span>
              ))}
            </div>

            <div className="plugin-mirror-box">
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <Globe size={11} style={{ marginRight: 5, display: 'inline' }} />
                {p.activeMirror}
              </span>
              <span style={{ color: p.status === 'online' ? '#00e5a3' : '#f59e0b', fontWeight: 700 }}>
                {p.status.toUpperCase()}
              </span>
            </div>

            {p.updateAvailable && (
              <div className="update-banner">
                <div>
                  <div style={{ fontWeight: 700, color: '#a7f3d0' }}>
                    Update v{p.updateAvailable.latestVersion} available
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                    {p.updateAvailable.releaseNotes}
                  </div>
                </div>
                <button
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.74rem', flexShrink: 0 }}
                  onClick={() => applyUpdate(p.id)}
                  disabled={busy}
                >
                  Update
                </button>
              </div>
            )}

            {p.previousVersion && p.previousVersion !== p.version && (
              <button
                className="btn-glass"
                style={{ alignSelf: 'flex-start', padding: '5px 11px', fontSize: '0.72rem' }}
                onClick={() => rollback(p.id)}
                disabled={busy}
              >
                <RotateCcw size={12} /> Rollback to v{p.previousVersion}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Add Custom Open-Source Plugin Repository */}
      <div className="section-head">
        <h2 className="section-title">Custom Plugin Repository</h2>
      </div>
      <form onSubmit={addRepo} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 28 }}>
        <input
          className="search-bar-box"
          style={{ flex: '1 1 180px', marginBottom: 0, borderRadius: 14, padding: '10px 14px' }}
          placeholder="Repo name (e.g. Community)"
          value={repoName}
          onChange={(e) => setRepoName(e.target.value)}
        />
        <input
          className="search-bar-box"
          style={{ flex: '2 1 300px', marginBottom: 0, borderRadius: 14, padding: '10px 14px' }}
          placeholder="https://raw.githubusercontent.com/.../manifest.json"
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
        />
        <button className="btn-primary" type="submit" disabled={busy}>
          <Plus size={16} /> Add Repo
        </button>
      </form>

      {/* Live Failover & Update Activity Log */}
      <div className="section-head">
        <h2 className="section-title">Engine Activity Log</h2>
      </div>
      <div className="activity-log">
        {(pluginsState.activityLog || []).map((entry) => (
          <div key={entry.id} className="log-row">
            <span className="log-time">{new Date(entry.timestamp).toLocaleTimeString()}</span>
            <span
              className="cap-tag"
              style={{
                color:
                  entry.type === 'failover' ? '#00e5ff' :
                  entry.type === 'update' ? '#00e5a3' :
                  entry.type === 'warn' ? '#ffb703' : '#c4b5fd',
              }}
            >
              {entry.type.toUpperCase()}
            </span>
            <span style={{ color: 'var(--text-primary)' }}>{entry.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
