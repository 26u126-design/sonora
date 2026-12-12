package app.sonora.music;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.getcapacitor.CapacitorWebView;

/**
 * Custom CapacitorWebView that keeps Chromium's media pipeline and timers alive
 * when the app is backgrounded or the screen turns off while music/video is playing.
 * Mirrors the approach used by NouTube (onWindowVisibilityChanged -> View.VISIBLE).
 */
public class SonoraWebView extends CapacitorWebView {
    private static volatile boolean keepAliveInBackground = false;

    public static void setKeepAliveInBackground(boolean keepAlive) {
        keepAliveInBackground = keepAlive;
    }

    public static boolean isKeepAliveInBackground() {
        return keepAliveInBackground;
    }

    public SonoraWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        if (keepAliveInBackground && (visibility == View.GONE || visibility == View.INVISIBLE)) {
            super.onWindowVisibilityChanged(View.VISIBLE);
            return;
        }
        super.onWindowVisibilityChanged(visibility);
    }

    @Override
    public void dispatchWindowVisibilityChanged(int visibility) {
        if (keepAliveInBackground && (visibility == View.GONE || visibility == View.INVISIBLE)) {
            super.dispatchWindowVisibilityChanged(View.VISIBLE);
            return;
        }
        super.dispatchWindowVisibilityChanged(visibility);
    }
}
