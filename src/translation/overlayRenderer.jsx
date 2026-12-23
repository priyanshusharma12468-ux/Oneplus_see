import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Crop,
  Eye,
  Share2,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { quality } from '../performance/engine.js';
import { personalStorage, scoped } from '../utils/identity.js';
import { codeFor, languages } from '../utils/translation.js';

const SAVED_KEY = 'lumio.translations.v1';

function wrapTextToWidth(ctx, text, maxWidth) {
  if (!text) return [''];
  const rawWords = String(text).split(/\s+/).filter(Boolean);
  // Handle CJK / no-space scripts cleanly by splitting characters if a single token overflows
  if (rawWords.length <= 1 && ctx.measureText(text).width > maxWidth) {
    const lines = [];
    let current = '';
    for (const ch of Array.from(text)) {
      const next = current + ch;
      if (current && ctx.measureText(next).width > maxWidth) {
        lines.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  const lines = [];
  let line = '';
  for (const word of rawWords) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitTextLayout(ctx, text, boxW, boxH, fontScale = 1) {
  const padX = Math.max(6, Math.min(14, boxH * 0.16));
  const padY = Math.max(3, Math.min(8, boxH * 0.12));
  const availW = Math.max(24, boxW - padX * 2);
  const availH = Math.max(14, boxH - padY * 2);

  let size = Math.max(11, Math.min(44, Math.round(availH * 0.78 * fontScale)));
  let bestLines = [text];
  let bestSize = size;

  while (size >= 10) {
    ctx.font = `600 ${size}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    const lines = wrapTextToWidth(ctx, text, availW);
    const lineHeight = size * 1.18;
    const totalH = lines.length * lineHeight;
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 0);

    bestLines = lines;
    bestSize = size;

    if (totalH <= availH * 1.15 && maxLineW <= availW * 1.05) {
      break;
    }
    size -= 1;
  }

  // Clamp if still too many lines to prevent overflowing tall boxes
  const lineHeight = bestSize * 1.18;
  const maxLines = Math.max(1, Math.floor((availH * 1.15) / lineHeight));
  if (bestLines.length > maxLines) {
    bestLines = bestLines.slice(0, maxLines);
    const last = bestLines[maxLines - 1];
    bestLines[maxLines - 1] = last.length > 2 ? `${last.slice(0, -1)}…` : last;
  }

  return {
    fontSize: bestSize,
    lineHeight,
    lines: bestLines,
    padX,
    padY,
  };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function speakText(text, langCode) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    if (langCode && langCode !== 'auto') utter.lang = langCode;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech errors
  }
}

export const LiveTranslationOverlay = forwardRef(function LiveTranslationOverlay(
  {
    target,
    showOriginal = false,
    opacity = 0.9,
    fontScale = 1,
    selectingRoi = false,
    manualRoi = null,
    onManualRoiChange,
    onCancelSelectRoi,
    onDeepUnderstand,
    animations = 'smooth',
  },
  ref,
) {
  const canvasRef = useRef(null);
  const tracksRef = useRef([]);
  const paintRafRef = useRef(0);
  const paint = useRef(null);
  const layouts = useRef(new Map());

  function queuePaint() {
    if (paintRafRef.current) return;
    paintRafRef.current = requestAnimationFrame(() => {
      paintRafRef.current = 0;
      paint.current?.();
    });
  }
  const dragStartRef = useRef(null);

  const [selectedTrack, setSelectedTrack] = useState(null);
  const [selectedWord, setSelectedWord] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);
  const [inspectorOriginal, setInspectorOriginal] = useState(false);
  const [draftRoi, setDraftRoi] = useState(null);

  const renderFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const perfDpr = quality()?.dpr || 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, perfDpr);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const activeRoi = draftRoi || manualRoi;
    if (activeRoi) {
      const rx = activeRoi.x * rect.width;
      const ry = activeRoi.y * rect.height;
      const rw = activeRoi.w * rect.width;
      const rh = activeRoi.h * rect.height;

      ctx.save();
      ctx.fillStyle = 'rgba(7, 10, 18, 0.42)';
      ctx.beginPath();
      ctx.rect(0, 0, rect.width, rect.height);
      ctx.rect(rx, ry, rw, rh);
      ctx.fill('evenodd');

      ctx.strokeStyle = 'rgba(129, 140, 248, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      drawRoundedRect(ctx, rx, ry, rw, rh, 12);
      ctx.stroke();
      ctx.restore();
    }

    const now = Date.now();
    const tracks = tracksRef.current || [];

    for (const track of tracks) {
      const w = Math.max(36, track.rect.w * rect.width);
      const h = Math.max(20, track.rect.h * rect.height);
      const cx = (track.rect.x + track.rect.w / 2) * rect.width;
      const cy = (track.rect.y + track.rect.h / 2) * rect.height;
      const angle = track.angleRad || 0;
      const isSelected = selectedTrack?.id === track.id;

      ctx.save();
      ctx.translate(cx, cy);
      if (Math.abs(angle) > 0.025) {
        ctx.rotate(angle);
      }

      if (showOriginal) {
        ctx.strokeStyle = isSelected ? '#60a5fa' : 'rgba(248, 250, 252, 0.72)';
        ctx.lineWidth = isSelected ? 2 : 1.25;
        drawRoundedRect(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 7);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const displayText = track.translated || track.text;
      const isTranslating = !track.translated;

      // Smooth fade-in animation without layout jumps
      const bornAt = track.translatedAt || track.createdAt || now;
      const fadeAlpha =
        animations === 'minimal'
          ? 1
          : Math.min(1, Math.max(0.28, (now - bornAt) / 210));
      const trackFade = track.misses ? Math.max(0.45, 1 - track.misses * 0.2) : 1;
      if (fadeAlpha < 1) queuePaint();
      ctx.globalAlpha = fadeAlpha * trackFade;

      const key = JSON.stringify([displayText, Math.round(w), Math.round(h), fontScale]);
      let layout = layouts.current.get(key);
      if (!layout) {
        layout = fitTextLayout(ctx, displayText, w, h, fontScale);
        layout.width = Math.max(...layout.lines.map(l => ctx.measureText(l).width + layout.padX * 2));
        if (layouts.current.size >= 96) layouts.current.clear();
        layouts.current.set(key, layout);
      }
      const contentW = Math.max(w, layout.width);
      const contentH = Math.max(h, layout.lines.length * layout.lineHeight + layout.padY * 1.6);

      // Background mask matching surface color with configurable opacity
      ctx.save();
      ctx.globalAlpha *= opacity;
      ctx.fillStyle = track.bgColor || 'rgba(15, 23, 42, 0.92)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = animations === 'advanced' ? 10 : 4;
      drawRoundedRect(ctx, -contentW / 2, -contentH / 2, contentW, contentH, Math.min(10, contentH * 0.26));
      ctx.fill();
      ctx.restore();

      // Crisp focus / translating outline
      ctx.strokeStyle = isSelected
        ? '#60a5fa'
        : isTranslating
          ? 'rgba(148, 163, 184, 0.55)'
          : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = isSelected ? 2 : 1;
      drawRoundedRect(ctx, -contentW / 2, -contentH / 2, contentW, contentH, Math.min(10, contentH * 0.26));
      ctx.stroke();

      // Render wrapped translated lines inside matched surface box
      ctx.font = `600 ${layout.fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = track.fgColor || '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const startY = -((layout.lines.length - 1) * layout.lineHeight) / 2;
      layout.lines.forEach((line, idx) => {
        ctx.fillText(line, 0, startY + idx * layout.lineHeight);
      });

      ctx.restore();
    }

    ctx.restore();
  };

  useImperativeHandle(ref, () => ({
    updateTracks(nextTracks) {
      tracksRef.current = nextTracks || [];
      queuePaint();
      if (selectedTrack) {
        const refreshed = tracksRef.current.find((t) => t.id === selectedTrack.id);
        if (refreshed && refreshed.translated !== selectedTrack.translated) {
          setSelectedTrack({ ...refreshed });
        }
      }
    },
    repaint() {
      renderFrame();
    },
  }));

  useEffect(() => {
    paint.current = renderFrame;
  });
  useEffect(() => {
    queuePaint();
  }, [opacity, fontScale, animations, showOriginal, selectedTrack, draftRoi, manualRoi]);

  useEffect(() => {
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queuePaint);
    if (canvasRef.current) ro?.observe(canvasRef.current);
    return () => {
      ro?.disconnect();
      cancelAnimationFrame(paintRafRef.current);
      paintRafRef.current = 0;
    };
  }, []);

  function getNormalizedPoint(event) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return null;
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  }

  function handlePointerDown(event) {
    if (selectingRoi) {
      event.stopPropagation();
      const pt = getNormalizedPoint(event);
      if (pt) {
        dragStartRef.current = pt;
        setDraftRoi({ x: pt.x, y: pt.y, w: 0.02, h: 0.02 });
      }
      return;
    }

    const pt = getNormalizedPoint(event);
    if (!pt) return;

    // Hit-test tracked overlays from top-most / closest center
    const hit = [...(tracksRef.current || [])].reverse().find((t) => {
      const padX = Math.max(0.015, t.rect.w * 0.1);
      const padY = Math.max(0.015, t.rect.h * 0.25);
      return (
        pt.x >= t.rect.x - padX &&
        pt.x <= t.rect.x + t.rect.w + padX &&
        pt.y >= t.rect.y - padY &&
        pt.y <= t.rect.y + t.rect.h + padY
      );
    });

    if (hit) {
      event.stopPropagation();
      setSelectedTrack({ ...hit });
      setSelectedWord('');
      setSavedFlag(false);
      setCopiedId('');
      setInspectorOriginal(false);
    } else if (selectedTrack) {
      setSelectedTrack(null);
      setSelectedWord('');
    }
  }

  function handlePointerMove(event) {
    if (!selectingRoi || !dragStartRef.current) return;
    event.stopPropagation();
    const pt = getNormalizedPoint(event);
    if (!pt) return;
    const x = Math.min(dragStartRef.current.x, pt.x);
    const y = Math.min(dragStartRef.current.y, pt.y);
    const w = Math.max(0.08, Math.abs(pt.x - dragStartRef.current.x));
    const h = Math.max(0.05, Math.abs(pt.y - dragStartRef.current.y));
    setDraftRoi({
      x,
      y,
      w: Math.min(1 - x, w),
      h: Math.min(1 - y, h),
    });
  }

  function handlePointerUp(event) {
    if (!selectingRoi || !dragStartRef.current) return;
    event.stopPropagation();
    const finalRoi = draftRoi;
    dragStartRef.current = null;
    setDraftRoi(null);
    if (finalRoi && finalRoi.w >= 0.08 && finalRoi.h >= 0.05) {
      onManualRoiChange?.(finalRoi);
    }
    onCancelSelectRoi?.();
  }

  async function handleCopy() {
    if (!selectedTrack) return;
    const copyVal = selectedWord || selectedTrack.translated || selectedTrack.text;
    try {
      await navigator.clipboard.writeText(copyVal);
      setCopiedId(selectedTrack.id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  }

  function handleSave() {
    if (!selectedTrack) return;
    try {
      const existing = JSON.parse(personalStorage().getItem(scoped(SAVED_KEY)) || '[]');
      const list = Array.isArray(existing) ? existing : [];
      const entry = {
        original: selectedTrack.text,
        translated: selectedTrack.translated || selectedTrack.text,
        language: selectedTrack.sourceLang || 'auto',
        target: codeFor(target),
        style: 'Instant',
        offline: selectedTrack.provider !== 'cloud-batch',
        savedAt: Date.now(),
      };
      const deduped = list.filter(
        (d) => !(d.original === entry.original && d.target === entry.target),
      );
      personalStorage().setItem(scoped(SAVED_KEY), JSON.stringify([entry, ...deduped].slice(0, 60)));
      setSavedFlag(true);
    } catch {
      // ignore storage quota
    }
  }

  async function handleShare() {
    if (!selectedTrack) return;
    const text = selectedTrack.translated
      ? `${selectedTrack.translated}\n(${selectedTrack.text})`
      : selectedTrack.text;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Luminous Translation', text });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await handleCopy();
  }

  const targetCode = codeFor(target);
  const inspectedTokens = selectedTrack
    ? String(inspectorOriginal ? selectedTrack.text : selectedTrack.translated || selectedTrack.text)
        .split(/\s+/)
        .filter(Boolean)
    : [];

  return (
    <div className="tr-overlay it-overlay-root" lang={targetCode}>
      <canvas
        ref={canvasRef}
        className={`it-overlay-canvas ${selectingRoi ? 'selecting-roi' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      />

      {manualRoi && !selectingRoi && (
        <button
          type="button"
          className="it-roi-clear-pill"
          onTouchStart={(e) => e.stopPropagation()}
          onClick={() => onManualRoiChange?.(null)}
        >
          <Crop size={13} aria-hidden="true" />
          Focused region · Clear
        </button>
      )}

      {selectingRoi && (
        <div className="it-roi-hint" role="status">
          Drag over the text region you want to translate
        </div>
      )}

      {selectedTrack && (
        <div
          className="it-inspector"
          role="dialog"
          aria-label="Translated region actions"
          onTouchStart={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div className="it-inspector-head">
            <span className="it-inspector-lang">
              {(languages[selectedTrack.sourceLang] || selectedTrack.sourceLang || 'Auto').toUpperCase()}
              {' → '}
              {target}
              {selectedTrack.provider ? ` · ${selectedTrack.provider}` : ''}
            </span>
            <div className="it-inspector-head-actions">
              <button
                type="button"
                className="it-chip-btn"
                aria-pressed={inspectorOriginal}
                onClick={() => setInspectorOriginal((v) => !v)}
              >
                <Eye size={13} aria-hidden="true" />
                {inspectorOriginal ? 'Translated' : 'Original'}
              </button>
              <button
                type="button"
                className="it-icon-close"
                aria-label="Close text inspector"
                onClick={() => setSelectedTrack(null)}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="it-inspector-body" dir="auto">
            {inspectedTokens.length > 1 ? (
              <div className="it-word-chips">
                {inspectedTokens.map((tok, i) => (
                  <button
                    key={`${tok}-${i}`}
                    type="button"
                    className={`it-word-chip ${selectedWord === tok ? 'active' : ''}`}
                    onClick={() => setSelectedWord((cur) => (cur === tok ? '' : tok))}
                  >
                    {tok}
                  </button>
                ))}
              </div>
            ) : (
              <p className="it-inspector-text">
                {inspectorOriginal ? selectedTrack.text : selectedTrack.translated || selectedTrack.text}
              </p>
            )}
            {!inspectorOriginal && selectedTrack.translated && (
              <small className="it-inspector-source">Original: {selectedTrack.text}</small>
            )}
          </div>

          <div className="it-inspector-actions">
            <button type="button" onClick={handleCopy}>
              {copiedId === selectedTrack.id ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedId === selectedTrack.id ? 'Copied' : selectedWord ? 'Copy word' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                speakText(
                  selectedWord ||
                    (inspectorOriginal
                      ? selectedTrack.text
                      : selectedTrack.translated || selectedTrack.text),
                  inspectorOriginal ? selectedTrack.sourceLang : targetCode,
                )
              }
            >
              <Volume2 size={14} />
              <span>Listen</span>
            </button>
            <button type="button" aria-pressed={savedFlag} onClick={handleSave}>
              {savedFlag ? <Check size={14} /> : <Bookmark size={14} />}
              <span>{savedFlag ? 'Saved' : 'Save'}</span>
            </button>
            <button type="button" onClick={handleShare}>
              <Share2 size={14} />
              <span>Share</span>
            </button>
            <button
              type="button"
              className="it-deep-btn"
              onClick={() => {
                onDeepUnderstand?.(selectedTrack);
                setSelectedTrack(null);
              }}
            >
              <Sparkles size={14} />
              <span>Deep Understand</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
