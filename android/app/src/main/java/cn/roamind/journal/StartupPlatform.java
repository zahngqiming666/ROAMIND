package cn.roamind.journal;

import android.app.Activity;
import android.os.Build;

/** API 31 symbols stay behind the platform guard; Android 10 uses the same opaque window. */
final class StartupPlatform {
    static void install(Activity activity){if(Build.VERSION.SDK_INT>=31)Api31.install(activity);}
    private static final class Api31 {
        static void install(Activity activity){activity.getSplashScreen().setOnExitAnimationListener(view->view.remove());}
    }
}
