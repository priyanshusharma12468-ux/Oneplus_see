import { motion, useReducedMotion } from 'framer-motion';
import { Crop, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MOTION_EASE } from '../utils/motion.js';

const DEFAULT_SELECTION = { x: 0.14, y: 0.18, w: 0.72, h: 0.64 };
const MIN_FRACTION = 0.08;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

async function exportCroppedFile(imgEl, sel) {
  const nw = imgEl.naturalWidth;
  const nh = imgEl.naturalHeight;
  if (!nw || !nh) {
    throw new Error('Image is not ready to crop yet.');
  }

  const sx = Math.round(clamp(sel.x, 0, 1 - MIN_FRACTION) * nw);
  const sy = Math.round(clamp(sel.y, 0, 1 - MIN_FRACTION) * nh);
  const sw = Math.max(16, Math.round(clamp(sel.w, MIN_FRACTION, 1) * nw));
  const sh = Math.max(16, Math.round(clamp(sel.h, MIN_FRACTION, 1) * nh));

  const boundedW = Math.min(sw, nw - sx);
  const boundedH = Math.min(sh, nh - sy);

  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(boundedW, boundedH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(boundedW * scale));
  canvas.height = Math.max(1, Math.round(boundedH * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  ctx.drawImage(imgEl, sx, sy, boundedW, boundedH, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('Unable to crop image.');

  return new File([blob], `luminous-region-${Date.now()}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
}

export function ImageRegionSelector({
  imageSrc,
  onCancel,
  onConfirmCrop,
  confirmLabel = 'Scan selected area',
  busy = false,
  stageLabel = 'Analyzing selection...',
}) {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const dragStateRef = useRef(null);

  const [selection, setSelection] = useState(DEFAULT_SELECTION);
  const [isDragging, setIsDragging] = useState(false);
  const [cropping, setCropping] = useState(false);

  const updateDrag = useCallback((clientX, clientY) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dx = (clientX - drag.startX) / rect.width;
    const dy = (clientY - drag.startY) / rect.height;
    const orig = drag.orig;

    if (drag.mode === 'move') {
      const nextX = clamp(orig.x + dx, 0, 1 - orig.w);
      const nextY = clamp(orig.y + dy, 0, 1 - orig.h);
      setSelection({ ...orig, x: nextX, y: nextY });
      return;
    }

    if (drag.mode === 'draw') {
      const curX = clamp((clientX - rect.left) / rect.width, 0, 1);
      const curY = clamp((clientY - rect.top) / rect.height, 0, 1);
      const x = Math.min(drag.anchorX, curX);
      const y = Math.min(drag.anchorY, curY);
      const w = Math.max(MIN_FRACTION, Math.abs(curX - drag.anchorX));
      const h = Math.max(MIN_FRACTION, Math.abs(curY - drag.anchorY));
      setSelection({
        x: Math.min(x, 1 - MIN_FRACTION),
        y: Math.min(y, 1 - MIN_FRACTION),
        w: Math.min(w, 1 - x),
        h: Math.min(h, 1 - y),
      });
      return;
    }

    let { x, y, w, h } = orig;
    if (drag.mode.includes('l')) {
      const maxX = orig.x + orig.w - MIN_FRACTION;
      const nextX = clamp(orig.x + dx, 0, maxX);
      w = orig.x + orig.w - nextX;
      x = nextX;
    }
    if (drag.mode.includes('r')) {
      w = clamp(orig.w + dx, MIN_FRACTION, 1 - orig.x);
    }
    if (drag.mode.includes('t')) {
      const maxY = orig.y + orig.h - MIN_FRACTION;
      const nextY = clamp(orig.y + dy, 0, maxY);
      h = orig.y + orig.h - nextY;
      y = nextY;
    }
    if (drag.mode.includes('b')) {
      h = clamp(orig.h + dy, MIN_FRACTION, 1 - orig.y);
    }

    setSelection({ x, y, w, h });
  }, []);

  useEffect(() => {
    const handlePointerMove = (e) => {
      if (!dragStateRef.current) return;
      e.preventDefault();
      updateDrag(e.clientX, e.clientY);
    };
    const handlePointerUp = () => {
      if (!dragStateRef.current) return;
      dragStateRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [updateDrag]);

  const startDrag = (e, mode) => {
    if (busy || cropping) return;
    e.stopPropagation();
    e.preventDefault();

    const rect = stageRef.current?.getBoundingClientRect();
    const anchorX = rect ? clamp((e.clientX - rect.left) / rect.width, 0, 1) : 0;
    const anchorY = rect ? clamp((e.clientY - rect.top) / rect.height, 0, 1) : 0;

    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      anchorX,
      anchorY,
      orig: { ...selection },
    };
    setIsDragging(true);
  };

  const handleConfirm = async () => {
    if (!imgRef.current || busy || cropping) return;
    setCropping(true);
    try {
      const croppedFile = await exportCroppedFile(imgRef.current, selection);
      await onConfirmCrop(croppedFile);
    } finally {
      setCropping(false);
    }
  };

  const working = busy || cropping;

  return (
    <motion.div
      className="osee-crop-overlay"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: 0.18, ease: MOTION_EASE }}
      aria-label="Select image region"
    >
      {/* Top Bar */}
      <div className="osee-crop-topbar">
        <button
          type="button"
          className="osee-glass-pill osee-glass-pill--dark"
          onClick={onCancel}
          disabled={working}
          style={{ padding: '0 14px', fontSize: 13 }}
        >
          <X size={14} />
          <span>Cancel</span>
        </button>

        <span className="osee-crop-title-pill">
          <Crop size={13} />
          <span>Select part</span>
        </span>

        <button
          type="button"
          className="osee-glass-pill osee-glass-pill--dark"
          onClick={() => setSelection({ x: 0.04, y: 0.04, w: 0.92, h: 0.92 })}
          disabled={working}
          style={{ padding: '0 12px', fontSize: 12.5 }}
          aria-label="Reset to full image"
        >
          <RotateCcw size={13} />
          <span>Full</span>
        </button>
      </div>

      {/* Fitted Image Stage with Interactive Crop Box */}
      <div className="osee-crop-canvas-area">
        <div
          ref={stageRef}
          className="osee-crop-stage"
          onPointerDown={(e) => startDrag(e, 'draw')}
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop target"
            className="osee-crop-img"
            draggable={false}
          />

          <div
            className={`osee-crop-box ${isDragging ? 'dragging' : ''}`}
            style={{
              left: `${selection.x * 100}%`,
              top: `${selection.y * 100}%`,
              width: `${selection.w * 100}%`,
              height: `${selection.h * 100}%`,
            }}
            onPointerDown={(e) => startDrag(e, 'move')}
          >
            {/* Subtle rule-of-thirds grid while dragging */}
            <div className="osee-crop-grid" aria-hidden="true" />

            {/* White Corner Handles */}
            <button
              type="button"
              className="osee-crop-handle tl"
              aria-label="Resize top-left corner"
              onPointerDown={(e) => startDrag(e, 'tl')}
            />
            <button
              type="button"
              className="osee-crop-handle tr"
              aria-label="Resize top-right corner"
              onPointerDown={(e) => startDrag(e, 'tr')}
            />
            <button
              type="button"
              className="osee-crop-handle bl"
              aria-label="Resize bottom-left corner"
              onPointerDown={(e) => startDrag(e, 'bl')}
            />
            <button
              type="button"
              className="osee-crop-handle br"
              aria-label="Resize bottom-right corner"
              onPointerDown={(e) => startDrag(e, 'br')}
            />
          </div>
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="osee-crop-footer">
        <p style={{ fontSize: 12.5, color: 'rgba(255, 255, 255, 0.72)', textAlign: 'center' }}>
          Drag corners or draw around the specific item to analyze
        </p>
        <button
          type="button"
          className="btn btn-primary"
          disabled={working}
          onClick={handleConfirm}
          style={{
            width: '100%',
            maxWidth: 300,
            minHeight: 46,
            borderRadius: 9999,
            background: '#ffffff',
            color: '#111827',
            fontSize: 14.5,
            fontWeight: 650,
            boxShadow: '0 8px 26px rgba(0, 0, 0, 0.35)',
          }}
        >
          {working ? <Loader2 size={17} className="spin-icon" /> : <Sparkles size={17} />}
          <span>{working ? stageLabel : confirmLabel}</span>
        </button>
      </div>
    </motion.div>
  );
}
