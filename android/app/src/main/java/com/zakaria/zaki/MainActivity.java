package com.zakaria.zaki;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

/**
 * ZAKI native shell.
 *
 * Android 13+ requires the POST_NOTIFICATIONS runtime permission. The web layer
 * is hosted remotely, so we request the permission directly from the phone here
 * (and expose a small JS bridge) instead of relying on WebView notifications.
 */
public class MainActivity extends BridgeActivity {

    private static final int REQUEST_NOTIFICATIONS = 7311;
    private static final String PREFS = "zaki_native";
    private static final String PREF_ASKED = "notif_asked_v1";
    private static final String PREF_HARD_DENIED = "notif_hard_denied";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.addJavascriptInterface(new ZakiNativeBridge(), "ZakiNative");
            maybeAskForNotifications(webView);
        }
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    private void maybeAskForNotifications(final WebView webView) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || hasNotificationPermission()) {
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (prefs.getBoolean(PREF_ASKED, false)) {
            return;
        }
        prefs.edit().putBoolean(PREF_ASKED, true).apply();

        webView.postDelayed(new Runnable() {
            @Override
            public void run() {
                requestNotifications();
            }
        }, 1600);
    }

    private void requestNotifications() {
        if (hasNotificationPermission()) {
            sendPermissionResult("granted");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            sendPermissionResult("granted");
            return;
        }
        ActivityCompat.requestPermissions(
            this,
            new String[] { Manifest.permission.POST_NOTIFICATIONS },
            REQUEST_NOTIFICATIONS
        );
    }

    private void sendPermissionResult(final String state) {
        if (getBridge() == null) {
            return;
        }
        final WebView webView = getBridge().getWebView();
        if (webView == null) {
            return;
        }
        final String safe = "granted".equals(state) ? "granted" : "denied";
        webView.post(new Runnable() {
            @Override
            public void run() {
                webView.evaluateJavascript(
                    "window.__zakiNativePermission&&window.__zakiNativePermission('" + safe + "');",
                    null
                );
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_NOTIFICATIONS) {
            boolean granted = grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;

            boolean hardDenied = false;
            if (!granted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                hardDenied = !ActivityCompat.shouldShowRequestPermissionRationale(
                    this,
                    Manifest.permission.POST_NOTIFICATIONS
                );
            }
            getSharedPreferences(PREFS, MODE_PRIVATE)
                .edit()
                .putBoolean(PREF_HARD_DENIED, hardDenied)
                .apply();

            sendPermissionResult(granted ? "granted" : "denied");
        }
    }

    private class ZakiNativeBridge {

        @JavascriptInterface
        public String getNotificationPermission() {
            if (hasNotificationPermission()) {
                return "granted";
            }
            boolean hardDenied = getSharedPreferences(PREFS, MODE_PRIVATE)
                .getBoolean(PREF_HARD_DENIED, false);
            return hardDenied ? "denied" : "prompt";
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    requestNotifications();
                }
            });
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    try {
                        startActivity(intent);
                    } catch (Exception firstError) {
                        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        fallback.setData(Uri.parse("package:" + getPackageName()));
                        try {
                            startActivity(fallback);
                        } catch (Exception secondError) {
                            // Nothing else we can do here.
                        }
                    }
                }
            });
        }
    }
}
