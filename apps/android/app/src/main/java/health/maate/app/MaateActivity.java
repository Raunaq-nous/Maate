package health.maate.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** The app icon: opens Maate, or first asks which one */
public class MaateActivity extends LauncherActivity {

    static String address(Context c) {
        return c.getSharedPreferences("maate", MODE_PRIVATE).getString("address", null);
    }

    static void keep(Context c, String address) {
        c.getSharedPreferences("maate", MODE_PRIVATE).edit().putString("address", address).apply();
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (address(this) == null && !isFinishing()) {
            startActivity(new Intent(this, AddressActivity.class));
            finish();
        }
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        return address(this) != null;
    }

    @Override
    protected Uri getLaunchingUrl() {
        return Uri.parse(address(this) + "/dashboard");
    }
}
