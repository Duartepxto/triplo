package app.triplo;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Map;

/** Shows the app that comes inside the APK. The only thing it adds is the camera. */
public class Main extends Activity {
    /** Set aside by Android for apps to serve their own files. Nothing goes out to the network. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final Map<String, String> TYPES = Map.of(
        "html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "woff2", "font/woff2", "svg", "image/svg+xml");

    private WebView web;
    private PermissionRequest asking;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        // One screen, laid out for the usual letter size.
        settings.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return file(request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                boolean camera = request.getResources().length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(request.getResources()[0]);
                if (!camera || !HOST.equals(request.getOrigin().getHost())) {
                    request.deny();
                } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(request.getResources());
                } else {
                    asking = request;
                    requestPermissions(new String[] {Manifest.permission.CAMERA}, 1);
                }
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                asking = null;
            }
        });
        setContentView(web);
        if (saved == null || web.restoreState(saved) == null) web.loadUrl("https://" + HOST + "/index.html");
    }

    private WebResourceResponse file(WebResourceRequest request) {
        String path = request.getUrl().getPath();
        if (HOST.equals(request.getUrl().getHost()) && path != null) {
            try {
                String type = TYPES.getOrDefault(path.substring(path.lastIndexOf('.') + 1), "application/octet-stream");
                return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, getAssets().open("web" + path));
            } catch (IOException missing) {
                // Answered below, like anything else that is not ours.
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Map.of(), new ByteArrayInputStream(new byte[0]));
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (asking == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) asking.grant(asking.getResources());
        else asking.deny();
        asking = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }
}
