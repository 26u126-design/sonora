import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jiosaavnPlugin } from '../plugins/jiosaavn.js';
import { ytmusicPlugin } from '../plugins/ytmusic.js';
import { youtubePlugin } from '../plugins/youtube.js';
import { lrclibPlugin } from '../plugins/lrclib.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REGISTRY_PATH = path.resolve(__dirname, '../plugins/registry.json');
const MANIFEST_PATH = path.resolve(__dirname, '../plugins/manifest.json');

const IMPLEMENTATIONS = {
  jiosaavn: jiosaavnPlugin,
  ytmusic: ytmusicPlugin,
  youtube: youtubePlugin,
  lrclib: lrclibPlugin,
};

function compareSemver(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

export class PluginManager {
  constructor() {
    this.registry = null;
    this.availableUpdates = {};
    this.activityLog = [];
    this.scheduler = null;
  }

  log(type, message, pluginId = null) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      type,
      pluginId,
      message,
    };
    this.activityLog.unshift(entry);
    if (this.activityLog.length > 40) this.activityLog.pop();
    return entry;
  }

  async init() {
    const raw = await fs.readFile(REGISTRY_PATH, 'utf-8');
    this.registry = JSON.parse(raw);
    this.log('system', 'Sonora Plugin Engine initialized with 5 capability modules.');
    await this.checkForUpdates({ silent: true });
    this.startAutoUpdateScheduler();
  }

  async save() {
    await fs.writeFile(REGISTRY_PATH, JSON.stringify(this.registry, null, 2), 'utf-8');
  }

  getImplementation(id) {
    return IMPLEMENTATIONS[id] || null;
  }

  getPluginMeta(id) {
    return this.registry.plugins.find((p) => p.id === id) || null;
  }

  getEnabledMusicPlugins() {
    return this.registry.plugins
      .filter((p) => p.enabled && p.id !== 'lrclib' && IMPLEMENTATIONS[p.id])
      .sort((a, b) => a.priority - b.priority);
  }

  getState() {
    return {
      autoUpdateEnabled: this.registry.autoUpdateEnabled,
      autoUpdateIntervalMinutes: this.registry.autoUpdateIntervalMinutes,
      lastCheckedAt: this.registry.lastCheckedAt,
      updateRepositories: this.registry.updateRepositories,
      plugins: this.registry.plugins.map((p) => ({
        ...p,
        updateAvailable: this.availableUpdates[p.id] || null,
      })),
      updatesCount: Object.keys(this.availableUpdates).length,
      activityLog: this.activityLog.slice(0, 20),
    };
  }

  async runHealthProbe() {
    const results = {};
    for (const plugin of this.registry.plugins) {
      const impl = IMPLEMENTATIONS[plugin.id];
      if (!impl || !plugin.enabled) {
        plugin.status = plugin.enabled ? 'unknown' : 'disabled';
        continue;
      }
      const mirrors = plugin.mirrors || [];
      let healthy = null;
      let firstErr = null;

      for (const mirror of mirrors) {
        const res = await impl.healthCheck(mirror);
        if (res.ok) {
          healthy = res;
          break;
        } else if (!firstErr) {
          firstErr = res.error;
        }
      }

      if (healthy) {
        const rotated = plugin.activeMirror !== healthy.mirror;
        plugin.activeMirror = healthy.mirror;
        plugin.status = 'online';
        plugin.latencyMs = healthy.latencyMs;
        results[plugin.id] = { ok: true, mirror: healthy.mirror, latencyMs: healthy.latencyMs, rotated };
        if (rotated) {
          this.log('failover', `${plugin.name} rotated to healthy mirror: ${healthy.mirror}`, plugin.id);
        }
      } else {
        plugin.status = 'degraded';
        plugin.latencyMs = null;
        results[plugin.id] = { ok: false, error: firstErr || 'All mirrors unreachable' };
        this.log('warn', `${plugin.name} mirrors unreachable — Smart Replace failover active.`, plugin.id);
      }
    }
    this.log('probe', 'Completed live mirror health probe across all plugins.');
    await this.save();
    return { results, state: this.getState() };
  }

  async loadManifest(repo) {
    if (repo.url.startsWith('local://')) {
      const raw = await fs.readFile(MANIFEST_PATH, 'utf-8');
      return JSON.parse(raw);
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(repo.url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(t);
    }
  }

  async checkForUpdates({ silent = false } = {}) {
    this.availableUpdates = {};
    for (const repo of this.registry.updateRepositories.filter((r) => r.enabled)) {
      try {
        const manifest = await this.loadManifest(repo);
        for (const [id, remote] of Object.entries(manifest.plugins || {})) {
          const local = this.getPluginMeta(id);
          if (!local) continue;
          if (compareSemver(remote.latestVersion, local.version) > 0) {
            this.availableUpdates[id] = {
              pluginId: id,
              currentVersion: local.version,
              latestVersion: remote.latestVersion,
              releaseNotes: remote.releaseNotes || 'Mirror & resolver compatibility update.',
              mirrors: remote.mirrors || local.mirrors,
              repository: repo.name,
            };
          }
        }
      } catch (err) {
        if (!silent) this.log('warn', `Failed to read repo ${repo.name}: ${err.message}`);
      }
    }
    this.registry.lastCheckedAt = new Date().toISOString();
    await this.save();
    const count = Object.keys(this.availableUpdates).length;
    if (!silent) {
      this.log('update', count > 0 ? `Found ${count} plugin update(s) ready to install.` : 'All plugins are up to date.');
    }
    return this.getState();
  }

  async applyUpdate(pluginId = null) {
    const targets = pluginId
      ? (this.availableUpdates[pluginId] ? [this.availableUpdates[pluginId]] : [])
      : Object.values(this.availableUpdates);

    const updated = [];
    for (const upd of targets) {
      const meta = this.getPluginMeta(upd.pluginId);
      if (!meta) continue;
      meta.previousVersion = meta.version;
      meta.version = upd.latestVersion;
      if (Array.isArray(upd.mirrors) && upd.mirrors.length > 0) {
        meta.mirrors = upd.mirrors;
      }
      meta.lastUpdatedAt = new Date().toISOString();
      delete this.availableUpdates[upd.pluginId];
      updated.push({ id: meta.id, from: meta.previousVersion, to: meta.version });
      this.log('update', `Updated ${meta.name} from v${meta.previousVersion} → v${meta.version}`, meta.id);
    }
    await this.save();
    return { updated, state: this.getState() };
  }

  async rollbackPlugin(pluginId) {
    const meta = this.getPluginMeta(pluginId);
    if (!meta || !meta.previousVersion || meta.previousVersion === meta.version) {
      throw new Error('No rollback snapshot available for this plugin.');
    }
    const curr = meta.version;
    meta.version = meta.previousVersion;
    meta.previousVersion = curr;
    meta.lastUpdatedAt = new Date().toISOString();
    await this.save();
    this.log('rollback', `Rolled back ${meta.name} from v${curr} → v${meta.version}`, meta.id);
    return this.getState();
  }

  async togglePlugin(pluginId, enabled) {
    const meta = this.getPluginMeta(pluginId);
    if (!meta) throw new Error('Plugin not found');
    meta.enabled = Boolean(enabled);
    meta.status = meta.enabled ? 'online' : 'disabled';
    await this.save();
    this.log('system', `${meta.name} ${meta.enabled ? 'enabled' : 'disabled'}.`, meta.id);
    return this.getState();
  }

  async updateSettings({ autoUpdateEnabled, autoUpdateIntervalMinutes }) {
    if (typeof autoUpdateEnabled === 'boolean') {
      this.registry.autoUpdateEnabled = autoUpdateEnabled;
    }
    if (Number(autoUpdateIntervalMinutes) >= 5) {
      this.registry.autoUpdateIntervalMinutes = Number(autoUpdateIntervalMinutes);
    }
    await this.save();
    this.startAutoUpdateScheduler();
    this.log('system', `Auto-update ${this.registry.autoUpdateEnabled ? 'enabled' : 'paused'} (${this.registry.autoUpdateIntervalMinutes}m interval).`);
    return this.getState();
  }

  async addRepository({ name, url }) {
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) {
      throw new Error('Repository URL must start with https:// or http://');
    }
    const id = `repo-${Date.now()}`;
    this.registry.updateRepositories.push({
      id,
      name: name?.trim() || new URL(url).hostname,
      url: url.trim(),
      enabled: true,
      trusted: false,
    });
    await this.save();
    this.log('system', `Added plugin repository: ${name || url}`);
    return this.checkForUpdates();
  }

  startAutoUpdateScheduler() {
    if (this.scheduler) clearInterval(this.scheduler);
    if (!this.registry?.autoUpdateEnabled) return;
    const ms = Math.max(5, this.registry.autoUpdateIntervalMinutes || 30) * 60 * 1000;
    this.scheduler = setInterval(async () => {
      try {
        await this.checkForUpdates({ silent: true });
        await this.runHealthProbe();
      } catch {
        // Keep background loop silent & resilient
      }
    }, ms);
    if (typeof this.scheduler.unref === 'function') this.scheduler.unref();
  }
}
