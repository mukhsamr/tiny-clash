package id.amrullah.tinyclash;

import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

import java.io.InputStreamReader;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "AndroidUpdate")
public class AndroidUpdatePlugin extends Plugin {
    @PluginMethod
    public void check(PluginCall call) {
        ConnectivityManager network = getContext().getSystemService(ConnectivityManager.class);
        NetworkCapabilities capabilities = network.getNetworkCapabilities(network.getActiveNetwork());
        if (capabilities == null || !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
            call.resolve(new JSObject().put("offline", true));
            return;
        }
        new Thread(() -> {
            try {
                JSONObject policy = readUpdatePolicy();
                long minimumVersion = policy.getLong("minimumVersionCode");
                if (minimumVersion < 0) throw new IllegalArgumentException();
                JSObject result = new JSObject();
                if (BuildConfig.VERSION_CODE < minimumVersion) {
                    Uri download = Uri.parse(policy.getString("downloadUrl"));
                    if (!"https".equals(download.getScheme()) || download.getHost() == null ||
                            download.getUserInfo() != null) throw new IllegalArgumentException();
                    result.put("downloadUrl", download.toString());
                }
                call.resolve(result);
            } catch (Exception unavailable) {
                call.reject("Could not check the app version.");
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

}
