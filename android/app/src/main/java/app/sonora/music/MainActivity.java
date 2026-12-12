package app.sonora.music;

import android.Manifest;
import android.app.DownloadManager;
import android.app.PictureInPictureParams;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.util.Rational;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.io.File;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private volatile boolean isMusicPlaying = false;
    private String lastTitle = "Sonora";
    private String lastArtist = "Playing music";
    private final Map<Long, String[]> activeDownloads = new HashMap<>(); // id -> [trackId, fileName, folderName]
    private BroadcastReceiver downloadReceiver;
    private BroadcastReceiver mediaCmdReceiver;
    private BroadcastReceiver audioStateReceiver;
    private LocalAudioServer localAudioServer;

    private String sanitizeFolder(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[^a-zA-Z0-9\\s\\-_]", "").trim().replaceAll("\\s+", " ");
    }

    private String downloadReasonText(int reason) {
        switch (reason) {
            case DownloadManager.ERROR_CANNOT_RESUME: return "Cannot resume";
            case DownloadManager.ERROR_DEVICE_NOT_FOUND: return "Storage unavailable";
            case DownloadManager.ERROR_FILE_ALREADY_EXISTS: return "File already exists";
            case DownloadManager.ERROR_FILE_ERROR: return "Storage error";
            case DownloadManager.ERROR_HTTP_DATA_ERROR: return "Network data error";
            case DownloadManager.ERROR_INSUFFICIENT_SPACE: return "Insufficient storage";
            case DownloadManager.ERROR_TOO_MANY_REDIRECTS: return "Too many redirects";
            case DownloadManager.ERROR_UNHANDLED_HTTP_CODE: return "Server rejected download";
            case DownloadManager.ERROR_UNKNOWN: return "Unknown download error";
            default:
                if (reason >= 400 && reason < 600) return "HTTP " + reason;
                return "Failed (" + reason + ")";
        }
    }

    private void emitDownloadStatus(String trackId, String fileName, String folderName, String status, long bytes, String reason) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("trackId", trackId == null ? "" : trackId);
            obj.put("fileName", fileName == null ? "" : fileName);
            obj.put("folderName", folderName == null ? "" : folderName);
            obj.put("status", status);
            obj.put("bytes", bytes);
            obj.put("reason", reason == null ? "" : reason);
            final String js = "window.dispatchEvent(new CustomEvent('sonora-download-status', { detail: " + obj.toString() + " }))";
            runOnUiThread(() -> {
                try {
                    WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                    if (wv != null) wv.evaluateJavascript(js, null);
                } catch (Exception ignored) {
                }
            });
        } catch (Exception ignored) {
        }
    }

    private class SonoraBridge {
        @JavascriptInterface
        public void setPlaying(boolean playing) {
            isMusicPlaying = playing;
            updateMediaNotification(lastTitle, lastArtist, playing);
        }

        @JavascriptInterface
        public void updateTrack(String title, String artist, boolean playing) {
            if (title != null && !title.isEmpty()) lastTitle = title;
            if (artist != null && !artist.isEmpty()) lastArtist = artist;
            isMusicPlaying = playing;
            updateMediaNotification(lastTitle, lastArtist, playing);
        }

        @JavascriptInterface
        public String getLocalAudioUrl(String fileName, String folderName) {
            if (localAudioServer == null) return "";
            return localAudioServer.getUrlForFile(fileName, folderName);
        }

        @JavascriptInterface
        public void nativePlay(String url, String title, String artist) {
            nativePlayAt(url, title, artist, 0);
        }

        @JavascriptInterface
        public void nativePlayAt(String url, String title, String artist, double startSeconds) {
            if (title != null && !title.isEmpty()) lastTitle = title;
            if (artist != null && !artist.isEmpty()) lastArtist = artist;
            isMusicPlaying = true;
            sendServiceIntent(new Intent(MainActivity.this, SonoraMediaService.class)
                .setAction(SonoraMediaService.ACTION_PLAY_URL)
                .putExtra("url", url)
                .putExtra("title", lastTitle)
                .putExtra("artist", lastArtist)
                .putExtra("startMs", (int) Math.max(0, Math.round(startSeconds * 1000.0))));
        }

        @JavascriptInterface
        public boolean nativePlayLocalFile(String fileName, String folderName, String title, String artist) {
            if (localAudioServer == null) return false;
            File f = localAudioServer.resolveFile(fileName, folderName);
            if (f == null || !f.exists() || f.length() <= 0) return false;
            nativePlayAt("file://" + f.getAbsolutePath(), title, artist, 0);
            return true;
        }

        @JavascriptInterface
        public void nativeTogglePlay() {
            sendServiceIntent(new Intent(MainActivity.this, SonoraMediaService.class)
                .setAction(SonoraMediaService.ACTION_NATIVE_TOGGLE));
        }

        @JavascriptInterface
        public void nativePause() {
            isMusicPlaying = false;
            sendServiceIntent(new Intent(MainActivity.this, SonoraMediaService.class)
                .setAction(SonoraMediaService.ACTION_NATIVE_PAUSE));
        }

        @JavascriptInterface
        public void nativeStopEngine() {
            sendServiceIntent(new Intent(MainActivity.this, SonoraMediaService.class)
                .setAction(SonoraMediaService.ACTION_NATIVE_STOP_ENGINE));
        }

        @JavascriptInterface
        public void nativeSeek(double seconds) {
            sendServiceIntent(new Intent(MainActivity.this, SonoraMediaService.class)
                .setAction(SonoraMediaService.ACTION_NATIVE_SEEK)
                .putExtra("ms", (int) Math.max(0, Math.round(seconds * 1000.0))));
        }

        @JavascriptInterface
        public void nativeSetVolume(double vol) {
            sendServiceIntent(new Intent(MainActivity.this, SonoraMediaService.class)
                .setAction(SonoraMediaService.ACTION_NATIVE_VOLUME)
                .putExtra("vol", (float) Math.max(0.0, Math.min(1.0, vol))));
        }

        @JavascriptInterface
        public boolean downloadFile(String url, String fileName) {
            return downloadFileToFolder(url, fileName, "", "");
        }

        @JavascriptInterface
        public boolean downloadFileToFolder(String url, String fileName, String trackId, String folderName) {
            try {
                String safeName = (fileName == null || fileName.isEmpty()) ? "sonora_track.m4a" : fileName;
                String safeFolder = sanitizeFolder(folderName);
                String subPath = safeFolder.isEmpty() ? ("Sonora/" + safeName) : ("Sonora/" + safeFolder + "/" + safeName);

                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setTitle(safeName);
                req.setDescription(safeFolder.isEmpty() ? "Downloading from Sonora" : ("Playlist: " + safeFolder));
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setAllowedOverMetered(true);
                req.setAllowedOverRoaming(true);
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, subPath);
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    long dlId = dm.enqueue(req);
                    synchronized (activeDownloads) {
                        activeDownloads.put(dlId, new String[]{trackId == null ? "" : trackId, safeName, safeFolder});
                    }
                    return true;
                }
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public String listDownloadedFiles() {
            JSONArray arr = new JSONArray();
            try {
                File base = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Sonora");
                if (base.exists() && base.isDirectory()) {
                    collectAudioFiles(base, "", arr);
                }
            } catch (Exception ignored) {
            }
            return arr.toString();
        }

        private void collectAudioFiles(File dir, String folder, JSONArray out) {
            File[] files = dir.listFiles();
            if (files == null) return;
            for (File f : files) {
                if (f.isDirectory()) {
                    collectAudioFiles(f, folder.isEmpty() ? f.getName() : (folder + "/" + f.getName()), out);
                } else if (f.isFile() && f.length() > 0) {
                    try {
                        JSONObject o = new JSONObject();
                        o.put("fileName", f.getName());
                        o.put("folderName", folder);
                        o.put("bytes", f.length());
                        out.put(o);
                    } catch (Exception ignored) {
                    }
                }
            }
        }
    }

    private void sendServiceIntent(Intent svc) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(this, svc);
            } else {
                startService(svc);
            }
        } catch (Exception ignored) {
        }
    }

    private void updateMediaNotification(String title, String artist, boolean playing) {
        try {
            Intent svc = new Intent(this, SonoraMediaService.class);
            svc.setAction(SonoraMediaService.ACTION_UPDATE);
            svc.putExtra("title", title);
            svc.putExtra("artist", artist);
            svc.putExtra("playing", playing);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(this, svc);
            } else {
                startService(svc);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        localAudioServer = new LocalAudioServer();
        localAudioServer.start();

        // Request notification permission on Android 13+ so the live status-bar capsule shows
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 42);
            }
        }

        int bgColor = Color.parseColor("#0c0c0f");
        getWindow().getDecorView().setBackgroundColor(bgColor);
        getWindow().setStatusBarColor(bgColor);
        getWindow().setNavigationBarColor(bgColor);

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        // Native edge-to-edge insets padding for status bar, notch, nav bar & keyboard
        View rootView = findViewById(android.R.id.content);
        if (rootView != null) {
            rootView.setBackgroundColor(bgColor);
            ViewCompat.setOnApplyWindowInsetsListener(rootView, (view, windowInsets) -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isInPictureInPictureMode()) {
                    view.setPadding(0, 0, 0, 0);
                    return WindowInsetsCompat.CONSUMED;
                }
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                );
                boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                try {
                    WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                    if (wv != null) {
                        wv.evaluateJavascript(
                            "document.body.classList.toggle('ime-open'," + imeVisible + ")",
                            null
                        );
                    }
                } catch (Exception ignored) {
                }
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(rootView);
        }

        try {
            audioStateReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null) return;
                    boolean playing = intent.getBooleanExtra("playing", false);
                    boolean buffering = intent.getBooleanExtra("buffering", false);
                    isMusicPlaying = playing || buffering;
                    try {
                        JSONObject obj = new JSONObject();
                        obj.put("playing", playing);
                        obj.put("buffering", buffering);
                        obj.put("ended", intent.getBooleanExtra("ended", false));
                        obj.put("error", intent.getBooleanExtra("error", false));
                        obj.put("time", intent.getDoubleExtra("time", 0.0));
                        obj.put("duration", intent.getDoubleExtra("duration", 0.0));
                        final String js = "window.dispatchEvent(new CustomEvent('sonora-native-audio', { detail: " + obj.toString() + " }))";
                        runOnUiThread(() -> {
                            try {
                                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                                if (wv != null) wv.evaluateJavascript(js, null);
                            } catch (Exception ignored) {
                            }
                        });
                    } catch (Exception ignored) {
                    }
                }
            };
            IntentFilter stFilter = new IntentFilter(SonoraMediaService.BROADCAST_AUDIO_STATE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(audioStateReceiver, stFilter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(audioStateReceiver, stFilter);
            }
        } catch (Exception ignored) {
        }

        try {
            mediaCmdReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    String cmd = intent != null ? intent.getStringExtra("cmd") : null;
                    if (cmd == null || cmd.isEmpty()) return;
                    final String js = "window.dispatchEvent(new CustomEvent('sonora-media', { detail: '" + cmd + "' }))";
                    runOnUiThread(() -> {
                        try {
                            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                            if (wv != null) wv.evaluateJavascript(js, null);
                        } catch (Exception ignored) {
                        }
                    });
                }
            };
            IntentFilter mediaFilter = new IntentFilter(SonoraMediaService.BROADCAST_MEDIA_CMD);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(mediaCmdReceiver, mediaFilter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(mediaCmdReceiver, mediaFilter);
            }
        } catch (Exception ignored) {
        }

        try {
            downloadReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
                    long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                    if (id == -1L) return;
                    String[] meta;
                    synchronized (activeDownloads) {
                        meta = activeDownloads.remove(id);
                    }
                    if (meta == null) return;
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm == null) return;
                    Cursor c = null;
                    try {
                        c = dm.query(new DownloadManager.Query().setFilterById(id));
                        if (c != null && c.moveToFirst()) {
                            int status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                            long bytes = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                            int reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                            if (status == DownloadManager.STATUS_SUCCESSFUL && bytes > 0) {
                                emitDownloadStatus(meta[0], meta[1], meta[2], "completed", bytes, "");
                            } else {
                                emitDownloadStatus(meta[0], meta[1], meta[2], "failed", bytes, downloadReasonText(reason));
                            }
                        } else {
                            emitDownloadStatus(meta[0], meta[1], meta[2], "failed", 0, "Download cancelled or removed");
                        }
                    } catch (Exception e) {
                        emitDownloadStatus(meta[0], meta[1], meta[2], "failed", 0, e.getMessage());
                    } finally {
                        if (c != null) c.close();
                    }
                }
            };
            IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(downloadReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(downloadReceiver, filter);
            }
        } catch (Exception ignored) {
        }

        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.setBackgroundColor(bgColor);
                webView.setHorizontalScrollBarEnabled(false);
                webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
                webView.addJavascriptInterface(new SonoraBridge(), "SonoraAndroid");
                WebSettings settings = webView.getSettings();
                settings.setMediaPlaybackRequiresUserGesture(false);
                settings.setDomStorageEnabled(true);
                settings.setUseWideViewPort(false);
                settings.setLoadWithOverviewMode(false);
                settings.setTextZoom(100);
                settings.setSupportZoom(false);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        try {
            if (localAudioServer != null) {
                localAudioServer.stop();
                localAudioServer = null;
            }
            if (audioStateReceiver != null) {
                unregisterReceiver(audioStateReceiver);
                audioStateReceiver = null;
            }
            if (mediaCmdReceiver != null) {
                unregisterReceiver(mediaCmdReceiver);
                mediaCmdReceiver = null;
            }
            if (downloadReceiver != null) {
                unregisterReceiver(downloadReceiver);
                downloadReceiver = null;
            }
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent == null) return;
        String action = intent.getAction();
        String js = null;
        if (SonoraMediaService.ACTION_TOGGLE.equals(action)) {
            js = "window.dispatchEvent(new CustomEvent('sonora-media', { detail: 'toggle' }))";
        } else if (SonoraMediaService.ACTION_PREV.equals(action)) {
            js = "window.dispatchEvent(new CustomEvent('sonora-media', { detail: 'prev' }))";
        } else if (SonoraMediaService.ACTION_NEXT.equals(action)) {
            js = "window.dispatchEvent(new CustomEvent('sonora-media', { detail: 'next' }))";
        }
        if (js != null) {
            try {
                WebView webView = getBridge().getWebView();
                if (webView != null) webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        // Only the live camera-cutout pill / media notification should show when exiting Sonora (no PiP window).
    }

    @Override
    public void onPause() {
        super.onPause();
        // Capacitor/BridgeActivity pauses WebView & JS timers in onPause(), which kills audio & YouTube IFrame playback!
        // Keep the WebView & timers alive while music is playing so background playback continues seamlessly.
        if (isMusicPlaying) {
            try {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.onResume();
                    webView.resumeTimers();
                }
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (isMusicPlaying) {
            try {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.onResume();
                    webView.resumeTimers();
                }
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
        View rootView = findViewById(android.R.id.content);
        if (rootView != null) {
            ViewCompat.requestApplyInsets(rootView);
        }
        try {
            audioStateReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null) return;
                    boolean playing = intent.getBooleanExtra("playing", false);
                    boolean buffering = intent.getBooleanExtra("buffering", false);
                    isMusicPlaying = playing || buffering;
                    try {
                        JSONObject obj = new JSONObject();
                        obj.put("playing", playing);
                        obj.put("buffering", buffering);
                        obj.put("ended", intent.getBooleanExtra("ended", false));
                        obj.put("error", intent.getBooleanExtra("error", false));
                        obj.put("time", intent.getDoubleExtra("time", 0.0));
                        obj.put("duration", intent.getDoubleExtra("duration", 0.0));
                        final String js = "window.dispatchEvent(new CustomEvent('sonora-native-audio', { detail: " + obj.toString() + " }))";
                        runOnUiThread(() -> {
                            try {
                                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                                if (wv != null) wv.evaluateJavascript(js, null);
                            } catch (Exception ignored) {
                            }
                        });
                    } catch (Exception ignored) {
                    }
                }
            };
            IntentFilter stFilter = new IntentFilter(SonoraMediaService.BROADCAST_AUDIO_STATE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(audioStateReceiver, stFilter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(audioStateReceiver, stFilter);
            }
        } catch (Exception ignored) {
        }

        try {
            mediaCmdReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    String cmd = intent != null ? intent.getStringExtra("cmd") : null;
                    if (cmd == null || cmd.isEmpty()) return;
                    final String js = "window.dispatchEvent(new CustomEvent('sonora-media', { detail: '" + cmd + "' }))";
                    runOnUiThread(() -> {
                        try {
                            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                            if (wv != null) wv.evaluateJavascript(js, null);
                        } catch (Exception ignored) {
                        }
                    });
                }
            };
            IntentFilter mediaFilter = new IntentFilter(SonoraMediaService.BROADCAST_MEDIA_CMD);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(mediaCmdReceiver, mediaFilter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(mediaCmdReceiver, mediaFilter);
            }
        } catch (Exception ignored) {
        }

        try {
            downloadReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
                    long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                    if (id == -1L) return;
                    String[] meta;
                    synchronized (activeDownloads) {
                        meta = activeDownloads.remove(id);
                    }
                    if (meta == null) return;
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm == null) return;
                    Cursor c = null;
                    try {
                        c = dm.query(new DownloadManager.Query().setFilterById(id));
                        if (c != null && c.moveToFirst()) {
                            int status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                            long bytes = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                            int reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                            if (status == DownloadManager.STATUS_SUCCESSFUL && bytes > 0) {
                                emitDownloadStatus(meta[0], meta[1], meta[2], "completed", bytes, "");
                            } else {
                                emitDownloadStatus(meta[0], meta[1], meta[2], "failed", bytes, downloadReasonText(reason));
                            }
                        } else {
                            emitDownloadStatus(meta[0], meta[1], meta[2], "failed", 0, "Download cancelled or removed");
                        }
                    } catch (Exception e) {
                        emitDownloadStatus(meta[0], meta[1], meta[2], "failed", 0, e.getMessage());
                    } finally {
                        if (c != null) c.close();
                    }
                }
            };
            IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(downloadReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(downloadReceiver, filter);
            }
        } catch (Exception ignored) {
        }

        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('sonora-pip', { detail: " + isInPictureInPictureMode + " }))",
                    null
                );
            }
        } catch (Exception ignored) {
        }
    }
}
