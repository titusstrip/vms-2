package com.stockmap.vms;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Size;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.MeteringPoint;
import androidx.camera.core.Preview;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Scanner natif Android High Standard VMS :
 * - CameraX (autofocus continu matériel, tap-to-focus, torche LED, zoom 1x / 1.8x)
 * - Google ML Kit Barcode Scanning (100% hors-ligne, EAN-13/8, UPC-A/E, Code 128/39/93, ITF, QR, DataMatrix)
 * - Anti-erreur industriel : vérification clé GS1 Mod-10 + filtre zone centrale + consensus 3 trames concordantes
 */
public class BarcodeScannerActivity extends AppCompatActivity {

    public static final String EXTRA_CODE = "scanned_code";
    public static final String EXTRA_FORMAT = "scanned_format";

    private static final int REQ_CAMERA = 2001;
    private static final int REQUIRED_CONSENSUS_HITS = 3;
    private static final long CONSENSUS_WINDOW_MS = 850L;

    private PreviewView previewView;
    private ScannerOverlayView overlayView;
    private TextView statusPill;
    private TextView torchButton;
    private TextView zoomButton;

    private ExecutorService cameraExecutor;
    private BarcodeScanner mlKitScanner;
    private Camera camera;
    private boolean torchOn = false;
    private boolean zoomedIn = false;

    // Consensus multi-trames anti-faux-chiffres
    private volatile boolean locked = false;
    private String candidateCode = "";
    private String candidateFormat = "";
    private int candidateHits = 0;
    private long candidateLastMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        cameraExecutor = Executors.newSingleThreadExecutor();
        BarcodeScannerOptions options = new BarcodeScannerOptions.Builder()
            .setBarcodeFormats(
                Barcode.FORMAT_EAN_13,
                Barcode.FORMAT_EAN_8,
                Barcode.FORMAT_UPC_A,
                Barcode.FORMAT_UPC_E,
                Barcode.FORMAT_CODE_128,
                Barcode.FORMAT_CODE_39,
                Barcode.FORMAT_CODE_93,
                Barcode.FORMAT_ITF,
                Barcode.FORMAT_CODABAR,
                Barcode.FORMAT_QR_CODE,
                Barcode.FORMAT_DATA_MATRIX,
                Barcode.FORMAT_PDF417,
                Barcode.FORMAT_AZTEC
            )
            .build();
        mlKitScanner = BarcodeScanning.getClient(options);

        buildUi();

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED) {
            startCamera();
        } else {
            ActivityCompat.requestPermissions(
                this,
                new String[]{Manifest.permission.CAMERA},
                REQ_CAMERA
            );
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private void buildUi() {
        float dp = getResources().getDisplayMetrics().density;

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        previewView = new PreviewView(this);
        previewView.setImplementationMode(PreviewView.ImplementationMode.PERFORMANCE);
        previewView.setScaleType(PreviewView.ScaleType.FILL_CENTER);
        root.addView(previewView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        overlayView = new ScannerOverlayView(this);
        root.addView(overlayView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        // Tap-to-focus sur la prévisualisation
        previewView.setOnTouchListener((v, event) -> {
            if (event.getAction() == MotionEvent.ACTION_UP && camera != null) {
                MeteringPoint pt = previewView.getMeteringPointFactory().createPoint(event.getX(), event.getY());
                FocusMeteringAction action = new FocusMeteringAction.Builder(pt, FocusMeteringAction.FLAG_AF | FocusMeteringAction.FLAG_AE)
                    .setAutoCancelDuration(3, TimeUnit.SECONDS)
                    .build();
                camera.getCameraControl().startFocusAndMetering(action);
                overlayView.showFocusRing(event.getX(), event.getY());
            }
            return true;
        });

        // Barre supérieure minimaliste Apple (Fermer · Zoom · Torche)
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        int topPad = Math.round(44 * dp);
        int sidePad = Math.round(18 * dp);
        topBar.setPadding(sidePad, topPad, sidePad, Math.round(12 * dp));

        TextView closeBtn = makeGlassPillButton("Fermer", dp);
        closeBtn.setOnClickListener(v -> finish());
        topBar.addView(closeBtn);

        View spacer = new View(this);
        topBar.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        zoomButton = makeGlassPillButton("1×", dp);
        zoomButton.setOnClickListener(v -> toggleZoom());
        LinearLayout.LayoutParams zoomLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        zoomLp.rightMargin = Math.round(10 * dp);
        topBar.addView(zoomButton, zoomLp);

        torchButton = makeGlassPillButton("Torche", dp);
        torchButton.setOnClickListener(v -> toggleTorch());
        topBar.addView(torchButton);

        root.addView(topBar, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.TOP
        ));

        // Pilule de statut en bas (sobre, lisible, style iOS)
        statusPill = new TextView(this);
        statusPill.setText("Placez le code-barres dans le cadre");
        statusPill.setTextColor(Color.WHITE);
        statusPill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        statusPill.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        statusPill.setGravity(Gravity.CENTER);
        statusPill.setPadding(Math.round(20 * dp), Math.round(12 * dp), Math.round(20 * dp), Math.round(12 * dp));
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(Color.argb(195, 28, 28, 30));
        pillBg.setCornerRadius(999 * dp);
        pillBg.setStroke(Math.round(1 * dp), Color.argb(65, 255, 255, 255));
        statusPill.setBackground(pillBg);

        FrameLayout.LayoutParams pillLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
        );
        pillLp.bottomMargin = Math.round(52 * dp);
        pillLp.leftMargin = Math.round(20 * dp);
        pillLp.rightMargin = Math.round(20 * dp);
        root.addView(statusPill, pillLp);

        setContentView(root);
    }

    private TextView makeGlassPillButton(String text, float dp) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(Color.WHITE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        tv.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        tv.setPadding(Math.round(16 * dp), Math.round(9 * dp), Math.round(16 * dp), Math.round(9 * dp));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(175, 28, 28, 30));
        bg.setCornerRadius(999 * dp);
        bg.setStroke(Math.round(1 * dp), Color.argb(55, 255, 255, 255));
        tv.setBackground(bg);
        return tv;
    }

    private void startCamera() {
        ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            try {
                ProcessCameraProvider provider = future.get();
                Preview preview = new Preview.Builder().build();
                preview.setSurfaceProvider(previewView.getSurfaceProvider());

                ResolutionSelector resSelector = new ResolutionSelector.Builder()
                    .setResolutionStrategy(new ResolutionStrategy(
                        new Size(1280, 720),
                        ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER
                    ))
                    .build();

                ImageAnalysis analysis = new ImageAnalysis.Builder()
                    .setResolutionSelector(resSelector)
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build();

                analysis.setAnalyzer(cameraExecutor, this::analyzeFrame);

                provider.unbindAll();
                camera = provider.bindToLifecycle(
                    this,
                    CameraSelector.DEFAULT_BACK_CAMERA,
                    preview,
                    analysis
                );

                boolean hasFlash = camera.getCameraInfo().hasFlashUnit();
                runOnUiThread(() -> torchButton.setVisibility(hasFlash ? View.VISIBLE : View.GONE));
            } catch (Exception e) {
                runOnUiThread(() -> {
                    Toast.makeText(this, "Caméra indisponible.", Toast.LENGTH_SHORT).show();
                    finish();
                });
            }
        }, ContextCompat.getMainExecutor(this));
    }

    @SuppressLint("UnsafeOptInUsageError")
    private void analyzeFrame(@NonNull ImageProxy imageProxy) {
        if (locked || imageProxy.getImage() == null) {
            imageProxy.close();
            return;
        }

        int rotation = imageProxy.getImageInfo().getRotationDegrees();
        int imgW = (rotation == 90 || rotation == 270) ? imageProxy.getHeight() : imageProxy.getWidth();
        int imgH = (rotation == 90 || rotation == 270) ? imageProxy.getWidth() : imageProxy.getHeight();

        InputImage input = InputImage.fromMediaImage(imageProxy.getImage(), rotation);
        mlKitScanner.process(input)
            .addOnSuccessListener(barcodes -> handleMlKitResults(barcodes, imgW, imgH))
            .addOnCompleteListener(task -> imageProxy.close());
    }

    private void handleMlKitResults(List<Barcode> barcodes, int imgW, int imgH) {
        if (locked || barcodes == null || barcodes.isEmpty()) return;

        Barcode best = null;
        double bestCenterDist = Double.MAX_VALUE;
        double cxImg = imgW * 0.5;
        double cyImg = imgH * 0.48;

        for (Barcode bc : barcodes) {
            String raw = bc.getRawValue();
            if (raw == null) continue;
            raw = raw.trim();
            if (raw.length() < 3) continue;

            // 1. Vérification stricte du standard et de la clé de contrôle GS1
            if (!isStrictValidBarcode(raw, bc.getFormat())) continue;

            // 2. Filtre zone centrale du viseur (évite de lire un autre code-barres à côté)
            Rect box = bc.getBoundingBox();
            if (box != null && imgW > 0 && imgH > 0) {
                double bx = box.exactCenterX() / imgW;
                double by = box.exactCenterY() / imgH;
                if (bx < 0.08 || bx > 0.92 || by < 0.16 || by > 0.84) continue;
                double dist = Math.hypot(box.exactCenterX() - cxImg, box.exactCenterY() - cyImg);
                if (dist < bestCenterDist) {
                    bestCenterDist = dist;
                    best = bc;
                }
            } else if (best == null) {
                best = bc;
            }
        }

        if (best == null) return;
        String code = best.getRawValue().trim();
        String fmt = formatName(best.getFormat(), code);
        long now = System.currentTimeMillis();

        // 3. Consensus strict sur 3 trames concordantes (zéro faux chiffre)
        if (code.equals(candidateCode) && fmt.equals(candidateFormat) && (now - candidateLastMs) <= CONSENSUS_WINDOW_MS) {
            candidateHits++;
        } else {
            candidateCode = code;
            candidateFormat = fmt;
            candidateHits = 1;
        }
        candidateLastMs = now;

        if (candidateHits >= REQUIRED_CONSENSUS_HITS) {
            locked = true;
            final String finalCode = code;
            final String finalFmt = fmt;
            runOnUiThread(() -> {
                overlayView.setLocked(true);
                statusPill.setText("✓ " + finalFmt + " · " + finalCode);
                GradientDrawable okBg = new GradientDrawable();
                okBg.setColor(Color.rgb(52, 199, 89));
                okBg.setCornerRadius(999 * getResources().getDisplayMetrics().density);
                statusPill.setBackground(okBg);
                vibrateSuccess();

                overlayView.postDelayed(() -> {
                    Intent res = new Intent();
                    res.putExtra(EXTRA_CODE, finalCode);
                    res.putExtra(EXTRA_FORMAT, finalFmt);
                    setResult(RESULT_OK, res);
                    finish();
                }, 170);
            });
        }
    }

    private static boolean isStrictValidBarcode(String raw, int format) {
        switch (format) {
            case Barcode.FORMAT_EAN_13:
                return raw.matches("\\d{13}") && isValidGs1CheckDigit(raw);
            case Barcode.FORMAT_EAN_8:
                return raw.matches("\\d{8}") && isValidGs1CheckDigit(raw);
            case Barcode.FORMAT_UPC_A:
                return raw.matches("\\d{12}") && isValidGs1CheckDigit(raw);
            case Barcode.FORMAT_ITF:
                if (!raw.matches("\\d+") || raw.length() < 8 || (raw.length() % 2 != 0)) return false;
                return raw.length() != 14 || isValidGs1CheckDigit(raw);
            case Barcode.FORMAT_CODE_128:
            case Barcode.FORMAT_CODE_39:
            case Barcode.FORMAT_CODE_93:
            case Barcode.FORMAT_CODABAR:
            case Barcode.FORMAT_UPC_E:
            case Barcode.FORMAT_QR_CODE:
            case Barcode.FORMAT_DATA_MATRIX:
            case Barcode.FORMAT_PDF417:
            case Barcode.FORMAT_AZTEC:
                return raw.length() >= 3 && raw.length() <= 128;
            default:
                return false;
        }
    }

    private static boolean isValidGs1CheckDigit(String digits) {
        int len = digits.length();
        int sum = 0;
        for (int i = len - 2, pos = 0; i >= 0; i--, pos++) {
            int d = digits.charAt(i) - '0';
            sum += (pos % 2 == 0) ? d * 3 : d;
        }
        int expected = (10 - (sum % 10)) % 10;
        return expected == (digits.charAt(len - 1) - '0');
    }

    private static String formatName(int format, String raw) {
        switch (format) {
            case Barcode.FORMAT_EAN_13: return "EAN-13";
            case Barcode.FORMAT_EAN_8: return "EAN-8";
            case Barcode.FORMAT_UPC_A: return "UPC-A";
            case Barcode.FORMAT_UPC_E: return "UPC-E";
            case Barcode.FORMAT_CODE_128: return "CODE 128";
            case Barcode.FORMAT_CODE_39: return "CODE 39";
            case Barcode.FORMAT_CODE_93: return "CODE 93";
            case Barcode.FORMAT_ITF: return (raw != null && raw.length() == 14) ? "ITF-14" : "ITF";
            case Barcode.FORMAT_CODABAR: return "CODABAR";
            case Barcode.FORMAT_QR_CODE: return "QR";
            case Barcode.FORMAT_DATA_MATRIX: return "DATAMATRIX";
            case Barcode.FORMAT_PDF417: return "PDF417";
            case Barcode.FORMAT_AZTEC: return "AZTEC";
            default: return "BARCODE";
        }
    }

    private void toggleTorch() {
        if (camera == null || !camera.getCameraInfo().hasFlashUnit()) return;
        torchOn = !torchOn;
        camera.getCameraControl().enableTorch(torchOn);
        torchButton.setText(torchOn ? "Torche · ON" : "Torche");
    }

    private void toggleZoom() {
        if (camera == null) return;
        zoomedIn = !zoomedIn;
        float maxZoom = 2.0f;
        if (camera.getCameraInfo().getZoomState().getValue() != null) {
            maxZoom = camera.getCameraInfo().getZoomState().getValue().getMaxZoomRatio();
        }
        float target = zoomedIn ? Math.min(1.8f, maxZoom) : 1.0f;
        camera.getCameraControl().setZoomRatio(target);
        zoomButton.setText(zoomedIn ? String.format(java.util.Locale.US, "%.1f×", target) : "1×");
    }

    private void vibrateSuccess() {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(45, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(45);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                startCamera();
            } else {
                Toast.makeText(this, "Autorisation caméra requise pour scanner.", Toast.LENGTH_SHORT).show();
                finish();
            }
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (mlKitScanner != null) mlKitScanner.close();
        if (cameraExecutor != null) cameraExecutor.shutdown();
    }
}
