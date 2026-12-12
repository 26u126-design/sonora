# Sonora — Full Project Summary & Handoff Context

> Open-source, auto-updating multi-source music & video player (MIT licensed), inspired by BloomeeTunes's modular plugin-first architecture with an original matte-dark human-crafted UI.

## Quick Facts
- **Project folder:** `c:\Users\MUKUNTH S.K\Downloads\gdg itech\sonora`
- **Latest Android APK:** `c:\Users\MUKUNTH S.K\Downloads\gdg itech\sonora\releases\Sonora-v1.0.0-android-debug.apk` (`5.29 MB`, `5,287,697` bytes, built `2026-12-12 11:48`)
- **Local dev server:** `node server/index.js` → `http://localhost:4170`
- **Frontend stack:** React 18 + Vite 6 + Lucide icons (`src/`)
- **Backend stack:** Node.js + Express (`server/`) — **optional** (Android APK runs 100% standalone using `CapacitorHttp`)
- **Native mobile:** Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`, `@capacitor/app`, `@capacitor/status-bar`)
- **Desktop scaffolding:** Electron (`electron/main.cjs`, `electron-builder.json`) + GitHub Actions matrix (`.github/workflows/release.yml`)
- **Local build toolchain:** JDK 21 Temurin (`C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`) + Android SDK (`C:\Users\MUKUNTH S.K\AppData\Local\Android\Sdk`, `build-tools 35/36`, `platforms android-36/37`)

---

## Active Plugins (Spotify Completely Removed)
1. **`jiosaavn` (JioSaavn HD v2.4.2)** — `server/plugins/jiosaavn.js`
   - Direct JioSaavn v4 search, autocomplete, charts, and pure-JS DES-ECB stream decryption (`crypto-js` key `38346591`) for full-length **320 kbps AAC** (`.m4a`) streams + HD `500×500` artwork.
2. **`ytmusic` (YouTube Music v3.0.0)** — `server/plugins/ytmusic.js`
   - Direct YouTube Music Innertube (`https://music.youtube.com/youtubei/v1/search`, `WEB_REMIX` songs filter) + search suggestions.
3. **`youtube` (YouTube v3.0.0)** — `server/plugins/youtube.js`
   - Direct YouTube Innertube (`https://www.youtube.com/youtubei/v1/search`, `WEB`) returning **everything verbatim** (songs, trailers, teasers, podcasts, clips — no hidden `" song"` suffix).
   - Also implements `searchPlaylists(query, limit)` (`params: 'EgIQAw=='`) and `getPlaylistVideos(playlistId)` (`browseId: 'VL' + id`) supporting both `lockupViewModel` and `playlistRenderer` / `playlistVideoRenderer`.
4. **`lrclib` (LRCLIB Lyrics v1.3.0)** — `server/plugins/lrclib.js`
   - Live time-synced karaoke LRC lyrics with plain-text fallback and click-to-seek.

*(Spotify was completely removed because public Spotify/iTunes APIs only expose 30-second preview clips without DRM.)*

---

## Key Architecture & Engineering Decisions
- **Standalone Mobile Engine (`src/engine/nativeClient.js` + `src/engine/crypto.js`):**
  - `src/api/client.js` automatically routes to Express `/api/*` in web dev and to `NativeSonoraAPI` (`CapacitorHttp`) inside Android/iOS/Electron — zero localhost server needed on phones.
- **Direct YouTube & YT Music Playback (`src/hooks/useAudio.js`):**
  - Probing 9 Innertube clients proved Google returns `HTTP 403` past the first ~512 KB chunk on unauthenticated `googlevideo.com` URLs without PO Tokens (even on `itag=140`).
  - Solved cleanly with a **dual-engine controller** in `useAudio.js`:
    - **JioSaavn HD** plays direct `320 kbps AAC` via `<audio>` (no `crossOrigin="anonymous"`, avoids Android WebView CORS failures).
    - **YouTube & YouTube Music** play **directly from YouTube** via a persistent off-screen **official YouTube IFrame JS API** player (`<div id="sonora-yt-host">` positioned at `top: -9999; left: -9999; clipPath: inset(100%)` inside `App.jsx`).
    - Zero JioSaavn conversion for YouTube tracks, zero `403`s, zero random wrong songs, seamless playback across tabs.
- **Auto-Updating & Self-Healing Plugin Engine (`server/engine/pluginManager.js`, `server/engine/smartResolver.js`):**
  - Semantic version update checking against `server/plugins/manifest.json` (plus custom GitHub raw manifest URLs).
  - Live mirror health probes, atomic updates with rollback snapshots, rolling activity log, and background scheduler.
  - Strict `track.source` guards in every plugin's `resolveStream()`.

---

## UI, Features & Android-Specific Polish
- **Theme:** Matte charcoal (`#0c0c0f` / `#141418` / `#18181d`), `1px` hairlines, `Inter` font, warm rose accent (`#f43f5e`) — no neon rainbow AI-slop.
- **Custom Logo & Android Icons:** Generated custom emblem (matte charcoal, 3 stepped rose soundwave bars framed by white vinyl arcs) saved at `public/sonora-logo.png`, installed across `mipmap-mdpi` / `hdpi` / `xhdpi` / `xxhdpi` / `xxxhdpi` (`ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png`), adaptive icons, `drawable/splash.png`, and `index.html` favicon.
- **Android 15/16 Edge-to-Edge Screen Fit (`MainActivity.java`, `styles.xml`):**
  - Native `ViewCompat.setOnApplyWindowInsetsListener` pads `android.R.id.content` for `systemBars() | displayCutout() | ime()`.
  - Dark `#0c0c0f` status & navigation bars with white icons.
  - WebView locked (`setUseWideViewPort(false)`, `setLoadWithOverviewMode(false)`, `setTextZoom(100)`, `setSupportZoom(false)`, `setMediaPlaybackRequiresUserGesture(false)`).
- **Fixed Mobile Search Bar (`src/index.css`, `src/components/SearchView.jsx`):**
  - `width: 100%; max-width: 100%; min-width: 0; font-size: 16px` prevents Android WebView auto-zoom and overflow.
  - Non-overlapping vertical stack so the 4 source chips (`All`, `JioSaavn`, `YT Music`, `YouTube`, `Playlists`) never cover the search bar.
- **Floating PiP + Live Status-Bar Capsule (`MainActivity.java`, `SonoraMediaService.java`):**
  - `supportsPictureInPicture="true"` enters PiP mini-window automatically on `onUserLeaveHint()` when playing.
  - `SonoraMediaService.java` runs an ongoing `mediaPlayback` foreground notification (`POST_NOTIFICATIONS` requested on Android 13+) with `Prev / Play-Pause / Next` wired back to Sonora via `onNewIntent()`.
- **Dynamic Island–style Camera-Notch Popup (`src/components/CameraIsland.jsx`):**
  - Centered pill near top camera cutout showing mini artwork, title, and animated waveform bars; expands on tap for controls & progress.
- **History & Sequential Queue (`src/App.jsx`, `src/components/LibraryView.jsx`):**
  - Play History (`sonora_play_history`, max 50) & Search History (`sonora_search_history`, max 20) persisted in `localStorage`.
  - Clicking a track in History snapshots the exact list order, disables shuffle, and suppresses reordering so **Next** always plays the very next item in History.
- **Playlists (`src/components/PlaylistView.jsx`, `LibraryView.jsx`, `SearchView.jsx`):**
  - Create custom playlists (`sonora_playlists` in `localStorage`), add tracks via the `+` modal picker, delete playlists/tracks.
  - Search YouTube playlists both **inline inside `All` search** and in the **`Playlists` tab** (up to 30 results, e.g. `"Nikhil Kamath WTF"`).
  - Import YouTube playlists by URL (`?list=...`) or ID; browse videos inside, Play All, Shuffle, or Save to Library.
- **Download Feature (`MainActivity.java`, `server/index.js`, `nativeClient.js`, `SearchView.jsx`, `NowPlayingModal.jsx`):**
  - Download button resolves `320 kbps AAC` (`.m4a`).
  - On Android APK, uses native `DownloadManager` → saves to **`Downloads/Sonora/<file>.m4a`** with a completion notification.
  - On web/desktop, triggers browser download.
- **Background Playback & Extras:**
  - `MediaSession` metadata, `playbackState`, `setPositionState`, lockscreen handlers, `WakeLock`, and **Sleep Timer** (`src/components/SleepTimerModal.jsx`) with smooth volume fade-out.

---

## Key Files Map
- **Android Native:**
  - `android/app/src/main/java/app/sonora/music/MainActivity.java` (insets, PiP, `SonoraAndroid` JS bridge, `DownloadManager`, `onNewIntent`)
  - `android/app/src/main/java/app/sonora/music/SonoraMediaService.java` (ongoing live media notification)
  - `android/app/src/main/AndroidManifest.xml` (permissions, PiP, foreground service)
  - `android/app/src/main/res/values/styles.xml` (`#0c0c0f` bars)
  - `android/app/src/main/res/mipmap-*/` & `drawable/splash.png` (custom Sonora logo)
- **Web / UI (`src/`):**
  - `src/App.jsx`, `src/index.css`, `src/api/client.js`, `src/hooks/useAudio.js`
  - `src/engine/nativeClient.js`, `src/engine/crypto.js`
  - `src/components/`: `Sidebar.jsx`, `DiscoverView.jsx`, `SearchView.jsx`, `ChartView.jsx`, `LibraryView.jsx`, `PlaylistView.jsx`, `PluginsView.jsx`, `NowPlayingModal.jsx`, `MiniPlayer.jsx`, `CameraIsland.jsx`, `LyricsPanel.jsx`, `SleepTimerModal.jsx`, `SonoraLogo.jsx`
- **Backend (`server/`):**
  - `server/index.js`, `server/engine/pluginManager.js`, `server/engine/smartResolver.js`, `server/engine/crypto.js`, `server/engine/ytPlayer.js`
  - `server/plugins/`: `jiosaavn.js`, `ytmusic.js`, `youtube.js`, `lrclib.js`, `registry.json`, `manifest.json`
- **Cross-Platform / CI:**
  - `capacitor.config.json`, `electron/main.cjs`, `electron-builder.json`, `.github/workflows/release.yml`

---

## Common Commands
```powershell
# Rebuild web bundle + sync + build Android Debug APK
cd "c:\Users\MUKUNTH S.K\Downloads\gdg itech\sonora"
npm run build
npx cap copy android
cd android
$env:ANDROID_HOME = "C:\Users\MUKUNTH S.K\AppData\Local\Android\Sdk"
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot"
.\gradlew.bat assembleDebug --no-daemon
Copy-Item -Force "app\build\outputs\apk\debug\app-debug.apk" "..\releases\Sonora-v1.0.0-android-debug.apk"

# Run local web preview / API server
cd "c:\Users\MUKUNTH S.K\Downloads\gdg itech\sonora"
node server/index.js   # http://localhost:4170
```

## Suggested Next Steps for a New Session
- Build **Windows `.exe`** (`npx electron-builder --win`) / **Linux `.AppImage`** / **macOS `.dmg`** desktop installers.
- Test and polish **Android release signing** (`.keystore` → `assembleRelease`) and **iOS** build via GitHub Actions on macOS.
- Add true **MediaStyle** / Android 16 `Notification.ProgressStyle` polish for OEM Fluid Cloud / Live Updates capsules, or add a **Download** button on `DiscoverView.jsx` / `PlaylistView.jsx` rows too.
