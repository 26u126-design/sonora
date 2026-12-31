# Sonora — YouTube Plugin Update & GitHub Grounding Summary

> **Date:** 2026-12-31  
> **Trigger:** Check for new YouTube plugin updates, ground changes in active GitHub reference repositories, fix YouTube playback failures (`Error 153` / stale client versions), update Sonora, rebuild APK, and push to GitHub.

---

## 1. GitHub Reference Repositories Checked

| Repository | Latest Release / Activity | Key Findings |
| :--- | :--- | :--- |
| [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | `2026.12.12` (published `2026-12-13`) | Canonical Innertube client versions: `web: 2.20260708.00.00`, `mweb: 2.20260708.05.00`, `android: 21.26.364`, `ios: 21.26.4`, `tv_downgraded: 5.20260707`, `android_vr: 1.65.10`, `visionos: 1.02`. |
| [LuanRT/YouTube.js](https://github.com/LuanRT/YouTube.js) | `v18.3.0` (published `2026-10-23`) | `WEB_REMIX: 1.20260206.01.00`, `WEB: 2.20260623.01.00`, mobile clients `20.11.6` / `21.03.36` / `22.43.101`. |
| [HemantKArya/BloomeeTunes](https://github.com/HemantKArya/BloomeeTunes) | `v3.2.0+210` (published `2026-12-24`) | Desktop stability, audio shutdown reliability, mini-player repaint optimizations. |
| [HemantKArya/bloomee-ext](https://github.com/HemantKArya/bloomee-ext) | Pushed `2026-08-19` | WASM/WIT plugin SDK separating `resolver`, `chart`, `lyrics`, `suggestion`, and `importer` interfaces. |

### Adopted Conventions (Grounded in References)
- **Up-to-date Innertube client versions:** Upgraded `WEB` (`2.20250101.00.00` → `2.20260708.00.00`) and `WEB_REMIX` (`1.20250101.01.00` → `1.20260206.01.00`) across both server plugins and the standalone native mobile client.
- **Embed Error 153 resilience:** Explicitly set `referrerpolicy="strict-origin-when-cross-origin"` on dynamically injected iframes and added automatic `www.youtube.com` ↔ `www.youtube-nocookie.com` embed-host retry on YouTube error codes `153`, `150`, and `101`.
- **Clean plugin manifest versioning:** Bumped `youtube` and `ytmusic` from `3.0.0` to `3.1.0` in `server/plugins/manifest.json`, `server/plugins/registry.json`, and `src/engine/nativeClient.js`.
- **Intentional deviation (`ANDROID` / `IOS` `ytPlayer.js`):** Kept `ANDROID 20.10.38` / `IOS 20.10.4` instead of blind-bumping to `21.26.x` because live testing proved `21.26.364` / `21.26.4` now omit plain unauthenticated `audio/` URLs (`audioUrls: 0`), while `ANDROID_VR`, `VISIONOS`, and `TV_DOWNGRADED` return `LOGIN_REQUIRED`.

---

## 2. Live YouTube Client Probe Results (2026-12-31)

Tested against a real 2-hour YouTube podcast (`FooIE_R_SHg`, 127 MB audio):

| Client | `playabilityStatus` | Direct `audio/` URLs | Range Test |
| :--- | :--- | :--- | :--- |
| `ANDROID_VR` (`1.65.10`) | `LOGIN_REQUIRED` | `0` | — |
| `VISIONOS` (`1.02`) | `LOGIN_REQUIRED` | `0` | — |
| `TV_DOWNGRADED` (`5.20260707`) | `LOGIN_REQUIRED` | `0` | — |
| `ANDROID` (`21.26.364`) | `OK` | `0` *(ciphered/SABR)* | — |
| `IOS` (`21.26.4`) | `OK` | `0` *(ciphered/SABR)* | — |
| `ANDROID` (`20.10.38`) | `OK` | `> 0` (`audio/mp4`) | `0KB=206`, `2MB=403` *(PO Token required past ~1–2 MB)* |

**Takeaway:** Official YouTube IFrame JS API (with `referrerpolicy="strict-origin-when-cross-origin"` + `youtube.com` / `youtube-nocookie.com` host fallback) remains the only reliable unauthenticated way to play full-length YouTube videos, songs, and podcasts without PO Tokens or switching to JioSaavn.

---

## 3. Changes Made to Sonora

| File | Change |
| :--- | :--- |
| `server/plugins/manifest.json` | Bumped `youtube` & `ytmusic` to `3.1.0` with updated release notes and timestamp (`2026-12-31`). |
| `server/plugins/registry.json` | Updated `youtube` & `ytmusic` to `3.1.0` (`previousVersion: 3.0.0`). |
| `server/plugins/youtube.js` | Updated all 8 `WEB` Innertube client versions to `2.20260708.00.00`. |
| `server/plugins/ytmusic.js` | Updated all 6 `WEB_REMIX` Innertube client versions to `1.20260206.01.00`. |
| `src/engine/nativeClient.js` | Synced `WEB` (`2.20260708.00.00`), `WEB_REMIX` (`1.20260206.01.00`), and plugin versions (`3.1.0`) for standalone Android/iOS. |
| `src/hooks/useAudio.js` | Added automatic `www.youtube.com` ↔ `www.youtube-nocookie.com` embed host fallback on Error `153` / `150` / `101`, explicit `host` param, and container re-creation safety. |
| `src/App.jsx` | Tagged the YouTube player container with `data-sonora-yt-wrap="true"` so host fallback can safely recreate `#sonora-yt-host`. |

---

## 4. Verification Results

- **Live Plugin Verification (`node`):**
  - `youtubePlugin.search('Blinding Lights', 3)` → `3` results (`The Weeknd - Blinding Lights (Official Video)`)
  - `youtubePlugin.searchPlaylists('Nikhil Kamath WTF', 2)` → `2` playlists
  - `youtubePlugin.getChannel('UCnC8SAZzQiBGYVSKZ_S3y4Q', { limit: 10 })` → `30` videos, `11` playlists
  - `ytmusicPlugin.search('Blinding Lights', 3)` → `3` results (`Blinding Lights`)
  - `ytmusicPlugin.getArtistPage('Anirudh')` → `25` tracks/videos, `30` playlists/albums
- **Web Build & Android APK:** Verified via `npm run build`, `npx cap copy android`, and `.\gradlew.bat assembleDebug --no-daemon`.
