import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Box,
  Camera,
  ChevronRight,
  Clock,
  Cpu,
  Crop,
  FileText,
  Flashlight,
  FlipHorizontal,
  Image as ImageIcon,
  Languages,
  LayoutGrid,
  Leaf,
  Loader2,
  Package,
  Pill,
  QrCode,
  Settings,
  Shirt,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatedOseeSparkle } from '../components/AnimatedOseeSparkle.jsx';
import { GeminiEdgeGlow } from '../components/GeminiEdgeGlow.jsx';
import { ImageRegionSelector } from '../components/ImageRegionSelector.jsx';
import { Modal } from '../components/Modal.jsx';
import { useCamera } from '../hooks/useCamera.js';
import { useImageUpload } from '../hooks/useImageUpload.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { scanService } from '../services/scanService.js';
import { triggerFeedback } from '../utils/feedback.js';
import { MOTION_EASE } from '../utils/motion.js';
import { upsertLocalScan } from '../utils/localScans.js';
import { SCANNER_TRANSLATE_PAIRS } from '../utils/oseeOptions.js';
import { loadUserPreferences } from '../utils/preferences.js';
import { decodeQrFromImage } from '../utils/qrDecoder.js';

const OSEE_MODES = [
  {
    id: 'vision',
    label: 'Object encyclopedia',
    backendMode: 'vision',
    defaultPrompt: '',
    icon: Leaf,
    badgeBg: 'linear-gradient(135deg, #4ade80, #16a34a)',
  },
  {
    id: 'food',
    label: 'Nutrition analysis',
    backendMode: 'food',
    defaultPrompt: '',
    icon: Utensils,
    badgeBg: 'linear-gradient(135deg, #fb923c, #ea580c)',
  },
  {
    id: 'ocr',
    label: 'Scan documents',
    backendMode: 'ocr',
    defaultPrompt: 'Extract and structure all visible document text cleanly.',
    icon: FileText,
    badgeBg: 'linear-gradient(135deg, #38bdf8, #0284c7)',
  },
  {
    id: 'translate',
    label: 'Translate',
    backendMode: 'ocr',
    defaultPrompt: 'Translate all visible text cleanly and preserve structure.',
    icon: Languages,
    badgeBg: 'linear-gradient(135deg, #a78bfa, #7c3aed)',
  },
  {
    id: 'code',
    label: 'Scan code',
    backendMode: 'ocr',
    defaultPrompt: 'Read and decode any QR code, barcode, serial number, or label visible.',
    icon: QrCode,
    badgeBg: 'linear-gradient(135deg, #2dd4bf, #0d9488)',
  },
  {
    id: 'auto',
    label: 'Auto detect',
    backendMode: 'auto',
    defaultPrompt: '',
    icon: Sparkles,
    badgeBg: 'linear-gradient(135deg, #60a5fa, #2563eb)',
  },
  {
    id: 'product',
    label: 'Product specs',
    backendMode: 'product',
    defaultPrompt: '',
    icon: Package,
    badgeBg: 'linear-gradient(135deg, #f472b6, #db2777)',
  },
  {
    id: 'medicine',
    label: 'Medicine & Health',
    backendMode: 'vision',
    defaultPrompt:
      'Identify this medicine or health item, active ingredients visible, primary use, storage, and safety precautions.',
    icon: Pill,
    badgeBg: 'linear-gradient(135deg, #2dd4bf, #0f766e)',
  },
  {
    id: 'electronics',
    label: 'Tech & Gadgets',
    backendMode: 'vision',
    defaultPrompt:
      'Identify this tech device or hardware, ports/features visible, and usage or power tips.',
    icon: Cpu,
    badgeBg: 'linear-gradient(135deg, #60a5fa, #1d4ed8)',
  },
  {
    id: 'book',
    label: 'Books & Media',
    backendMode: 'vision',
    defaultPrompt:
      'Identify this book, print, or artwork, author/creator if visible, genre, and concise context.',
    icon: BookOpen,
    badgeBg: 'linear-gradient(135deg, #c084fc, #7e22ce)',
  },
  {
    id: 'fashion',
    label: 'Style & Apparel',
    backendMode: 'vision',
    defaultPrompt:
      'Identify this apparel, footwear, or accessory item, material, style, and care instructions.',
    icon: Shirt,
    badgeBg: 'linear-gradient(135deg, #fb7185, #be123c)',
  },
];

function ScanDocumentBadgeIcon() {
  return (
    <svg width="58" height="58" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M16 24V18C16 14.6863 18.6863 12 22 12H26" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M48 24V18C48 14.6863 45.3137 12 42 12H38" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M16 40V46C16 49.3137 18.6863 52 22 52H26" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M48 40V46C48 49.3137 45.3137 52 42 52H38" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
      <rect
        x="23"
        y="19"
        width="18"
        height="26"
        rx="4"
        fill="rgba(255,255,255,0.22)"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="1.8"
      />
      <line x1="27" y1="26" x2="37" y2="26" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
      <line x1="27" y1="38" x2="35" y2="38" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
      <line x1="12" y1="32" x2="52" y2="32" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export default function ScannerPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const { notify } = useNotifications();
  const fileInputRef = useRef(null);
  const nativeCameraInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const scanInFlightRef = useRef(false);

  const {
    videoRef,
    isActive: cameraActive,
    isStarting: cameraStarting,
    error: cameraError,
    zoom,
    minZoom,
    maxZoom,
    digitalZoomScale,
    torchSupported,
    torchOn,
    screenLightOn,
    applyZoom,
    toggleTorch,
    startCamera,
    stopCamera,
    switchCamera,
    capturePhoto,
  } = useCamera();
  const pinchStateRef = useRef({ active: false, startDist: 0, startZoom: 1 });
  const [isPinching, setIsPinching] = useState(false);

  const [initialPrefs] = useState(() => loadUserPreferences());
  const [mode, setMode] = useState(searchParams.get('mode') || initialPrefs.defaultMode || 'vision');
  const [translatePairId, setTranslatePairId] = useState(() => {
    const lang = (initialPrefs.defaultTranslateLanguage || 'Hindi').toLowerCase();
    const matched = SCANNER_TRANSLATE_PAIRS.find((p) => p.to.toLowerCase().includes(lang));
    return matched ? matched.id : 'en-hi';
  });
  const [translateSheetOpen, setTranslateSheetOpen] = useState(false);
  const [prompt, setPrompt] = useState(searchParams.get('prompt') || '');
  const [showPromptBar, setShowPromptBar] = useState(Boolean(searchParams.get('prompt')));
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [toolsOverlayOpen, setToolsOverlayOpen] = useState(false);
  const [cropBeforeScan, setCropBeforeScan] = useState(Boolean(initialPrefs.defaultCropBeforeScan));
  const [cropperOpen, setCropperOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stageLabel, setStageLabel] = useState('Understanding image...');
  const [analysisError, setAnalysisError] = useState('');

  const modeRef = useRef(mode);
  const promptRef = useRef(prompt);
  const cropBeforeScanRef = useRef(cropBeforeScan);
  const translatePairRef = useRef(translatePairId);
  useEffect(() => {
    modeRef.current = mode;
    promptRef.current = prompt;
    cropBeforeScanRef.current = cropBeforeScan;
    translatePairRef.current = translatePairId;
  }, [mode, prompt, cropBeforeScan, translatePairId]);

  const activeTranslatePair =
    SCANNER_TRANSLATE_PAIRS.find((p) => p.id === translatePairId) || SCANNER_TRANSLATE_PAIRS[0];

  const runAnalysisOnFile = useCallback(
    async (targetFile) => {
      if (!targetFile || scanInFlightRef.current) return;
      scanInFlightRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const selectedModeConfig =
        OSEE_MODES.find((m) => m.id === modeRef.current) || OSEE_MODES[0];

      let effectivePrompt = promptRef.current.trim() || selectedModeConfig.defaultPrompt || '';
      if (modeRef.current === 'translate' && !promptRef.current.trim()) {
        const pair =
          SCANNER_TRANSLATE_PAIRS.find((p) => p.id === translatePairRef.current) ||
          SCANNER_TRANSLATE_PAIRS[0];
        effectivePrompt = `Extract all visible text and translate it accurately from ${pair.from} to ${pair.to}. Put the complete translated text inside extractedText and summarize clearly.`;
      } else if (initialPrefs.responseDetailLevel === 'detailed' && modeRef.current !== 'translate') {
        effectivePrompt = effectivePrompt
          ? `${effectivePrompt} Provide thorough practical details and rich attributes.`
          : 'Provide thorough practical insights, specifications, and 5-6 detailed attribute boxes.';
      }

      setAnalyzing(true);
      setStageLabel('Understanding image...');
      setAnalysisError('');
      setModeMenuOpen(false);
      setToolsOverlayOpen(false);
      stopCamera();

      try {
        // Run local jsQR / BarcodeDetector in parallel with Gemini so QR URLs decode cleanly
        const qrPromise = decodeQrFromImage(targetFile).catch(() => null);
        const analysisPromise = scanService.analyzeImage({
          file: targetFile,
          prompt: effectivePrompt,
          mode: selectedModeConfig.backendMode,
          signal: controller.signal,
          onStage: (evt) => {
            if (evt?.message) {
              setStageLabel(evt.message);
            } else if (evt?.stage) {
              setStageLabel(`${evt.stage}...`);
            }
          },
        });

        const [qrInfo, result] = await Promise.all([qrPromise, analysisPromise]);
        const enrichedResult = {
          ...result,
          category: modeRef.current === 'code' || qrInfo ? 'code' : result.category,
          detectedQr: qrInfo || null,
          translationMeta:
            modeRef.current === 'translate'
              ? SCANNER_TRANSLATE_PAIRS.find((p) => p.id === translatePairRef.current) || null
              : null,
        };
        upsertLocalScan(enrichedResult);
        triggerFeedback('success');
        navigate(`/results/${result.scanId}`, { state: { scan: enrichedResult } });
      } catch (err) {
        if (err.code !== 'ABORTED') {
          const message = err.message || 'Image analysis failed.';
          setAnalysisError(message);
          notify({ title: 'Analysis failed', message, type: 'error' });
        }
      } finally {
        scanInFlightRef.current = false;
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setAnalyzing(false);
      }
    },
    [initialPrefs.responseDetailLevel, navigate, notify, stopCamera]
  );

  const {
    file,
    previewUrl,
    error: uploadError,
    isDragging,
    selectFile,
    clearImage,
    handleInputChange,
    dragHandlers,
  } = useImageUpload({
    onFileReady: (readyFile) => {
      stopCamera();
      if (cropBeforeScanRef.current) {
        setCropperOpen(true);
        return;
      }
      if (initialPrefs.autoScanUpload) {
        runAnalysisOnFile(readyFile);
      }
    },
  });

  const activeMode = OSEE_MODES.find((m) => m.id === mode) || OSEE_MODES[0];
  const ActiveModeIcon = activeMode.icon;

  useEffect(() => {
    if (searchParams.get('upload') === '1') {
      fileInputRef.current?.click();
    } else if (
      initialPrefs.autoStartCamera &&
      !previewUrl &&
      navigator?.mediaDevices?.getUserMedia
    ) {
      startCamera();
    }
    return () => {
      abortControllerRef.current?.abort();
      stopCamera();
    };
  }, [searchParams, previewUrl, startCamera, stopCamera, initialPrefs.autoStartCamera]);

  const handleSelectToolMode = (nextModeId) => {
    setMode(nextModeId);
    modeRef.current = nextModeId;
    setToolsOverlayOpen(false);
    if (file) {
      runAnalysisOnFile(file);
    }
  };

  const handleShutterPress = async () => {
    if (analyzing) return;
    if (file) {
      await runAnalysisOnFile(file);
      return;
    }
    if (cameraActive) {
      triggerFeedback('shutter');
      const captured = await capturePhoto();
      if (captured) {
        const optimized = await selectFile(captured);
        if (optimized) {
          if (cropBeforeScanRef.current || !initialPrefs.autoScanUpload) {
            // Pause on captured photo so user can either tap "Select specific part" or "Scan photo"
            if (cropBeforeScanRef.current) {
              setCropperOpen(true);
            }
            return;
          }
          await runAnalysisOnFile(optimized);
        }
      }
      return;
    }
    const started = await startCamera(undefined, null, { immediate: true });
    if (!started) {
      nativeCameraInputRef.current?.click();
    }
  };

  const handleAskSubmit = async (e) => {
    e?.preventDefault();
    if (analyzing) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      setShowPromptBar(false);
      return;
    }

    if (file) {
      await runAnalysisOnFile(file);
      return;
    }
    if (cameraActive) {
      triggerFeedback('shutter');
      const captured = await capturePhoto();
      if (captured) {
        const optimized = await selectFile(captured);
        if (optimized) {
          await runAnalysisOnFile(optimized);
          return;
        }
      }
    }
    setShowPromptBar(false);
    navigate(`/chat?q=${encodeURIComponent(trimmed)}&auto=1`);
  };

  const handleTopLeftAction = () => {
    if (analyzing) {
      abortControllerRef.current?.abort();
      clearImage();
      startCamera();
      return;
    }
    if (previewUrl) {
      clearImage();
      setAnalysisError('');
      startCamera();
      return;
    }
    navigate('/history');
  };

  return (
    <div className="osee-desktop-stage">
      <div className="osee-mobile-viewport" {...dragHandlers} aria-label="OSee Visual Scanner">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={handleInputChange}
          style={{ display: 'none' }}
          aria-label="Choose image from gallery"
        />
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          style={{ display: 'none' }}
          aria-label="Take photo with device camera"
        />

        {/* Full-Bleed Camera Feed or Selected Photo */}
        <video
          ref={videoRef}
          className="osee-camera-feed"
          playsInline
          muted
          autoPlay
          style={{
            display: cameraActive && !previewUrl ? 'block' : 'none',
            transform: digitalZoomScale !== 1 ? `scale(${digitalZoomScale})` : undefined,
            transformOrigin: 'center center',
            willChange: 'transform',
            transition: isPinching ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />

        {cameraActive && !previewUrl && screenLightOn && (
          <div className="osee-screen-flash-fill" aria-hidden="true" />
        )}

        {previewUrl && (
          <img
            src={previewUrl}
            alt="Selected scan target"
            className="osee-camera-feed"
            style={{ objectFit: 'contain', background: '#0c0e13' }}
          />
        )}

        {!cameraActive && !previewUrl && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(circle at 50% 35%, #2a2c26 0%, #15171c 68%, #0c0d11 100%)',
            }}
          />
        )}

        {/* Top Overlay Bar: History + Ask (same size) with Crop under History | Flashlight + Flip right */}
        <div className="osee-camera-topbar" style={{ alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="osee-glass-pill osee-glass-pill--dark"
                onClick={handleTopLeftAction}
                style={{ minWidth: 98, padding: '0 14px', fontSize: 13 }}
              >
                {analyzing ? (
                  <span>Cancel</span>
                ) : previewUrl ? (
                  <span>Retake</span>
                ) : (
                  <>
                    <Clock size={14} />
                    <span>History</span>
                  </>
                )}
              </button>

              {!analyzing && (
                <button
                  type="button"
                  className="osee-glass-pill osee-glass-pill--dark"
                  onClick={() => {
                    if (previewUrl) {
                      setCropperOpen(true);
                    } else {
                      setCropBeforeScan((v) => !v);
                    }
                  }}
                  style={{
                    minWidth: 98,
                    padding: '0 14px',
                    fontSize: 13,
                    background:
                      cropBeforeScan || cropperOpen ? 'rgba(255, 255, 255, 0.92)' : undefined,
                    color: cropBeforeScan || cropperOpen ? '#111827' : undefined,
                  }}
                  aria-pressed={cropBeforeScan}
                  aria-label="Select specific part of image"
                >
                  <Crop size={14} />
                  <span>{previewUrl ? 'Select part' : cropBeforeScan ? 'Crop on' : 'Crop'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              className="osee-glass-pill osee-glass-pill--dark"
              onClick={() => setShowPromptBar((v) => !v)}
              style={{ minWidth: 98, padding: '0 14px', fontSize: 13 }}
            >
              <Sparkles size={14} />
              <span>{prompt ? 'Focus set' : 'Ask'}</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>

            {cameraActive && !previewUrl && (
              <>
                <button
                  type="button"
                  className="osee-glass-circle"
                  style={{
                    width: 38,
                    height: 38,
                    background:
                      torchOn || screenLightOn ? 'rgba(250, 204, 21, 0.92)' : undefined,
                    color: torchOn || screenLightOn ? '#111827' : undefined,
                  }}
                  onClick={async () => {
                    const res = await toggleTorch();
                    if (res.mode === 'screen' && !torchSupported && res.active) {
                      notify({
                        title: 'Screen fill light on',
                        message: 'Hardware LED torch unavailable; using bright screen fill.',
                        type: 'info',
                      });
                    }
                  }}
                  aria-pressed={torchOn || screenLightOn}
                  aria-label="Toggle flashlight"
                  title={torchSupported ? 'Flashlight' : 'Screen fill light'}
                >
                  <Flashlight size={16} />
                </button>
                <button
                  type="button"
                  className="osee-glass-circle"
                  style={{ width: 38, height: 38 }}
                  onClick={switchCamera}
                  aria-label="Switch camera"
                >
                  <FlipHorizontal size={16} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile-First Ask Bar */}
        <AnimatePresence>
          {showPromptBar && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.16, ease: MOTION_EASE }}
              style={{ position: 'relative', zIndex: 14, padding: '0 16px' }}
            >
              <form
                onSubmit={handleAskSubmit}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 6px',
                  borderRadius: 9999,
                  background: 'rgba(22, 24, 30, 0.82)',
                  backdropFilter: 'blur(22px)',
                  WebkitBackdropFilter: 'blur(22px)',
                  border: '1px solid rgba(255, 255, 255, 0.24)',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowPromptBar(false)}
                  aria-label="Close Ask bar"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9999,
                    background: 'rgba(255, 255, 255, 0.12)',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ArrowLeft size={15} />
                </button>

                <input
                  type="text"
                  enterKeyHint="send"
                  autoFocus
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    cameraActive || previewUrl
                      ? 'Ask about what you are scanning...'
                      : 'Ask OSee AI anything...'
                  }
                  disabled={analyzing}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: '#ffffff',
                    fontSize: 14,
                    paddingInline: 4,
                  }}
                />

                {prompt && (
                  <button
                    type="button"
                    onClick={() => setPrompt('')}
                    aria-label="Clear prompt"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 9999,
                      color: 'rgba(255, 255, 255, 0.7)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <X size={14} />
                  </button>
                )}

                <button
                  type="submit"
                  disabled={analyzing || !prompt.trim()}
                  aria-label={cameraActive || previewUrl ? 'Scan with question' : 'Send question'}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9999,
                    background: prompt.trim() ? '#ffffff' : 'rgba(255, 255, 255, 0.2)',
                    color: prompt.trim() ? '#111827' : 'rgba(255, 255, 255, 0.5)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ArrowUp size={16} strokeWidth={2.4} />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center Reticle Viewfinder (supports two-finger pinch, double-tap & wheel zoom) */}
        <div
          className="osee-reticle-stage"
          onDoubleClick={() => {
            if (!cameraActive || previewUrl || analyzing) return;
            const nextZoom = Math.abs(zoom - 1) < 0.25 ? Math.min(2, maxZoom) : 1;
            applyZoom(nextZoom);
            triggerFeedback('zoom');
          }}
          onWheel={(e) => {
            if (!cameraActive || previewUrl || analyzing) return;
            const delta = e.deltaY < 0 ? 0.25 : -0.25;
            applyZoom(zoom + delta);
            triggerFeedback('zoom');
          }}
          onTouchStart={(e) => {
            if (!cameraActive || previewUrl || e.touches.length !== 2) return;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            setIsPinching(true);
            pinchStateRef.current = {
              active: true,
              startDist: Math.hypot(dx, dy) || 1,
              startZoom: zoom,
            };
          }}
          onTouchMove={(e) => {
            if (!pinchStateRef.current.active || e.touches.length !== 2) return;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            const ratio = dist / pinchStateRef.current.startDist;
            applyZoom(pinchStateRef.current.startZoom * ratio);
            triggerFeedback('zoom');
          }}
          onTouchEnd={() => {
            pinchStateRef.current.active = false;
            setIsPinching(false);
          }}
          onTouchCancel={() => {
            pinchStateRef.current.active = false;
            setIsPinching(false);
          }}
        >
          <div className="osee-reticle-corner tl" />
          <div className="osee-reticle-corner tr" />
          <div className="osee-reticle-corner bl" />
          <div className="osee-reticle-corner br" />

          {cameraActive && !previewUrl && !analyzing && Math.abs(zoom - 1) >= 0.08 && (
            <button
              type="button"
              onClick={() => {
                applyZoom(1);
                triggerFeedback('zoom');
              }}
              aria-label="Reset camera zoom to 1x"
              style={{
                position: 'absolute',
                top: 8,
                padding: '4px 12px',
                borderRadius: 9999,
                background: 'rgba(18, 20, 26, 0.65)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: '1px solid rgba(250, 204, 21, 0.45)',
                color: '#facc15',
                fontSize: 12,
                fontWeight: 750,
                zIndex: 9,
              }}
            >
              {zoom.toFixed(1)}× · Reset
            </button>
          )}

          {analyzing && (
            <div
              style={{
                zIndex: 12,
                padding: '18px 24px',
                borderRadius: 24,
                background: 'rgba(18, 20, 26, 0.72)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                boxShadow: '0 16px 40px rgba(0, 0, 0, 0.35)',
              }}
            >
              <AnimatedOseeSparkle size={50} label={stageLabel} />
            </div>
          )}

          {!cameraActive && !previewUrl && !analyzing && (
            <div
              style={{
                padding: 22,
                textAlign: 'center',
                color: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
                maxWidth: 280,
              }}
            >
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 9999,
                  background: isDragging ? 'rgba(96, 165, 250, 0.35)' : 'rgba(255, 255, 255, 0.14)',
                  backdropFilter: 'blur(12px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255,255,255,0.2)',
                }}
              >
                <Camera size={24} />
              </div>
              <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.86)', lineHeight: 1.45 }}>
                {cameraError ||
                  uploadError ||
                  (isDragging
                    ? 'Drop photo here to scan with Gemini'
                    : 'Choose a photo or enable camera to scan')}
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="osee-glass-pill osee-glass-pill--dark"
                  onClick={async () => {
                    const ok = await startCamera(undefined, null, { immediate: true });
                    if (!ok) {
                      nativeCameraInputRef.current?.click();
                    }
                  }}
                  disabled={cameraStarting}
                  style={{ fontSize: 13 }}
                >
                  <Camera size={14} />
                  <span>{cameraStarting ? 'Starting...' : 'Camera'}</span>
                </button>
                <button
                  type="button"
                  className="osee-glass-pill"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ fontSize: 13, background: 'rgba(255, 255, 255, 0.92)', color: '#111827' }}
                >
                  <ImageIcon size={14} />
                  <span>Choose Photo</span>
                </button>
              </div>
            </div>
          )}

          {analysisError && !analyzing && (
            <div
              role="alert"
              style={{
                position: 'absolute',
                bottom: 12,
                left: 12,
                right: 12,
                padding: '10px 14px',
                borderRadius: 14,
                background: 'rgba(220, 38, 38, 0.9)',
                color: '#ffffff',
                fontSize: 12.5,
                textAlign: 'center',
                backdropFilter: 'blur(12px)',
              }}
            >
              {analysisError}
            </div>
          )}
        </div>

        {/* Bottom Action Controls */}
        <div className="osee-camera-bottom" style={{ gap: 12 }}>
          {/* Camera Zoom Controls (presets + smooth dial slider) */}
          {cameraActive && !previewUrl && !analyzing && (
            <div className="osee-zoom-bar" aria-label="Camera zoom controls">
              {(minZoom < 0.9 ? [0.6, 1, 2, 3, 5] : [1, 2, 3, 5])
                .filter((preset) => preset >= minZoom - 0.05 && preset <= maxZoom + 0.05)
                .map((preset) => {
                  const isSelected = Math.abs(zoom - preset) < 0.22;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-feedback="custom"
                      className={`osee-zoom-pill ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        applyZoom(preset);
                        triggerFeedback('zoom');
                      }}
                    >
                      {preset}×
                    </button>
                  );
                })}
              <input
                type="range"
                data-feedback="custom"
                min={minZoom}
                max={maxZoom}
                step={0.1}
                value={zoom}
                onChange={(e) => {
                  applyZoom(Number(e.target.value));
                  triggerFeedback('zoom');
                }}
                className="osee-zoom-range"
                aria-label="Fine zoom level"
              />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#facc15', minWidth: 32, textAlign: 'right' }}>
                {zoom.toFixed(1)}×
              </span>
            </div>
          )}

          {/* When photo is captured/chosen: crystal-clear Select Part + Scan Photo pills */}
          {previewUrl && !analyzing && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="osee-glass-pill osee-glass-pill--dark"
                onClick={() => setCropperOpen(true)}
                style={{ fontSize: 13, padding: '0 14px' }}
              >
                <Crop size={14} />
                <span>Select specific part</span>
              </button>
              <button
                type="button"
                className="osee-glass-pill"
                onClick={() => runAnalysisOnFile(file)}
                style={{
                  fontSize: 13,
                  padding: '0 15px',
                  background: '#ffffff',
                  color: '#111827',
                  fontWeight: 650,
                }}
              >
                <Sparkles size={14} />
                <span>Scan full photo</span>
              </button>
            </div>
          )}

          {/* Language Pair Picker Trigger when Translate Mode is selected */}
          {mode === 'translate' && !analyzing && (
            <button
              type="button"
              className="osee-glass-pill osee-glass-pill--dark"
              onClick={() => setTranslateSheetOpen(true)}
              style={{ fontSize: 12.5, padding: '0 14px', minHeight: 34 }}
            >
              <Languages size={14} color="#c084fc" />
              <span>{activeTranslatePair.label}</span>
              <span style={{ opacity: 0.72, fontSize: 11.5 }}>({activeTranslatePair.nativeTo})</span>
              <ChevronRight size={14} style={{ opacity: 0.75 }} />
            </button>
          )}

          {/* Mode Menu Popover */}
          <AnimatePresence>
            {modeMenuOpen && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.16, ease: MOTION_EASE }}
                style={{
                  width: '100%',
                  maxWidth: 300,
                  maxHeight: '46dvh',
                  overflowY: 'auto',
                  scrollbarWidth: 'none',
                  padding: 8,
                  borderRadius: 22,
                  background: 'rgba(28, 28, 34, 0.86)',
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                {OSEE_MODES.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === mode;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMode(item.id);
                        setModeMenuOpen(false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 12px',
                        borderRadius: 14,
                        background: active ? 'rgba(255, 255, 255, 0.18)' : 'transparent',
                        color: '#ffffff',
                        fontSize: 13.5,
                        fontWeight: active ? 600 : 500,
                        textAlign: 'left',
                      }}
                    >
                      <span className="osee-mode-thumb" style={{ background: item.badgeBg }}>
                        <Icon size={13} />
                      </span>
                      <span style={{ flex: 1 }}>{item.label}</span>
                      {active && (
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 9999,
                            background: '#4ade80',
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="button"
            className="osee-mode-pill"
            onClick={() => setModeMenuOpen((v) => !v)}
            aria-expanded={modeMenuOpen}
          >
            <span className="osee-mode-thumb" style={{ background: activeMode.badgeBg }}>
              <ActiveModeIcon size={13} />
            </span>
            <span>
              {mode === 'translate' ? `Translate (${activeTranslatePair.label})` : activeMode.label}
            </span>
            <ChevronRight size={15} style={{ opacity: 0.85 }} />
          </button>

          <div className="osee-shutter-row">
            <button
              type="button"
              className="osee-glass-circle"
              onClick={() => fileInputRef.current?.click()}
              disabled={analyzing}
              aria-label="Upload photo from gallery"
            >
              <ImageIcon size={20} />
            </button>

            <button
              type="button"
              data-feedback="custom"
              className="osee-shutter-ring"
              onClick={handleShutterPress}
              disabled={analyzing}
              aria-label={
                previewUrl ? 'Analyze selected image' : cameraActive ? 'Capture photo' : 'Open camera'
              }
            >
              <span className="osee-shutter-inner">
                {analyzing ? (
                  <Loader2 size={24} className="spin-icon" />
                ) : previewUrl ? (
                  <Sparkles size={24} />
                ) : null}
              </span>
            </button>

            <button
              type="button"
              className="osee-glass-circle"
              onClick={() => {
                setModeMenuOpen(false);
                setToolsOverlayOpen(true);
              }}
              disabled={analyzing}
              aria-label="More OSee scan modes"
            >
              <LayoutGrid size={20} />
            </button>
          </div>
        </div>

        {/* Exact ColorOS 4-Dots Frosted Overlay */}
        <AnimatePresence>
          {toolsOverlayOpen && (
            <motion.div
              className="osee-tools-overlay"
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: 0.18, ease: MOTION_EASE }}
            >
              <motion.button
                type="button"
                className="osee-tools-hero-card"
                initial={prefersReducedMotion ? false : { y: 18, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.2, ease: MOTION_EASE }}
                onClick={() => handleSelectToolMode('ocr')}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 18.5, fontWeight: 650, letterSpacing: '-0.015em' }}>
                    Scan documents
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: 'rgba(255, 255, 255, 0.72)',
                      marginTop: 4,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Snap HD scans and extract text cleanly...
                  </div>
                </div>
                <ScanDocumentBadgeIcon />
              </motion.button>

              <motion.div
                className="osee-tools-grid-3"
                initial={prefersReducedMotion ? false : { y: 22, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.24, ease: MOTION_EASE }}
              >
                <button
                  type="button"
                  className="osee-tools-tile"
                  onClick={() => handleSelectToolMode('vision')}
                >
                  <Box size={24} strokeWidth={1.9} />
                  <span>
                    Recognise
                    <br />
                    objects
                  </span>
                </button>

                <button
                  type="button"
                  className="osee-tools-tile"
                  onClick={() => handleSelectToolMode('translate')}
                >
                  <Languages size={24} strokeWidth={1.9} />
                  <span>Translate</span>
                </button>

                <button
                  type="button"
                  className="osee-tools-tile"
                  onClick={() => handleSelectToolMode('code')}
                >
                  <QrCode size={24} strokeWidth={1.9} />
                  <span>Scan code</span>
                </button>
              </motion.div>

              <div className="osee-tools-footer">
                <button
                  type="button"
                  className="osee-tools-gear-btn"
                  onClick={() => {
                    setToolsOverlayOpen(false);
                    navigate('/profile');
                  }}
                  aria-label="Open Profile & Settings"
                >
                  <Settings size={22} />
                </button>

                <button
                  type="button"
                  className="osee-tools-close-btn"
                  onClick={() => setToolsOverlayOpen(false)}
                  aria-label="Close scan modes"
                >
                  <X size={24} strokeWidth={2.2} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Image Region Selector */}
        <AnimatePresence>
          {cropperOpen && previewUrl && (
            <ImageRegionSelector
              imageSrc={previewUrl}
              busy={analyzing}
              stageLabel={stageLabel}
              onCancel={() => setCropperOpen(false)}
              onConfirmCrop={async (croppedFile) => {
                setCropperOpen(false);
                await selectFile(croppedFile);
                await runAnalysisOnFile(croppedFile);
              }}
            />
          )}
        </AnimatePresence>

        {/* Compact Interactive Translation Pair Modal */}
        <Modal
          open={translateSheetOpen}
          onClose={() => setTranslateSheetOpen(false)}
          title="Translation Language"
        >
          <div className="osee-lang-grid">
            {SCANNER_TRANSLATE_PAIRS.map((pair) => {
              const active = pair.id === translatePairId;
              return (
                <button
                  key={pair.id}
                  type="button"
                  className={`osee-lang-card ${active ? 'active' : ''}`}
                  onClick={() => {
                    setTranslatePairId(pair.id);
                    setTranslateSheetOpen(false);
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: active ? '#7c3aed' : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--text-primary)',
                      fontSize: 11,
                      fontWeight: 750,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {pair.code}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: 650,
                        color: 'var(--text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {pair.label}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {pair.nativeTo}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Modal>

        {/* Live Bluish-Purple Device Boundary Glow While Analyzing */}
        <GeminiEdgeGlow active={analyzing && initialPrefs.edgeGlowEnabled !== false} />
      </div>
    </div>
  );
}
