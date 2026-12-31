# Sonora — Full Project Summary & Handoff Context

> Open-source, auto-updating multi-source music & video player (MIT licensed), inspired by BloomeeTunes's modular plugin-first architecture with an original matte-dark human-crafted UI.

## Quick Facts
- **Project folder:** `c:\Users\MUKUNTH S.K\Downloads\gdg itech\sonora`
- **GitHub repository:** https://github.com/26u126-design/sonora (`main`)
- **Live website (GitHub Pages):** https://26u126-design.github.io/sonora/
- **Latest Android APK (Full):** `c:\Users\MUKUNTH S.K\Downloads\gdg itech\sonora\releases\Sonora-v1.0.0-android-debug.apk` (`5,594,617` bytes, built `2026-12-31 19:21`)
- **Latest Android APK (Lite — Search-Only):** `c:\Users\MUKUNTH S.K\Downloads\gdg itech\sonora\releases\Sonora-Lite-v1.0.0-android-debug.apk` (`5,594,617` bytes, built `2026-12-12 19:36`)
- **Latest commit on `main`:** `d7f6c99` (2026-12-31)
- **YouTube Update Summary Doc:** `YOUTUBE_PLUGIN_UPDATE_SUMMARY.md`
- **Local dev server:** `node server/index.js` → `http://localhost:4170`
- **Frontend stack:** React 18 + Vite 6 + Lucide icons (`src/`)
- **Backend stack:** Node.js + Express (`server/`) — **optional** (Android APK runs 100% standalone using `CapacitorHttp`)
- **Native mobile:** Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`, `@capacitor/app`, `@capacitor/status-bar`)
- **Desktop scaffolding:** Electron (`electron/main.cjs`, `electron-builder.json`) + GitHub Actions matrix (`.github/workflows/release.yml`)
- **CI/CD Pages:** `.github/workflows/pages.yml` (auto-builds & deploys `dist/` on push to `main`)
- **Local build toolchain:** JDK 21 Temurin (`C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`) + Android SDK (`C:\Users\MUKUNTH S.K\AppData\Local\Android\Sdk`, `build-tools 35/36`, `platforms android-36/37`) + GitHub CLI (`gh v2.106.1`)

---

## Active Plugins (Spotify Completely Removed)
1. **`jiosaavn` (JioSaavn HD v2.4.2)** — `server/plugins/jiosaavn.js`
   - Direct JioSaavn v4 search, autocomplete, charts, and pure-JS DES-ECB stream decryption (`crypto-js` key `38346591`) for full-length **320 kbps AAC** (`.m4a`) streams + HD `500×500` artwork.
   - Artist search (`searchArtists`), full artist page (`getArtistPage`: `n_song=50&n_album=50` + `singles` + dedicated/featured playlists), and album/playlist detail (`getCollection`).
   - Smart Unicode-aware 3-pass audio matcher for downloads (handles Devanagari/regional titles, `" - Lyrical"` / `"| Movie"` noise, blocks 1-word generic false positives, verified 7/7 live).
2. **`ytmusic` (YouTube Music v3.1.0)** — `server/plugins/ytmusic.js`
   - Direct YouTube Music Innertube (`WEB_REMIX` `1.20260206.01.00`, grounded in `YouTube.js v18.3.0`) + search suggestions.
   - Artist search (`searchArtists`), full artist page (`getArtistPage`: top songs, videos/live performances, albums/singles/EPs/featured playlists), and collection browse (`getCollection`).
   - Attaches `channelId` to song results.
3. **`youtube` (YouTube v3.1.0)** — `server/plugins/youtube.js`
   - Direct YouTube Innertube search (`WEB` `2.20260708.00.00`, grounded in `yt-dlp 2026.12.12`) returning **everything verbatim** (songs, trailers, teasers, podcasts, clips), parsing `videoRenderer`, `compactVideoRenderer`, `gridVideoRenderer`, `lockupViewModel`, `richItemRenderer`, and nested `shelfRenderer` items (`12s` timeout).
   - Full **channel search & browse** (`searchChannels`, `resolveChannelId` for `UC...`/`@handle`/URLs, `getChannel` with automatic continuation pagination up to 120 videos & 200 playlists, plus `getChannelMore` for Load More).
   - Playlist search (`searchPlaylists`, `params: 'EgIQAw=='`) & browse (`getPlaylistVideos`).
   - Attaches `channelId` to video and playlist search results.
4. **`lrclib` (LRCLIB Lyrics v1.3.0)** — `server/plugins/lrclib.js`
   - Live time-synced karaoke LRC lyrics with plain-text fallback and click-to-seek (automatically skipped when offline).

---

## Key Architecture & Engineering Decisions
- **Standalone Mobile Engine (`src/engine/nativeClient.js` + `src/engine/crypto.js`):**
  - `src/api/client.js` routes to Express `/api/*` in local web dev and to `NativeSonoraAPI` (`CapacitorHttp`) inside Android/iOS/Electron and static `*.github.io` deployments.
- **Triple-Mode Audio Engine (`src/hooks/useAudio.js` + `SonoraMediaService.java` + `LocalAudioServer.java`):**
  - **Offline Downloaded Files:** Played directly via native Android `MediaPlayer` using `FileInputStream.getFD()` (`nativePlayLocalFile`) from `Downloads/Sonora/` (plus `LocalAudioServer` loopback `127.0.0.1` `206` Range HTTP fallback) — works in Airplane Mode with zero internet calls.
  - **JioSaavn HD (Online):** Played via native Android `MediaPlayer` inside `SonoraMediaService` (`foregroundServiceType="mediaPlayback"`, `AudioFocusRequest`, `PARTIAL_WAKE_LOCK`) so audio & pill survive app exit and screen off.
  - **YouTube & YouTube Music (Direct):** Played **strictly from YouTube** via a persistent off-screen **official YouTube IFrame JS API** player (`320×180` viewport at `top: -9999; left: -9999`, `data-sonora-yt-wrap="true"`, omitting `origin: 'https://localhost'`, `referrerpolicy="strict-origin-when-cross-origin"`, single `loadVideoById`, and automatic `www.youtube.com` ↔ `www.youtube-nocookie.com` embed-host retry on Error `153`/`150`/`101`).
    - **Zero JioSaavn shifting:** YouTube/YT Music tracks are **never** auto-switched to JioSaavn on exit or error.
    - *(Why IFrame instead of raw `googlevideo.com` URLs? Re-verified live 2026-12-31 against a 2-hour Nikhil Kamath podcast: `ANDROID_VR`/`VISIONOS`/`TV_DOWNGRADED` return `LOGIN_REQUIRED`, `ANDROID 21.26.364`/`IOS 21.26.4` return `audioUrls: 0` (ciphered/SABR), and `ANDROID 20.10.38` returns `206` at `0 KB` & `512 KB` then `HTTP 403` at `2 MB+` without PO Tokens.)*
  - Live `isNativeAudioAvailable()` check on every play call (prevents stale frame-0 `false` when WebView injects `SonoraAndroid` after mount).
- **Android 16 Live Camera-Cutout Pill (No PiP):**
  - `android:supportsPictureInPicture="false"` and `onUserLeaveHint()` cleared — **only the pill** shows when exiting Sonora.
  - `SonoraMediaService.java` uses `Notification.MediaStyle` + `MediaSession` + `IMPORTANCE_DEFAULT` silent channel (`sonora_live_capsule_v2`) + `POST_PROMOTED_NOTIFICATIONS` + API 36 `setShortCriticalText` / `setRequestPromotedOngoing(true)` + crisp white vector icon (`res/drawable/ic_sonora_stat.xml`).
  - Tap once → expands small card with song name, artist, and **Prev / Play-Pause / Next** (handled via `BROADCAST_MEDIA_CMD` without leaving your current app). Tap again → opens Sonora.
  - `MainActivity.java` overrides `onPause()` / `onStop()` / `onResume()` and uses `SonoraWebView` (subclassing `CapacitorWebView` to spoof `onWindowVisibilityChanged` / `dispatchWindowVisibilityChanged` → `View.VISIBLE` + `RENDERER_PRIORITY_IMPORTANT`) so WebView, JS timers, and YouTube IFrame playback keep running cleanly in the background without pausing.

---

## UI, Features & Android-Specific Polish
- **Sonora Lite Split Build (`VITE_LITE_MODE=true`):**
  - Separate search-only APK (`releases/Sonora-Lite-v1.0.0-android-debug.apk`) opening straight to `SearchView` with no Discover feed, no playlists/charts, no music Quick Picks, no bottom nav bar (`Sidebar`), and zero startup `discover()` calls.
  - Full playback, channel/playlist opening when searched, downloads, lyrics, and live camera-cutout pill remain intact.
- **Full Session Changelog (2026-12-12 → 2026-12-31):**
  - Built multi-source Channel/Artist browsing (`YouTube`, `YT Music`, `JioSaavn`) with continuation pagination and removed `Playlists` chip from Search.
  - Fixed Android keyboard overlap (`adjustNothing` + `ime-open`).
  - Added individual Download buttons everywhere, **Download as Playlist** subfolders, honest `DownloadManager` `BroadcastReceiver` tracking, disk verification (`listDownloadedFiles`), and **Saved vs Downloaded** Library separation.
  - Built true offline playback via `FileInputStream.getFD()` + `LocalAudioServer` (`127.0.0.1` Range HTTP).
  - Upgraded notification to Android 16 Live Camera-Cutout Pill (`MediaStyle`, `MediaSession`, `FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK`, `POST_PROMOTED_NOTIFICATIONS`, monochrome vector icon, PiP disabled).
  - Removed YouTube → JioSaavn exit shift & fixed podcast IFrame playback (`320×180` viewport, omitted local `origin`, single `loadVideoById`).
  - Added **Recently Played** list on Discover + dedicated `RecentlyPlayedView` screen.
  - Deployed publicly to GitHub Pages (`https://26u126-design.github.io/sonora/`) via `.github/workflows/pages.yml` and set GitHub repo About description, website, and topics.
  - Built **Sonora Lite** search-only APK (`VITE_LITE_MODE=true`).
  - Grounded plugin update in `yt-dlp 2026.12.12`, `YouTube.js v18.3.0`, `BloomeeTunes v3.2.0+210`, and `bloomee-ext`; bumped `youtube` & `ytmusic` to **`v3.1.0`**, added `youtube-nocookie.com` Error `153`/`150`/`101` fallback, and documented findings in `YOUTUBE_PLUGIN_UPDATE_SUMMARY.md`.
- **Theme:** Matte charcoal (`#0c0c0f` / `#141418` / `#18181d`), `1px` hairlines, `Inter` font, warm rose accent (`#f43f5e`).
- **Custom Logo & Android Icons:** Installed across `mipmap-mdpi` / `hdpi` / `xhdpi` / `xxhdpi` / `xxxhdpi`, adaptive icons, `drawable/splash.png`, and `index.html` favicon.
- **Multi-Source Search (`SearchView.jsx`):**
  - Filter chips: `All`, `JioSaavn`, `YT Music`, `YouTube`, `Channels` (`Playlists` chip removed).
  - Shows inline **Channels** (from all 3 sources) & **Playlists** in `All` mode.
  - Clickable artist/channel names on JioSaavn, YT Music, YouTube tracks, playlists, and inside `NowPlayingModal.jsx`.
  - Clear `hasSearched` / `searchError` empty-state UI with **Retry** button.
  - Fixed Android keyboard overlap: `MainActivity.java` excludes `ime()` from root padding and sets `android:windowSoftInputMode="adjustNothing"`; `body.ime-open` hides `.sidebar`, `.mini-player`, and `.toast-container` while typing, and submitting **Go** blurs the input.
- **Multi-Source Channel / Artist Pages (`ChannelView.jsx`):**
  - Supports **YouTube**, **YT Music**, and **JioSaavn** with source-aware badges/tabs (`Songs` / `Tracks & Videos` / `Videos` and `Playlists & Albums` / `Playlists`).
  - Optional banner, avatar, handle, followers/subscribers, expandable description, **Play All**, **Shuffle**, **Download All**, **Subscribe** toggle (persisted by `(id, source)` in `sonora_subscribed_channels`), and **Load More** continuation pagination.
- **Recently Played List & Dedicated Screen (`DiscoverView.jsx`, `RecentlyPlayedView.jsx`):**
  - Converted **Recently Played** on Discover to the same `track-grid-2` list style as **Trending Right Now** (latest 6 items).
  - Clicking **Recently Played** or **See all (N)** opens `RecentlyPlayedView` with full ordered history, **Play All**, **Shuffle**, **Clear**, Download, Add to playlist, and Like.
- **Honest Downloads, Download as Playlist & Saved vs Downloaded (`LibraryView.jsx`, `MainActivity.java`, `App.jsx`):**
  - Individual Download buttons across `DiscoverView`, `ChartView`, `PlaylistView`, `ChannelView`, `SearchView`, `RecentlyPlayedView`, `LibraryView`, and `NowPlayingModal`.
  - Real `DownloadManager` `BroadcastReceiver` tracks `ACTION_DOWNLOAD_COMPLETE`, verifies `STATUS_SUCCESSFUL && bytes > 0`, and emits `sonora-download-status` (`FILE` / `DL...` / `FAIL` badges with real MB size and Retry button).
  - `listDownloadedFiles()` recursively scans `Downloads/Sonora/` to reconcile `localStorage` against actual files on disk (**Verify** button in Library).
  - **Download as Playlist** saves files into `Downloads/Sonora/<PlaylistName>/<file>.m4a` and registers them under **Library → Downloaded → Downloaded Playlists** with `X/Y downloaded` and **Retry missing**.
  - Library tabs clearly separate **Saved** (hearted streaming songs) from **Downloaded** (verified offline files on device).

---

## Key Files Map
- **Android Native:**
  - `android/app/src/main/java/app/sonora/music/MainActivity.java` (insets, `ime-open`, `SonoraAndroid` bridge, `DownloadManager` receiver, `LocalAudioServer`, `nativePlay*`, `onPause`/`onStop` keep-alive)
  - `android/app/src/main/java/app/sonora/music/SonoraMediaService.java` (native `MediaPlayer`, `AudioFocusRequest`, `PARTIAL_WAKE_LOCK`, `MediaSession`, `MediaStyle`, API 36 live pill)
  - `android/app/src/main/java/app/sonora/music/LocalAudioServer.java` (loopback `127.0.0.1` HTTP server with `206` Range seeking)
  - `android/app/src/main/res/drawable/ic_sonora_stat.xml` (monochrome status-bar vector icon)
  - `android/app/src/main/AndroidManifest.xml` (`POST_PROMOTED_NOTIFICATIONS`, `adjustNothing`, `supportsPictureInPicture="false"`)
- **Web / UI (`src/`):**
  - `src/App.jsx`, `src/index.css`, `src/api/client.js`, `src/hooks/useAudio.js`
  - `src/engine/nativeClient.js`, `src/engine/crypto.js`
  - `src/components/`: `Sidebar.jsx`, `DiscoverView.jsx`, `RecentlyPlayedView.jsx`, `SearchView.jsx`, `ChartView.jsx`, `LibraryView.jsx`, `PlaylistView.jsx`, `ChannelView.jsx`, `PluginsView.jsx`, `NowPlayingModal.jsx`, `MiniPlayer.jsx`, `CameraIsland.jsx`, `LyricsPanel.jsx`, `SleepTimerModal.jsx`, `SonoraLogo.jsx`
- **Backend (`server/`):**
  - `server/index.js`, `server/engine/pluginManager.js`, `server/engine/smartResolver.js`, `server/engine/crypto.js`, `server/engine/ytPlayer.js`
  - `server/plugins/`: `jiosaavn.js`, `ytmusic.js`, `youtube.js`, `lrclib.js`, `registry.json`, `manifest.json`
- **Cross-Platform / CI:**
  - `capacitor.config.json`, `electron/main.cjs`, `electron-builder.json`, `.github/workflows/pages.yml`, `.github/workflows/release.yml`, `.gitignore`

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

## Suggested Next Steps
- On-device verification of **Battery → Allow background activity / Unrestricted** and **Notifications → Live Alerts / Fluid Cloud** for Android 16 OEMs.
- Build **Windows `.exe`** (`npx electron-builder --win`) / **Linux `.AppImage`** / **macOS `.dmg`** desktop installers.
- Configure **Android release signing** (`.keystore` → `assembleRelease`) and publish the APK under GitHub Releases.
