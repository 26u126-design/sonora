# Sonora

Open-source, standalone multi-source music & video player (**MIT licensed**), inspired by [BloomeeTunes](https://github.com/HemantKArya/BloomeeTunes)'s modular plugin-first architecture with a matte-dark UI.

## Download & Run

| Target | Link | Notes |
| --- | --- | --- |
| **Android APK (Full)** | **[Download `Sonora-v1.0.0-android-debug.apk`](https://github.com/26u126-design/sonora/releases/latest/download/Sonora-v1.0.0-android-debug.apk)** | Standalone app (Discover, Charts, Search, Offline Downloads, Live Capsule Pill) |
| **Android APK (Lite)** | **[Download `Sonora-Lite-v1.0.0-android-debug.apk`](https://github.com/26u126-design/sonora/releases/latest/download/Sonora-Lite-v1.0.0-android-debug.apk)** | Clean search-only build (`VITE_LITE_MODE=true`) |
| **All Releases** | **[GitHub Releases (`v1.0.1`)](https://github.com/26u126-design/sonora/releases/latest)** | Direct APK downloads & release notes |
| **Live Web App** | **[https://26u126-design.github.io/sonora/](https://26u126-design.github.io/sonora/)** | Static web UI — connect a local/hosted `node server/index.js` in **Plugins** for browser CORS |

> **Installing on Android:** Tap either APK link above on your phone, open the downloaded `.apk`, and allow **Install unknown apps** if prompted. No backend server is required on Android.

---

## Features

- **Multi-Source Engine (Standalone on Mobile & Web):**
  - **JioSaavn HD** (`jiosaavn`) — direct v4 search, charts, autocomplete, artist pages, albums/playlists, and pure-JS DES-ECB **320 kbps AAC** (`.m4a`) stream decryption
  - **YouTube Music** (`ytmusic`) — direct Innertube (`WEB_REMIX`) song search, artist pages, and collection browsing
  - **YouTube** (`youtube`) — direct Innertube search (songs, teasers, trailers, podcasts, clips), full **channel browsing** with continuation pagination, and **playlist search/import**
  - **LRCLIB Lyrics** (`lrclib`) — time-synced karaoke LRC lyrics with plain-text fallback and click-to-seek
- **Triple-Mode Playback & Background Keep-Alive:**
  - **Offline Downloads:** Plays downloaded `.m4a` files directly from `Downloads/Sonora/` (zero internet required)
  - **JioSaavn HD:** Streams natively via Android `SonoraMediaService` (`MediaPlayer` + `AudioFocusRequest` + `PARTIAL_WAKE_LOCK`)
  - **YouTube & YT Music:** Plays directly from YouTube via the official IFrame JS API (never silently switched to JioSaavn), kept alive in the background on Android with **`SonoraWebView`** (`onWindowVisibilityChanged` → `View.VISIBLE` + `RENDERER_PRIORITY_IMPORTANT`)
- **Android 16 Live Camera-Cutout Pill:**
  - Silent `MediaStyle` notification + promoted ongoing pill with **Prev / Play-Pause / Next** controls that survive app exit and screen off
- **Downloads & Library:**
  - Real `DownloadManager` completion/failure verification (`FILE` / `DL...` / `FAIL` badges with MB size and Retry)
  - **Download as Playlist** saves tracks into `Downloads/Sonora/<PlaylistName>/` and tracks `X/Y downloaded`
  - Separates **Saved** (hearted streaming songs) from **Downloaded** (verified offline files on device)
  - Multi-source **Channels** / **Subscriptions**, **Playlists**, **100-item Recently Played** (move-to-top on replay + last-played date/time), **Original Video / Song links**, smooth pointer-draggable **Volume Bar**, and **Sleep Timer**

---

## Platforms

| Platform | Build Output | Notes |
| --- | --- | --- |
| **Android (Full)** | [`Sonora-v1.0.0-android-debug.apk`](https://github.com/26u126-design/sonora/releases/latest/download/Sonora-v1.0.0-android-debug.apk) | Standalone APK with `CapacitorHttp`, `SonoraMediaService`, `SonoraWebView`, and Live Pill |
| **Android (Lite)** | [`Sonora-Lite-v1.0.0-android-debug.apk`](https://github.com/26u126-design/sonora/releases/latest/download/Sonora-Lite-v1.0.0-android-debug.apk) | Search-only APK (`VITE_LITE_MODE=true`) |
| **Windows / Linux / macOS / iOS** | [Release Workflow](.github/workflows/release.yml) | Built via GitHub Actions (`release.yml`) |
| **Web** | [GitHub Pages](https://26u126-design.github.io/sonora/) | Auto-deployed on push to `main` via [`.github/workflows/pages.yml`](.github/workflows/pages.yml) |

### Documentation & Project Files
- [Session & Architecture Summary](SESSION_SUMMARY.md)
- [YouTube Plugin Update Summary (`v3.1.0`)](YOUTUBE_PLUGIN_UPDATE_SUMMARY.md)
- [Contributors](CONTRIBUTORS.md) • [MIT License](LICENSE)

---

## Quick Start (Local Web / Dev)

```bash
npm install
npm run build
npm start
```

Open **http://localhost:4170** in your browser.

### Development Mode
```bash
npm run dev:server   # Express API on :4170
npm run dev:client   # Vite dev server on :5173 (proxies /api -> :4170)
```

### Build Android APK Locally
```bash
npm run build
npx cap copy android
cd android
./gradlew assembleDebug --no-daemon
```

### Build Desktop Locally (Electron)
```bash
npm run build
npm install --no-save electron electron-builder
npx electron-builder --publish never
```

### Check Plugin Health from CLI
```bash
npm run check-plugins
```

---

## License

MIT — open source and free to extend.
