package id.amrullah.tinyclash;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import androidx.appcompat.app.AlertDialog;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

import java.io.InputStreamReader;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

public class MainActivity extends BridgeActivity {
    private AlertDialog updateDialog;
    private boolean checkingUpdate;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getBridge() != null) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(getBridge().getWebView(), true);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onResume() {
        super.onResume();
        checkForUpdate();
    }

    @Override
    public void onDestroy() {
        if (updateDialog != null) updateDialog.dismiss();
        super.onDestroy();
    }

    private void checkForUpdate() {
        if (checkingUpdate || isFinishing() || isDestroyed()) return;
        checkingUpdate = true;
        showUpdateDialog(R.string.update_checking, 0, null);
        new Thread(() -> {
            try {
                JSONObject policy = readUpdatePolicy();
                long minimumVersion = policy.getLong("minimumVersionCode");
                if (minimumVersion < 0) throw new IllegalArgumentException();
                Uri download = null;
                if (BuildConfig.VERSION_CODE < minimumVersion) {
                    download = Uri.parse(policy.getString("downloadUrl"));
                    if (!"https".equals(download.getScheme()) || download.getHost() == null ||
                            download.getUserInfo() != null) throw new IllegalArgumentException();
                }
                Uri requiredDownload = download;
                runOnUiThread(() -> finishUpdateCheck(requiredDownload, true));
            } catch (Exception unavailable) {
                runOnUiThread(() -> finishUpdateCheck(null, false));
            }
        }, "apk-update-check").start();
    }

    private JSONObject readUpdatePolicy() throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(BuildConfig.UPDATE_ENDPOINT).openConnection();
        connection.setConnectTimeout(5000);
        connection.setReadTimeout(5000);
        connection.setUseCaches(false);
        connection.setInstanceFollowRedirects(false);
        try {
            if (connection.getResponseCode() != 200) throw new IllegalStateException();
            try (InputStreamReader reader = new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8)) {
                StringBuilder body = new StringBuilder();
                char[] buffer = new char[1024];
                int length;
                while ((length = reader.read(buffer)) != -1) {
                    body.append(buffer, 0, length);
                    if (body.length() > 4096) throw new IllegalStateException();
                }
                return new JSONObject(body.toString());
            }
        } finally {
            connection.disconnect();
        }
    }

    private void finishUpdateCheck(Uri download, boolean verified) {
        checkingUpdate = false;
        if (isFinishing() || isDestroyed()) return;
        if (!verified) {
            showUpdateDialog(R.string.update_check_failed, R.string.update_retry, this::checkForUpdate);
        } else if (download != null) {
            showUpdateDialog(R.string.update_required, R.string.update_now, () -> openUpdate(download));
        } else {
            updateDialog.dismiss();
            updateDialog = null;
            getBridge().getWebView().setVisibility(View.VISIBLE);
        }
    }

    private void showUpdateDialog(int message, int button, Runnable action) {
        getBridge().getWebView().setVisibility(View.INVISIBLE);
        if (updateDialog != null) updateDialog.dismiss();
        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setTitle(R.string.app_name)
                .setMessage(message)
                .setCancelable(false);
        if (button != 0) builder.setPositiveButton(button, null);
        updateDialog = builder.show();
        if (button != 0) {
            updateDialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> action.run());
        }
    }

    private void openUpdate(Uri download) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, download));
        } catch (ActivityNotFoundException unavailable) {
            showUpdateDialog(R.string.update_open_failed, R.string.update_retry, this::checkForUpdate);
        }
    }
}
