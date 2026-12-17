package ro.casasmart.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Casa Smart – interfața (HTML/JS din assets/www) rulează într-un WebView.
 * Puntea Java face cererile HTTPS către Tuya Cloud (fără restricții CORS) și semnătura HMAC.
 */
public class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/www/index.html";
    private WebView web;
    private final ExecutorService pool = Executors.newFixedThreadPool(4);

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0F1115);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url.startsWith("file:///android_asset/")) return false;
                // linkurile externe se deschid în browser, nu în aplicație
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) { }
                return true;
            }
        });
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(START_URL);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onAndroidBack ? !!window.onAndroidBack() : false",
            new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String handled) {
                    if (!"true".equals(handled)) finish();
                }
            });
    }

    @Override
    protected void onDestroy() {
        pool.shutdownNow();
        if (web != null) {
            web.removeJavascriptInterface("AndroidBridge");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (byte x : b) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    private static String readAll(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        return out.toString("UTF-8");
    }

    /** Expusă în JavaScript ca window.AndroidBridge. */
    public class Bridge {
        @JavascriptInterface
        public String sha256(String s) {
            try {
                return hex(MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8")));
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }

        @JavascriptInterface
        public String hmac(String key, String s) {
            try {
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(key.getBytes("UTF-8"), "HmacSHA256"));
                return hex(mac.doFinal(s.getBytes("UTF-8")));
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }

        @JavascriptInterface
        public String uuid() {
            return UUID.randomUUID().toString();
        }

        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        /** Cerere HTTPS asincronă; rezultatul vine în window.__httpCb(id, status, text). */
        @JavascriptInterface
        public void http(final String id, final String method, final String url,
                         final String headersJson, final String body) {
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    int status;
                    String text;
                    HttpURLConnection c = null;
                    try {
                        if (!url.startsWith("https://")) throw new IllegalArgumentException("Doar HTTPS");
                        c = (HttpURLConnection) new URL(url).openConnection();
                        c.setRequestMethod(method);
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(20000);
                        JSONObject h = new JSONObject(headersJson == null ? "{}" : headersJson);
                        Iterator<String> it = h.keys();
                        while (it.hasNext()) {
                            String k = it.next();
                            c.setRequestProperty(k, h.getString(k));
                        }
                        if ("POST".equals(method) || "PUT".equals(method)) {
                            byte[] data = (body == null ? "" : body).getBytes("UTF-8");
                            c.setDoOutput(true);
                            c.setFixedLengthStreamingMode(data.length);
                            OutputStream os = c.getOutputStream();
                            os.write(data);
                            os.close();
                        }
                        status = c.getResponseCode();
                        text = readAll(status >= 400 ? c.getErrorStream() : c.getInputStream());
                    } catch (Exception e) {
                        status = -1;
                        text = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                    } finally {
                        if (c != null) c.disconnect();
                    }
                    final String js = "window.__httpCb && window.__httpCb(" + JSONObject.quote(id) + ","
                        + status + "," + JSONObject.quote(text) + ")";
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            });
        }
    }
}
