package app.sonora.music;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import java.io.File;
import java.io.FileInputStream;

public class SonoraMediaService extends Service {
    public static final String CHANNEL_ID = "sonora_live_capsule_v2";
    public static final int NOTIF_ID = 1001;
    public static final String ACTION_UPDATE = "app.sonora.music.ACTION_UPDATE";
    public static final String ACTION_PLAY_URL = "app.sonora.music.ACTION_PLAY_URL";
    public static final String ACTION_NATIVE_TOGGLE = "app.sonora.music.ACTION_NATIVE_TOGGLE";
    public static final String ACTION_NATIVE_PAUSE = "app.sonora.music.ACTION_NATIVE_PAUSE";
    public static final String ACTION_NATIVE_STOP_ENGINE = "app.sonora.music.ACTION_NATIVE_STOP_ENGINE";
    public static final String ACTION_NATIVE_SEEK = "app.sonora.music.ACTION_NATIVE_SEEK";
    public static final String ACTION_NATIVE_VOLUME = "app.sonora.music.ACTION_NATIVE_VOLUME";
    public static final String ACTION_STOP = "app.sonora.music.ACTION_STOP";
    public static final String ACTION_TOGGLE = "app.sonora.music.ACTION_TOGGLE";
    public static final String ACTION_PREV = "app.sonora.music.ACTION_PREV";
    public static final String ACTION_NEXT = "app.sonora.music.ACTION_NEXT";
    public static final String BROADCAST_MEDIA_CMD = "app.sonora.music.MEDIA_CMD";
    public static final String BROADCAST_AUDIO_STATE = "app.sonora.music.AUDIO_STATE";

    private String currentTitle = "Sonora";
    private String currentArtist = "Playing music";
    private boolean isPlaying = false;
    private boolean nativeMode = false;
    private boolean isPrepared = false;
    private int pendingSeekMs = 0;
    private float currentVolume = 0.9f;

    private void startForegroundCompat(Notification n) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private MediaSession mediaSession;
    private Bitmap appLargeIcon;
    private PowerManager.WakeLock wakeLock;
    private MediaPlayer mediaPlayer;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable progressRunnable;

    private final AudioManager.OnAudioFocusChangeListener focusListener = change -> {
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            if (nativeMode && mediaPlayer != null && mediaPlayer.isPlaying()) {
                try {
                    mediaPlayer.pause();
                    isPlaying = false;
                    updateWakeLock(false);
                    updateMediaSessionState();
                    refreshNotification();
                    emitAudioState(false, false, false, false);
                } catch (Exception ignored) {
                }
            }
        }
    };

    private void updateWakeLock(boolean active) {
        try {
            if (active) {
                if (wakeLock == null) {
                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                    if (pm != null) {
                        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Sonora::MediaWakeLock");
                        wakeLock.setReferenceCounted(false);
                    }
                }
                if (wakeLock != null && !wakeLock.isHeld()) {
                    wakeLock.acquire(4 * 60 * 60 * 1000L);
                }
            } else if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    private boolean requestAudioFocus() {
        try {
            if (audioManager == null) {
                audioManager = (AudioManager) getSystemService(AUDIO_SERVICE);
            }
            if (audioManager == null) return true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (audioFocusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build();
                    audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(attrs)
                        .setOnAudioFocusChangeListener(focusListener)
                        .setWillPauseWhenDucked(false)
                        .build();
                }
                return audioManager.requestAudioFocus(audioFocusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
        } catch (Exception ignored) {
        }
        return true;
    }

    private void abandonAudioFocus() {
        try {
            if (audioManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
            }
        } catch (Exception ignored) {
        }
    }

    private void releasePlayer() {
        stopProgressTicker();
        isPrepared = false;
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
    }

    private void startProgressTicker() {
        stopProgressTicker();
        progressRunnable = new Runnable() {
            @Override
            public void run() {
                if (nativeMode && mediaPlayer != null && isPrepared) {
                    try {
                        emitAudioState(mediaPlayer.isPlaying(), false, false, false);
                    } catch (Exception ignored) {
                    }
                    handler.postDelayed(this, 400);
                }
            }
        };
        handler.postDelayed(progressRunnable, 400);
    }

    private void stopProgressTicker() {
        if (progressRunnable != null) {
            handler.removeCallbacks(progressRunnable);
            progressRunnable = null;
        }
    }

    private void emitAudioState(boolean playing, boolean buffering, boolean ended, boolean error) {
        double time = 0;
        double dur = 0;
        if (mediaPlayer != null && isPrepared) {
            try {
                time = mediaPlayer.getCurrentPosition() / 1000.0;
                dur = mediaPlayer.getDuration() / 1000.0;
            } catch (Exception ignored) {
            }
        }
        Intent bc = new Intent(BROADCAST_AUDIO_STATE);
        bc.setPackage(getPackageName());
        bc.putExtra("playing", playing);
        bc.putExtra("buffering", buffering);
        bc.putExtra("ended", ended);
        bc.putExtra("error", error);
        bc.putExtra("time", time);
        bc.putExtra("duration", dur > 0 ? dur : 0);
        sendBroadcast(bc);
    }

    private void playNativeUrl(String url, String title, String artist, int startMs) {
        if (url == null || url.isEmpty()) return;
        if (title != null && !title.isEmpty()) currentTitle = title;
        if (artist != null && !artist.isEmpty()) currentArtist = artist;
        nativeMode = true;
        isPlaying = true;
        pendingSeekMs = Math.max(0, startMs);
        releasePlayer();
        requestAudioFocus();
        updateWakeLock(true);
        updateMediaSessionState();
        startForegroundCompat(buildNotification());
        emitAudioState(true, true, false, false);

        try {
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            );
            mediaPlayer.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mediaPlayer.setVolume(currentVolume, currentVolume);
            if (url.startsWith("file://")) {
                File f = new File(url.substring("file://".length()));
                try (FileInputStream fis = new FileInputStream(f)) {
                    mediaPlayer.setDataSource(fis.getFD());
                }
            } else {
                mediaPlayer.setDataSource(url);
            }
            mediaPlayer.setOnPreparedListener(mp -> {
                isPrepared = true;
                mp.setVolume(currentVolume, currentVolume);
                if (pendingSeekMs > 0) {
                    try { mp.seekTo(pendingSeekMs); } catch (Exception ignored) { }
                    pendingSeekMs = 0;
                }
                mp.start();
                isPlaying = true;
                updateWakeLock(true);
                updateMediaSessionState();
                refreshNotification();
                emitAudioState(true, false, false, false);
                startProgressTicker();
            });
            mediaPlayer.setOnCompletionListener(mp -> {
                stopProgressTicker();
                isPlaying = false;
                updateMediaSessionState();
                refreshNotification();
                emitAudioState(false, false, true, false);
            });
            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                stopProgressTicker();
                isPrepared = false;
                isPlaying = false;
                updateWakeLock(false);
                updateMediaSessionState();
                refreshNotification();
                emitAudioState(false, false, false, true);
                return true;
            });
            mediaPlayer.prepareAsync();
        } catch (Exception e) {
            isPrepared = false;
            isPlaying = false;
            updateWakeLock(false);
            emitAudioState(false, false, false, true);
        }
    }

    private void toggleNativePlay() {
        if (!nativeMode || mediaPlayer == null || !isPrepared) {
            dispatchToApp("toggle");
            return;
        }
        try {
            if (mediaPlayer.isPlaying()) {
                mediaPlayer.pause();
                isPlaying = false;
                stopProgressTicker();
                updateWakeLock(false);
            } else {
                requestAudioFocus();
                mediaPlayer.start();
                isPlaying = true;
                updateWakeLock(true);
                startProgressTicker();
            }
            updateMediaSessionState();
            refreshNotification();
            emitAudioState(isPlaying, false, false, false);
        } catch (Exception ignored) {
        }
    }

    private void playNative() {
        if (!nativeMode || mediaPlayer == null || !isPrepared) {
            dispatchToApp("toggle");
            return;
        }
        try {
            if (!mediaPlayer.isPlaying()) {
                requestAudioFocus();
                mediaPlayer.start();
                isPlaying = true;
                updateWakeLock(true);
                startProgressTicker();
                updateMediaSessionState();
                refreshNotification();
                emitAudioState(true, false, false, false);
            }
        } catch (Exception ignored) {
        }
    }

    private void pauseNative() {
        if (!nativeMode || mediaPlayer == null || !isPrepared) return;
        try {
            if (mediaPlayer.isPlaying()) mediaPlayer.pause();
            isPlaying = false;
            stopProgressTicker();
            updateWakeLock(false);
            updateMediaSessionState();
            refreshNotification();
            emitAudioState(false, false, false, false);
        } catch (Exception ignored) {
        }
    }

    private void refreshNotification() {
        try {
            NotificationManager mgr = getSystemService(NotificationManager.class);
            if (mgr != null) mgr.notify(NOTIF_ID, buildNotification());
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        initMediaSession();
        try {
            appLargeIcon = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
        } catch (Exception ignored) {
        }
    }

    private void initMediaSession() {
        mediaSession = new MediaSession(this, "SonoraMediaSession");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                if (nativeMode) playNative();
                else dispatchToApp("toggle");
            }

            @Override
            public void onPause() {
                if (nativeMode) pauseNative();
                else dispatchToApp("toggle");
            }

            @Override
            public void onSkipToNext() {
                dispatchToApp("next");
            }

            @Override
            public void onSkipToPrevious() {
                dispatchToApp("prev");
            }

            @Override
            public void onSeekTo(long pos) {
                if (nativeMode && mediaPlayer != null && isPrepared) {
                    try {
                        mediaPlayer.seekTo((int) Math.max(0, pos));
                        emitAudioState(mediaPlayer.isPlaying(), false, false, false);
                    } catch (Exception ignored) {
                    }
                }
            }
        });
        mediaSession.setActive(true);
    }

    private void dispatchToApp(String cmd) {
        Intent bc = new Intent(BROADCAST_MEDIA_CMD);
        bc.setPackage(getPackageName());
        bc.putExtra("cmd", cmd);
        sendBroadcast(bc);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Live Now Playing Capsule",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            ch.setDescription("Live status-bar pill and media controls when Sonora is playing");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.enableLights(false);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager mgr = getSystemService(NotificationManager.class);
            if (mgr != null) mgr.createNotificationChannel(ch);
        }
    }

    private void updateMediaSessionState() {
        if (mediaSession == null) return;
        MediaMetadata.Builder meta = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "Sonora");
        if (nativeMode && mediaPlayer != null && isPrepared) {
            try {
                long d = mediaPlayer.getDuration();
                if (d > 0) meta.putLong(MediaMetadata.METADATA_KEY_DURATION, d);
            } catch (Exception ignored) {
            }
        }
        if (appLargeIcon != null) {
            meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, appLargeIcon);
        }
        mediaSession.setMetadata(meta.build());

        long pos = PlaybackState.PLAYBACK_POSITION_UNKNOWN;
        if (nativeMode && mediaPlayer != null && isPrepared) {
            try {
                pos = mediaPlayer.getCurrentPosition();
            } catch (Exception ignored) {
            }
        }

        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_SEEK_TO;
        PlaybackState state = new PlaybackState.Builder()
            .setActions(actions)
            .setState(
                isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                pos,
                isPlaying ? 1.0f : 0.0f
            )
            .build();
        mediaSession.setPlaybackState(state);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            nativeMode = false;
            releasePlayer();
            abandonAudioFocus();
            updateWakeLock(false);
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_PLAY_URL.equals(action)) {
            playNativeUrl(
                intent.getStringExtra("url"),
                intent.getStringExtra("title"),
                intent.getStringExtra("artist"),
                intent.getIntExtra("startMs", 0)
            );
        } else if (ACTION_NATIVE_TOGGLE.equals(action)) {
            toggleNativePlay();
        } else if (ACTION_NATIVE_PAUSE.equals(action)) {
            pauseNative();
        } else if (ACTION_NATIVE_STOP_ENGINE.equals(action)) {
            nativeMode = false;
            releasePlayer();
        } else if (ACTION_NATIVE_SEEK.equals(action)) {
            int ms = intent.getIntExtra("ms", 0);
            if (nativeMode && mediaPlayer != null && isPrepared) {
                try {
                    mediaPlayer.seekTo(Math.max(0, ms));
                    emitAudioState(mediaPlayer.isPlaying(), false, false, false);
                } catch (Exception ignored) {
                }
            }
        } else if (ACTION_NATIVE_VOLUME.equals(action)) {
            float v = intent.getFloatExtra("vol", 0.9f);
            currentVolume = Math.max(0f, Math.min(1f, v));
            if (mediaPlayer != null) {
                try {
                    mediaPlayer.setVolume(currentVolume, currentVolume);
                } catch (Exception ignored) {
                }
            }
        } else if (ACTION_UPDATE.equals(action)) {
            String t = intent.getStringExtra("title");
            String a = intent.getStringExtra("artist");
            if (t != null && !t.isEmpty()) currentTitle = t;
            if (a != null && !a.isEmpty()) currentArtist = a;
            if (!nativeMode) {
                isPlaying = intent.getBooleanExtra("playing", true);
                updateWakeLock(isPlaying);
            }
            updateMediaSessionState();
            startForegroundCompat(buildNotification());
        } else if (ACTION_TOGGLE.equals(action)) {
            if (nativeMode) toggleNativePlay();
            else dispatchToApp("toggle");
        } else if (ACTION_PREV.equals(action)) {
            dispatchToApp("prev");
        } else if (ACTION_NEXT.equals(action)) {
            dispatchToApp("next");
        }
        return START_STICKY;
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(
            this, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevPi = PendingIntent.getService(
            this, 1, new Intent(this, SonoraMediaService.class).setAction(ACTION_PREV),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent togglePi = PendingIntent.getService(
            this, 2, new Intent(this, SonoraMediaService.class).setAction(ACTION_TOGGLE),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent nextPi = PendingIntent.getService(
            this, 3, new Intent(this, SonoraMediaService.class).setAction(ACTION_NEXT),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String safeTitle = currentTitle == null || currentTitle.isEmpty() ? "Sonora" : currentTitle;
        String shortLabel = safeTitle.length() > 14 ? safeTitle.substring(0, 13).trim() + "…" : safeTitle;
        if (!isPlaying) shortLabel = "Paused";

        Notification.MediaStyle mediaStyle = new Notification.MediaStyle()
            .setMediaSession(mediaSession.getSessionToken())
            .setShowActionsInCompactView(0, 1, 2);

        Notification.Builder builder = new Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_sonora_stat)
            .setColor(0xFFF43F5E)
            .setColorized(false)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            .setSubText(isPlaying ? "Playing" : "Paused")
            .setContentIntent(openPi)
            .setOngoing(isPlaying)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setStyle(mediaStyle)
            .addAction(new Notification.Action.Builder(
                android.R.drawable.ic_media_previous, "Previous", prevPi).build())
            .addAction(new Notification.Action.Builder(
                isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                isPlaying ? "Pause" : "Play", togglePi).build())
            .addAction(new Notification.Action.Builder(
                android.R.drawable.ic_media_next, "Next", nextPi).build());

        if (appLargeIcon != null) {
            builder.setLargeIcon(appLargeIcon);
        }

        if (Build.VERSION.SDK_INT >= 36) {
            try {
                builder.setShortCriticalText(shortLabel);
                builder.setRequestPromotedOngoing(true);
            } catch (Throwable ignored) {
            }
        }

        return builder.build();
    }

    @Override
    public void onDestroy() {
        releasePlayer();
        abandonAudioFocus();
        updateWakeLock(false);
        try {
            if (mediaSession != null) {
                mediaSession.setActive(false);
                mediaSession.release();
                mediaSession = null;
            }
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
