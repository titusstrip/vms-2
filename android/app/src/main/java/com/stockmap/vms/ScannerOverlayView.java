package com.stockmap.vms;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.view.View;

/**
 * Viseur minimaliste style Apple Camera : masque translucide, coins arrondis blancs
 * qui passent au vert Apple (#34C759) dès que les 3 trames ML Kit concordent,
 * plus anneau discret lors d'un tap-to-focus.
 */
public final class ScannerOverlayView extends View {

    private final Paint scrimPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint clearPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint cornerPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint subtleBorderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint focusRingPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

    private final RectF frameRect = new RectF();
    private boolean locked = false;
    private float focusX = -1f;
    private float focusY = -1f;
    private long focusAtMs = 0L;

    public ScannerOverlayView(Context context) {
        super(context);
        setLayerType(LAYER_TYPE_HARDWARE, null);

        scrimPaint.setColor(Color.argb(145, 0, 0, 0));
        scrimPaint.setStyle(Paint.Style.FILL);

        clearPaint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));

        cornerPaint.setColor(Color.WHITE);
        cornerPaint.setStyle(Paint.Style.STROKE);
        cornerPaint.setStrokeCap(Paint.Cap.ROUND);
        cornerPaint.setStrokeJoin(Paint.Join.ROUND);

        subtleBorderPaint.setColor(Color.argb(70, 255, 255, 255));
        subtleBorderPaint.setStyle(Paint.Style.STROKE);

        focusRingPaint.setColor(Color.rgb(255, 214, 10)); // Apple Yellow focus ring
        focusRingPaint.setStyle(Paint.Style.STROKE);
    }

    public void setLocked(boolean isLocked) {
        this.locked = isLocked;
        cornerPaint.setColor(isLocked ? Color.rgb(52, 199, 89) : Color.WHITE);
        invalidate();
    }

    public void showFocusRing(float x, float y) {
        this.focusX = x;
        this.focusY = y;
        this.focusAtMs = System.currentTimeMillis();
        invalidate();
        postDelayed(this::invalidate, 700);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        if (w <= 0 || h <= 0) return;

        float dp = getResources().getDisplayMetrics().density;
        float boxW = Math.min(w * 0.84f, 360f * dp);
        float boxH = Math.min(boxW * 0.56f, h * 0.30f);
        float left = (w - boxW) * 0.5f;
        float top = (h - boxH) * 0.46f;
        frameRect.set(left, top, left + boxW, top + boxH);

        float radius = 22f * dp;

        // Masque sombre + fenêtre transparente nette
        canvas.drawRect(0, 0, w, h, scrimPaint);
        canvas.drawRoundRect(frameRect, radius, radius, clearPaint);

        // Filet discret autour de la fenêtre
        subtleBorderPaint.setStrokeWidth(1f * dp);
        canvas.drawRoundRect(frameRect, radius, radius, subtleBorderPaint);

        // 4 coins épurés façon Apple
        float stroke = (locked ? 4.2f : 3.4f) * dp;
        float arm = 26f * dp;
        cornerPaint.setStrokeWidth(stroke);

        drawCorner(canvas, frameRect.left, frameRect.top, arm, radius, 1, 1);
        drawCorner(canvas, frameRect.right, frameRect.top, arm, radius, -1, 1);
        drawCorner(canvas, frameRect.left, frameRect.bottom, arm, radius, 1, -1);
        drawCorner(canvas, frameRect.right, frameRect.bottom, arm, radius, -1, -1);

        // Anneau tap-to-focus discret (650 ms)
        if (focusAtMs > 0 && System.currentTimeMillis() - focusAtMs < 650) {
            focusRingPaint.setStrokeWidth(2f * dp);
            canvas.drawCircle(focusX, focusY, 32f * dp, focusRingPaint);
        }
    }

    private void drawCorner(Canvas canvas, float cx, float cy, float arm, float r, int dx, int dy) {
        Path p = new Path();
        p.moveTo(cx + dx * arm, cy);
        p.lineTo(cx + dx * r, cy);
        p.quadTo(cx, cy, cx, cy + dy * r);
        p.lineTo(cx, cy + dy * arm);
        canvas.drawPath(p, cornerPaint);
    }
}
