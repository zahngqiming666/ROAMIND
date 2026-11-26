package cn.roamind.journal;

import android.os.Build;
import android.view.Window;

/** Intercept system Back only while this window has an internal destination to return to. */
final class WindowBack {
    private Runnable unregister;

    void update(Window window, boolean intercept, Runnable action) {
        if (!intercept) {
            clear();
        } else if (Build.VERSION.SDK_INT >= 33 && unregister == null && window != null) {
            unregister = Api33.register(window, action);
        }
    }

    void clear() {
        if (unregister != null) {
            unregister.run();
            unregister = null;
        }
    }

    // Keep the API 33 class references out of callers running on API 26–32.
    @android.annotation.TargetApi(33)
    private static final class Api33 {
        static Runnable register(Window window, Runnable action) {
            android.window.OnBackInvokedDispatcher dispatcher = window.getOnBackInvokedDispatcher();
            android.window.OnBackInvokedCallback callback = action::run;
            dispatcher.registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback);
            return () -> dispatcher.unregisterOnBackInvokedCallback(callback);
        }
    }
}
