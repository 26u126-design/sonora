# Sonora — Open-Source Multi-Source Music Plugin Hub

Sonora is a vivid, open-source music player and **auto-updating multi-source plugin engine** inspired by the modular plugin-first philosophy of [BloomeeTunes](https://github.com/HemantKArya/BloomeeTunes), built with an original aurora-glass UI and web-native Node + React stack.

## Features

- **Multi-Source Plugin Engine**: Unified search, charts, and playback across:
  - **JioSaavn HD** (`jiosaavn`) — live search, charts, autocomplete, and 320 kbps AAC stream decryption
  - **YouTube Music** (`ytmusic`) — multi-mirror failover with Smart Replace bridge
  - **YouTube Audio** (`youtube`) — dead-instance rotation & audio resolution
  - **Spotify Bridge** (`spotify`) — catalog search, global charts, **public playlist/track URL importer**, and full-track Smart Resolve
  - **LRCLIB Lyrics** (`lrclib`) — time-synced karaoke LRC lyrics with click-to-seek
- **Always-Playable Auto-Updater**:
  - Live mirror health probes with latency badges and automatic dead-mirror rotation
  - Semantic version update checking against local or remote GitHub raw JSON manifests
  - Atomic plugin updates with one-click rollback snapshots
  - Background auto-update scheduler (configurable)
  - **Smart Replace** cross-source failover: if a track lacks a playable stream (e.g. Spotify or an unreachable mirror), Sonora transparently bridges to a healthy 320 kbps stream
- **Vivid Original UI**:
  - Dynamic aurora mesh backdrop tinted by the playing track's artwork
  - 3D-feel Featured Charts carousel & 2-column trending grid
  - Full-screen Now Playing sheet with **integrated translucent vertical volume slider on the album art**
  - Karaoke synced lyrics panel with glowing active line & click-to-seek
  - Calm Sleep Timer modal with tactile countdown tiles
  - Persistent floating mini-player with vivid progress hairline

## Quick Start

```bash
npm install
npm run build
npm start
```

Open **http://localhost:4170** in your browser.

### Development

Run the API server and Vite dev server separately:
```bash
npm run dev:server   # API on :4170
npm run dev:client   # UI on :5173 (proxies /api -> :4170)
```

### Checking Plugin Health from CLI

```bash
npm run check-plugins
```

## License

MIT — open source and free to extend.
