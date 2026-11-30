package com.stockmap.vms;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Conteneur WebView sécurisé hors-ligne pour StockMap v4.0.0.
 * - Intègre le scanner natif CameraX + Google ML Kit via VMSAndroid.openNativeScanner()
 * - Expose VMSAndroid.saveFile (export JSON/CSV/SVG via Android SAF) & printLabels
 * - Adapte la barre système au thème clair/sombre Apple
 */
public class MainActivity extends AppCompatActivity {

    private static final String APP_SCHEME = "https";
    private static final String APP_HOST = "vms.local";
    private static final String APP_ORIGIN = "https://vms.local";
    private static final String START_URL = APP_ORIGIN + "/index.html";

    private static final int REQ_CAMERA = 1001;
    private static final int REQ_FILE_CHOOSER = 1002;
    private static final int REQ_CREATE_DOCUMENT = 1003;
    private static final int REQ_NATIVE_SCANNER = 1004;
    private static final int MAX_EXPORT_BYTES = 5 * 1024 * 1024;

    private static final Map<String, AssetSpec> ALLOWED_ASSETS;
    private static final Map<String, String> SECURITY_HEADERS;

    static {
        Map<String, AssetSpec> assets = new HashMap<>();
        assets.put("/", new AssetSpec("www/index.html", "text/html"));
        assets.put("/index.html", new AssetSpec("www/index.html", "text/html"));
        assets.put("/css/theme.css", new AssetSpec("www/css/theme.css", "text/css"));
        assets.put("/css/components.css", new AssetSpec("www/css/components.css", "text/css"));
        assets.put("/js/barcode.js", new AssetSpec("www/js/barcode.js", "application/javascript"));
        assets.put("/js/store.js", new AssetSpec("www/js/store.js", "application/javascript"));
        assets.put("/js/map3d.js", new AssetSpec("www/js/map3d.js", "application/javascript"));
        assets.put("/js/app.js", new AssetSpec("www/js/app.js", "application/javascript"));
        assets.put("/js/init.js", new AssetSpec("www/js/init.js", "application/javascript"));
        ALLOWED_ASSETS = Collections.unmodifiableMap(assets);

        Map<String, String> headers = new HashMap<>();
        headers.put(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                + "img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; "
                + "font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self';"
        );
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Referrer-Policy", "no-referrer");
        headers.put("Cross-Origin-Resource-Policy", "same-origin");
        SECURITY_HEADERS = Collections.unmodifiableMap(headers);
    }

    private static final class AssetSpec {
        final String assetPath;
        final String mimeType;

        AssetSpec(String assetPath, String mimeType) {
            this.assetPath = assetPath;
            this.mimeType = mimeType;
        }
    }

    private WebView webView;
    private PermissionRequest pendingWebPermission;
    private ValueCallback<Uri[]> fileUploadCallback;
    private byte[] pendingExportBytes;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(false);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setGeolocationEnabled(false);
        settings.setSaveFormData(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.addJavascriptInterface(new VMSAndroidBridge(), "VMSAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null
                    && APP_SCHEME.equalsIgnoreCase(uri.getScheme())
                    && APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null
                    || !APP_SCHEME.equalsIgnoreCase(uri.getScheme())
                    || !APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    return blockedResponse();
                }

                String path = uri.getPath();
                if (path == null || path.isEmpty()) {
                    path = "/index.html";
                }

                AssetSpec spec = ALLOWED_ASSETS.get(path);
                if (spec == null) {
                    return blockedResponse();
                }

                try {
                    InputStream stream = getAssets().open(spec.assetPath);
                    return new WebResourceResponse(
                        spec.mimeType,
                        "UTF-8",
                        200,
                        "OK",
                        SECURITY_HEADERS,
                        stream
                    );
                } catch (IOException e) {
                    return blockedResponse();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    Uri origin = request.getOrigin();
                    if (origin == null
                        || !APP_SCHEME.equalsIgnoreCase(origin.getScheme())
                        || !APP_HOST.equalsIgnoreCase(origin.getHost())) {
                        request.deny();
                        return;
                    }

                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            if (checkSelfPermission(Manifest.permission.CAMERA)
                                == PackageManager.PERMISSION_GRANTED) {
                                request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                            } else {
                                if (pendingWebPermission != null) {
                                    pendingWebPermission.deny();
                                }
                                pendingWebPermission = request;
                                requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                            }
                            return;
                        }
                    }
                    request.deny();
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingWebPermission == request) {
                    pendingWebPermission = null;
                }
            }

            @Override
            public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                if (fileUploadCallback != null) {
                    fileUploadCallback.onReceiveValue(null);
                }
                fileUploadCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String mimeType = "*/*";
                if (fileChooserParams != null
                    && fileChooserParams.getAcceptTypes() != null
                    && fileChooserParams.getAcceptTypes().length > 0
                    && fileChooserParams.getAcceptTypes()[0] != null
                    && !fileChooserParams.getAcceptTypes()[0].trim().isEmpty()) {
                    String first = fileChooserParams.getAcceptTypes()[0].trim();
                    if (first.startsWith("image/")) {
                        mimeType = "image/*";
                    }
                }
                intent.setType(mimeType);

                try {
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    fileUploadCallback = null;
                    return false;
                }
            }
        });

        webView.loadUrl(START_URL);
    }

    private WebResourceResponse blockedResponse() {
        return new WebResourceResponse(
            "text/plain",
            "UTF-8",
            404,
            "Not Found",
            SECURITY_HEADERS,
            new ByteArrayInputStream(new byte[0])
        );
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA && pendingWebPermission != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                pendingWebPermission.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                pendingWebPermission.deny();
                Toast.makeText(this, "Autorisation caméra refusée.", Toast.LENGTH_SHORT).show();
            }
            pendingWebPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_NATIVE_SCANNER) {
            if (resultCode == RESULT_OK && data != null && webView != null) {
                String code = data.getStringExtra(BarcodeScannerActivity.EXTRA_CODE);
                String format = data.getStringExtra(BarcodeScannerActivity.EXTRA_FORMAT);
                if (code != null && !code.isEmpty()) {
                    String jsCode = JSONObject.quote(code);
                    String jsFmt = JSONObject.quote(format != null ? format : "BARCODE");
                    webView.evaluateJavascript(
                        "window.__onNativeBarcodeScanned && window.__onNativeBarcodeScanned(" + jsCode + "," + jsFmt + ");",
                        null
                    );
                }
            }
            return;
        }

        if (requestCode == REQ_FILE_CHOOSER) {
            if (fileUploadCallback != null) {
                Uri[] results = null;
                if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
                fileUploadCallback.onReceiveValue(results);
                fileUploadCallback = null;
            }
            return;
        }

        if (requestCode == REQ_CREATE_DOCUMENT) {
            byte[] bytes = pendingExportBytes;
            pendingExportBytes = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null && bytes != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                    if (out != null) {
                        out.write(bytes);
                        out.flush();
                        Toast.makeText(this, "Fichier exporté.", Toast.LENGTH_SHORT).show();
                    }
                } catch (IOException e) {
                    Toast.makeText(this, "Erreur lors de l'enregistrement.", Toast.LENGTH_SHORT).show();
                }
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (pendingWebPermission != null) {
            pendingWebPermission.deny();
            pendingWebPermission = null;
        }
        if (fileUploadCallback != null) {
            fileUploadCallback.onReceiveValue(null);
            fileUploadCallback = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private final class VMSAndroidBridge {

        @JavascriptInterface
        public boolean hasNativeScanner() {
            return true;
        }

        @JavascriptInterface
        public void openNativeScanner() {
            runOnUiThread(() -> {
                Intent intent = new Intent(MainActivity.this, BarcodeScannerActivity.class);
                startActivityForResult(intent, REQ_NATIVE_SCANNER);
            });
        }

        @JavascriptInterface
        public void setSystemBarTheme(final boolean isDark) {
            runOnUiThread(() -> {
                Window window = getWindow();
                if (window == null) return;
                window.setStatusBarColor(isDark ? Color.parseColor("#000000") : Color.parseColor("#F2F2F7"));
                window.setNavigationBarColor(isDark ? Color.parseColor("#1C1C1E") : Color.parseColor("#FFFFFF"));
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    View decor = window.getDecorView();
                    int flags = decor.getSystemUiVisibility();
                    if (isDark) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    else flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    decor.setSystemUiVisibility(flags);
                }
            });
        }

        @JavascriptInterface
        public void printLabels() {
            runOnUiThread(() -> {
                if (webView == null) return;
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                if (pm == null) {
                    Toast.makeText(MainActivity.this, "Service d'impression indisponible.", Toast.LENGTH_SHORT).show();
                    return;
                }
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter("StockMap_Etiquettes");
                pm.print("StockMap · Étiquettes", adapter, new PrintAttributes.Builder().build());
            });
        }

        @JavascriptInterface
        public void saveFile(String filename, String mimeType, String content) {
            if (content == null) return;
            final byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_EXPORT_BYTES) return;

            String safeName = (filename == null ? "export.json" : filename)
                .replaceAll("[^A-Za-z0-9._-]", "_")
                .replaceAll("^\\.+", "");
            if (safeName.isEmpty()) {
                safeName = "vms_export.json";
            } else {
                safeName = safeName.substring(0, Math.min(80, safeName.length()));
            }

            String safeMime = "text/plain";
            if (mimeType != null) {
                String normalized = mimeType.split(";")[0].trim().toLowerCase(Locale.ROOT);
                if ("text/csv".equals(normalized)
                    || "application/json".equals(normalized)
                    || "image/svg+xml".equals(normalized)) {
                    safeMime = normalized;
                }
            }

            final String finalName = safeName;
            final String finalMime = safeMime;
            runOnUiThread(() -> {
                pendingExportBytes = bytes;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(finalMime);
                intent.putExtra(Intent.EXTRA_TITLE, finalName);
                try {
                    startActivityForResult(intent, REQ_CREATE_DOCUMENT);
                } catch (Exception e) {
                    pendingExportBytes = null;
                    Toast.makeText(MainActivity.this, "Sélecteur de fichiers indisponible.", Toast.LENGTH_SHORT).show();
                }
            });
        }
    }
}
