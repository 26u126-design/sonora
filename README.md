# Sonora

Open-source, standalone multi-source music & video player (**MIT licensed**), inspired by [BloomeeTunes](https://github.com/HemantKArya/BloomeeTunes)'s modular plugin-first architecture with a matte-dark UI.

- **Live Web App:** https://26u126-design.github.io/sonora/
- **Releases (Android, Windows, Linux, macOS, iOS):** https://github.com/26u126-design/sonora/releases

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
  - Multi-source **Channels** / **Subscriptions**, **Playlists**, **Recently Played**, and **Sleep Timer**

---

## Platforms

| Platform | Build Output | Notes |
| --- | --- | --- |
| **Android** | `Sonora-android-debug.apk` | Standalone APK with `CapacitorHttp`, `SonoraMediaService`, `SonoraWebView`, and Live Pill |
| **Windows** | `Sonora-v1.0.0-win-*.exe` | Electron desktop build (`nsis` + `portable`) |
| **Linux** | `Sonora-v1.0.0-linux-*.AppImage` / `.deb` | Electron desktop build |
| **macOS** | `Sonora-v1.0.0-mac-*.dmg` / `.zip` | Electron desktop build |
| **iOS** | `Sonora-ios-unsigned.ipa` | Unsigned Capacitor iOS build (sideload via AltStore / Sideloadly / TrollStore) |
| **Web** | [GitHub Pages](https://26u126-design.github.io/sonora/) | Auto-deployed on push to `main` |

All release binaries are automatically built and published by [`.github/workflows/release.yml`](.github/workflows/release.yml) when a `v*` tag is pushed (or run manually via **Actions → Build Sonora Cross-Platform Releases → Run workflow**).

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
